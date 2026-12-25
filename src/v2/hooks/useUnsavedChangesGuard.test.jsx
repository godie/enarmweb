import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useUnsavedChangesGuard, {
  UNSAVED_CHANGES_BLOCK_MESSAGE,
  UNSAVED_CHANGES_TITLE,
} from './useUnsavedChangesGuard';
import { confirmDialog } from '../../services/AlertService';

vi.mock('../../services/AlertService', () => ({
  confirmDialog: vi.fn(),
}));

describe('useUnsavedChangesGuard', () => {
  let mockHistory;
  let mockUnblock;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUnblock = vi.fn();
    mockHistory = {
      push: vi.fn(),
      block: vi.fn(() => mockUnblock),
    };
    confirmDialog.mockResolvedValue(true);
  });

  it('tracks dirty state via markDirty and clearDirty', () => {
    const { result } = renderHook(() => useUnsavedChangesGuard(mockHistory));

    expect(result.current.isDirtyRef.current).toBe(false);

    act(() => {
      result.current.markDirty();
    });
    expect(result.current.isDirtyRef.current).toBe(true);

    act(() => {
      result.current.clearDirty();
    });
    expect(result.current.isDirtyRef.current).toBe(false);
  });

  it('prevents beforeunload only when dirty and removes listener on unmount', () => {
    const { result, unmount } = renderHook(() => useUnsavedChangesGuard(mockHistory));

    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);

    act(() => {
      result.current.markDirty();
    });

    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);

    unmount();

    const afterUnmountEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(afterUnmountEvent);
    expect(afterUnmountEvent.defaultPrevented).toBe(false);
  });

  it('blocks history navigation when dirty and calls unblock on unmount', () => {
    const { result, unmount } = renderHook(() => useUnsavedChangesGuard(mockHistory));

    expect(mockHistory.block).toHaveBeenCalledTimes(1);
    const blockCallback = mockHistory.block.mock.calls[0][0];

    expect(blockCallback({ pathname: '/admin' }, 'PUSH')).toBeUndefined();

    act(() => {
      result.current.markDirty();
    });
    expect(blockCallback({ pathname: '/admin' }, 'PUSH')).toBe(UNSAVED_CHANGES_BLOCK_MESSAGE);

    act(() => {
      result.current.clearDirty();
    });
    expect(blockCallback({ pathname: '/admin' }, 'PUSH')).toBeUndefined();

    unmount();
    expect(mockUnblock).toHaveBeenCalledTimes(1);
  });

  it('handles histories where block is absent or returns no unblock function', () => {
    const historyWithoutBlock = { push: vi.fn() };
    const { unmount: unmountWithoutBlock } = renderHook(() =>
      useUnsavedChangesGuard(historyWithoutBlock)
    );
    expect(() => unmountWithoutBlock()).not.toThrow();

    const historyWithoutUnblock = {
      push: vi.fn(),
      block: vi.fn(() => undefined),
    };
    const { unmount: unmountWithoutUnblock } = renderHook(() =>
      useUnsavedChangesGuard(historyWithoutUnblock)
    );
    expect(historyWithoutUnblock.block).toHaveBeenCalledTimes(1);
    expect(() => unmountWithoutUnblock()).not.toThrow();
  });

  it('navigates immediately via confirmLeave when clean without opening confirmDialog', async () => {
    const { result } = renderHook(() => useUnsavedChangesGuard(mockHistory));

    let didLeave;
    await act(async () => {
      didLeave = await result.current.confirmLeave('/admin', '¿Salir sin guardar?');
    });

    expect(didLeave).toBe(true);
    expect(confirmDialog).not.toHaveBeenCalled();
    expect(mockHistory.push).toHaveBeenCalledWith('/admin');
  });

  it('stays on page and keeps dirty state when confirmLeave is cancelled', async () => {
    confirmDialog.mockResolvedValueOnce(false);
    const { result } = renderHook(() => useUnsavedChangesGuard(mockHistory));

    act(() => {
      result.current.markDirty();
    });

    let didLeave;
    await act(async () => {
      didLeave = await result.current.confirmLeave('/admin/casos/1', '¿Deseas salir sin guardar?');
    });

    expect(didLeave).toBe(false);
    expect(confirmDialog).toHaveBeenCalledWith(
      UNSAVED_CHANGES_TITLE,
      '¿Deseas salir sin guardar?'
    );
    expect(result.current.isDirtyRef.current).toBe(true);
    expect(mockHistory.push).not.toHaveBeenCalled();
  });

  it('clears dirty state and navigates when confirmLeave is confirmed', async () => {
    confirmDialog.mockResolvedValueOnce(true);
    const { result } = renderHook(() => useUnsavedChangesGuard(mockHistory));

    act(() => {
      result.current.markDirty();
    });

    let didLeave;
    await act(async () => {
      didLeave = await result.current.confirmLeave('/admin/examenes', '¿Deseas salir sin guardar?');
    });

    expect(didLeave).toBe(true);
    expect(confirmDialog).toHaveBeenCalledWith(
      UNSAVED_CHANGES_TITLE,
      '¿Deseas salir sin guardar?'
    );
    expect(result.current.isDirtyRef.current).toBe(false);
    expect(mockHistory.push).toHaveBeenCalledWith('/admin/examenes');
  });

  it('skips history.push if unmounted while confirmDialog is pending', async () => {
    let resolveConfirm;
    confirmDialog.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveConfirm = resolve;
        })
    );

    const { result, unmount } = renderHook(() => useUnsavedChangesGuard(mockHistory));

    act(() => {
      result.current.markDirty();
    });

    let leavePromise;
    act(() => {
      leavePromise = result.current.confirmLeave('/admin', '¿Deseas salir sin guardar?');
    });

    unmount();

    let didLeave;
    await act(async () => {
      resolveConfirm(true);
      didLeave = await leavePromise;
    });

    expect(didLeave).toBe(false);
    expect(mockHistory.push).not.toHaveBeenCalled();
  });
});
