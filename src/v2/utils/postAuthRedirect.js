import { matchesPrefix } from './navigation';

const BASE_ORIGIN = 'http://localhost';
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f]/;

const BLOCKED_AUTH_AND_LOGOUT_PATHS = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/v2/login',
  '/v2/signup',
  '/v2/forgot-password',
  '/v2/reset-password',
  '/loginfb',
  '/logout',
  '/admin/logout',
  '/dashboard/logout',
];

const ADMIN_PATH_PREFIXES = ['/admin', '/v2/admin'];

const normalizePathname = (pathname) => {
  const lowered = String(pathname || '').toLowerCase().replace(/\/+$/, '');
  return lowered || '/';
};

const extractRawTarget = (from) => {
  if (typeof from === 'string') {
    if (!from || CONTROL_CHAR_REGEX.test(from)) return null;
    if (!from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) {
      return null;
    }
    if (from.includes('\\')) return null;
    return from;
  }

  if (from && typeof from === 'object') {
    const pathname = typeof from.pathname === 'string' ? from.pathname : '';
    const search = typeof from.search === 'string' ? from.search : '';
    const hash = typeof from.hash === 'string' ? from.hash : '';

    if (!pathname || CONTROL_CHAR_REGEX.test(pathname)) return null;
    if (!pathname.startsWith('/') || pathname.startsWith('//') || pathname.startsWith('/\\')) {
      return null;
    }
    if (pathname.includes('\\')) return null;

    if (search && (!search.startsWith('?') || CONTROL_CHAR_REGEX.test(search))) {
      return null;
    }
    if (hash && (!hash.startsWith('#') || CONTROL_CHAR_REGEX.test(hash))) {
      return null;
    }

    return `${pathname}${search}${hash}`;
  }

  return null;
};

/**
 * Validates and normalizes a saved post-auth redirect target (`location.state.from`).
 * Returns a safe same-origin relative path string (`pathname + search + hash`)
 * or `null` if the target is malformed, external, blocked, or unauthorized for `role`.
 */
export const sanitizeRedirectTarget = (from, { role, excludePaths = [] } = {}) => {
  const rawTarget = extractRawTarget(from);
  if (!rawTarget) return null;

  let parsed;
  try {
    parsed = new URL(rawTarget, BASE_ORIGIN);
  } catch {
    return null;
  }

  if (parsed.origin !== BASE_ORIGIN || !parsed.pathname.startsWith('/')) {
    return null;
  }

  const normalizedPath = normalizePathname(parsed.pathname);

  if (matchesPrefix(normalizedPath, BLOCKED_AUTH_AND_LOGOUT_PATHS)) {
    return null;
  }

  if (Array.isArray(excludePaths) && excludePaths.length > 0) {
    const normalizedExcludes = excludePaths.map(normalizePathname);
    if (matchesPrefix(normalizedPath, normalizedExcludes)) {
      return null;
    }
  }

  if (role !== 'admin' && matchesPrefix(normalizedPath, ADMIN_PATH_PREFIXES)) {
    return null;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
};

/**
 * Resolves the post-authentication destination for email login, Google login,
 * email signup, and Google signup.
 */
export const resolvePostAuthDestination = ({ from, role, isNewUser = false } = {}) => {
  const defaultDestination = role === 'admin' ? '/admin' : '/dashboard';

  if (isNewUser && role !== 'admin') {
    const safeFrom = sanitizeRedirectTarget(from, {
      role,
      excludePaths: ['/onboarding'],
    });
    if (safeFrom) {
      return {
        pathname: '/onboarding',
        state: { from: safeFrom },
      };
    }
    return '/onboarding';
  }

  return sanitizeRedirectTarget(from, { role }) || defaultDestination;
};
