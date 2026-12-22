import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { installAuthInterceptor, isProtectedRequest } from './AuthInterceptor';
import Auth from '../modules/Auth';

const makeRouter = (pathname = '/perfil') => ({
  state: { location: { pathname } },
  navigate: vi.fn(),
});

const makeInstance = (status) => {
  const instance = axios.create();
  instance.defaults.adapter = async (config) => {
    const error = new Error(`HTTP ${status}`);
    error.config = config;
    error.response = { status, data: {} };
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
    const router = makeRouter('/perfil');
    const instance = makeInstance(401);
    uninstall = installAuthInterceptor({ router, axiosInstance: instance });

    await expect(instance.get('/protected', { headers: { Authorization: 'bearer old-token' } })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('userInfo')).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith('/login');
  });

  it('ignores a 401 from an older token after the session token rotated', async () => {
    Auth.authenticateUser('fresh-token');
    Auth.saveUserInfo({ id: 1, name: 'Doctor' });
    const router = makeRouter('/perfil');
    const instance = makeInstance(401);
    uninstall = installAuthInterceptor({ router, axiosInstance: instance });

    await expect(instance.get('/protected', { headers: { Authorization: 'bearer stale-token' } })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBe('fresh-token');
    expect(localStorage.getItem('userInfo')).toBe(JSON.stringify({ id: 1, name: 'Doctor' }));
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('does not clear the session for a 401 without a bearer token (login/public)', async () => {
    Auth.authenticateUser('kept-token');
    const router = makeRouter('/perfil');
    const instance = makeInstance(401);
    uninstall = installAuthInterceptor({ router, axiosInstance: instance });

    await expect(instance.post('/users/login', { email: 'a@b.c' })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBe('kept-token');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('ignores placeholder bearer null/undefined headers', () => {
    expect(isProtectedRequest({ headers: { Authorization: 'bearer null' } })).toBe(false);
    expect(isProtectedRequest({ headers: { authorization: 'Bearer undefined' } })).toBe(false);
    expect(isProtectedRequest({ headers: { Authorization: 'Bearer real-token' } })).toBe(true);
  });

  it('does not redirect again when already on login', async () => {
    Auth.authenticateUser('old-token');
    const router = makeRouter('/login');
    const instance = makeInstance(401);
    uninstall = installAuthInterceptor({ router, axiosInstance: instance });

    await expect(instance.get('/protected', { headers: { Authorization: 'bearer old-token' } })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('does not clear the session for non-401 errors', async () => {
    Auth.authenticateUser('valid-token');
    const router = makeRouter('/perfil');
    const instance = makeInstance(500);
    uninstall = installAuthInterceptor({ router, axiosInstance: instance });

    await expect(instance.get('/protected', { headers: { Authorization: 'bearer valid-token' } })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBe('valid-token');
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
