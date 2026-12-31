import { describe, it, expect, vi, beforeEach } from 'vitest';

const { captureEvent } = vi.hoisted(() => ({
  captureEvent: vi.fn(() => true),
}));

vi.mock('./analytics', () => ({ captureEvent }));

import {
  ANALYTICS_EVENT_NAMES,
  trackFlashcardCreated,
  trackFlashcardReviewed,
  trackFlashcardsAiGenerated,
  trackGoogleAuthCompleted,
  trackLoginCompleted,
  trackMockExamCompleted,
  trackOnboardingCompleted,
  trackPracticeAnswerSubmitted,
  trackPracticeSessionCompleted,
  trackSignupCompleted,
} from './analyticsEvents';

const FORBIDDEN_KEY_PATTERN = /(answer_id|question_id|clinical|vignette|message|email|name|password|token|prompt|front|back|note)/i;

const expectSafePayload = (name, properties) => {
  expect(captureEvent).toHaveBeenCalledWith(name, properties);
  Object.keys(properties).forEach((key) => {
    expect(FORBIDDEN_KEY_PATTERN.test(key)).toBe(false);
  });
  Object.values(properties).forEach((value) => {
    expect(['string', 'number', 'boolean']).toContain(typeof value);
  });
};

describe('analyticsEvents', () => {
  beforeEach(() => {
    captureEvent.mockClear();
  });

  it('emits auth and onboarding events with allow-listed properties only', () => {
    trackLoginCompleted('email');
    expectSafePayload(ANALYTICS_EVENT_NAMES.LOGIN_COMPLETED, { method: 'email' });

    trackLoginCompleted('other');
    expectSafePayload(ANALYTICS_EVENT_NAMES.LOGIN_COMPLETED, { method: 'unknown' });

    trackSignupCompleted('email');
    expectSafePayload(ANALYTICS_EVENT_NAMES.SIGNUP_COMPLETED, { method: 'email' });

    trackSignupCompleted('google');
    expectSafePayload(ANALYTICS_EVENT_NAMES.SIGNUP_COMPLETED, { method: 'unknown' });

    trackGoogleAuthCompleted('signup');
    expectSafePayload(ANALYTICS_EVENT_NAMES.GOOGLE_AUTH_COMPLETED, { screen: 'signup' });

    trackGoogleAuthCompleted('login');
    expectSafePayload(ANALYTICS_EVENT_NAMES.GOOGLE_AUTH_COMPLETED, { screen: 'login' });

    trackGoogleAuthCompleted('otra-pantalla');
    expectSafePayload(ANALYTICS_EVENT_NAMES.GOOGLE_AUTH_COMPLETED, { screen: 'unknown' });

    trackOnboardingCompleted({
      destination: 'practice',
      hasPrioritySpecialty: true,
      hasExamYear: false,
    });
    expectSafePayload(ANALYTICS_EVENT_NAMES.ONBOARDING_COMPLETED, {
      destination: 'practice',
      has_priority_specialty: true,
      has_exam_year: false,
    });

    trackOnboardingCompleted({ destination: 'otro' });
    expectSafePayload(ANALYTICS_EVENT_NAMES.ONBOARDING_COMPLETED, {
      destination: 'dashboard',
      has_priority_specialty: false,
      has_exam_year: false,
    });
  });

  it('emits practice and mock exam metrics without answers or content', () => {
    trackPracticeAnswerSubmitted({ mode: 'simulacro', isCorrect: true });
    expectSafePayload(ANALYTICS_EVENT_NAMES.PRACTICE_ANSWER_SUBMITTED, {
      mode: 'simulacro',
      is_correct: true,
    });

    trackPracticeAnswerSubmitted({ mode: 'batch', isCorrect: 'yes' });
    expectSafePayload(ANALYTICS_EVENT_NAMES.PRACTICE_ANSWER_SUBMITTED, {
      mode: 'aprendizaje',
      is_correct: true,
    });

    trackPracticeSessionCompleted({
      mode: 'aprendizaje',
      totalQuestions: 3,
      correctAnswers: 2,
      timeElapsedSeconds: 45,
    });
    expectSafePayload(ANALYTICS_EVENT_NAMES.PRACTICE_SESSION_COMPLETED, {
      mode: 'aprendizaje',
      total_questions: 3,
      correct_answers: 2,
      time_elapsed_seconds: 45,
    });

    trackPracticeSessionCompleted({
      mode: 'draft',
      totalQuestions: -1,
      correctAnswers: Number.NaN,
      timeElapsedSeconds: '10',
    });
    expectSafePayload(ANALYTICS_EVENT_NAMES.PRACTICE_SESSION_COMPLETED, {
      mode: 'aprendizaje',
      total_questions: 0,
      correct_answers: 0,
      time_elapsed_seconds: 0,
    });

    trackMockExamCompleted({
      totalQuestions: 10,
      score: 8,
      maxScore: 10,
      timeElapsedSeconds: 90,
    });
    expectSafePayload(ANALYTICS_EVENT_NAMES.MOCK_EXAM_COMPLETED, {
      total_questions: 10,
      score: 8,
      max_score: 10,
      time_elapsed_seconds: 90,
    });

    trackMockExamCompleted({
      totalQuestions: -1,
      score: '8',
      maxScore: Number.NaN,
      timeElapsedSeconds: -5,
    });
    expectSafePayload(ANALYTICS_EVENT_NAMES.MOCK_EXAM_COMPLETED, {
      total_questions: 0,
      score: 0,
      max_score: 0,
      time_elapsed_seconds: 0,
    });
  });

  it('emits flashcard events with normalized ratings and counts', () => {
    trackFlashcardReviewed({ quality: 5, isLastCard: true });
    expectSafePayload(ANALYTICS_EVENT_NAMES.FLASHCARD_REVIEWED, {
      quality: 5,
      rating: 'easy',
      is_last_card: true,
    });

    trackFlashcardReviewed({ quality: 1 });
    expectSafePayload(ANALYTICS_EVENT_NAMES.FLASHCARD_REVIEWED, {
      quality: 1,
      rating: 'again',
      is_last_card: false,
    });

    trackFlashcardCreated();
    expectSafePayload(ANALYTICS_EVENT_NAMES.FLASHCARD_CREATED, {});

    trackFlashcardsAiGenerated({ mode: 'batch', requestedCount: 5, resultCount: 4 });
    expectSafePayload(ANALYTICS_EVENT_NAMES.FLASHCARDS_AI_GENERATED, {
      mode: 'batch',
      requested_count: 5,
      result_count: 4,
    });

    trackFlashcardsAiGenerated({ mode: 'simulacro', requestedCount: 2, resultCount: 1 });
    expectSafePayload(ANALYTICS_EVENT_NAMES.FLASHCARDS_AI_GENERATED, {
      mode: 'draft',
      requested_count: 2,
      result_count: 1,
    });
  });
});
