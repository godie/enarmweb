import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  PENDING_REVIEWS_STORAGE_KEY,
  loadPendingReviews,
  enqueuePendingReview,
  removePendingReview,
  flushPendingReviews,
} from './flashcardReviewQueue';

describe('flashcardReviewQueue', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('persists only minimal review payload without tokens or profile fields', () => {
    enqueuePendingReview(42, 4);
    const raw = JSON.parse(window.localStorage.getItem(PENDING_REVIEWS_STORAGE_KEY));

    expect(raw).toHaveLength(1);
    expect(Object.keys(raw[0]).sort()).toEqual(['flashcardId', 'quality', 'queuedAt']);
    expect(raw[0].flashcardId).toBe(42);
    expect(raw[0].quality).toBe(4);
  });

  it('coalesces duplicate entries for the same flashcardId keeping the latest rating', () => {
    enqueuePendingReview(10, 1);
    enqueuePendingReview(11, 4);
    enqueuePendingReview(10, 5);

    const queue = loadPendingReviews();
    expect(queue).toHaveLength(2);
    expect(queue.map((e) => [e.flashcardId, e.quality])).toEqual([
      [11, 4],
      [10, 5],
    ]);
  });

  it('handles corrupted localStorage JSON gracefully', () => {
    window.localStorage.setItem(PENDING_REVIEWS_STORAGE_KEY, '{not-valid-json');
    expect(loadPendingReviews()).toEqual([]);
  });

  it('removes an entry and clears storage key when queue becomes empty', () => {
    enqueuePendingReview(7, 3);
    removePendingReview(7);

    expect(loadPendingReviews()).toEqual([]);
    expect(window.localStorage.getItem(PENDING_REVIEWS_STORAGE_KEY)).toBeNull();
  });

  it('flushes queued reviews, removes synced and 404 entries, and retains retryable failures', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    enqueuePendingReview(1, 4);
    enqueuePendingReview(2, 3);
    enqueuePendingReview(3, 5);

    const reviewFn = vi.fn((id) => {
      if (id === 1) return Promise.resolve({ data: { ok: true } });
      if (id === 2) return Promise.reject({ response: { status: 404 } });
      return Promise.reject(new Error('Network Error'));
    });

    const result = await flushPendingReviews(reviewFn);

    expect(reviewFn).toHaveBeenCalledTimes(3);
    expect(result.syncedCount).toBe(1);
    expect(result.discardedCount).toBe(1);
    expect(result.failedCount).toBe(1);
    expect(result.remaining).toHaveLength(1);
    expect(result.remaining[0].flashcardId).toBe(3);

    // Status-only catch logging
    expect(errorSpy).toHaveBeenCalledWith('Error syncing queued flashcard review:', { status: 404 });
    expect(errorSpy).toHaveBeenCalledWith('Error syncing queued flashcard review:', { status: 'network_error' });
  });
});
