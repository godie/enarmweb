import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Auth from '../modules/Auth';
import {
  capturePageview,
  identifyUser,
  initAnalytics,
  sanitizeAnalyticsPath,
  useAnalyticsConsent,
} from '../services/analytics';

const AnalyticsLifecycle = () => {
  const location = useLocation();
  const consent = useAnalyticsConsent();

  useEffect(() => {
    const route = sanitizeAnalyticsPath(location.pathname);
    if (consent !== 'accepted' || !route) return undefined;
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
      capturePageview(route);
    });

    return () => {
      cancelled = true;
    };
  }, [consent, location.pathname]);

  return null;
};

export default AnalyticsLifecycle;
