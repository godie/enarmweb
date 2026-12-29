import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import FeatureService, {
  clearFeaturesCache,
  FEATURES_CACHE_TTL_MS,
  getCachedFeaturesResponse,
} from './FeatureService';
import Auth from '../modules/Auth';

vi.mock('axios');
vi.mock('../modules/Auth');

describe('FeatureService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearFeaturesCache();
    Auth.getToken.mockReturnValue('test-token');
  });

  afterEach(() => {
    vi.useRealTimers();
    clearFeaturesCache();
  });

  it('reads v2/features with the authenticated headers', async () => {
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

  it('deduplicates concurrent in-flight calls to a single GET /v2/features request', async () => {
    let resolveRequest;
    axios.get.mockReturnValueOnce(new Promise((resolve) => {
      resolveRequest = resolve;
    }));

    const first = FeatureService.getFeatures();
    const second = FeatureService.getFeatures();

    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);

    const payload = { data: { stripeEnabled: true, couponsEnabled: true } };
    resolveRequest(payload);

    await expect(first).resolves.toEqual(payload);
    await expect(second).resolves.toEqual(payload);
  });

  it('serves cached features within TTL and refetches after TTL expires or with forceRefresh', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    const firstResponse = { data: { stripeEnabled: true } };
    const secondResponse = { data: { stripeEnabled: false } };
    axios.get
      .mockResolvedValueOnce(firstResponse)
      .mockResolvedValueOnce(secondResponse)
      .mockResolvedValueOnce(firstResponse);

    await expect(FeatureService.getFeatures()).resolves.toEqual(firstResponse);
    expect(getCachedFeaturesResponse()).toEqual(firstResponse);

    // Within TTL: no extra network request
    await expect(FeatureService.getFeatures()).resolves.toEqual(firstResponse);
    expect(axios.get).toHaveBeenCalledTimes(1);

    // forceRefresh bypasses cache
    await expect(FeatureService.getFeatures({ forceRefresh: true })).resolves.toEqual(secondResponse);
    expect(axios.get).toHaveBeenCalledTimes(2);

    // Past TTL: cache invalidates automatically
    vi.advanceTimersByTime(FEATURES_CACHE_TTL_MS + 1);
    expect(getCachedFeaturesResponse()).toBeNull();
    await expect(FeatureService.getFeatures()).resolves.toEqual(firstResponse);
    expect(axios.get).toHaveBeenCalledTimes(3);
  });

  it('does not cache rejected requests so subsequent calls retry', async () => {
    axios.get
      .mockRejectedValueOnce(new Error('network_error'))
      .mockResolvedValueOnce({ data: { stripeEnabled: true } });

    await expect(FeatureService.getFeatures()).rejects.toThrow('network_error');
    expect(getCachedFeaturesResponse()).toBeNull();

    const recovered = await FeatureService.getFeatures();
    expect(recovered.data.stripeEnabled).toBe(true);
    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it('clears cached and in-flight state via clearFeaturesCache', async () => {
    let resolveInFlight;
    axios.get
      .mockReturnValueOnce(new Promise((resolve) => {
        resolveInFlight = resolve;
      }))
      .mockResolvedValueOnce({ data: { stripeEnabled: false } });

    const staleRequest = FeatureService.getFeatures();
    clearFeaturesCache();
    resolveInFlight({ data: { stripeEnabled: true } });
    await staleRequest;

    // Stale in-flight response must not repopulate cache after clearFeaturesCache
    expect(getCachedFeaturesResponse()).toBeNull();

    const fresh = await FeatureService.getFeatures();
    expect(fresh.data.stripeEnabled).toBe(false);
    expect(axios.get).toHaveBeenCalledTimes(2);
  });
});
