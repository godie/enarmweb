// src/services/AlertService.js
import { confirmAction, showSnackbar } from '../v2/services/feedbackBus';

const formatFeedbackMessage = (title, text) => {
  if (title && text) return `${title}: ${text}`;
  return text || title || '';
};

export function alertSuccess(title, text) {
  showSnackbar(formatFeedbackMessage(title, text), { variant: 'success' });
  return Promise.resolve({ isConfirmed: true });
}

export function alertError(title, text) {
  showSnackbar(formatFeedbackMessage(title, text), { variant: 'error' });
  return Promise.resolve({ isConfirmed: true });
}

export async function confirmDialog(title, text) {
  return confirmAction({
    title,
    text,
    confirmText: 'Sí, continuar',
    cancelText: 'Cancelar',
    destructive: true,
  });
}
