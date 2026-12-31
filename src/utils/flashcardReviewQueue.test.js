import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  PENDING_REVIEWS_STORAGE_KEY_PREFIX,
  getPendingReviewsStorageKey,
  clearPendingReviews,
  loadPendingReviews,
  enqueuePendingReview,
  removePendingReview,
  flushPendingReviews,
} from './flashcardReviewQueue';

const setActiveUser = (id) => {
  window.localStorage.setItem('userInfo', JSON.stringify({ id, name: `User ${id}` }));
};

describe('flashcardReviewQueue', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setActiveUser(7);
    vi.restoreAllMocks();
  });

  it('persists only minimal review payload without tokens or profile fields', () => {
    enqueuePendingReview(42, 4);
    const raw = JSON.parse(window.localStorage.getItem(getPendingReviewsStorageKey(7)));

    expect(raw).toHaveLength(1);
    expect(Object.keys(raw[0]).sort()).toEqual(['flashcardId', 'quality', 'queuedAt']);
    expect(raw[0].flashcardId).toBe(42);
    expect(raw[0].quality).toBe(4);
  });

  it('scopes the storage key by active user id and isolates queues', () => {
    enqueuePendingReview(10, 4);
    const user7Key = getPendingReviewsStorageKey(7);
    expect(window.localStorage.getItem(user7Key)).not.toBeNull();

    setActiveUser(8);
    expect(loadPendingReviews()).toEqual([]);
    enqueuePendingReview(20, 5);
    const user8Key = getPendingReviewsStorageKey(8);
    expect(user8Key).not.toBe(user7Key);
    expect(user8Key.startsWith(`${PENDING_REVIEWS_STORAGE_KEY_PREFIX}:`)).toBe(true);
    expect(loadPendingReviews().map((entry) => entry.flashcardId)).toEqual([20]);

    setActiveUser(7);
    expect(loadPendingReviews().map((entry) => entry.flashcardId)).toEqual([10]);
    expect(JSON.parse(window.localStorage.getItem(user8Key))[0].flashcardId).toBe(20);
  });

  it('clears every scoped user queue without touching unrelated storage', () => {
    window.localStorage.setItem(getPendingReviewsStorageKey(7), JSON.stringify([{ flashcardId: 1, quality: 4 }]));
    window.localStorage.setItem(getPendingReviewsStorageKey(8), JSON.stringify([{ flashcardId: 2, quality: 5 }]));
    window.localStorage.setItem('unrelated_key', 'keep');

    clearPendingReviews();

    expect(window.localStorage.getItem(getPendingReviewsStorageKey(7))).toBeNull();
    expect(window.localStorage.getItem(getPendingReviewsStorageKey(8))).toBeNull();
    expect(window.localStorage.getItem('unrelated_key')).toBe('keep');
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
    window.localStorage.setItem(getPendingReviewsStorageKey(7), '{not-valid-json');
    expect(loadPendingReviews()).toEqual([]);
  });

  it('removes an entry and clears storage key when queue becomes empty', () => {
    enqueuePendingReview(7, 3);
    removePendingReview(7);

    expect(loadPendingReviews()).toEqual([]);
    expect(window.localStorage.getItem(getPendingReviewsStorageKey(7))).toBeNull();
  });

  it('flushes queued reviews, discards 400/403/404/422, and retains retryable failures', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const queued = [
      [1, 400],
      [2, 403],
      [3, 404],
      [4, 422],
      [5, 401],
      [6, 500],
      [7, 'network'],
    ];
    queued.forEach(([id]) => enqueuePendingReview(id, 4));

    const statusByFlashcard = new Map(queued);
    const reviewFn = vi.fn((id) => {
      const status = statusByFlashcard.get(id);
      if (status === 'network') return Promise.reject(new Error('Network Error'));
      return Promise.reject({ response: { status } });
    });

    const result = await flushPendingReviews(reviewFn);

    expect(reviewFn).toHaveBeenCalledTimes(7);
    expect(result.syncedCount).toBe(0);
    expect(result.discardedCount).toBe(4);
    expect(result.failedCount).toBe(3);
    expect(result.remaining.map((entry) => entry.flashcardId)).toEqual([5, 6, 7]);
    expect(window.localStorage.getItem(getPendingReviewsStorageKey(7))).not.toBeNull();
    expect(errorSpy).toHaveBeenCalledWith('Error syncing queued flashcard review:', { status: 400 });
    expect(errorSpy).toHaveBeenCalledWith('Error syncing queued flashcard review:', { status: 'network_error' });
  });

  it('removes only the exact resent entry and preserves a newer replacement enqueued while flushing', async () => {
    enqueuePendingReview(10, 1);

    let resolveResend;
    const reviewFn = vi.fn(() => new Promise((resolve) => {
      resolveResend = resolve;
    }));

    const flushPromise = flushPendingReviews(reviewFn);
    expect(reviewFn).toHaveBeenCalledTimes(1);
    expect(reviewFn).toHaveBeenCalledWith(10, 1, expect.objectContaining({ flashcardId: 10, quality: 1 }));

    // A newer rating replaces card 10 in localStorage while the older resend is still in-flight
    enqueuePendingReview(10, 4);

    resolveResend({ data: { success: true } });
    const result = await flushPromise;

    expect(result.syncedCount).toBe(1);
    expect(result.remaining).toHaveLength(1);
    expect(result.remaining[0].flashcardId).toBe(10);
    expect(result.remaining[0].quality).toBe(4);
  });
});
