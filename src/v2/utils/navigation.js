/**
 * Returns true when `pathname` equals any prefix in `prefixes` or is nested under it.
 * Mirrors the route-prefix matching pattern used in V2AdminApp.
 */
export const matchesPrefix = (pathname, prefixes = []) => {
  if (typeof pathname !== 'string' || !Array.isArray(prefixes)) {
    return false;
  }

  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
};

/**
 * Determines whether the React Router v5 `history` instance has a prior in-app entry
 * that is safe to navigate back to without leaving the application.
 */
export const hasInAppHistory = (history) => {
  if (!history) {
    return false;
  }

  // MemoryRouter / createMemoryHistory exposes the exact current stack index.
  if (typeof history.index === 'number') {
    return history.index > 0;
  }

  // Browser history (history v4):
  // - New tab / direct deep link has history.length <= 1.
  // - External-referrer deep link in an existing tab has history.length > 1,
  //   but history v4's createLocation omits `key` until an in-app navigation occurs.
  if (typeof history.length === 'number') {
    if (history.length <= 1) {
      return false;
    }

    if (history.location) {
      return Boolean(history.location.key);
    }

    return true;
  }

  return false;
};

/**
 * Navigates back when prior in-app history exists; otherwise pushes `fallbackPath`.
 */
export const goBackOrFallback = (history, fallbackPath = '/dashboard') => {
  if (hasInAppHistory(history) && typeof history.goBack === 'function') {
    history.goBack();
    return;
  }

  if (typeof history?.push === 'function') {
    history.push(fallbackPath);
  }
};
