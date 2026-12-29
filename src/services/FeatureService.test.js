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
    expect(response.data.stripeEnabled).toBe(true);
  });

  it('deduplicates concurrent getFeatures calls into a single GET /v2/features request', async () => {
    let resolveRequest;
    axios.get.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const p1 = FeatureService.getFeatures();
    const p2 = FeatureService.getFeatures();

    expect(axios.get).toHaveBeenCalledTimes(1);

    const payload = { data: { stripeEnabled: true, specialistsEnabled: true, couponsEnabled: false } };
    resolveRequest(payload);

    const [res1, res2] = await Promise.all([p1, p2]);
    expect(res1).toBe(payload);
    expect(res2).toBe(payload);
  });

  it('reuses cached response within TTL and exposes it via getCachedFeatures', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    const payload = { data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true } };
    axios.get.mockResolvedValueOnce(payload);

    expect(FeatureService.getCachedFeatures()).toBeNull();

    const first = await FeatureService.getFeatures();
    expect(first).toBe(payload);
    expect(FeatureService.getCachedFeatures()).toBe(payload);

    vi.advanceTimersByTime(FEATURES_CACHE_TTL_MS - 1000);
    const second = await FeatureService.getFeatures();
    expect(second).toBe(payload);
    expect(axios.get).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    expect(FeatureService.getCachedFeatures()).toBeNull();

    const refreshed = { data: { stripeEnabled: false, specialistsEnabled: false, couponsEnabled: false } };
    axios.get.mockResolvedValueOnce(refreshed);
    const third = await FeatureService.getFeatures();
    expect(third).toBe(refreshed);
    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it('clears cache and ignores stale in-flight resolution when clearFeaturesCache is called', async () => {
    let resolveRequest;
    axios.get.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const pending = FeatureService.getFeatures();
    FeatureService.clearFeaturesCache();
    resolveRequest({ data: { stripeEnabled: true } });
    await pending;

    expect(FeatureService.getCachedFeatures()).toBeNull();
  });

  it('does not cache rejected requests and allows subsequent retry to hit the network', async () => {
    axios.get.mockRejectedValueOnce(new Error('network error'));

    await expect(FeatureService.getFeatures()).rejects.toThrow('network error');
    expect(FeatureService.getCachedFeatures()).toBeNull();

    const recovered = { data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: false } };
    axios.get.mockResolvedValueOnce(recovered);

    const response = await FeatureService.getFeatures();
    expect(response).toBe(recovered);
    expect(axios.get).toHaveBeenCalledTimes(2);
  });
});
