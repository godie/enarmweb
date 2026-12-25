import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  acquireInertBackground,
  acquireScrollLock,
  getOverlayManagerState,
  registerActiveOverlay,
  resetOverlayManager,
  supportsInert,
} from './overlayManager';

const defineInertProp = () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'inert');
  if (!originalDescriptor) {
    Object.defineProperty(HTMLElement.prototype, 'inert', {
      configurable: true,
      get() {
        return this.hasAttribute('inert');
      },
      set(value) {
        if (value) {
          this.setAttribute('inert', '');
        } else {
          this.removeAttribute('inert');
        }
      },
    });
  }
  return () => {
    if (originalDescriptor) {
      Object.defineProperty(HTMLElement.prototype, 'inert', originalDescriptor);
    } else {
      delete HTMLElement.prototype.inert;
    }
  };
};

const removeInertProp = () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'inert');
  if (originalDescriptor) {
    delete HTMLElement.prototype.inert;
  }
  return () => {
    if (originalDescriptor) {
      Object.defineProperty(HTMLElement.prototype, 'inert', originalDescriptor);
    }
  };
};

describe('overlayManager', () => {
  beforeEach(() => {
    resetOverlayManager();
    document.body.innerHTML = '';
    document.body.style.overflow = '';
  });

  afterEach(() => {
    resetOverlayManager();
    document.body.innerHTML = '';
    document.body.style.overflow = '';
  });

  describe('reference-counted scroll lock', () => {
    it('keeps body scroll locked until all stacked locks are released', () => {
      document.body.style.overflow = 'auto';

      const releaseFirst = acquireScrollLock();
      expect(document.body.style.overflow).toBe('hidden');
      expect(getOverlayManagerState().scrollLockCount).toBe(1);

      const releaseSecond = acquireScrollLock();
      expect(document.body.style.overflow).toBe('hidden');
      expect(getOverlayManagerState().scrollLockCount).toBe(2);

      // Releasing the top lock must not clear scroll lock prematurely
      releaseSecond();
      expect(document.body.style.overflow).toBe('hidden');
      expect(getOverlayManagerState().scrollLockCount).toBe(1);

      // Releasing the same lock twice is a no-op
      releaseSecond();
      expect(document.body.style.overflow).toBe('hidden');
      expect(getOverlayManagerState().scrollLockCount).toBe(1);

      releaseFirst();
      expect(document.body.style.overflow).toBe('auto');
      expect(getOverlayManagerState().scrollLockCount).toBe(0);
    });

    it('supports out-of-order scroll lock release', () => {
      document.body.style.overflow = 'scroll';

      const releaseFirst = acquireScrollLock();
      const releaseSecond = acquireScrollLock();

      releaseFirst();
      expect(document.body.style.overflow).toBe('hidden');

      releaseSecond();
      expect(document.body.style.overflow).toBe('scroll');
    });
  });

  describe('inert background management (native inert supported)', () => {
    let restoreInert;

    beforeEach(() => {
      restoreInert = defineInertProp();
    });

    afterEach(() => {
      restoreInert();
    });

    it('sets inert on sibling root nodes across stacked portals and cleans up when all close', () => {
      expect(supportsInert()).toBe(true);

      const appRoot = document.createElement('div');
      appRoot.id = 'root';
      const script = document.createElement('script');
      const portalA = document.createElement('div');
      const portalB = document.createElement('div');
      document.body.append(appRoot, script, portalA);

      const releaseA = acquireInertBackground(portalA);
      expect(appRoot.inert).toBe(true);
      expect(portalA.inert).toBe(false);
      expect(script.hasAttribute('inert')).toBe(false);

      document.body.append(portalB);
      const releaseB = acquireInertBackground(portalB);
      expect(appRoot.inert).toBe(true);
      expect(portalA.inert).toBe(true);
      expect(portalB.inert).toBe(false);

      // Closing top portal restores portalA while keeping appRoot inert
      releaseB();
      portalB.remove();
      expect(appRoot.inert).toBe(true);
      expect(portalA.inert).toBe(false);

      // Closing last portal restores appRoot
      releaseA();
      portalA.remove();
      expect(appRoot.inert).toBe(false);
      expect(appRoot.hasAttribute('inert')).toBe(false);
    });

    it('preserves pre-existing inert state on sibling elements after cleanup', () => {
      const appRoot = document.createElement('div');
      const preInert = document.createElement('div');
      preInert.inert = true;
      const portal = document.createElement('div');
      document.body.append(appRoot, preInert, portal);

      const release = acquireInertBackground(portal);
      expect(appRoot.inert).toBe(true);
      expect(preInert.inert).toBe(true);

      release();
      expect(appRoot.inert).toBe(false);
      expect(preInert.inert).toBe(true);
    });
  });

  describe('aria-hidden fallback when HTMLElement.prototype.inert is unavailable', () => {
    let restoreInert;

    beforeEach(() => {
      restoreInert = removeInertProp();
    });

    afterEach(() => {
      restoreInert();
    });

    it('falls back to aria-hidden="true" and restores previous aria-hidden values on cleanup', () => {
      expect(supportsInert()).toBe(false);

      const appRoot = document.createElement('div');
      const alreadyHidden = document.createElement('div');
      alreadyHidden.setAttribute('aria-hidden', 'false');
      const portal = document.createElement('div');
      document.body.append(appRoot, alreadyHidden, portal);

      const release = acquireInertBackground(portal);
      expect(appRoot.getAttribute('aria-hidden')).toBe('true');
      expect(alreadyHidden.getAttribute('aria-hidden')).toBe('true');
      expect(portal.getAttribute('aria-hidden')).toBeNull();

      release();
      expect(appRoot.getAttribute('aria-hidden')).toBeNull();
      expect(alreadyHidden.getAttribute('aria-hidden')).toBe('false');
    });
  });

  describe('active overlay stack tracking', () => {
    it('tracks topmost overlay accurately across LIFO and out-of-order releases', () => {
      const first = registerActiveOverlay();
      expect(first.isTopMost()).toBe(true);

      const second = registerActiveOverlay();
      expect(first.isTopMost()).toBe(false);
      expect(second.isTopMost()).toBe(true);

      second.release();
      expect(first.isTopMost()).toBe(true);

      first.release();
      expect(getOverlayManagerState().activeOverlayCount).toBe(0);
    });
  });
});
