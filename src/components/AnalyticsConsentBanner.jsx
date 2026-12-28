import { useLocation } from 'react-router-dom';
import {
  isAnalyticsConfigured,
  setAnalyticsConsent,
  useAnalyticsConsent,
} from '../services/analytics';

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

  if (!isAnalyticsConfigured()) return null;
  if (consent !== 'unset') return null;

  const pathname = normalizePathname(location?.pathname);
  if (isActiveTimedMockExam(pathname, location?.search)) return null;

  const layoutVariant = getLayoutVariant(pathname);
  const bannerClassName =
    layoutVariant === 'public'
      ? 'v2-consent-banner'
      : `v2-consent-banner v2-consent-banner--${layoutVariant}`;

  return (
    <section className={bannerClassName} role='region' aria-label='Preferencias de analítica'>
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
          type='button'
          className='v2-btn-tonal'
          onClick={() => setAnalyticsConsent('rejected')}
        >
          Rechazar
        </button>
        <button
          type='button'
          className='v2-btn-filled'
          onClick={() => setAnalyticsConsent('accepted')}
        >
          Aceptar
        </button>
      </div>
    </section>
  );
};

export default AnalyticsConsentBanner;
