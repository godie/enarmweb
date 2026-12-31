import { describe, it, expect } from 'vitest';
import {
  sanitizeRedirectTarget,
  resolvePostAuthDestination,
} from './postAuthRedirect';

describe('postAuthRedirect', () => {
  describe('sanitizeRedirectTarget', () => {
    it('preserves pathname, search, and hash for valid relative location objects and strings', () => {
      expect(
        sanitizeRedirectTarget(
          { pathname: '/caso/42', search: '?mode=review&step=2', hash: '#pregunta-3' },
          { role: 'player' }
        )
      ).toBe('/caso/42?mode=review&step=2#pregunta-3');

      expect(
        sanitizeRedirectTarget('/caso/42?mode=review#pregunta-3', { role: 'player' })
      ).toBe('/caso/42?mode=review#pregunta-3');
    });

    it.each([
      'https://evil.example/caso/42',
      'http://evil.example/dashboard',
      '//evil.example/dashboard',
      '/\\evil.example/dashboard',
      'javascript:alert(1)',
      'caso/42',
      '',
      '   ',
      '/caso/42\nSet-Cookie: a=b',
      { pathname: '//evil.example/foo' },
      { pathname: 'https://evil.example' },
      { pathname: '/\\evil.example' },
      { pathname: '/caso/42', search: 'invalid-no-question-mark' },
      { pathname: '/caso/42', hash: 'invalid-no-hash' },
      null,
      undefined,
      42,
      {},
    ])('rejects unsafe or malformed target %j', (target) => {
      expect(sanitizeRedirectTarget(target, { role: 'player' })).toBeNull();
      expect(sanitizeRedirectTarget(target, { role: 'admin' })).toBeNull();
    });

    it.each([
      '/login',
      '/login?next=/dashboard',
      '/LOGIN/',
      '/signup',
      '/forgot-password',
      '/reset-password',
      '/reset-password?token=abc',
      '/v2/login',
      '/v2/signup',
      '/v2/forgot-password',
      '/v2/reset-password',
      '/loginfb',
      '/logout',
      '/admin/logout',
      '/dashboard/logout',
    ])('rejects auth and logout route %s', (route) => {
      expect(sanitizeRedirectTarget(route, { role: 'player' })).toBeNull();
      expect(sanitizeRedirectTarget(route, { role: 'admin' })).toBeNull();
    });

    it('blocks /admin and /admin/* routes for non-admin users including dot-segment traversal', () => {
      expect(sanitizeRedirectTarget('/admin', { role: 'player' })).toBeNull();
      expect(sanitizeRedirectTarget('/admin/', { role: 'player' })).toBeNull();
      expect(sanitizeRedirectTarget('/admin/usuarios?role=player#top', { role: 'player' })).toBeNull();
      expect(sanitizeRedirectTarget('/ADMIN/casos/1', { role: 'player' })).toBeNull();
      expect(sanitizeRedirectTarget('/v2/admin/usuarios', { role: 'player' })).toBeNull();
      expect(sanitizeRedirectTarget('/dashboard/../admin/usuarios', { role: 'player' })).toBeNull();
    });

    it('allows /admin and /admin/* routes for admin users', () => {
      expect(sanitizeRedirectTarget('/admin', { role: 'admin' })).toBe('/admin');
      expect(
        sanitizeRedirectTarget(
          { pathname: '/admin/usuarios', search: '?q=ana', hash: '#list' },
          { role: 'admin' }
        )
      ).toBe('/admin/usuarios?q=ana#list');
    });

    it('respects excludePaths option', () => {
      expect(
        sanitizeRedirectTarget('/onboarding', { role: 'player', excludePaths: ['/onboarding'] })
      ).toBeNull();
      expect(
        sanitizeRedirectTarget('/caso/42', { role: 'player', excludePaths: ['/onboarding'] })
      ).toBe('/caso/42');
    });
  });

  describe('resolvePostAuthDestination', () => {
    it('returns /dashboard for returning players and /admin for admins when no valid from exists', () => {
      expect(resolvePostAuthDestination({ role: 'player', isNewUser: false })).toBe('/dashboard');
      expect(resolvePostAuthDestination({ role: 'admin', isNewUser: false })).toBe('/admin');
      expect(
        resolvePostAuthDestination({ from: 'https://evil.example', role: 'player', isNewUser: false })
      ).toBe('/dashboard');
      expect(
        resolvePostAuthDestination({ from: '/admin/usuarios', role: 'player', isNewUser: false })
      ).toBe('/dashboard');
    });

    it('restores valid deep links for returning players and admins', () => {
      expect(
        resolvePostAuthDestination({
          from: { pathname: '/caso/42', search: '?mode=review', hash: '#q2' },
          role: 'player',
          isNewUser: false,
        })
      ).toBe('/caso/42?mode=review#q2');

      expect(
        resolvePostAuthDestination({
          from: { pathname: '/admin/casos/3', search: '?status=draft', hash: '#top' },
          role: 'admin',
          isNewUser: false,
        })
      ).toBe('/admin/casos/3?status=draft#top');
    });

    it('routes new non-admin users to /onboarding and forwards valid deep link in state', () => {
      expect(
        resolvePostAuthDestination({ role: 'player', isNewUser: true })
      ).toBe('/onboarding');

      expect(
        resolvePostAuthDestination({
          from: { pathname: '/caso/42', search: '?mode=review', hash: '#q2' },
          role: 'player',
          isNewUser: true,
        })
      ).toEqual({
        pathname: '/onboarding',
        state: { from: '/caso/42?mode=review#q2' },
      });

      expect(
        resolvePostAuthDestination({
          from: { pathname: '/onboarding' },
          role: 'player',
          isNewUser: true,
        })
      ).toBe('/onboarding');

      expect(
        resolvePostAuthDestination({
          from: { pathname: '/admin/usuarios' },
          role: 'player',
          isNewUser: true,
        })
      ).toBe('/onboarding');
    });

    it('bypasses /onboarding for admins even when isNewUser is true', () => {
      expect(
        resolvePostAuthDestination({ role: 'admin', isNewUser: true })
      ).toBe('/admin');
      expect(
        resolvePostAuthDestination({
          from: { pathname: '/admin/usuarios', search: '?page=2' },
          role: 'admin',
          isNewUser: true,
        })
      ).toBe('/admin/usuarios?page=2');
    });
  });
});
