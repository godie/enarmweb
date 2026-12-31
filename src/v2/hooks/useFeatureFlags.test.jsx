import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import axios from 'axios';
import useFeatureFlags, { normalizeFeatureFlags } from './useFeatureFlags';
import FeatureService, { FEATURES_CACHE_TTL_MS } from '../../services/FeatureService';
import Auth from '../../modules/Auth';

vi.mock('axios');

describe('useFeatureFlags', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    FeatureService.clearFeaturesCache();
    vi.spyOn(FeatureService, 'getFeatures');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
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

describe('useFeatureFlags cache, session invalidation, and revalidation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    Auth.authenticateUser('test-token');
    FeatureService.clearFeaturesCache();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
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

  it('revalidates mounted components when the TTL expires', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    axios.get
      .mockResolvedValueOnce({
        data: { stripeEnabled: false, specialistsEnabled: false, couponsEnabled: false },
      })
      .mockResolvedValueOnce({
        data: { stripeEnabled: true, specialistsEnabled: true, couponsEnabled: false },
      });

    const { result } = renderHook(() => useFeatureFlags());

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.features.stripeEnabled).toBe(false);
    expect(axios.get).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(FEATURES_CACHE_TTL_MS);
    });

    expect(axios.get).toHaveBeenCalledTimes(2);
    expect(result.current.features).toEqual({
      stripeEnabled: true,
      specialistsEnabled: true,
      couponsEnabled: false,
    });
  });

  it('revalidates mounted components on window focus after a transient failure and avoids extra requests when cache is warm', async () => {
    axios.get
      .mockRejectedValueOnce({ response: { status: 503 } })
      .mockResolvedValueOnce({
        data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true },
      });

    const { result } = renderHook(() => useFeatureFlags());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.features.stripeEnabled).toBe(false);
    expect(axios.get).toHaveBeenCalledTimes(1);

    // Regaining focus after a transient error retries and recovers flags.
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    await waitFor(() => expect(result.current.features.stripeEnabled).toBe(true));
    expect(result.current.features.couponsEnabled).toBe(true);
    expect(axios.get).toHaveBeenCalledTimes(2);

    // Regaining focus while cache is warm does NOT trigger another request.
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it('revalidates mounted components on route navigation after a transient failure and avoids extra requests while warm', async () => {
    const history = createMemoryHistory({ initialEntries: ['/dashboard'] });
    const wrapper = ({ children }) => <Router history={history}>{children}</Router>;

    axios.get
      .mockRejectedValueOnce({ response: { status: 503 } })
      .mockResolvedValueOnce({
        data: { stripeEnabled: true, specialistsEnabled: true, couponsEnabled: false },
      });

    const { result } = renderHook(() => useFeatureFlags(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.features.stripeEnabled).toBe(false);
    expect(axios.get).toHaveBeenCalledTimes(1);

    act(() => {
      history.push('/simulacro/setup');
    });

    await waitFor(() => expect(result.current.features.stripeEnabled).toBe(true));
    expect(result.current.features.specialistsEnabled).toBe(true);
    expect(axios.get).toHaveBeenCalledTimes(2);

    // Navigating again while cache is warm does not re-fetch.
    act(() => {
      history.push('/practica');
    });
    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it('discards late in-flight responses and resets flags when Auth.deauthenticateUser is called', async () => {
    let resolveStale;
    axios.get.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveStale = resolve;
      })
    );

    const { result } = renderHook(() => useFeatureFlags());
    expect(result.current.loading).toBe(true);

    act(() => {
      Auth.deauthenticateUser();
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.features).toEqual({
      stripeEnabled: false,
      specialistsEnabled: false,
      couponsEnabled: false,
    });

    await act(async () => {
      resolveStale({
        data: { stripeEnabled: true, specialistsEnabled: true, couponsEnabled: true },
      });
      await Promise.resolve();
    });

    expect(result.current.features).toEqual({
      stripeEnabled: false,
      specialistsEnabled: false,
      couponsEnabled: false,
    });
    expect(FeatureService.getCachedFeatures()).toBeNull();
  });

  it('revalidates on token rotation (Auth.authenticateUser) and discards late responses from the previous session', async () => {
    let resolveSessionA;
    let resolveSessionB;

    axios.get
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSessionA = resolve;
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSessionB = resolve;
        })
      );

    const { result } = renderHook(() => useFeatureFlags());
    expect(axios.get).toHaveBeenCalledTimes(1);

    act(() => {
      Auth.authenticateUser('rotated-token');
    });
    expect(axios.get).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveSessionB({
        data: { stripeEnabled: false, specialistsEnabled: true, couponsEnabled: false },
      });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.features).toEqual({
      stripeEnabled: false,
      specialistsEnabled: true,
      couponsEnabled: false,
    });

    // Late response from the old session must be discarded.
    await act(async () => {
      resolveSessionA({
        data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true },
      });
      await Promise.resolve();
    });
    expect(result.current.features).toEqual({
      stripeEnabled: false,
      specialistsEnabled: true,
      couponsEnabled: false,
    });
  });

  it('invalidates and revalidates when another tab updates the session token via storage event', async () => {
    axios.get
      .mockResolvedValueOnce({
        data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: false },
      })
      .mockResolvedValueOnce({
        data: { stripeEnabled: false, specialistsEnabled: true, couponsEnabled: true },
      });

    const { result } = renderHook(() => useFeatureFlags());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.features.stripeEnabled).toBe(true);

    // Simulate another tab switching accounts by updating localStorage and firing storage event.
    act(() => {
      localStorage.setItem('token', 'other-tab-token');
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'token',
          oldValue: 'test-token',
          newValue: 'other-tab-token',
        })
      );
    });

    await waitFor(() => expect(result.current.features.specialistsEnabled).toBe(true));
    expect(result.current.features).toEqual({
      stripeEnabled: false,
      specialistsEnabled: true,
      couponsEnabled: true,
    });
    expect(axios.get).toHaveBeenCalledTimes(2);
  });
});
