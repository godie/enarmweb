export const PENDING_REVIEWS_STORAGE_KEY = 'enarm_pending_flashcard_reviews_v1';

const isValidEntry = (entry) => {
  if (!entry || typeof entry !== 'object') return false;
  const hasId = entry.flashcardId !== undefined && entry.flashcardId !== null && entry.flashcardId !== '';
  const hasQuality = typeof entry.quality === 'number' && Number.isFinite(entry.quality);
  return hasId && hasQuality;
};

const normalizeEntry = (entry) => ({
  flashcardId: entry.flashcardId,
  quality: Number(entry.quality),
  queuedAt: typeof entry.queuedAt === 'string' ? entry.queuedAt : new Date().toISOString(),
});

export const loadPendingReviews = () => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(PENDING_REVIEWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidEntry).map(normalizeEntry);
  } catch {
    return [];
  }
};

export const savePendingReviews = (entries) => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const sanitized = Array.isArray(entries)
      ? entries.filter(isValidEntry).map(normalizeEntry)
      : [];
    if (sanitized.length === 0) {
      window.localStorage.removeItem(PENDING_REVIEWS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PENDING_REVIEWS_STORAGE_KEY, JSON.stringify(sanitized));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
};

export const enqueuePendingReview = (flashcardId, quality) => {
  const existing = loadPendingReviews();
  const nextEntry = normalizeEntry({
    flashcardId,
    quality,
    queuedAt: new Date().toISOString(),
  });
  const filtered = existing.filter((item) => String(item.flashcardId) !== String(flashcardId));
  const updated = [...filtered, nextEntry];
  savePendingReviews(updated);
  return updated;
};

export const removePendingReview = (flashcardId) => {
  const existing = loadPendingReviews();
  const updated = existing.filter((item) => String(item.flashcardId) !== String(flashcardId));
  savePendingReviews(updated);
  return updated;
};

export const getErrorStatus = (err) => {
  const status = err?.response?.status;
  return typeof status === 'number' ? status : 'network_error';
};

export const flushPendingReviews = async (reviewFn, options = {}) => {
  const { excludeFlashcardId = null } = options;
  const current = loadPendingReviews();
  if (current.length === 0) {
    return {
      remaining: [],
      syncedCount: 0,
      discardedCount: 0,
      failedCount: 0,
    };
  }

  let syncedCount = 0;
  let discardedCount = 0;
  let failedCount = 0;

  for (const item of current) {
    if (excludeFlashcardId !== null && String(item.flashcardId) === String(excludeFlashcardId)) {
      continue;
    }

    try {
      await reviewFn(item.flashcardId, item.quality);
      removePendingReview(item.flashcardId);
      syncedCount += 1;
    } catch (err) {
      const status = getErrorStatus(err);
      console.error('Error syncing queued flashcard review:', { status });
      if (status === 404) {
        removePendingReview(item.flashcardId);
        discardedCount += 1;
      } else {
        failedCount += 1;
      }
    }
  }

  return {
    remaining: loadPendingReviews(),
    syncedCount,
    discardedCount,
    failedCount,
  };
};
