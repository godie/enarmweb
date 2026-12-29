import { useEffect, useState } from 'react';
import FeatureService from '../../services/FeatureService';

export const DEFAULT_FEATURE_FLAGS = {
  stripeEnabled: false,
  specialistsEnabled: false,
  couponsEnabled: false,
};

export const normalizeFeatureFlags = (data) => ({
  stripeEnabled: data?.stripeEnabled === true,
  specialistsEnabled: data?.specialistsEnabled === true,
  couponsEnabled: data?.couponsEnabled === true,
});

const useFeatureFlags = () => {
  const [state, setState] = useState(() => {
    const cached = typeof FeatureService.getCachedFeatures === 'function'
      ? FeatureService.getCachedFeatures()
      : null;
    if (cached) {
      return { features: normalizeFeatureFlags(cached?.data), loading: false };
    }
    return { features: DEFAULT_FEATURE_FLAGS, loading: true };
  });

  useEffect(() => {
    if (!state.loading) return undefined;
    let active = true;

    FeatureService.getFeatures()
      .then((response) => {
        if (!active) return;
        setState({ features: normalizeFeatureFlags(response?.data), loading: false });
      })
      .catch((err) => {
        console.error('Error loading feature flags:', { status: err?.response?.status ?? 'network_error' });
        if (active) setState({ features: DEFAULT_FEATURE_FLAGS, loading: false });
      });

    return () => {
      active = false;
    };
  }, [state.loading]);

  return state;
};

export default useFeatureFlags;
