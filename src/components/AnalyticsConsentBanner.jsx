import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  isAnalyticsConfigured,
  setAnalyticsConsent,
  useAnalyticsConsent,
} from '../services/analytics';
import { subscribeAnalyticsConsentFocus } from '../utils/analyticsConsentFocus';

const PUBLIC_PATHS = new Set([
  '/',
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/logout',
  '/admin/logout',
  '/dashboard/logout',
]);

const normalizePathname = (pathname) => {
  if (typeof pathname !== 'string' || !pathname) return '/';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
};

const isActiveTimedMockExam = (pathname, search) => {
  if (/^\/simulacro\/sesion(?:\/|$)/.test(pathname)) {
    return true;
  }
  if (/^\/caso\/[^/]+$/.test(pathname)) {
    const modo = new URLSearchParams(search || '').get('modo');
    return typeof modo === 'string' && modo.trim().toLowerCase() === 'simulacro';
  }
  return false;
};

const getLayoutVariant = (pathname) => {
  if (PUBLIC_PATHS.has(pathname)) return 'public';
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin';
  return 'player';
};

const AnalyticsConsentBanner = () => {
  const consent = useAnalyticsConsent();
  const location = useLocation();
  const bannerRef = useRef(null);
  const firstActionRef = useRef(null);
  const returnFocusElRef = useRef(null);
  const shouldFocusOnOpenRef = useRef(false);
  const [focusRequestVersion, setFocusRequestVersion] = useState(0);

  const configured = isAnalyticsConfigured();
  const pathname = normalizePathname(location?.pathname);
  const isVisible =
    configured &&
    consent === 'unset' &&
    !isActiveTimedMockExam(pathname, location?.search);

  useEffect(() => {
    return subscribeAnalyticsConsentFocus((trigger) => {
      returnFocusElRef.current = trigger;
      shouldFocusOnOpenRef.current = true;
      setFocusRequestVersion((version) => version + 1);
    });
  }, []);

  useEffect(() => {
    shouldFocusOnOpenRef.current = false;
    returnFocusElRef.current = null;
  }, [pathname]);

  useEffect(() => {
    if (!isVisible || !shouldFocusOnOpenRef.current) return;
    shouldFocusOnOpenRef.current = false;
    const target = firstActionRef.current || bannerRef.current;
    if (target && typeof target.focus === 'function') {
      target.focus();
    }
  }, [isVisible, focusRequestVersion]);

  if (!isVisible) return null;

  const layoutVariant = getLayoutVariant(pathname);
  const bannerClassName =
    layoutVariant === 'public'
      ? 'v2-consent-banner'
      : `v2-consent-banner v2-consent-banner--${layoutVariant}`;

  const handleDecision = (nextConsent) => {
    const returnTarget = returnFocusElRef.current;
    returnFocusElRef.current = null;
    shouldFocusOnOpenRef.current = false;
    setAnalyticsConsent(nextConsent);
    if (returnTarget && returnTarget.isConnected && typeof returnTarget.focus === 'function') {
      returnTarget.focus();
    }
  };

  return (
    <section
      ref={bannerRef}
      tabIndex={-1}
      className={bannerClassName}
      role='region'
      aria-label='Preferencias de analítica'
    >
      <div className='v2-consent-banner-body'>
        <p className='v2-consent-banner-title'>Analítica de producto con PostHog</p>
        <p className='v2-consent-banner-text'>
          Usamos PostHog para medir páginas vistas y eventos de uso. Si inicias sesión,
          asociamos esos eventos a tu cuenta con un ID numérico seudónimo, no con tu nombre
          ni correo. No enviamos respuestas de exámenes ni datos clínicos. Esta elección
          solo controla PostHog; Google Analytics/GTM no cambia. Puedes revisarla o
          retirarla después.
        </p>
      </div>
      <div className='v2-consent-banner-actions'>
        <button
          ref={firstActionRef}
          type='button'
          className='v2-btn-tonal'
          onClick={() => handleDecision('rejected')}
        >
          Rechazar
        </button>
        <button
          type='button'
          className='v2-btn-filled'
          onClick={() => handleDecision('accepted')}
        >
          Aceptar
        </button>
      </div>
    </section>
  );
};

export default AnalyticsConsentBanner;
