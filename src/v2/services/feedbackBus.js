// Imperative bridge between non-React services (Util, AlertService) and V2FeedbackProvider.

const snackbarListeners = new Set();
const confirmListeners = new Set();

export const subscribeSnackbar = (listener) => {
  snackbarListeners.add(listener);
  return () => snackbarListeners.delete(listener);
};

export const subscribeConfirm = (listener) => {
  confirmListeners.add(listener);
  return () => confirmListeners.delete(listener);
};

export const showSnackbar = (message, options = {}) => {
  const text = typeof message === 'string' ? message.trim() : '';
  if (!text) return;

  const payload = {
    id: Date.now() + Math.random(),
    message: text,
    variant: options.variant || 'info',
    actionLabel: options.actionLabel || 'Cerrar',
    duration: typeof options.duration === 'number' ? options.duration : 5000,
  };

  snackbarListeners.forEach((listener) => listener(payload));
};

export const confirmAction = ({
  title = 'Confirmar acción',
  text = '',
  confirmText = 'Sí, continuar',
  cancelText = 'Cancelar',
  destructive = true,
} = {}) => {
  if (confirmListeners.size === 0) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    const request = {
      title,
      text,
      confirmText,
      cancelText,
      destructive,
      resolve,
    };
    const [firstListener] = confirmListeners;
    firstListener(request);
  });
};
