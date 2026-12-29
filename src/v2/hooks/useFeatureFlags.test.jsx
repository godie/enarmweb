import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import axios from 'axios';
import useFeatureFlags, { normalizeFeatureFlags } from './useFeatureFlags';
import FeatureService from '../../services/FeatureService';
import Auth from '../../modules/Auth';

vi.mock('axios');
vi.mock('../../modules/Auth');

describe('useFeatureFlags', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FeatureService.clearFeaturesCache();
    vi.spyOn(FeatureService, 'getFeatures');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    FeatureService.clearFeaturesCache();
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
});

describe('useFeatureFlags cache and deduplication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FeatureService.clearFeaturesCache();
    Auth.getToken.mockReturnValue('test-token');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    FeatureService.clearFeaturesCache();
  });

  it('shares a single GET /v2/features request across concurrent hook mounts', async () => {
    let resolveRequest;
    axios.get.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const first = renderHook(() => useFeatureFlags());
    const second = renderHook(() => useFeatureFlags());

    expect(first.result.current.loading).toBe(true);
    expect(second.result.current.loading).toBe(true);
    expect(axios.get).toHaveBeenCalledTimes(1);

    resolveRequest({
      data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true },
    });

    await waitFor(() => {
      expect(first.result.current.loading).toBe(false);
      expect(second.result.current.loading).toBe(false);
    });

    expect(first.result.current.features).toEqual({
      stripeEnabled: true,
      specialistsEnabled: false,
      couponsEnabled: true,
    });
    expect(second.result.current.features).toEqual({
      stripeEnabled: true,
      specialistsEnabled: false,
      couponsEnabled: true,
    });
  });

  it('returns cached features synchronously with loading false when cache is warm', async () => {
    axios.get.mockResolvedValueOnce({
      data: { stripeEnabled: true, specialistsEnabled: true, couponsEnabled: false },
    });

    const first = renderHook(() => useFeatureFlags());
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(axios.get).toHaveBeenCalledTimes(1);

    const second = renderHook(() => useFeatureFlags());
    expect(second.result.current.loading).toBe(false);
    expect(second.result.current.features).toEqual({
      stripeEnabled: true,
      specialistsEnabled: true,
      couponsEnabled: false,
    });
    expect(axios.get).toHaveBeenCalledTimes(1);
  });

  it('does not cache rejected requests so a subsequent mount retries GET /v2/features', async () => {
    axios.get.mockRejectedValueOnce({ response: { status: 503 } });

    const first = renderHook(() => useFeatureFlags());
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.features).toEqual({
      stripeEnabled: false,
      specialistsEnabled: false,
      couponsEnabled: false,
    });
    expect(FeatureService.getCachedFeatures()).toBeNull();

    axios.get.mockResolvedValueOnce({
      data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true },
    });

    const second = renderHook(() => useFeatureFlags());
    expect(second.result.current.loading).toBe(true);
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(second.result.current.features).toEqual({
      stripeEnabled: true,
      specialistsEnabled: false,
      couponsEnabled: true,
    });
    expect(axios.get).toHaveBeenCalledTimes(2);
  });
});
