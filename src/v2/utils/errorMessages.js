export const RATE_LIMIT_MESSAGE = 'Demasiados intentos, espera un momento e intenta de nuevo';

const readHeader = (headers, name) => {
  if (!headers) return null;
  if (typeof headers.get === 'function') {
    return headers.get(name) ?? headers.get(name.toLowerCase()) ?? null;
  }
  const target = name.toLowerCase();
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === target);
  return key ? headers[key] : null;
};

export const getRetryAfterSeconds = (err) => {
  const raw = readHeader(err?.response?.headers, 'retry-after');
  if (raw == null || raw === '') return null;
  const value = String(raw).trim();
  if (!/^\d+$/.test(value)) return null;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 1) return null;
  return seconds;
};

export const getRateLimitMessage = (err) => {
  if (err?.response?.status !== 429) return null;
  const seconds = getRetryAfterSeconds(err);
  if (seconds == null) return RATE_LIMIT_MESSAGE;
  return `${RATE_LIMIT_MESSAGE} en ${seconds} ${seconds === 1 ? 'segundo' : 'segundos'}.`;
};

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

  if (status === 429) {
    return getRateLimitMessage(err);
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
