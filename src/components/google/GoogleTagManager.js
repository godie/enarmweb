import { useEffect, useCallback } from 'react';
import { useLocation } from 'react-router';

const RESET_PASSWORD_ROUTE_PATTERN = /^\/(?:v2\/)?reset-password(?:\/|$)/i;

const extractPathname = (urlOrPath) => {
  if (!urlOrPath) return '';
  const raw = String(urlOrPath).trim();
  if (!raw) return '';
  if (raw.startsWith('/')) {
    return raw.split(/[?#]/)[0];
  }
  try {
    return new URL(raw).pathname;
  } catch {
    return raw.split(/[?#]/)[0];
  }
};

const canonicalPathname = (urlOrPath) => {
  const pathname = extractPathname(urlOrPath);
  if (!pathname) return '';
  try {
    const resolved = new URL(pathname, 'http://localhost').pathname;
    try {
      return decodeURI(resolved);
    } catch {
      return resolved;
    }
  } catch {
    return pathname;
  }
};

export const isResetPasswordRoute = (pathname = '') =>
  RESET_PASSWORD_ROUTE_PATTERN.test(canonicalPathname(pathname));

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

const sanitizePageReferrer = (pageReferrer) => {
  const raw =
    pageReferrer === undefined
      ? typeof document !== 'undefined'
        ? document.referrer
        : ''
      : pageReferrer;
  if (!raw) return '';
  try {
    const parsed = new URL(String(raw).trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.origin || parsed.origin === 'null') return '';
    if (isResetPasswordRoute(parsed.pathname)) return '';
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return '';
  }
};

export const browserNavigation = {
  assign: (url) => window.location.assign(url),
  replace: (url) => window.location.replace(url),
  replaceState: (state, title, url) => window.history.replaceState(state, title, url),
  reload: () => window.location.reload()
};

const formatToHref = (to, currentPathname) => {
  if (typeof to === 'string') {
    return to;
  }
  if (to && typeof to === 'object') {
    const pathname = to.pathname ?? currentPathname ?? '/';
    const search = to.search
      ? (to.search.startsWith('?') ? to.search : `?${to.search}`)
      : '';
    const hash = to.hash
      ? (to.hash.startsWith('#') ? to.hash : `#${to.hash}`)
      : '';
    return `${pathname}${search}${hash}`;
  }
  return '';
};

export const guardResetRouteNavigation = (router) => {
  const originalNavigate = router.navigate;

  const resolveDestination = (to) => {
    const currentLocation = router.state?.location;
    const currentPathname = currentLocation?.pathname || '/';
    const rawHref = formatToHref(to, currentPathname);
    if (!rawHref) return null;

    let baseUrl;
    try {
      baseUrl = new URL(currentPathname, window.location.origin);
    } catch {
      baseUrl = window.location.href;
    }

    let target;
    try {
      target = new URL(rawHref, baseUrl);
    } catch {
      return null;
    }
    if (target.origin !== window.location.origin) return null;

    const normalizedPathname = canonicalPathname(target.pathname);
    return {
      href: `${normalizedPathname}${target.search}${target.hash}`,
      targetHref: `${target.origin}${normalizedPathname}${target.search}${target.hash}`,
      pathname: normalizedPathname
    };
  };

  const isolate = (to, opts) => {
    const destination = resolveDestination(to);
    if (!destination) return false;

    const currentLocation = router.state?.location;
    const currentPathname = canonicalPathname(currentLocation?.pathname);
    const currentIsReset = isResetPasswordRoute(currentPathname);
    const targetIsReset = isResetPasswordRoute(destination.pathname);
    if (!currentIsReset && !targetIsReset) return false;

    if (
      currentIsReset &&
      targetIsReset &&
      destination.pathname === currentPathname
    ) {
      browserNavigation.replaceState(currentLocation?.state, '', destination.href);
      browserNavigation.reload();
      return true;
    }

    if (opts?.replace) {
      browserNavigation.replace(destination.targetHref);
    } else {
      browserNavigation.assign(destination.targetHref);
    }
    return true;
  };

  router.navigate = (to, opts) => {
    if (typeof to !== 'number' && isolate(to, opts)) {
      return Promise.resolve();
    }
    return originalNavigate.call(router, to, opts);
  };

  return router;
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

    const encodedGtmId = encodeURIComponent(gtmId);
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      'gtm.start': new Date().getTime(),
      event: 'gtm.js'
    });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodedGtmId}`;

    document.head.appendChild(script);

    const noscript = document.createElement('noscript');
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.googletagmanager.com/ns.html?id=${encodedGtmId}`;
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
        .querySelectorAll(`script[src*="googletagmanager.com/gtm.js?id=${encodedGtmId}"]`)
        .forEach((el) => el.parentNode && el.parentNode.removeChild(el));
      if (noscript.parentNode) {
        noscript.parentNode.removeChild(noscript);
      }
    };
  }, [gtmId, isResetRoute]);

  return null;
};

// Hook para enviar eventos a GTM
export const useGTMEvent = () => {
  const location = useLocation();

  const pushEvent = useCallback((eventData) => {
    const currentPath =
      location?.pathname || (typeof window !== 'undefined' ? window.location.pathname : '');
    const targets = [
      currentPath,
      eventData?.page_path,
      eventData?.page_location
    ];

    if (targets.some((target) => isResetPasswordRoute(target))) {
      return;
    }

    if (typeof window !== 'undefined' && window.dataLayer) {
      const sanitizedEvent =
        eventData?.event === 'page_view'
          ? {
              ...eventData,
              ...(eventData.page_location
                ? { page_location: sanitizePageLocation(eventData.page_location) }
                : {}),
              page_referrer: sanitizePageReferrer(eventData.page_referrer)
            }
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
      page_referrer: sanitizePageReferrer(document.referrer),
      page_title: document.title,
      timestamp: new Date().toISOString()
    });
  }, [location.pathname, pushEvent]);

  return null;
};

export { GoogleTagManager };