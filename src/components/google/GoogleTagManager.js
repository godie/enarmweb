import { useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import { useLocation } from 'react-router-dom';

const RESET_PASSWORD_ROUTE_PATTERN = /^\/(?:v2\/)?reset-password(?:\/|$)/i;

export const isResetPasswordRoute = (pathname = '') =>
  RESET_PASSWORD_ROUTE_PATTERN.test(String(pathname || ''));

const extractPathname = (urlOrPath) => {
  if (!urlOrPath) return '';
  const raw = String(urlOrPath);
  if (raw.startsWith('/')) {
    return raw.split(/[?#]/)[0];
  }
  try {
    return new URL(raw).pathname;
  } catch {
    return raw.split(/[?#]/)[0];
  }
};

const sanitizePageLocation = (pageLocation) => {
  if (!pageLocation) return pageLocation;
  const raw = String(pageLocation);
  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return raw.split(/[?#]/)[0];
  }
};

// Componente principal de GTM
const GoogleTagManager = ({ gtmId }) => {
  const location = useLocation();
  const isResetRoute = isResetPasswordRoute(location?.pathname);

  useEffect(() => {
    if (!gtmId) {
      console.warn('Google Tag Manager: No GTM ID provided');
      return;
    }

    if (isResetRoute) {
      return;
    }

    const script = document.createElement('script');
    script.innerHTML = `
      (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
      new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
      j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
      'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
      })(window,document,'script','dataLayer','${gtmId}');
    `;

    document.head.appendChild(script);

    const noscript = document.createElement('noscript');
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.googletagmanager.com/ns.html?id=${gtmId}`;
    iframe.height = '0';
    iframe.width = '0';
    iframe.style.display = 'none';
    iframe.style.visibility = 'hidden';
    noscript.appendChild(iframe);

    document.body.insertBefore(noscript, document.body.firstChild);

    return () => {
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
      document.head
        .querySelectorAll(`script[src*="googletagmanager.com/gtm.js?id=${gtmId}"]`)
        .forEach((el) => el.parentNode && el.parentNode.removeChild(el));
      if (noscript.parentNode) {
        noscript.parentNode.removeChild(noscript);
      }
    };
  }, [gtmId, isResetRoute]);

  return null;
};


GoogleTagManager.propTypes = {
  gtmId: PropTypes.string.isRequired
};

// Hook para enviar eventos a GTM
export const useGTMEvent = () => {
  const location = useLocation();

  const pushEvent = useCallback((eventData) => {
    const currentPath =
      location?.pathname || (typeof window !== 'undefined' ? window.location.pathname : '');
    const targetPath = eventData?.page_path || extractPathname(eventData?.page_location);

    if (isResetPasswordRoute(currentPath) || isResetPasswordRoute(targetPath)) {
      return;
    }

    if (typeof window !== 'undefined' && window.dataLayer) {
      const sanitizedEvent =
        eventData?.event === 'page_view' && eventData?.page_location
          ? { ...eventData, page_location: sanitizePageLocation(eventData.page_location) }
          : eventData;
      window.dataLayer.push(sanitizedEvent);
    } else {
      console.warn('Google Tag Manager: dataLayer not found');
    }
  }, [location?.pathname]);

  return { pushEvent };
};

// Componente que reemplaza a AnalyticsTracker
// Trackea automáticamente los cambios de ruta
export const GTMRouteTracker = () => {
  const location = useLocation();
  const { pushEvent } = useGTMEvent();

  useEffect(() => {
    if (isResetPasswordRoute(location.pathname)) {
      return;
    }

    // Enviar page_view cada vez que cambia la ruta sin query string ni fragmento
    pushEvent({
      event: 'page_view',
      page_path: location.pathname,
      page_location: `${window.location.origin}${location.pathname}`,
      page_title: document.title,
      timestamp: new Date().toISOString()
    });
  }, [location.pathname, pushEvent]);

  return null;
};

export { GoogleTagManager };