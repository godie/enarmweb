import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { installAuthInterceptor, isProtectedRequest } from './AuthInterceptor';
import Auth from '../modules/Auth';
import FeatureService from './FeatureService';

const makeHistory = (pathname = '/perfil', search = '', hash = '') => ({
  location: { pathname, search, hash },
  push: vi.fn(),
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

  it('clears the session and redirects to login preserving history.location on a protected 401', async () => {
    Auth.authenticateUser('old-token');
    Auth.saveUserInfo({ id: 1, name: 'Doctor' });
    const history = makeHistory('/caso/42', '?mode=review', '#q2');
    const instance = makeInstance(401);
    uninstall = installAuthInterceptor({ history, axiosInstance: instance });

    await expect(instance.get('/protected', { headers: { Authorization: 'bearer old-token' } })).rejects.toThrow();

    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('userInfo')).toBeNull();
    expect(history.push).toHaveBeenCalledWith({
      pathname: '/login',
      state: { from: { pathname: '/caso/42', search: '?mode=review', hash: '#q2' } },
    });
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

  it('invalidates cached feature flags when a protected 401 clears the session', async () => {
    Auth.authenticateUser('old-token');
    const getSpy = vi.spyOn(axios, 'get').mockResolvedValueOnce({
      data: { stripeEnabled: true, specialistsEnabled: true, couponsEnabled: false },
    });

    await FeatureService.getFeatures();
    expect(FeatureService.getCachedFeatures()).toEqual({
      stripeEnabled: true,
      specialistsEnabled: true,
      couponsEnabled: false,
    });
    getSpy.mockRestore();

    const history = makeHistory('/perfil');
    const instance = makeInstance(401);
    uninstall = installAuthInterceptor({ history, axiosInstance: instance });

    await expect(instance.get('/protected', { headers: { Authorization: 'bearer old-token' } })).rejects.toThrow();

    expect(FeatureService.getCachedFeatures()).toBeNull();
  });
});
