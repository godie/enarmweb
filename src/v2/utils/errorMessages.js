/**
 * Distingue el tipo de fallo de una request para poder explicar al usuario
 * que paso, en vez de mostrar siempre "error al cargar".
 *
 * - 5xx: problema del servidor (puede ser temporal, conviene reintentar)
 * - 401/403: la sesion no es valida o no hay permisos
 * - sin respuesta: fallo de red (sin internet, servidor caido, CORS)
 */
export const getErrorMessage = (err, fallback = 'No se pudo cargar la información.') => {
  const status = err?.response?.status;

  if (!status) {
    return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
  }

  if (status >= 500) {
    return 'El servidor tuvo un problema al procesar la solicitud. Inténtalo de nuevo en un momento.';
  }

  if (status === 401) {
    return 'Tu sesión expiró. Inicia sesión de nuevo.';
  }

  if (status === 403) {
    return 'No tienes permisos para ver esta información.';
  }

  if (status === 404) {
    return 'No se encontró la información solicitada.';
  }

  return err?.response?.data?.error || fallback;
};

/**
 * Indica si el fallo conviene reintentar (5xx o error de red).
 */
export const isRetryable = (err) => {
  const status = err?.response?.status;
  return !status || status >= 500;
};
