import { useEffect, useRef } from 'react';
import { acquireScrollLock } from '../utils/overlayManager';

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export default function useModalFocusTrap({
  isOpen = true,
  containerRef,
  onEscape,
  canEscape = true,
  initialFocusRef,
  returnFocusRef,
  shouldRestoreFocus = true,
  isTopMost,
  lockScroll = false,
} = {}) {
  const onEscapeRef = useRef(onEscape);
  const canEscapeRef = useRef(canEscape);
  const initialFocusRefRef = useRef(initialFocusRef);
  const returnFocusRefRef = useRef(returnFocusRef);
  const shouldRestoreFocusRef = useRef(shouldRestoreFocus);
  const isTopMostRef = useRef(isTopMost);

  useEffect(() => {
    onEscapeRef.current = onEscape;
    canEscapeRef.current = canEscape;
    initialFocusRefRef.current = initialFocusRef;
    returnFocusRefRef.current = returnFocusRef;
    shouldRestoreFocusRef.current = shouldRestoreFocus;
    isTopMostRef.current = isTopMost;
  });

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousFocus = document.activeElement;
    const releaseScrollLock = lockScroll ? acquireScrollLock() : null;

    const container = containerRef?.current;
    const getFocusable = (el) => Array.from(el?.querySelectorAll(FOCUSABLE_SELECTOR) || []);

    const initialTarget =
      initialFocusRefRef.current?.current ||
      container?.querySelector('[data-autofocus]') ||
      getFocusable(container)[0] ||
      container;
    initialTarget?.focus?.();

    const handleKeyDown = (event) => {
      if (isTopMostRef.current && !isTopMostRef.current()) {
        return;
      }

      if (event.key === 'Escape') {
        const guard = canEscapeRef.current;
        const allowed = typeof guard === 'function' ? Boolean(guard()) : Boolean(guard);
        if (allowed) {
          event.preventDefault();
          onEscapeRef.current?.();
        }
        return;
      }

      if (event.key !== 'Tab') return;

      const currentContainer = containerRef?.current;
      if (!currentContainer) return;

      const focusable = getFocusable(currentContainer);
      if (focusable.length === 0) {
        event.preventDefault();
        currentContainer.focus?.();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (!currentContainer.contains(active) || active === currentContainer) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      releaseScrollLock?.();
      const restoreGuard = shouldRestoreFocusRef.current;
      const allowRestore =
        typeof restoreGuard === 'function' ? Boolean(restoreGuard()) : Boolean(restoreGuard);
      if (allowRestore) {
        const returnTarget = returnFocusRefRef.current?.current || previousFocus;
        returnTarget?.focus?.();
      }
    };
  }, [isOpen, containerRef, lockScroll]);
}
