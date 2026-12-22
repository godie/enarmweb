// src/services/AlertService.js
import Swal from 'sweetalert2/dist/sweetalert2.js';
import 'sweetalert2/dist/sweetalert2.css';
import '../v2/styles/v2-theme.css';

const THEMED_SWAL_OPTIONS = {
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

export function alertSuccess(title, text) {
  return Swal.fire({
    ...THEMED_SWAL_OPTIONS,
    icon: 'success',
    title,
    text,
  });
}

export function alertError(title, text) {
  return Swal.fire({
    ...THEMED_SWAL_OPTIONS,
    icon: 'error',
    title,
    text,
  });
}

export async function confirmDialog(title, text) {
  const result = await Swal.fire({
    ...THEMED_SWAL_OPTIONS,
    title,
    text,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Sí, continuar',
    cancelButtonText: 'Cancelar',
  });
  return result.isConfirmed;
}
