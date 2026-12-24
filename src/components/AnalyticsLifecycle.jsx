import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Auth from '../modules/Auth';
import {
  capturePageview,
  identifyUser,
  initAnalytics,
  useAnalyticsConsent,
} from '../services/analytics';

const AnalyticsLifecycle = () => {
  const location = useLocation();
  const consent = useAnalyticsConsent();

  useEffect(() => {
    if (consent !== 'accepted') return undefined;
    let cancelled = false;

    initAnalytics().then((ready) => {
      if (cancelled || !ready) return;
      let user = null;
      try {
        user = Auth.getUserInfo();
      } catch {
        user = null;
      }
      if (user?.id != null) identifyUser(user.id);
      capturePageview(location.pathname);
    });

    return () => {
      cancelled = true;
    };
  }, [consent, location.pathname]);

  return null;
};

export default AnalyticsLifecycle;
