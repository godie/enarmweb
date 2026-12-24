import { useCallback, useEffect, useRef } from 'react';
import { confirmDialog } from '../../services/AlertService';

export const UNSAVED_CHANGES_TITLE = 'Cambios sin guardar';
export const UNSAVED_CHANGES_BLOCK_MESSAGE =
  'Tienes cambios sin guardar. ¿Deseas salir de esta página?';

export default function useUnsavedChangesGuard(history) {
  const isDirtyRef = useRef(false);
  const isMountedRef = useRef(true);

  const markDirty = useCallback(() => {
    isDirtyRef.current = true;
  }, []);

  const clearDirty = useCallback(() => {
    isDirtyRef.current = false;
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const handleBeforeUnload = (event) => {
      if (!isDirtyRef.current) return undefined;
      event.preventDefault();
      event.returnValue = '';
      return '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  useEffect(() => {
    if (typeof history?.block !== 'function') return undefined;
    const unblock = history.block(() => {
      if (!isDirtyRef.current) return undefined;
      return UNSAVED_CHANGES_BLOCK_MESSAGE;
    });
    return () => {
      if (typeof unblock === 'function') unblock();
    };
  }, [history]);

  const confirmLeave = useCallback(
    async (to, message) => {
      if (isDirtyRef.current) {
        const confirmed = await confirmDialog(
          UNSAVED_CHANGES_TITLE,
          message || UNSAVED_CHANGES_BLOCK_MESSAGE
        );
        if (!isMountedRef.current || !confirmed) return false;
      }
      if (!isMountedRef.current) return false;
      isDirtyRef.current = false;
      history?.push?.(to);
      return true;
    },
    [history]
  );

  return {
    isDirtyRef,
    markDirty,
    clearDirty,
    confirmLeave,
  };
}
