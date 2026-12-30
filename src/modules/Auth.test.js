import { PENDING_REVIEWS_STORAGE_KEY_PREFIX } from '../utils/flashcardReviewQueue';
import Auth from './Auth';
import FeatureService from '../services/FeatureService';
import axios from 'axios';
import { describe, beforeEach, afterEach, it, expect, vi } from 'vitest';

const { resetAnalyticsMock } = vi.hoisted(() => ({
  resetAnalyticsMock: vi.fn(),
}));

vi.mock('../services/analytics', () => ({
  resetAnalytics: resetAnalyticsMock,
}));

describe('Auth', () => {
  beforeEach(() => {
    localStorage.clear();
    resetAnalyticsMock.mockClear();
    FeatureService.clearFeaturesCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    FeatureService.clearFeaturesCache();
  });

  describe('authenticateUser', () => {
    it('should save the token to localStorage', () => {
      const token = 'test-token';
      Auth.authenticateUser(token);
      expect(localStorage.getItem('token')).toBe(token);
    });
  });

  describe('isUserAuthenticated', () => {
    it('should return true if a token exists in localStorage', () => {
      const token = 'test-token';
      localStorage.setItem('token', token);
      expect(Auth.isUserAuthenticated()).toBe(true);
    });

    it('should return false if no token exists in localStorage', () => {
      expect(Auth.isUserAuthenticated()).toBe(false);
    });
  });

  describe('isAdmin', () => {
    it('should return true if user info has admin role', () => {
      const info = { role: 'admin' };
      localStorage.setItem('userInfo', JSON.stringify(info));
      expect(Auth.isAdmin()).toBe(true);
    });

    it('should return false if user info has player role', () => {
      const info = { role: 'player' };
      localStorage.setItem('userInfo', JSON.stringify(info));
      expect(Auth.isAdmin()).toBe(false);
    });

    it('should return false if no user info exists', () => {
      expect(Auth.isAdmin()).toBe(false);
    });
  });

  describe('deauthenticateUser', () => {
    it('should remove the token and user info from localStorage and reset analytics', () => {
      const token = 'test-token';
      localStorage.setItem('token', token);
      localStorage.setItem('userInfo', JSON.stringify({ name: 'Test' }));
      Auth.deauthenticateUser();
      expect(localStorage.getItem('token')).toBeNull();
      expect(localStorage.getItem('userInfo')).toBeNull();
      expect(resetAnalyticsMock).toHaveBeenCalledTimes(1);
    });

    it('should clear scoped pending flashcard reviews without touching unrelated keys', () => {
      localStorage.setItem('token', 'test-token');
      localStorage.setItem('userInfo', JSON.stringify({ id: 7, name: 'Test' }));
      localStorage.setItem(`${PENDING_REVIEWS_STORAGE_KEY_PREFIX}:7`, JSON.stringify([{ flashcardId: 1, quality: 4 }]));
      localStorage.setItem(`${PENDING_REVIEWS_STORAGE_KEY_PREFIX}:8`, JSON.stringify([{ flashcardId: 2, quality: 5 }]));
      localStorage.setItem('unrelated_key', 'keep');

      Auth.deauthenticateUser();

      expect(localStorage.getItem(`${PENDING_REVIEWS_STORAGE_KEY_PREFIX}:7`)).toBeNull();
      expect(localStorage.getItem(`${PENDING_REVIEWS_STORAGE_KEY_PREFIX}:8`)).toBeNull();
      expect(localStorage.getItem('unrelated_key')).toBe('keep');
    });
  });

  describe('getToken', () => {
    it('should return the token if it exists in localStorage', () => {
      const token = 'test-token';
      localStorage.setItem('token', token);
      expect(Auth.getToken()).toBe(token);
    });

    it('should return null if no token exists in localStorage', () => {
      expect(Auth.getToken()).toBeNull();
    });
  });

  describe('saveUserInfo', () => {
    it('should save the user data to localStorage', () => {
      const user = { id: 1, name: 'User' };
      Auth.saveUserInfo(user);
      expect(localStorage.getItem('userInfo')).toBe(JSON.stringify(user));
    });
  });

  describe('getUserInfo', () => {
    it('should return the user data if it exists in localStorage', () => {
      const user = { id: 1, name: 'User' };
      localStorage.setItem('userInfo', JSON.stringify(user));
      expect(Auth.getUserInfo()).toEqual(user);
    });

    it('should return null if no user data exists in localStorage', () => {
      expect(Auth.getUserInfo()).toBeNull();
    });
  });

  describe('session change cache invalidation', () => {
    it('invalidates cached feature flags on authenticateUser and deauthenticateUser', async () => {
      Auth.authenticateUser('token-a');
      vi.spyOn(axios, 'get').mockResolvedValueOnce({
        data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: true },
      });

      await FeatureService.getFeatures();
      expect(FeatureService.getCachedFeatures()).toEqual({
        stripeEnabled: true,
        specialistsEnabled: false,
        couponsEnabled: true,
      });

      // Token rotation (e.g. password change in Profile or re-login) clears cache.
      Auth.authenticateUser('token-b');
      expect(FeatureService.getCachedFeatures()).toBeNull();

      vi.spyOn(axios, 'get').mockResolvedValueOnce({
        data: { stripeEnabled: false, specialistsEnabled: true, couponsEnabled: false },
      });
      await FeatureService.getFeatures();
      expect(FeatureService.getCachedFeatures()).toEqual({
        stripeEnabled: false,
        specialistsEnabled: true,
        couponsEnabled: false,
      });

      // Logout / account deletion / 401 clears cache.
      Auth.deauthenticateUser();
      expect(FeatureService.getCachedFeatures()).toBeNull();
    });

    it('invalidates cached feature flags on cross-tab storage events for auth keys and ignores unrelated keys', async () => {
      Auth.authenticateUser('token-a');
      vi.spyOn(axios, 'get').mockResolvedValueOnce({
        data: { stripeEnabled: true, specialistsEnabled: false, couponsEnabled: false },
      });

      await FeatureService.getFeatures();
      expect(FeatureService.getCachedFeatures()).not.toBeNull();

      // Unrelated storage key must not invalidate the cache.
      window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: 'dark' }));
      expect(FeatureService.getCachedFeatures()).not.toBeNull();

      // Cross-tab token change invalidates the cache.
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'token', oldValue: 'token-a', newValue: null })
      );
      expect(FeatureService.getCachedFeatures()).toBeNull();
    });

    it('notifies and unsubscribes onSessionChange listeners', () => {
      const listener = vi.fn();
      const unsubscribe = Auth.onSessionChange(listener);

      Auth.authenticateUser('token-1');
      expect(listener).toHaveBeenCalledWith({ type: 'authenticate', token: 'token-1' });

      Auth.deauthenticateUser();
      expect(listener).toHaveBeenCalledWith({ type: 'deauthenticate' });

      listener.mockClear();
      unsubscribe();

      Auth.authenticateUser('token-2');
      expect(listener).not.toHaveBeenCalled();
    });
  });
});
