import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import FeatureService, { FEATURES_CACHE_TTL_MS } from './FeatureService';
import Auth from '../modules/Auth';

vi.mock('axios');
vi.mock('../modules/Auth');

describe('FeatureService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FeatureService.clearFeaturesCache();
    Auth.getToken.mockReturnValue('test-token');
  });

  afterEach(() => {
    vi.useRealTimers();
    FeatureService.clearFeaturesCache();
  });

  it('reads v2/features with the authenticated headers', async () => {
    Auth.getToken.mockReturnValue('test-token');
    axios.get.mockResolvedValue({
      data: { stripeEnabled: true, specialistsEnabled: false },
    });

    const response = await FeatureService.getFeatures();

    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('v2/features'),
      expect.objectContaining({
        headers: { Authorization: 'bearer test-token' },
      })
    );
    expect(response.data).toEqual({
      stripeEnabled: true,
      specialistsEnabled: false,
      couponsEnabled: false,
    });
  });

  it('stores only normalized feature flags in cache and not the full Axios response', async () => {
    axios.get.mockResolvedValueOnce({
      status: 200,
      headers: { 'x-request-id': 'req-123' },
      config: { headers: { Authorization: 'bearer test-token' } },
      data: {
        stripeEnabled: true,
        specialistsEnabled: 'true',
        couponsEnabled: 1,
        unexpectedField: 'secret',
      },
    });

    const response = await FeatureService.getFeatures();
    const cached = FeatureService.getCachedFeatures();

    expect(cached).toEqual({
      stripeEnabled: true,
      specialistsEnabled: false,
      couponsEnabled: false,
    });
    expect(Object.keys(cached).sort()).toEqual([
      'couponsEnabled',
      'specialistsEnabled',
      'stripeEnabled',
    ]);
    expect(response).toEqual({
      data: {
        stripeEnabled: true,
        specialistsEnabled: false,
        couponsEnabled: false,
      },
    });

    // Mutating the returned copy does not mutate the internal cache.
    cached.stripeEnabled = false;
    expect(FeatureService.getCachedFeatures()).toEqual({
      stripeEnabled: true,
      specialistsEnabled: false,
      couponsEnabled: false,
    });
  });

  it('deduplicates concurrent getFeatures calls for the same session into a single GET /v2/features request', async () => {
    let resolveRequest;
    axios.get.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const p1 = FeatureService.getFeatures();
    const p2 = FeatureService.getFeatures();

    expect(axios.get).toHaveBeenCalledTimes(1);

    resolveRequest({
      data: { stripeEnabled: true, specialistsEnabled: true, couponsEnabled: false },
    });

    const [res1, res2] = await Promise.all([p1, p2]);
    const expected = {
      data: { stripeEnabled: true, specialistsEnabled: true, couponsEnabled: false },
    };
    expect(res1).toEqual(expected);
    expect(res2).toEqual(expected);
  });

  it('reuses cached flags within TTL and expires them after TTL', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    axios.get.mockResolvedValueOnce({
      data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true },
    });

    expect(FeatureService.getCachedFeatures()).toBeNull();

    const first = await FeatureService.getFeatures();
    expect(first).toEqual({
      data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true },
    });
    expect(FeatureService.getCachedFeatures()).toEqual({
      stripeEnabled: true,
      specialistsEnabled: false,
      couponsEnabled: true,
    });

    vi.advanceTimersByTime(FEATURES_CACHE_TTL_MS - 1000);
    const second = await FeatureService.getFeatures();
    expect(second).toEqual({
      data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true },
    });
    expect(axios.get).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    expect(FeatureService.getCachedFeatures()).toBeNull();

    axios.get.mockResolvedValueOnce({
      data: { stripeEnabled: false, specialistsEnabled: false, couponsEnabled: false },
    });
    const third = await FeatureService.getFeatures();
    expect(third).toEqual({
      data: { stripeEnabled: false, specialistsEnabled: false, couponsEnabled: false },
    });
    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it('binds cached flags to the active session token and misses when the session changes', async () => {
    Auth.getToken.mockReturnValue('token-user-a');
    axios.get.mockResolvedValueOnce({
      data: { stripeEnabled: true, specialistsEnabled: true, couponsEnabled: true },
    });

    await FeatureService.getFeatures();
    expect(FeatureService.getCachedFeatures()).toEqual({
      stripeEnabled: true,
      specialistsEnabled: true,
      couponsEnabled: true,
    });

    // Session switches to user B without an explicit clear call.
    Auth.getToken.mockReturnValue('token-user-b');
    expect(FeatureService.getCachedFeatures()).toBeNull();

    axios.get.mockResolvedValueOnce({
      data: { stripeEnabled: false, specialistsEnabled: false, couponsEnabled: true },
    });
    const userBResponse = await FeatureService.getFeatures();
    expect(axios.get).toHaveBeenCalledTimes(2);
    expect(axios.get).toHaveBeenLastCalledWith(
      expect.stringContaining('v2/features'),
      expect.objectContaining({ headers: { Authorization: 'bearer token-user-b' } })
    );
    expect(userBResponse).toEqual({
      data: { stripeEnabled: false, specialistsEnabled: false, couponsEnabled: true },
    });
  });

  it('does not share an in-flight request across different sessions and discards late responses from the previous session', async () => {
    let resolveSessionA;
    let resolveSessionB;

    Auth.getToken.mockReturnValue('token-session-a');
    axios.get.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSessionA = resolve;
      })
    );
    const pendingA = FeatureService.getFeatures();

    Auth.getToken.mockReturnValue('token-session-b');
    axios.get.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSessionB = resolve;
      })
    );
    const pendingB = FeatureService.getFeatures();

    expect(axios.get).toHaveBeenCalledTimes(2);

    resolveSessionB({
      data: { stripeEnabled: false, specialistsEnabled: true, couponsEnabled: false },
    });
    const resB = await pendingB;
    expect(resB).toEqual({
      data: { stripeEnabled: false, specialistsEnabled: true, couponsEnabled: false },
    });

    // Late resolution from session A must be marked stale and must NOT overwrite session B's cache.
    resolveSessionA({
      data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true },
    });
    const resA = await pendingA;
    expect(resA.stale).toBe(true);
    expect(FeatureService.getCachedFeatures()).toEqual({
      stripeEnabled: false,
      specialistsEnabled: true,
      couponsEnabled: false,
    });
  });

  it('clears cache and marks late in-flight resolution as stale when clearFeaturesCache is called', async () => {
    let resolveRequest;
    axios.get.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const pending = FeatureService.getFeatures();
    FeatureService.clearFeaturesCache();
    resolveRequest({ data: { stripeEnabled: true } });
    const res = await pending;

    expect(res.stale).toBe(true);
    expect(FeatureService.getCachedFeatures()).toBeNull();
  });

  it('does not cache rejected requests and allows subsequent retry to hit the network', async () => {
    axios.get.mockRejectedValueOnce(new Error('network error'));

    await expect(FeatureService.getFeatures()).rejects.toThrow('network error');
    expect(FeatureService.getCachedFeatures()).toBeNull();

    axios.get.mockResolvedValueOnce({
      data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: false },
    });

    const response = await FeatureService.getFeatures();
    expect(response).toEqual({
      data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: false },
    });
    expect(axios.get).toHaveBeenCalledTimes(2);
  });
});
