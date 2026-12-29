import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import axios from 'axios';
import useFeatureFlags, { normalizeFeatureFlags } from './useFeatureFlags';
import FeatureService from '../../services/FeatureService';

vi.mock('axios');
vi.mock('../../services/FeatureService');

describe('useFeatureFlags', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FeatureService.getCachedFeatures.mockReturnValue(null);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('normalizes only explicit true flags', () => {
    expect(normalizeFeatureFlags({
      stripeEnabled: true,
      specialistsEnabled: 'true',
      couponsEnabled: 1,
    })).toEqual({
      stripeEnabled: true,
      specialistsEnabled: false,
      couponsEnabled: false,
    });
    expect(normalizeFeatureFlags(null)).toEqual({
      stripeEnabled: false,
      specialistsEnabled: false,
      couponsEnabled: false,
    });
  });

  it('loads stripeEnabled, specialistsEnabled and couponsEnabled from GET /v2/features', async () => {
    FeatureService.getFeatures.mockResolvedValue({
      data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true },
    });

    const { result } = renderHook(() => useFeatureFlags());

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.features).toEqual({
      stripeEnabled: true,
      specialistsEnabled: false,
      couponsEnabled: true,
    });
  });

  it('fails closed when the response is missing or flag fields are absent', async () => {
    FeatureService.getFeatures.mockResolvedValue({ data: {} });

    const { result } = renderHook(() => useFeatureFlags());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.features).toEqual({
      stripeEnabled: false,
      specialistsEnabled: false,
      couponsEnabled: false,
    });
  });

  it('fails closed when GET /v2/features fails', async () => {
    FeatureService.getFeatures.mockRejectedValue({
      response: { status: 503 },
    });

    const { result } = renderHook(() => useFeatureFlags());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.features).toEqual({
      stripeEnabled: false,
      specialistsEnabled: false,
      couponsEnabled: false,
    });
  });

  it('initializes synchronously from valid feature cache with loading=false and skips network request', () => {
    FeatureService.getCachedFeatures.mockReturnValue({
      data: { stripeEnabled: true, specialistsEnabled: true, couponsEnabled: true },
    });

    const { result } = renderHook(() => useFeatureFlags());

    expect(result.current.loading).toBe(false);
    expect(result.current.features).toEqual({
      stripeEnabled: true,
      specialistsEnabled: true,
      couponsEnabled: true,
    });
    expect(FeatureService.getFeatures).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent calls, caches within TTL, does not cache failures, and invalidates on clear', async () => {
    const {
      default: RealFeatureService,
      clearFeaturesCache,
    } = await vi.importActual('../../services/FeatureService');

    clearFeaturesCache();
    FeatureService.getCachedFeatures.mockImplementation(() => RealFeatureService.getCachedFeatures());
    FeatureService.getFeatures.mockImplementation((opts) => RealFeatureService.getFeatures(opts));

    let resolveFirst;
    axios.get.mockReturnValueOnce(new Promise((resolve) => {
      resolveFirst = resolve;
    }));

    // Two concurrent consumers share a single GET /v2/features request
    const firstHook = renderHook(() => useFeatureFlags());
    const secondHook = renderHook(() => useFeatureFlags());
    expect(axios.get).toHaveBeenCalledTimes(1);

    resolveFirst({ data: { stripeEnabled: true, couponsEnabled: true } });
    await waitFor(() => expect(firstHook.result.current.loading).toBe(false));
    await waitFor(() => expect(secondHook.result.current.loading).toBe(false));

    // Subsequent mount within TTL reads cache synchronously with 0 extra network requests
    const cachedHook = renderHook(() => useFeatureFlags());
    expect(cachedHook.result.current.loading).toBe(false);
    expect(cachedHook.result.current.features.stripeEnabled).toBe(true);
    expect(axios.get).toHaveBeenCalledTimes(1);

    // Clearing cache (as on logout) forces a fresh request, and failures are never cached
    clearFeaturesCache();
    axios.get.mockRejectedValueOnce({ response: { status: 500 } });
    const failedHook = renderHook(() => useFeatureFlags());
    await waitFor(() => expect(failedHook.result.current.loading).toBe(false));
    expect(failedHook.result.current.features).toEqual({
      stripeEnabled: false,
      specialistsEnabled: false,
      couponsEnabled: false,
    });
    expect(axios.get).toHaveBeenCalledTimes(2);

    axios.get.mockResolvedValueOnce({ data: { stripeEnabled: true } });
    const recoveredHook = renderHook(() => useFeatureFlags());
    await waitFor(() => expect(recoveredHook.result.current.loading).toBe(false));
    expect(recoveredHook.result.current.features.stripeEnabled).toBe(true);
    expect(axios.get).toHaveBeenCalledTimes(3);

    clearFeaturesCache();
  });
});
