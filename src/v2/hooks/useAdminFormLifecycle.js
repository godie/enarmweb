import { useCallback, useEffect, useState } from 'react';
import useUnsavedChangesGuard from './useUnsavedChangesGuard';

export default function useAdminFormLifecycle(
  history,
  { initialLoading = false, readOnly = false } = {}
) {
  const [loading, setLoading] = useState(initialLoading);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [isDirtyState, setIsDirtyState] = useState(false);

  const {
    isDirtyRef,
    markDirty: markGuardDirty,
    clearDirty: clearGuardDirty,
    confirmLeave: confirmGuardLeave,
  } = useUnsavedChangesGuard(history);

  useEffect(() => {
    if (readOnly) {
      clearGuardDirty();
    }
  }, [clearGuardDirty, readOnly]);

  const markDirty = useCallback(() => {
    if (readOnly) return;
    markGuardDirty();
    setIsDirtyState(true);
  }, [markGuardDirty, readOnly]);

  const clearDirty = useCallback(() => {
    clearGuardDirty();
    setIsDirtyState(false);
  }, [clearGuardDirty]);

  const confirmLeave = useCallback(
    async (to, message) => {
      if (readOnly) {
        history?.push?.(to);
        return true;
      }
      const wasDirty = isDirtyRef.current;
      const left = await confirmGuardLeave(to, message);
      if (left && wasDirty) {
        setIsDirtyState(false);
      }
      return left;
    },
    [confirmGuardLeave, history, isDirtyRef, readOnly]
  );

  const dismissSaveError = useCallback(() => {
    setSaveError(null);
  }, []);

  return {
    loading,
    setLoading,
    saving,
    setSaving,
    loadError,
    setLoadError,
    saveError,
    setSaveError,
    dismissSaveError,
    isDirty: readOnly ? false : isDirtyState,
    isDirtyRef,
    markDirty,
    clearDirty,
    confirmLeave,
  };
}
