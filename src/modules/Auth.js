import { clearPendingReviews } from '../utils/flashcardReviewQueue';
import { resetAnalytics } from '../services/analytics';

const AUTH_STORAGE_KEYS = new Set(['token', 'userInfo']);
const AUTH_STORAGE_HANDLER_KEY = '__enarmAuthStorageHandler';
const sessionListeners = new Set();

const notifySessionChange = (detail = {}) => {
  sessionListeners.forEach((listener) => {
    try {
      listener(detail);
    } catch {
      // Ignore listener errors so session state transitions still complete.
    }
  });
};

const handleStorageEvent = (event) => {
  if (!event) return;
  // event.key === null signals localStorage.clear() from another tab.
  if (event.key === null || AUTH_STORAGE_KEYS.has(event.key)) {
    notifySessionChange({
      type: 'storage',
      key: event.key,
      oldValue: event.oldValue,
      newValue: event.newValue,
    });
  }
};

const installStorageListener = () => {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  if (window[AUTH_STORAGE_HANDLER_KEY] === handleStorageEvent) return;
  if (window[AUTH_STORAGE_HANDLER_KEY]) {
    window.removeEventListener('storage', window[AUTH_STORAGE_HANDLER_KEY]);
  }
  window[AUTH_STORAGE_HANDLER_KEY] = handleStorageEvent;
  window.addEventListener('storage', handleStorageEvent);
};

installStorageListener();

class Auth {

  static TOKEN_KEY = 'token';
  static USER_INFO_KEY = 'userInfo';

  /**
   * Subscribe to session changes (login/token rotation, logout/401, and cross-tab storage updates).
   *
   * @param {(detail: { type: string, key?: string | null, token?: string }) => void} listener
   * @returns {() => void} Unsubscribe function
   */
  static onSessionChange(listener) {
    if (typeof listener !== 'function') return () => {};
    sessionListeners.add(listener);
    return () => {
      sessionListeners.delete(listener);
    };
  }

  /**
   * Authenticate a user. Save a token string in Local Storage
   *
   * @param {string} token
   */
  static authenticateUser(token) {
    localStorage.setItem(Auth.TOKEN_KEY, token);
    notifySessionChange({ type: 'authenticate', token });
  }

  /**
   * Check if a user is authenticated
   */
  static isUserAuthenticated() {
    return localStorage.getItem(Auth.TOKEN_KEY) !== null;
  }

  /**
   * Check if the authenticated user is an admin
   */
  static isAdmin() {
    const info = this.getUserInfo();
    return !!(info && info.role === 'admin');
  }

  /**
   * Deauthenticate a user.
   */
  static deauthenticateUser() {
    localStorage.removeItem(Auth.TOKEN_KEY);
    localStorage.removeItem(Auth.USER_INFO_KEY);
    clearPendingReviews();
    resetAnalytics();
    notifySessionChange({ type: 'deauthenticate' });
  }

  /**
   * Get a token value.
   */
  static getToken() {
    return localStorage.getItem(Auth.TOKEN_KEY);
  }

  /**
   * Save user info (including role)
   */
  static saveUserInfo(info) {
    localStorage.setItem(Auth.USER_INFO_KEY, JSON.stringify(info));
  }

  static getUserInfo() {
    const info = localStorage.getItem(Auth.USER_INFO_KEY);
    return info ? JSON.parse(info) : null;
  }
}

export default Auth;
