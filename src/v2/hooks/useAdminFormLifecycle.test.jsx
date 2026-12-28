import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useAdminFormLifecycle from './useAdminFormLifecycle';
import { confirmDialog } from '../../services/AlertService';

vi.mock('../../services/AlertService', () => ({
  confirmDialog: vi.fn(),
}));

describe('useAdminFormLifecycle', () => {
  let mockHistory;

  beforeEach(() => {
    vi.clearAllMocks();
    mockHistory = {
      push: vi.fn(),
      block: vi.fn(() => vi.fn()),
    };
    confirmDialog.mockResolvedValue(true);
  });

  it('manages loading, saving, loadError, saveError, and reactive isDirty state', () => {
    const { result } = renderHook(() =>
      useAdminFormLifecycle(mockHistory, { initialLoading: true })
    );

    expect(result.current.loading).toBe(true);
    expect(result.current.saving).toBe(false);
    expect(result.current.loadError).toBeNull();
    expect(result.current.saveError).toBeNull();
    expect(result.current.isDirty).toBe(false);

    act(() => {
      result.current.setLoading(false);
      result.current.markDirty();
      result.current.setSaveError('Error al guardar');
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.isDirty).toBe(true);
    expect(result.current.isDirtyRef.current).toBe(true);
    expect(result.current.saveError).toBe('Error al guardar');

    act(() => {
      result.current.dismissSaveError();
    });
    expect(result.current.saveError).toBeNull();
    expect(result.current.isDirty).toBe(true);

    act(() => {
      result.current.clearDirty();
    });
    expect(result.current.isDirty).toBe(false);
    expect(result.current.isDirtyRef.current).toBe(false);
  });

  it('never marks dirty or prompts on leave in readOnly mode', async () => {
    const { result } = renderHook(() =>
      useAdminFormLifecycle(mockHistory, { readOnly: true })
    );

    act(() => {
      result.current.markDirty();
    });
    expect(result.current.isDirty).toBe(false);
    expect(result.current.isDirtyRef.current).toBe(false);

    let left;
    await act(async () => {
      left = await result.current.confirmLeave('/admin/questions', '¿Salir?');
    });

    expect(left).toBe(true);
    expect(confirmDialog).not.toHaveBeenCalled();
    expect(mockHistory.push).toHaveBeenCalledWith('/admin/questions');
  });

  it('clears reactive isDirty when confirmLeave is confirmed', async () => {
    const { result } = renderHook(() => useAdminFormLifecycle(mockHistory));

    act(() => {
      result.current.markDirty();
    });
    expect(result.current.isDirty).toBe(true);

    confirmDialog.mockResolvedValueOnce(false);
    await act(async () => {
      await result.current.confirmLeave('/admin/flashcards', '¿Salir?');
    });
    expect(result.current.isDirty).toBe(true);
    expect(mockHistory.push).not.toHaveBeenCalled();

    confirmDialog.mockResolvedValueOnce(true);
    await act(async () => {
      await result.current.confirmLeave('/admin/flashcards', '¿Salir?');
    });
    expect(result.current.isDirty).toBe(false);
    expect(mockHistory.push).toHaveBeenCalledWith('/admin/flashcards');
  });
});
