import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import useGoogleAuth from './useGoogleAuth';
import UserService from '../../services/UserService';
import * as analyticsEvents from '../../services/analyticsEvents';
import Auth from '../../modules/Auth';

vi.mock('../../services/UserService', () => ({
  default: {
    googleLogin: vi.fn(),
  },
}));

vi.mock('../../modules/Auth', () => ({
  default: {
    authenticateUser: vi.fn(),
    saveUserInfo: vi.fn(),
  },
}));

vi.mock('../../services/analyticsEvents', () => ({
  trackGoogleAuthCompleted: vi.fn(),
  trackLoginCompleted: vi.fn(),
  trackSignupCompleted: vi.fn(),
}));

const encodeBase64Url = (obj) => {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const createRouterWrapper = (history) => {
  const Wrapper = ({ children }) => <Router history={history}>{children}</Router>;
  return Wrapper;
};

describe('useGoogleAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.querySelectorAll('script[src*="gsi/client"]').forEach((el) => el.remove());
    global.window.google = {
      accounts: {
        id: {
          initialize: vi.fn(),
          prompt: vi.fn(),
        },
      },
    };
  });

  afterEach(() => {
    delete global.window.google;
    document.querySelectorAll('script[src*="gsi/client"]').forEach((el) => el.remove());
  });

  it('injects the GSI script when absent and initializes Google on script load', () => {
    const history = createMemoryHistory();
    renderHook(
      () => useGoogleAuth({
        context: 'signin',
        getDestination: () => '/dashboard',
        fallbackErrorMessage: 'No se pudo iniciar sesión con Google.',
        errorLogLabel: 'Google Login error',
        setLoading: vi.fn(),
        setFormError: vi.fn(),
      }),
      { wrapper: createRouterWrapper(history) }
    );

    const script = document.querySelector('script[src*="gsi/client"]');
    expect(script).not.toBeNull();
    expect(script.src).toBe('https://accounts.google.com/gsi/client');
    expect(script.async).toBe(true);
    expect(script.defer).toBe(true);
    expect(window.google.accounts.id.initialize).not.toHaveBeenCalled();

    script.onload();

    expect(window.google.accounts.id.initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        context: 'signin',
        callback: expect.any(Function),
      })
    );
  });

  it('binds existingScript.onload before calling initGoogle when gsi/client already exists', () => {
    delete global.window.google;
    const existingScript = document.createElement('script');
    existingScript.src = 'https://accounts.google.com/gsi/client';
    document.head.appendChild(existingScript);

    const history = createMemoryHistory();
    renderHook(
      () => useGoogleAuth({
        context: 'signup',
        getDestination: () => '/onboarding',
        fallbackErrorMessage: 'No se pudo registrar con Google.',
        errorLogLabel: 'Google Signup error',
        setLoading: vi.fn(),
        setFormError: vi.fn(),
      }),
      { wrapper: createRouterWrapper(history) }
    );

    expect(document.querySelectorAll('script[src*="gsi/client"]')).toHaveLength(1);
    expect(typeof existingScript.onload).toBe('function');

    // Simulate script finishing load later
    global.window.google = {
      accounts: {
        id: {
          initialize: vi.fn(),
          prompt: vi.fn(),
        },
      },
    };
    existingScript.onload();

    expect(window.google.accounts.id.initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        context: 'signup',
        callback: expect.any(Function),
      })
    );
  });

  it('sets an error when window.google is unavailable on prompt', () => {
    delete global.window.google;
    const history = createMemoryHistory();
    const setFormError = vi.fn();
    const onClearErrors = vi.fn();

    const { result } = renderHook(
      () => useGoogleAuth({
        context: 'signin',
        getDestination: () => '/dashboard',
        fallbackErrorMessage: 'No se pudo iniciar sesión con Google.',
        errorLogLabel: 'Google Login error',
        setLoading: vi.fn(),
        setFormError,
        onClearErrors,
      }),
      { wrapper: createRouterWrapper(history) }
    );

    act(() => {
      result.current.handleGoogleAuth();
    });

    expect(onClearErrors).toHaveBeenCalledTimes(1);
    expect(setFormError).toHaveBeenNthCalledWith(1, null);
    expect(setFormError).toHaveBeenNthCalledWith(
      2,
      'Google Sign-In no está disponible. Por favor, intenta más tarde.'
    );
  });

  it.each([
    ['isNotDisplayed', { isNotDisplayed: () => true, isSkippedMoment: () => false }],
    ['isSkippedMoment', { isNotDisplayed: () => false, isSkippedMoment: () => true }],
  ])('sets popup-blocked error when One Tap prompt reports %s', (_label, notification) => {
    const history = createMemoryHistory();
    const setFormError = vi.fn();
    const onClearErrors = vi.fn();
    window.google.accounts.id.prompt.mockImplementation((cb) => cb(notification));

    const { result } = renderHook(
      () => useGoogleAuth({
        context: 'signup',
        getDestination: () => '/onboarding',
        fallbackErrorMessage: 'No se pudo registrar con Google.',
        errorLogLabel: 'Google Signup error',
        setLoading: vi.fn(),
        setFormError,
        onClearErrors,
      }),
      { wrapper: createRouterWrapper(history) }
    );

    act(() => {
      result.current.handleGoogleAuth();
    });

    expect(onClearErrors).toHaveBeenCalledTimes(1);
    expect(window.google.accounts.id.prompt).toHaveBeenCalledTimes(1);
    expect(setFormError).toHaveBeenLastCalledWith(
      'Por favor permite las ventanas emergentes para continuar con Google.'
    );
  });

  it('decodes base64url JWT, persists preferences in Auth.saveUserInfo, and navigates to destination', async () => {
    const history = createMemoryHistory({ initialEntries: ['/login'] });
    const setLoading = vi.fn();
    const setFormError = vi.fn();
    const onClearErrors = vi.fn();

    const payload = encodeBase64Url({
      sub: 'google-sub-123',
      email: 'dra.garcia@medical.com',
      name: 'Dra. María García',
    });
    const credential = `header.${payload}.sig`;
    const preferences = { specialties: [1, 4], priority_category_id: 1, theme: 'dark' };

    UserService.googleLogin.mockResolvedValueOnce({
      data: {
        token: 'jwt-token-xyz',
        id: 77,
        role: 'admin',
        preferences,
      },
    });

    renderHook(
      () => useGoogleAuth({
        context: 'signin',
        getDestination: (data) => (data.role === 'admin' ? '/admin' : '/dashboard'),
        fallbackErrorMessage: 'No se pudo iniciar sesión con Google.',
        errorLogLabel: 'Google Login error',
        setLoading,
        setFormError,
        onClearErrors,
      }),
      { wrapper: createRouterWrapper(history) }
    );

    document.querySelector('script[src*="gsi/client"]').onload();
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];

    await act(async () => {
      await callback({ credential });
    });

    expect(setLoading).toHaveBeenNthCalledWith(1, true);
    expect(setLoading).toHaveBeenLastCalledWith(false);
    expect(onClearErrors).toHaveBeenCalledTimes(1);
    expect(UserService.googleLogin).toHaveBeenCalledWith({
      google_id: 'google-sub-123',
      email: 'dra.garcia@medical.com',
      name: 'Dra. María García',
      id_token: credential,
    });
    expect(Auth.authenticateUser).toHaveBeenCalledWith('jwt-token-xyz');
    expect(Auth.saveUserInfo).toHaveBeenCalledWith({
      name: 'Dra. María García',
      email: 'dra.garcia@medical.com',
      id: 77,
      role: 'admin',
      preferences,
    });
    expect(history.location.pathname).toBe('/admin');
  });

  it('prefers backend-saved name and email over Google account metadata on sign-in', async () => {
    const history = createMemoryHistory({ initialEntries: ['/login'] });
    const payload = encodeBase64Url({
      sub: 'google-sub-456',
      email: 'google-alias@gmail.com',
      name: 'Google Account Name',
    });
    const credential = `header.${payload}.sig`;

    UserService.googleLogin.mockResolvedValueOnce({
      data: {
        token: 'jwt-token-saved',
        id: 91,
        name: 'Ana López',
        email: 'ana.lopez@medical.com',
        role: 'player',
        preferences: {},
      },
    });

    renderHook(
      () => useGoogleAuth({
        context: 'signin',
        getDestination: () => '/dashboard',
        fallbackErrorMessage: 'No se pudo iniciar sesión con Google.',
        errorLogLabel: 'Google Login error',
        setLoading: vi.fn(),
        setFormError: vi.fn(),
      }),
      { wrapper: createRouterWrapper(history) }
    );

    document.querySelector('script[src*="gsi/client"]').onload();
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];

    await act(async () => {
      await callback({ credential });
    });

    expect(Auth.saveUserInfo).toHaveBeenCalledWith({
      name: 'Ana López',
      email: 'ana.lopez@medical.com',
      id: 91,
      role: 'player',
      preferences: {},
    });
  });

  it.each([
    [201, true, { pathname: '/onboarding', state: { from: '/caso/42?mode=review' } }, '/onboarding'],
    [200, false, '/caso/42?mode=review#q2', '/caso/42'],
  ])('passes HTTP %s status and isNewUser=%s to getDestination', async (status, expectedIsNewUser, destination, expectedPathname) => {
    const history = createMemoryHistory({ initialEntries: ['/login'] });
    const getDestination = vi.fn(() => destination);
    const payload = encodeBase64Url({
      sub: `google-status-${status}`,
      email: `user${status}@example.com`,
      name: 'Dr. Status',
    });
    const credential = `header.${payload}.sig`;
    const responseData = { token: 'jwt-token', id: 91, role: 'player', preferences: {} };

    UserService.googleLogin.mockResolvedValueOnce({
      status,
      data: responseData,
    });

    renderHook(
      () => useGoogleAuth({
        context: 'signin',
        getDestination,
        fallbackErrorMessage: 'No se pudo iniciar sesión con Google.',
        errorLogLabel: 'Google Login error',
        setLoading: vi.fn(),
        setFormError: vi.fn(),
      }),
      { wrapper: createRouterWrapper(history) }
    );

    document.querySelector('script[src*="gsi/client"]').onload();
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];

    await act(async () => {
      await callback({ credential });
    });

    expect(getDestination).toHaveBeenCalledWith(responseData, {
      status,
      isNewUser: expectedIsNewUser,
    });
    expect(history.location.pathname).toBe(expectedPathname);
    if (status === 201) {
      expect(history.location.state).toEqual({ from: '/caso/42?mode=review' });
    } else {
      expect(history.location.search).toBe('?mode=review');
      expect(history.location.hash).toBe('#q2');
    }
  });

  it.each([
    ['login', '/dashboard', '/login'],
    ['signup', '/onboarding', '/signup'],
  ])('tracks Google auth completion with screen=%s instead of inferring account creation', async (screen, destination, startPath) => {
    const history = createMemoryHistory({ initialEntries: [startPath] });
    const payload = encodeBase64Url({
      sub: `google-${screen}`,
      email: `${screen}@example.com`,
      name: `Google ${screen}`,
    });
    const credential = `header.${payload}.sig`;
    UserService.googleLogin.mockResolvedValueOnce({
      data: { token: 'jwt-token', id: 88, role: 'player', preferences: {} },
    });

    renderHook(
      () => useGoogleAuth({
        context: screen,
        getDestination: () => destination,
        fallbackErrorMessage: 'No se pudo autenticar con Google.',
        errorLogLabel: `Google ${screen} error`,
        setLoading: vi.fn(),
        setFormError: vi.fn(),
      }),
      { wrapper: createRouterWrapper(history) }
    );

    document.querySelector('script[src*="gsi/client"]').onload();
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];

    await act(async () => {
      await callback({ credential });
    });

    expect(analyticsEvents.trackGoogleAuthCompleted).toHaveBeenCalledWith(screen);
    expect(analyticsEvents.trackLoginCompleted).not.toHaveBeenCalled();
    expect(analyticsEvents.trackSignupCompleted).not.toHaveBeenCalled();
    expect(history.location.pathname).toBe(destination);
  });

  it('shows rate-limit message on 429 and calls optional onError callback', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const history = createMemoryHistory();
    const setLoading = vi.fn();
    const setFormError = vi.fn();
    const onError = vi.fn();

    const payload = encodeBase64Url({
      sub: 'sub-429',
      email: 'user@example.com',
      name: 'Dr. User',
    });
    const credential = `header.${payload}.sig`;
    const rateLimitError = {
      response: {
        status: 429,
        headers: { 'Retry-After': '30' },
        data: { error: 'Too Many Requests' },
      },
    };
    UserService.googleLogin.mockRejectedValueOnce(rateLimitError);

    renderHook(
      () => useGoogleAuth({
        context: 'signup',
        getDestination: () => '/onboarding',
        fallbackErrorMessage: 'No se pudo registrar con Google.',
        errorLogLabel: 'Google Signup error',
        setLoading,
        setFormError,
        onError,
      }),
      { wrapper: createRouterWrapper(history) }
    );

    document.querySelector('script[src*="gsi/client"]').onload();
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];

    await act(async () => {
      await callback({ credential });
    });

    expect(consoleSpy).toHaveBeenCalledWith('Google Signup error', 429);
    expect(setFormError).toHaveBeenLastCalledWith(
      'Demasiados intentos, espera un momento e intenta de nuevo en 30 segundos.'
    );
    expect(onError).toHaveBeenCalledWith(rateLimitError);
    expect(setLoading).toHaveBeenLastCalledWith(false);
    consoleSpy.mockRestore();
  });

  it('logs only status or "sin estado" without leaking credentials and maps structured error_code', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const history = createMemoryHistory();
    const setFormError = vi.fn();
    const setLoading = vi.fn();

    const payload = encodeBase64Url({
      sub: 'secret-sub-999',
      email: 'secret@example.com',
      name: 'Secret User',
    });
    const credential = `header.${payload}.sig`;

    const networkError = {
      message: 'Network Error',
      config: {
        data: JSON.stringify({ id_token: credential, email: 'secret@example.com' }),
        headers: { Authorization: 'Bearer super-secret-token' },
      },
    };
    UserService.googleLogin.mockRejectedValueOnce(networkError);

    renderHook(
      () => useGoogleAuth({
        context: 'signin',
        getDestination: () => '/dashboard',
        fallbackErrorMessage: 'No se pudo iniciar sesión con Google.',
        errorLogLabel: 'Google Login error',
        setLoading,
        setFormError,
      }),
      { wrapper: createRouterWrapper(history) }
    );

    document.querySelector('script[src*="gsi/client"]').onload();
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];

    await act(async () => {
      await callback({ credential });
    });

    expect(consoleSpy).toHaveBeenCalledWith('Google Login error', 'sin estado');
    expect(setFormError).toHaveBeenLastCalledWith('No se pudo iniciar sesión con Google.');
    const serialized = JSON.stringify(consoleSpy.mock.calls);
    expect(serialized).not.toContain(credential);
    expect(serialized).not.toContain('secret-sub-999');
    expect(serialized).not.toContain('secret@example.com');
    expect(serialized).not.toContain('super-secret-token');

    UserService.googleLogin.mockRejectedValueOnce({
      response: {
        status: 401,
        data: { error_code: 'google_token_invalid' },
      },
    });

    await act(async () => {
      await callback({ credential });
    });

    expect(consoleSpy).toHaveBeenCalledWith('Google Login error', 401);
    expect(setFormError).toHaveBeenLastCalledWith(
      'No se pudo validar tu sesión con Google. Inténtalo de nuevo.'
    );
    consoleSpy.mockRestore();
  });
});
