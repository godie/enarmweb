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

const ENGLISH_RAILS_PATTERNS = [
  {
    pattern: /param is missing/i,
    message: 'Faltan datos obligatorios en la solicitud. Verifica el formulario e inténtalo de nuevo.',
  },
  {
    pattern: /couldn't find/i,
    message: 'No se encontró la información solicitada.',
  },
  {
    pattern: /\bnot found\b/i,
    message: 'No se encontró la información solicitada.',
  },
];

const RAW_ENGLISH_HTTP_PATTERN = /^(unauthorized|forbidden|bad request|too many requests|internal server error|unprocessable (entity|content)|service unavailable|not acceptable|method not allowed)$/i;
const FRAMEWORK_LEAK_PATTERN = /(ActiveRecord::|ActionController::|PG::|Mysql2::|NoMethodError|NameError|RuntimeError)/;

/**
 * Intercepta excepciones en inglés de Rails y tokens internos (como current_password)
 * para reemplazarlos por mensajes claros en español.
 */
export const sanitizeErrorMessage = (rawMessage, fallback = 'No se pudo completar la solicitud. Inténtalo de nuevo.') => {
  if (typeof rawMessage !== 'string') return fallback;
  const trimmed = rawMessage.trim();
  if (!trimmed) return fallback;

  if (/current_password/i.test(trimmed)) {
    if (/(invalid|incorrect|incorrecta|wrong|mismatch|no coincide)/i.test(trimmed)) {
      return 'La contraseña actual es incorrecta.';
    }
    if (/(missing|required|blank|empty|obligatori|requerid)/i.test(trimmed)) {
      return 'Ingresa tu contraseña actual para continuar.';
    }
    return 'Verifica tu contraseña actual e inténtalo de nuevo.';
  }

  for (const { pattern, message } of ENGLISH_RAILS_PATTERNS) {
    if (pattern.test(trimmed)) {
      return message;
    }
  }

  if (RAW_ENGLISH_HTTP_PATTERN.test(trimmed) || FRAMEWORK_LEAK_PATTERN.test(trimmed)) {
    return fallback;
  }

  return trimmed;
};

/**
 * Distingue el tipo de fallo de una request para poder explicar al usuario
 * que paso, en vez de mostrar siempre "error al cargar".
 *
 * - 5xx: problema del servidor (puede ser temporal, conviene reintentar)
 * - 401/403: la sesion no es valida o no hay permisos
 * - sin respuesta: fallo de red (sin internet, servidor caido, CORS)
 */
export const getErrorMessage = (err, fallback = 'No se pudo cargar la información.', options = {}) => {
  if (!err?.response) {
    return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
  }

  const status = err.response.status;

  if (status === 429) {
    return getRateLimitMessage(err);
  }

  if (status >= 500) {
    return 'El servidor tuvo un problema al procesar la solicitud. Inténtalo de nuevo en un momento.';
  }

  if (status === 401) {
    if (options.unauthorizedMessage) {
      return sanitizeErrorMessage(err?.response?.data?.error, options.unauthorizedMessage);
    }
    return 'Tu sesión expiró. Inicia sesión de nuevo.';
  }

  if (status === 403) {
    return 'No tienes permisos para ver esta información.';
  }

  if (status === 404) {
    return 'No se encontró la información solicitada.';
  }

  return sanitizeErrorMessage(err?.response?.data?.error, fallback);
};

/**
 * Indica si el fallo conviene reintentar (5xx o error de red).
 */
export const isRetryable = (err) => {
  const status = err?.response?.status;
  return !status || status >= 500;
};
