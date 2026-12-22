import { vi, describe, beforeEach, it, expect } from "vitest";
import Swal from 'sweetalert2/dist/sweetalert2.js';
import { alertSuccess, alertError, confirmDialog } from './AlertService';

vi.mock('sweetalert2/dist/sweetalert2.js', () => ({
  default: {
    fire: vi.fn(),
  }
}));

const EXPECTED_THEME_OPTIONS = {
  buttonsStyling: false,
  customClass: {
    container: 'v2-swal-container',
    popup: 'v2-swal-popup',
    title: 'v2-swal-title',
    htmlContainer: 'v2-swal-html',
    actions: 'v2-swal-actions',
    confirmButton: 'v2-swal-confirm',
    cancelButton: 'v2-swal-cancel',
  },
};

describe('AlertService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('alertSuccess', () => {
    it('should call Swal.fire with themed options, success type, and given title/text', () => {
      const title = 'Success!';
      const text = 'Operation completed successfully.';
      alertSuccess(title, text);
      expect(Swal.fire).toHaveBeenCalledTimes(1);
      expect(Swal.fire).toHaveBeenCalledWith({
        ...EXPECTED_THEME_OPTIONS,
        icon: 'success',
        title,
        text,
      });
    });
  });

  describe('alertError', () => {
    it('should call Swal.fire with themed options, error type, and given title/text', () => {
      const title = 'Error!';
      const text = 'An error occurred.';
      alertError(title, text);
      expect(Swal.fire).toHaveBeenCalledTimes(1);
      expect(Swal.fire).toHaveBeenCalledWith({
        ...EXPECTED_THEME_OPTIONS,
        icon: 'error',
        title,
        text,
      });
    });
  });

  describe('confirmDialog', () => {
    it('should call Swal.fire with themed classes instead of hardcoded hex button colors', async () => {
      Swal.fire.mockResolvedValueOnce({ isConfirmed: true });
      const confirmed = await confirmDialog('¿Eliminar?', 'Esta acción no se puede deshacer.');
      expect(confirmed).toBe(true);
      expect(Swal.fire).toHaveBeenCalledTimes(1);
      const callArgs = Swal.fire.mock.calls[0][0];
      expect(callArgs).toEqual({
        ...EXPECTED_THEME_OPTIONS,
        title: '¿Eliminar?',
        text: 'Esta acción no se puede deshacer.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, continuar',
        cancelButtonText: 'Cancelar',
      });
      expect(callArgs.confirmButtonColor).toBeUndefined();
      expect(callArgs.cancelButtonColor).toBeUndefined();
    });
  });
});
