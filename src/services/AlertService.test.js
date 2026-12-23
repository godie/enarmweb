import { vi, describe, beforeEach, it, expect } from 'vitest';
import { alertSuccess, alertError, confirmDialog } from './AlertService';
import * as feedbackBus from '../v2/services/feedbackBus';

vi.mock('../v2/services/feedbackBus', () => ({
  showSnackbar: vi.fn(),
  confirmAction: vi.fn(),
}));

describe('AlertService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('alertSuccess', () => {
    it('shows a non-blocking success snackbar', async () => {
      const result = await alertSuccess('Success!', 'Operation completed successfully.');
      expect(feedbackBus.showSnackbar).toHaveBeenCalledWith(
        'Success!: Operation completed successfully.',
        { variant: 'success' }
      );
      expect(result).toEqual({ isConfirmed: true });
    });
  });

  describe('alertError', () => {
    it('shows a non-blocking error snackbar', async () => {
      const result = await alertError('Error!', 'An error occurred.');
      expect(feedbackBus.showSnackbar).toHaveBeenCalledWith(
        'Error!: An error occurred.',
        { variant: 'error' }
      );
      expect(result).toEqual({ isConfirmed: true });
    });
  });

  describe('confirmDialog', () => {
    it('delegates to theme-aware confirmAction', async () => {
      feedbackBus.confirmAction.mockResolvedValue(true);
      const confirmed = await confirmDialog('Eliminar', '¿Seguro?');
      expect(feedbackBus.confirmAction).toHaveBeenCalledWith({
        title: 'Eliminar',
        text: '¿Seguro?',
        confirmText: 'Sí, continuar',
        cancelText: 'Cancelar',
        destructive: true,
      });
      expect(confirmed).toBe(true);
    });
  });
});
