import { useEffect, useRef } from 'react';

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
  lockScroll = false,
} = {}) {
  const onEscapeRef = useRef(onEscape);
  const canEscapeRef = useRef(canEscape);
  const initialFocusRefRef = useRef(initialFocusRef);
  const returnFocusRefRef = useRef(returnFocusRef);

  useEffect(() => {
    onEscapeRef.current = onEscape;
    canEscapeRef.current = canEscape;
    initialFocusRefRef.current = initialFocusRef;
    returnFocusRefRef.current = returnFocusRef;
  });

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousFocus = document.activeElement;
    let previousOverflow;
    if (lockScroll) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    const container = containerRef?.current;
    const getFocusable = (el) => Array.from(el?.querySelectorAll(FOCUSABLE_SELECTOR) || []);

    const initialTarget =
      initialFocusRefRef.current?.current ||
      container?.querySelector('[data-autofocus]') ||
      getFocusable(container)[0] ||
      container;
    initialTarget?.focus?.();

    const handleKeyDown = (event) => {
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
      if (lockScroll) {
        document.body.style.overflow = previousOverflow;
      }
      const returnTarget = returnFocusRefRef.current?.current || previousFocus;
      returnTarget?.focus?.();
    };
  }, [isOpen, containerRef, lockScroll]);
}
