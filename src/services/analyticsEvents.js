import { captureEvent } from './analytics';

export const ANALYTICS_EVENT_NAMES = Object.freeze({
  LOGIN_COMPLETED: 'login_completed',
  SIGNUP_COMPLETED: 'signup_completed',
  GOOGLE_AUTH_COMPLETED: 'google_auth_completed',
  ONBOARDING_COMPLETED: 'onboarding_completed',
  PRACTICE_ANSWER_SUBMITTED: 'practice_answer_submitted',
  PRACTICE_SESSION_COMPLETED: 'practice_session_completed',
  MOCK_EXAM_COMPLETED: 'mock_exam_completed',
  FLASHCARD_REVIEWED: 'flashcard_reviewed',
  FLASHCARD_CREATED: 'flashcard_created',
  FLASHCARDS_AI_GENERATED: 'flashcards_ai_generated',
});

const EMAIL_AUTH_METHODS = new Set(['email']);
const GOOGLE_AUTH_SCREENS = new Set(['login', 'signup']);
const ONBOARDING_DESTINATIONS = new Set(['practice', 'dashboard']);
const PRACTICE_MODES = new Set(['aprendizaje', 'simulacro']);
const AI_GENERATION_MODES = new Set(['draft', 'batch']);
const RATINGS = new Set(['again', 'hard', 'good', 'easy']);

const normalizeAllowed = (value, allowed, fallback) => (allowed.has(value) ? value : fallback);
const normalizeAuthMethod = (method) => normalizeAllowed(method, EMAIL_AUTH_METHODS, 'unknown');
const normalizeGoogleScreen = (screen) => normalizeAllowed(screen, GOOGLE_AUTH_SCREENS, 'unknown');
const normalizeDestination = (destination) => normalizeAllowed(destination, ONBOARDING_DESTINATIONS, 'dashboard');
const normalizePracticeMode = (mode) => normalizeAllowed(mode, PRACTICE_MODES, 'aprendizaje');
const normalizeAiMode = (mode) => normalizeAllowed(mode, AI_GENERATION_MODES, 'draft');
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

// Google login finds or creates the account, so the API response does not
// reliably confirm creation; keep the screen as a separate dimension.
export function trackGoogleAuthCompleted(screen) {
  return captureEvent(ANALYTICS_EVENT_NAMES.GOOGLE_AUTH_COMPLETED, {
    screen: normalizeGoogleScreen(screen),
  });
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
    mode: normalizePracticeMode(mode),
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
    mode: normalizePracticeMode(mode),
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
    mode: normalizeAiMode(mode),
    requested_count: toCount(requestedCount),
    result_count: toCount(resultCount),
  });
}
