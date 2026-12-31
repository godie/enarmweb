import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { __RouterContext as RouterContext } from 'react-router';
import Auth from '../../modules/Auth';
import FeatureService, {
  DEFAULT_FEATURE_FLAGS,
  normalizeFeatureFlags,
} from '../../services/FeatureService';

export { DEFAULT_FEATURE_FLAGS, normalizeFeatureFlags };

const areFlagsEqual = (a, b) => (
  a.stripeEnabled === b.stripeEnabled &&
  a.specialistsEnabled === b.specialistsEnabled &&
  a.couponsEnabled === b.couponsEnabled
);

const getInitialState = () => {
  const cached = FeatureService.getCachedFeatures?.();
  if (cached) {
    return {
      features: normalizeFeatureFlags(cached),
      loading: false,
    };
  }
  return { features: DEFAULT_FEATURE_FLAGS, loading: true };
};

const useFeatureFlags = () => {
  const routerContext = useContext(RouterContext);
  const location = routerContext?.location;
  const navigationKey = location
    ? `${location.pathname || ''}${location.search || ''}${location.hash || ''}:${location.key || ''}`
    : null;

  const [state, setState] = useState(getInitialState);
  const activeRef = useRef(true);
  const requestIdRef = useRef(0);
  const expiryTimerRef = useRef(null);
  const fetchFeaturesRef = useRef(null);
  const lastNavigationKeyRef = useRef(navigationKey);

  const clearExpiryTimer = useCallback(() => {
    if (expiryTimerRef.current !== null) {
      clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
  }, []);

  const scheduleExpiryRevalidation = useCallback(() => {
    const schedule = () => {
      clearExpiryTimer();
      const expiresAt = FeatureService.getCachedFeaturesExpiresAt?.() ?? 0;
      if (!expiresAt) return;
      const delay = Math.max(0, expiresAt - Date.now());
      expiryTimerRef.current = setTimeout(() => {
        expiryTimerRef.current = null;
        if (!activeRef.current) return;
        if (!FeatureService.getCachedFeatures?.()) {
          fetchFeaturesRef.current?.();
        } else {
          schedule();
        }
      }, delay);
    };
    schedule();
  }, [clearExpiryTimer]);

  const fetchFeatures = useCallback(() => {
    const requestId = ++requestIdRef.current;
    const requestToken = Auth.getToken?.() ?? null;
    const requestVersion = FeatureService.getFeaturesCacheVersion?.() ?? 0;

    FeatureService.getFeatures()
      .then((response) => {
        if (!activeRef.current || requestId !== requestIdRef.current) return;
        if (response?.stale) return;
        if ((Auth.getToken?.() ?? null) !== requestToken) return;
        if ((FeatureService.getFeaturesCacheVersion?.() ?? 0) !== requestVersion) return;

        const normalized = normalizeFeatureFlags(response?.data);
        setState((prev) => (
          !prev.loading && areFlagsEqual(prev.features, normalized)
            ? prev
            : { features: normalized, loading: false }
        ));
        scheduleExpiryRevalidation();
      })
      .catch((err) => {
        if (!activeRef.current || requestId !== requestIdRef.current) return;
        if ((Auth.getToken?.() ?? null) !== requestToken) return;
        console.error('Error loading feature flags:', { status: err?.response?.status ?? 'network_error' });
        setState((prev) => (
          !prev.loading && areFlagsEqual(prev.features, DEFAULT_FEATURE_FLAGS)
            ? prev
            : { features: DEFAULT_FEATURE_FLAGS, loading: false }
        ));
      });
  }, [scheduleExpiryRevalidation]);

  useEffect(() => {
    fetchFeaturesRef.current = fetchFeatures;
  }, [fetchFeatures]);

  useEffect(() => {
    activeRef.current = true;

    if (FeatureService.getCachedFeatures?.()) {
      scheduleExpiryRevalidation();
    } else {
      fetchFeatures();
    }

    const handleRevalidateIfStale = () => {
      if (!activeRef.current) return;
      const cached = FeatureService.getCachedFeatures?.();
      if (cached) {
        const normalized = normalizeFeatureFlags(cached);
        setState((prev) => (
          !prev.loading && areFlagsEqual(prev.features, normalized)
            ? prev
            : { features: normalized, loading: false }
        ));
        scheduleExpiryRevalidation();
        return;
      }
      fetchFeatures();
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        handleRevalidateIfStale();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleRevalidateIfStale);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    const unsubscribeSession = Auth.onSessionChange?.((detail) => {
      if (!activeRef.current) return;
      requestIdRef.current += 1;
      clearExpiryTimer();

      const hasToken = Boolean(Auth.getToken?.());
      if (detail?.type === 'deauthenticate' || !hasToken) {
        setState((prev) => (
          !prev.loading && areFlagsEqual(prev.features, DEFAULT_FEATURE_FLAGS)
            ? prev
            : { features: DEFAULT_FEATURE_FLAGS, loading: false }
        ));
        return;
      }

      setState((prev) => (
        prev.loading && areFlagsEqual(prev.features, DEFAULT_FEATURE_FLAGS)
          ? prev
          : { features: DEFAULT_FEATURE_FLAGS, loading: true }
      ));
      fetchFeatures();
    });

    return () => {
      activeRef.current = false;
      clearExpiryTimer();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleRevalidateIfStale);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      unsubscribeSession?.();
    };
  }, [clearExpiryTimer, fetchFeatures, scheduleExpiryRevalidation]);

  useEffect(() => {
    if (lastNavigationKeyRef.current === navigationKey) return;
    lastNavigationKeyRef.current = navigationKey;
    if (!FeatureService.getCachedFeatures?.()) {
      fetchFeatures();
    }
  }, [navigationKey, fetchFeatures]);

  return state;
};

export default useFeatureFlags;
