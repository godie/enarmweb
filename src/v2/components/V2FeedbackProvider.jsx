import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  confirmAction,
  showSnackbar as emitSnackbar,
  subscribeConfirm,
  subscribeSnackbar,
} from '../services/feedbackBus';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const FeedbackContext = createContext({
  showSnackbar: emitSnackbar,
  dismissSnackbar: () => {},
  confirm: confirmAction,
});

export const useFeedback = () => useContext(FeedbackContext);

export const V2FeedbackProvider = ({ children }) => {
  const [snackbar, setSnackbar] = useState(null);
  const [dialog, setDialog] = useState(null);
  const timerRef = useRef(null);
  const cancelBtnRef = useRef(null);
  const dialogRef = useRef(null);
  const pendingDialogRef = useRef(null);

  const dismissSnackbar = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setSnackbar(null);
  }, []);

  const displaySnackbar = useCallback((payload) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setSnackbar(payload);
    if (payload.duration > 0) {
      timerRef.current = setTimeout(() => {
        setSnackbar((current) => (current?.id === payload.id ? null : current));
        timerRef.current = null;
      }, payload.duration);
    }
  }, []);

  useEffect(() => {
    const unsubSnackbar = subscribeSnackbar(displaySnackbar);
    const unsubConfirm = subscribeConfirm((request) => {
      pendingDialogRef.current = request;
      setDialog(request);
    });
    return () => {
      unsubSnackbar();
      unsubConfirm();
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [displaySnackbar]);

  useEffect(() => {
    if (!snackbar) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !dialog) {
        dismissSnackbar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [snackbar, dialog, dismissSnackbar]);

  const resolveDialog = useCallback((confirmed) => {
    const request = pendingDialogRef.current;
    if (!request) return;
    pendingDialogRef.current = null;
    if (request.resolve) {
      request.resolve(confirmed);
    }
    setDialog(null);
  }, []);

  useEffect(() => {
    if (!dialog) return undefined;
    const previousFocus = document.activeElement;
    cancelBtnRef.current?.focus();
    const getFocusable = () => Array.from(dialogRef.current?.querySelectorAll(FOCUSABLE_SELECTOR) || []);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        resolveDialog(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current?.focus?.();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!dialogRef.current?.contains(active)) {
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
      previousFocus?.focus?.();
    };
  }, [dialog, resolveDialog]);

  const contextValue = useMemo(
    () => ({
      showSnackbar: emitSnackbar,
      dismissSnackbar,
      confirm: confirmAction,
    }),
    [dismissSnackbar]
  );

  const snackbarRole = snackbar?.variant === 'error' ? 'alert' : 'status';

  return (
    <FeedbackContext.Provider value={contextValue}>
      {children}

      {snackbar && (
        <div
          className={`v2-snackbar v2-snackbar--${snackbar.variant}`}
          role={snackbarRole}
          aria-live={snackbarRole === 'alert' ? 'assertive' : 'polite'}
        >
          <span className='v2-snackbar-message'>{snackbar.message}</span>
          <button
            type='button'
            className='v2-snackbar-action'
            onClick={dismissSnackbar}
          >
            {snackbar.actionLabel}
          </button>
        </div>
      )}

      {dialog && (
        <div
          className='v2-confirm-backdrop'
          role='presentation'
          onClick={(e) => {
            if (e.target === e.currentTarget) resolveDialog(false);
          }}
        >
          <div
            ref={dialogRef}
            className='v2-confirm-dialog'
            role='dialog'
            aria-modal='true'
            aria-labelledby='v2-confirm-dialog-title'
            aria-describedby={dialog.text ? 'v2-confirm-dialog-desc' : undefined}
            tabIndex={-1}
          >
            <div className='v2-confirm-dialog-icon' aria-hidden='true'>
              <i className='material-icons'>warning_amber</i>
            </div>
            <h2 id='v2-confirm-dialog-title' className='v2-title-large v2-m-0'>
              {dialog.title}
            </h2>
            {dialog.text && (
              <p id='v2-confirm-dialog-desc' className='v2-body-medium v2-confirm-dialog-text'>
                {dialog.text}
              </p>
            )}
            <div className='v2-confirm-dialog-actions'>
              <button
                ref={cancelBtnRef}
                type='button'
                className='v2-btn-tonal'
                onClick={() => resolveDialog(false)}
              >
                {dialog.cancelText}
              </button>
              <button
                type='button'
                className={dialog.destructive ? 'v2-btn-filled v2-btn-danger' : 'v2-btn-filled'}
                onClick={() => resolveDialog(true)}
              >
                {dialog.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
};

export default V2FeedbackProvider;
