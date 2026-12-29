import { captureEvent } from './analytics';

export const ANALYTICS_EVENT_NAMES = Object.freeze({
  LOGIN_COMPLETED: 'login_completed',
  SIGNUP_COMPLETED: 'signup_completed',
  ONBOARDING_COMPLETED: 'onboarding_completed',
  PRACTICE_ANSWER_SUBMITTED: 'practice_answer_submitted',
  PRACTICE_SESSION_COMPLETED: 'practice_session_completed',
  MOCK_EXAM_COMPLETED: 'mock_exam_completed',
  FLASHCARD_REVIEWED: 'flashcard_reviewed',
  FLASHCARD_CREATED: 'flashcard_created',
  FLASHCARDS_AI_GENERATED: 'flashcards_ai_generated',
});

const AUTH_METHODS = new Set(['email', 'google']);
const RATINGS = new Set(['again', 'hard', 'good', 'easy']);

const normalizeAuthMethod = (method) => (AUTH_METHODS.has(method) ? method : 'unknown');
const normalizeDestination = (destination) => (destination === 'practice' ? 'practice' : 'dashboard');
const normalizeMode = (mode) => (mode === 'simulacro' || mode === 'batch' ? mode : (mode === 'draft' ? 'draft' : 'aprendizaje'));
const toCount = (value) => (Number.isFinite(value) && value >= 0 ? Math.trunc(value) : 0);

const ratingFromQuality = (quality) => {
  if (quality >= 5) return 'easy';
  if (quality >= 4) return 'good';
  if (quality >= 3) return 'hard';
  return 'again';
};

export function trackLoginCompleted(method) {
  return captureEvent(ANALYTICS_EVENT_NAMES.LOGIN_COMPLETED, { method: normalizeAuthMethod(method) });
}

export function trackSignupCompleted(method) {
  return captureEvent(ANALYTICS_EVENT_NAMES.SIGNUP_COMPLETED, { method: normalizeAuthMethod(method) });
}

export function trackOnboardingCompleted({
  destination = 'dashboard',
  hasPrioritySpecialty = false,
  hasExamYear = false,
} = {}) {
  return captureEvent(ANALYTICS_EVENT_NAMES.ONBOARDING_COMPLETED, {
    destination: normalizeDestination(destination),
    has_priority_specialty: Boolean(hasPrioritySpecialty),
    has_exam_year: Boolean(hasExamYear),
  });
}

export function trackPracticeAnswerSubmitted({ mode = 'aprendizaje', isCorrect = false } = {}) {
  return captureEvent(ANALYTICS_EVENT_NAMES.PRACTICE_ANSWER_SUBMITTED, {
    mode: normalizeMode(mode),
    is_correct: Boolean(isCorrect),
  });
}

export function trackPracticeSessionCompleted({
  mode = 'aprendizaje',
  totalQuestions = 0,
  correctAnswers = 0,
  timeElapsedSeconds = 0,
} = {}) {
  return captureEvent(ANALYTICS_EVENT_NAMES.PRACTICE_SESSION_COMPLETED, {
    mode: normalizeMode(mode),
    total_questions: toCount(totalQuestions),
    correct_answers: toCount(correctAnswers),
    time_elapsed_seconds: toCount(timeElapsedSeconds),
  });
}

export function trackMockExamCompleted({
  totalQuestions = 0,
  score = 0,
  maxScore = 0,
  timeElapsedSeconds = 0,
} = {}) {
  return captureEvent(ANALYTICS_EVENT_NAMES.MOCK_EXAM_COMPLETED, {
    total_questions: toCount(totalQuestions),
    score: toCount(score),
    max_score: toCount(maxScore),
    time_elapsed_seconds: toCount(timeElapsedSeconds),
  });
}

export function trackFlashcardReviewed({ quality = 1, isLastCard = false } = {}) {
  const normalizedQuality = toCount(quality);
  const rating = ratingFromQuality(normalizedQuality);
  return captureEvent(ANALYTICS_EVENT_NAMES.FLASHCARD_REVIEWED, {
    quality: normalizedQuality,
    rating: RATINGS.has(rating) ? rating : 'again',
    is_last_card: Boolean(isLastCard),
  });
}

export function trackFlashcardCreated() {
  return captureEvent(ANALYTICS_EVENT_NAMES.FLASHCARD_CREATED, {});
}

export function trackFlashcardsAiGenerated({
  mode = 'draft',
  requestedCount = 0,
  resultCount = 0,
} = {}) {
  return captureEvent(ANALYTICS_EVENT_NAMES.FLASHCARDS_AI_GENERATED, {
    mode: normalizeMode(mode),
    requested_count: toCount(requestedCount),
    result_count: toCount(resultCount),
  });
}
