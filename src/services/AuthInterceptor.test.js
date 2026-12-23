import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { installAuthInterceptor, installErrorInterceptor, isProtectedRequest } from './AuthInterceptor';
import Auth from '../modules/Auth';

const makeHistory = (pathname = '/perfil') => ({
  location: { pathname },
  push: vi.fn(),
});

const makeInstance = (status, data = {}, headers = {}) => {
  const instance = axios.create();
  instance.defaults.adapter = async (config) => {
    const error = new Error(status ? `HTTP ${status}` : 'Network Error');
    error.config = config;
    if (status) {
      error.response = { status, data, headers };
    }
    throw error;
  };
  return instance;
};

describe('AuthInterceptor', () => {
  let uninstall = null;

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (uninstall) uninstall();
    uninstall = null;
    localStorage.clear();
  });

  it('clears the session and redirects to login on a protected 401', async () => {
    Auth.authenticateUser('old-token');
    Auth.saveUserInfo({ id: 1, name: 'Doctor' });
    const history = makeHistory('/perfil');
    const instance = makeInstance(401);
    uninstall = installAuthInterceptor({ history, axiosInstance: instance });

    await expect(instance.get('/protected', { headers: { Authorization: 'bearer old-token' } })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('userInfo')).toBeNull();
    expect(history.push).toHaveBeenCalledWith('/login');
  });

  it('ignores a 401 from an older token after the session token rotated', async () => {
    Auth.authenticateUser('fresh-token');
    Auth.saveUserInfo({ id: 1, name: 'Doctor' });
    const history = makeHistory('/perfil');
    const instance = makeInstance(401);
    uninstall = installAuthInterceptor({ history, axiosInstance: instance });

    await expect(instance.get('/protected', { headers: { Authorization: 'bearer stale-token' } })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBe('fresh-token');
    expect(localStorage.getItem('userInfo')).toBe(JSON.stringify({ id: 1, name: 'Doctor' }));
    expect(history.push).not.toHaveBeenCalled();
  });

  it('does not clear the session for a 401 without a bearer token (login/public)', async () => {
    Auth.authenticateUser('kept-token');
    const history = makeHistory('/perfil');
    const instance = makeInstance(401);
    uninstall = installAuthInterceptor({ history, axiosInstance: instance });

    await expect(instance.post('/users/login', { email: 'a@b.c' })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBe('kept-token');
    expect(history.push).not.toHaveBeenCalled();
  });

  it('ignores placeholder bearer null/undefined headers', () => {
    expect(isProtectedRequest({ headers: { Authorization: 'bearer null' } })).toBe(false);
    expect(isProtectedRequest({ headers: { authorization: 'Bearer undefined' } })).toBe(false);
    expect(isProtectedRequest({ headers: { Authorization: 'Bearer real-token' } })).toBe(true);
  });

  it('does not redirect again when already on login', async () => {
    Auth.authenticateUser('old-token');
    const history = makeHistory('/login');
    const instance = makeInstance(401);
    uninstall = installAuthInterceptor({ history, axiosInstance: instance });

    await expect(instance.get('/protected', { headers: { Authorization: 'bearer old-token' } })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBeNull();
    expect(history.push).not.toHaveBeenCalled();
  });

  it('does not clear the session for non-401 errors', async () => {
    Auth.authenticateUser('valid-token');
    const history = makeHistory('/perfil');
    const instance = makeInstance(500);
    uninstall = installAuthInterceptor({ history, axiosInstance: instance });

    await expect(instance.get('/protected', { headers: { Authorization: 'bearer valid-token' } })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBe('valid-token');
    expect(history.push).not.toHaveBeenCalled();
  });
});

describe('installErrorInterceptor', () => {
  let uninstallError = null;
  let uninstallAuth = null;

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (uninstallError) uninstallError();
    if (uninstallAuth) uninstallAuth();
    uninstallError = null;
    uninstallAuth = null;
    localStorage.clear();
  });

  it('attaches sanitized Spanish userMessage for network errors', async () => {
    const instance = makeInstance(null);
    uninstallError = installErrorInterceptor({ axiosInstance: instance });

    let caught;
    try {
      await instance.get('/health');
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeDefined();
    expect(caught.userMessage).toMatch(/conectar con el servidor/i);
    expect(caught.fieldErrors).toEqual({});
  });

  it('attaches sanitized Spanish userMessage for 429 with and without Retry-After', async () => {
    const instanceWithRetry = makeInstance(429, { error: 'Too many requests' }, { 'retry-after': '45' });
    uninstallError = installErrorInterceptor({ axiosInstance: instanceWithRetry });

    let caughtWithRetry;
    try {
      await instanceWithRetry.get('/api/items');
    } catch (err) {
      caughtWithRetry = err;
    }
    expect(caughtWithRetry.userMessage).toMatch(/45 segundos/);
    expect(caughtWithRetry.response.status).toBe(429);
    uninstallError();

    const instanceNoRetry = makeInstance(429, { error: 'Too many requests' });
    uninstallError = installErrorInterceptor({ axiosInstance: instanceNoRetry });

    let caughtNoRetry;
    try {
      await instanceNoRetry.get('/api/items');
    } catch (err) {
      caughtNoRetry = err;
    }
    expect(caughtNoRetry.userMessage).toMatch(/demasiados intentos/i);
  });

  it('maps structured error_code and blocks raw backend data.error while preserving error.response', async () => {
    const instanceCode = makeInstance(403, {
      error_code: 'current_password_incorrect',
      error: 'ActiveRecord::RecordInvalid: current_password mismatch',
    });
    uninstallError = installErrorInterceptor({ axiosInstance: instanceCode });

    let caughtCode;
    try {
      await instanceCode.patch('/users/password', {});
    } catch (err) {
      caughtCode = err;
    }

    expect(caughtCode.userMessage).toBe('La contraseña actual es incorrecta.');
    expect(caughtCode.fieldErrors).toEqual({
      current_password: 'La contraseña actual no coincide con tu cuenta.',
    });
    expect(caughtCode.response.status).toBe(403);
    expect(caughtCode.response.data.error_code).toBe('current_password_incorrect');
    uninstallError();

    const instanceRaw = makeInstance(422, {
      error: 'SQLite3::ConstraintException: UNIQUE constraint failed: users.email',
      errors: { password: ['is too short (minimum is 6 characters)'] },
    });
    uninstallError = installErrorInterceptor({ axiosInstance: instanceRaw });

    let caughtRaw;
    try {
      await instanceRaw.post('/users', {});
    } catch (err) {
      caughtRaw = err;
    }

    expect(caughtRaw.userMessage).not.toMatch(/SQLite3|ConstraintException|UNIQUE/i);
    expect(caughtRaw.fieldErrors.password).toBe('Revisa la nueva contraseña. Usa entre 6 y 72 caracteres.');
    expect(caughtRaw.fieldErrors.password).not.toMatch(/too short/i);
  });

  it('attaches sanitized Spanish userMessage for 5xx responses', async () => {
    const instance = makeInstance(500, { error: 'NoMethodError: undefined method for nil:NilClass' });
    uninstallError = installErrorInterceptor({ axiosInstance: instance });

    let caught;
    try {
      await instance.get('/dashboard');
    } catch (err) {
      caught = err;
    }

    expect(caught.userMessage).toMatch(/servidor tuvo un problema/i);
    expect(caught.userMessage).not.toMatch(/NoMethodError/i);
    expect(caught.response.status).toBe(500);
  });

  it('chains cleanly with installAuthInterceptor so 401 session redirects remain intact', async () => {
    Auth.authenticateUser('old-token');
    Auth.saveUserInfo({ id: 1, name: 'Doctor' });
    const history = makeHistory('/perfil');
    const instance = makeInstance(401, { error: 'JWT::ExpiredSignature' });
    uninstallError = installErrorInterceptor({ axiosInstance: instance });
    uninstallAuth = installAuthInterceptor({ history, axiosInstance: instance });

    let caught;
    try {
      await instance.get('/protected', { headers: { Authorization: 'bearer old-token' } });
    } catch (err) {
      caught = err;
    }

    expect(caught.userMessage).toMatch(/sesión expiró/i);
    expect(caught.userMessage).not.toMatch(/JWT/i);
    expect(localStorage.getItem('token')).toBeNull();
    expect(history.push).toHaveBeenCalledWith('/login');
  });
});
