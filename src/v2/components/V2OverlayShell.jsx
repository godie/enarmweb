import { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import useModalFocusTrap from '../hooks/useModalFocusTrap';
import {
  acquireInertBackground,
  acquireScrollLock,
  registerActiveOverlay,
} from '../utils/overlayManager';

/**
 * V2OverlayShell - Shared accessible overlay primitive for V2 modals, drawers, and inline popovers.
 *
 * Modes:
 * - 'portal' (default): mounts into document.body via createPortal, locks body scroll,
 *   and isolates sibling root nodes with inert (falling back to aria-hidden="true").
 * - 'inline': renders in place without scroll lock or background inert management.
 */
const V2OverlayShell = ({
  isOpen = true,
  onClose,
  mode = 'portal',
  id,
  as = 'div',
  ariaLabelledBy,
  ariaDescribedBy,
  ariaLabel,
  className,
  style,
  showBackdrop = mode === 'portal',
  backdropClassName,
  backdropStyle,
  backdropAsContainer = false,
  closeOnBackdrop = true,
  canEscape = true,
  initialFocusRef,
  returnFocusRef,
  shouldRestoreFocus = true,
  lockScroll = mode === 'portal',
  dialogRef: externalDialogRef,
  children,
}) => {
  const portalRootRef = useRef(null);
  const internalDialogRef = useRef(null);
  const activeOverlayRef = useRef(null);

  const isPortal = mode === 'portal';

  const setDialogRef = useCallback(
    (node) => {
      internalDialogRef.current = node;
      if (typeof externalDialogRef === 'function') {
        externalDialogRef(node);
      } else if (externalDialogRef && typeof externalDialogRef === 'object') {
        externalDialogRef.current = node;
      }
    },
    [externalDialogRef]
  );

  // Register overlay in stack and apply portal scroll lock + inert background isolation.
  // Declared BEFORE useModalFocusTrap so cleanup clears inert before focus restoration runs.
  useEffect(() => {
    if (!isOpen) return undefined;

    const overlayHandle = registerActiveOverlay();
    activeOverlayRef.current = overlayHandle;

    const releaseScroll = isPortal && lockScroll ? acquireScrollLock() : null;
    const releaseInert = isPortal && portalRootRef.current
      ? acquireInertBackground(portalRootRef.current)
      : null;

    return () => {
      releaseInert?.();
      releaseScroll?.();
      overlayHandle.release();
      if (activeOverlayRef.current === overlayHandle) {
        activeOverlayRef.current = null;
      }
    };
  }, [isOpen, isPortal, lockScroll]);

  useModalFocusTrap({
    isOpen,
    containerRef: internalDialogRef,
    onEscape: onClose,
    canEscape,
    initialFocusRef,
    returnFocusRef,
    shouldRestoreFocus,
    isTopMost: () => (activeOverlayRef.current ? activeOverlayRef.current.isTopMost() : true),
    lockScroll: false,
  });

  if (!isOpen) {
    return null;
  }

  const handleBackdropClick = (event) => {
    if (!closeOnBackdrop) return;
    if (event.target === event.currentTarget) {
      onClose?.();
    }
  };

  const DialogTag = as;
  const dialogElement = (
    <DialogTag
      ref={setDialogRef}
      id={id}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      aria-label={ariaLabel}
      tabIndex={-1}
      className={className}
      style={style}
    >
      {children}
    </DialogTag>
  );

  if (!isPortal) {
    return dialogElement;
  }

  const portalContent = backdropAsContainer ? (
    <div
      ref={portalRootRef}
      data-v2-overlay-portal="true"
      className={backdropClassName}
      style={backdropStyle}
      onClick={handleBackdropClick}
    >
      {dialogElement}
    </div>
  ) : (
    <div ref={portalRootRef} data-v2-overlay-portal="true">
      {showBackdrop && (
        <div
          className={backdropClassName}
          style={backdropStyle}
          onClick={handleBackdropClick}
          aria-hidden="true"
        />
      )}
      {dialogElement}
    </div>
  );

  if (typeof document === 'undefined' || !document.body) {
    return portalContent;
  }

  return createPortal(portalContent, document.body);
};

export default V2OverlayShell;
