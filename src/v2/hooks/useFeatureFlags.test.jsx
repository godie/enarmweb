import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import useFeatureFlags, { normalizeFeatureFlags } from './useFeatureFlags';
import FeatureService from '../../services/FeatureService';

vi.mock('../../services/FeatureService');

describe('useFeatureFlags', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
