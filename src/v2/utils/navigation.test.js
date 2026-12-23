import { describe, it, expect, vi } from 'vitest';
import { createMemoryHistory } from 'history';
import { matchesPrefix, hasInAppHistory, goBackOrFallback } from './navigation';

describe('navigation utilities', () => {
  describe('matchesPrefix', () => {
    it('matches exact paths and nested child paths', () => {
      expect(matchesPrefix('/practica', ['/practica', '/caso', '/caso-estudio'])).toBe(true);
      expect(matchesPrefix('/caso/1', ['/practica', '/caso', '/caso-estudio'])).toBe(true);
      expect(matchesPrefix('/caso-estudio/42', ['/practica', '/caso', '/caso-estudio'])).toBe(true);
      expect(matchesPrefix('/simulacro/sesion/9', ['/simulacro'])).toBe(true);
      expect(matchesPrefix('/simulacro/resumen', ['/simulacro'])).toBe(true);
      expect(matchesPrefix('/flashcards', ['/flashcards'])).toBe(true);
      expect(matchesPrefix('/flashcards/crear', ['/flashcards'])).toBe(true);
      expect(matchesPrefix('/flashcards/generar', ['/flashcards'])).toBe(true);
    });

    it('does not match partial segment prefixes or unrelated paths', () => {
      expect(matchesPrefix('/caso-estudio/1', ['/caso'])).toBe(false);
      expect(matchesPrefix('/flashcards-extra', ['/flashcards'])).toBe(false);
      expect(matchesPrefix('/perfil', ['/dashboard'])).toBe(false);
      expect(matchesPrefix(null, ['/dashboard'])).toBe(false);
    });
  });

  describe('hasInAppHistory & goBackOrFallback', () => {
    it('pushes fallbackPath when MemoryRouter history is at index 0 (deep link)', () => {
      const history = createMemoryHistory({ initialEntries: ['/caso-estudio/1'] });
      expect(hasInAppHistory(history)).toBe(false);

      goBackOrFallback(history, '/practica');
      expect(history.location.pathname).toBe('/practica');
    });

    it('navigates back when MemoryRouter history has prior in-app entries', () => {
      const history = createMemoryHistory({
        initialEntries: ['/practica', '/caso-estudio/1'],
        initialIndex: 1,
      });
      expect(hasInAppHistory(history)).toBe(true);

      goBackOrFallback(history, '/dashboard');
      expect(history.location.pathname).toBe('/practica');
    });

    it('pushes fallbackPath when browser history has length <= 1', () => {
      const history = {
        length: 1,
        location: { pathname: '/checkout', key: undefined },
        goBack: vi.fn(),
        push: vi.fn(),
      };

      goBackOrFallback(history, '/suscripcion');
      expect(history.goBack).not.toHaveBeenCalled();
      expect(history.push).toHaveBeenCalledWith('/suscripcion');
    });

    it('pushes fallbackPath when browser history has external referrer (no location.key)', () => {
      const history = {
        length: 3,
        location: { pathname: '/checkout', search: '', hash: '' },
        goBack: vi.fn(),
        push: vi.fn(),
      };

      goBackOrFallback(history, '/suscripcion');
      expect(history.goBack).not.toHaveBeenCalled();
      expect(history.push).toHaveBeenCalledWith('/suscripcion');
    });

    it('calls goBack when browser history has prior in-app navigation (length > 1 and location.key set)', () => {
      const history = {
        length: 2,
        location: { pathname: '/checkout', key: 'abc123' },
        goBack: vi.fn(),
        push: vi.fn(),
      };

      goBackOrFallback(history, '/suscripcion');
      expect(history.goBack).toHaveBeenCalledTimes(1);
      expect(history.push).not.toHaveBeenCalled();
    });

    it('falls back to /dashboard by default when no fallbackPath is provided', () => {
      const history = {
        length: 1,
        goBack: vi.fn(),
        push: vi.fn(),
      };

      goBackOrFallback(history);
      expect(history.push).toHaveBeenCalledWith('/dashboard');
    });
  });
});
