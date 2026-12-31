export const PENDING_REVIEWS_STORAGE_KEY_PREFIX = 'enarm_pending_flashcard_reviews_v1';

const DISCARD_REVIEW_STATUSES = new Set([400, 403, 404, 422]);

const getStorage = () => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
};

const getCurrentUserId = () => {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem('userInfo');
    if (!raw) return null;
    const info = JSON.parse(raw);
    const id = info?.id;
    return id === undefined || id === null || String(id).trim() === '' ? null : String(id);
  } catch {
    return null;
  }
};

export const getPendingReviewsStorageKey = (userId = getCurrentUserId()) => (
  `${PENDING_REVIEWS_STORAGE_KEY_PREFIX}:${userId ?? 'anonymous'}`
);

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

export const clearPendingReviews = () => {
  const storage = getStorage();
  if (!storage) return;
  try {
    const keys = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key && key.startsWith(`${PENDING_REVIEWS_STORAGE_KEY_PREFIX}:`)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  } catch {
    // Ignore storage access errors
  }
};

export const loadPendingReviews = () => {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(getPendingReviewsStorageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidEntry).map(normalizeEntry);
  } catch {
    return [];
  }
};

export const savePendingReviews = (entries) => {
  const storage = getStorage();
  if (!storage) return;
  try {
    const key = getPendingReviewsStorageKey();
    const sanitized = Array.isArray(entries)
      ? entries.filter(isValidEntry).map(normalizeEntry)
      : [];
    if (sanitized.length === 0) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify(sanitized));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
};

export const matchesPendingReviewEntry = (entry, expectedEntry) => (
  Boolean(entry && expectedEntry)
  && String(entry.flashcardId) === String(expectedEntry.flashcardId)
  && Number(entry.quality) === Number(expectedEntry.quality)
  && entry.queuedAt === expectedEntry.queuedAt
);

export const enqueuePendingReview = (flashcardId, quality) => {
  const existing = loadPendingReviews();
  const previousForCard = existing.find(
    (item) => String(item.flashcardId) === String(flashcardId)
  );
  let queuedAtMs = Date.now();
  if (previousForCard) {
    const prevMs = Date.parse(previousForCard.queuedAt);
    if (Number.isFinite(prevMs) && queuedAtMs <= prevMs) {
      queuedAtMs = prevMs + 1;
    }
  }
  const nextEntry = normalizeEntry({
    flashcardId,
    quality,
    queuedAt: new Date(queuedAtMs).toISOString(),
  });
  const filtered = existing.filter((item) => String(item.flashcardId) !== String(flashcardId));
  const updated = [...filtered, nextEntry];
  savePendingReviews(updated);
  return updated;
};

export const removePendingReview = (flashcardId, expectedEntry = null) => {
  const existing = loadPendingReviews();
  const updated = existing.filter((item) => {
    if (String(item.flashcardId) !== String(flashcardId)) return true;
    if (!expectedEntry) return false;
    return !matchesPendingReviewEntry(item, expectedEntry);
  });
  savePendingReviews(updated);
  return updated;
};

export const getErrorStatus = (err) => {
  const status = err?.response?.status;
  return typeof status === 'number' ? status : 'network_error';
};

export const isDiscardableReviewError = (err) => DISCARD_REVIEW_STATUSES.has(getErrorStatus(err));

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
      const reviewResult = await reviewFn(item.flashcardId, item.quality, item);
      if (reviewResult && reviewResult.skipped) {
        continue;
      }
      removePendingReview(item.flashcardId, item);
      syncedCount += 1;
    } catch (err) {
      const status = getErrorStatus(err);
      console.error('Error syncing queued flashcard review:', { status });
      if (isDiscardableReviewError(err)) {
        removePendingReview(item.flashcardId, item);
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
