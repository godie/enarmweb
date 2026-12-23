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

export const DEFAULT_ERROR_MESSAGE = 'No se pudo completar la solicitud. Inténtalo de nuevo.';

export const ERROR_CODE_MESSAGES = {
  parameter_missing: 'Faltan datos requeridos para completar la solicitud.',
  record_not_found: 'No se encontró la información solicitada.',
  internal_error: 'El servidor tuvo un problema al procesar la solicitud. Inténtalo de nuevo en un momento.',
  service_unavailable: 'El servicio no está disponible temporalmente. Inténtalo de nuevo más tarde.',
  unauthorized: 'Tu sesión expiró. Inicia sesión de nuevo.',
  forbidden: 'No tienes permisos para realizar esta acción.',
  rate_limited: RATE_LIMIT_MESSAGE,
  invalid_credentials: 'Correo o contraseña incorrectos. Revisa tus datos e intenta de nuevo.',
  email_taken: 'Ese correo ya está registrado.',
  username_taken: 'Ese nombre de usuario ya está en uso.',
  username_invalid: 'El nombre de usuario no tiene un formato válido.',
  username_cooldown: 'El nombre de usuario solo se puede cambiar una vez cada 30 días.',
  current_password_required: 'Debes confirmar tu contraseña actual.',
  current_password_invalid: 'La contraseña actual no tiene un formato válido.',
  current_password_incorrect: 'La contraseña actual es incorrecta.',
  password_too_short: 'La nueva contraseña debe tener al menos 6 caracteres.',
  password_too_long: 'La nueva contraseña es demasiado larga. Usa entre 6 y 72 caracteres.',
  password_mismatch: 'La confirmación de contraseña no coincide.',
  password_confirmation_mismatch: 'La confirmación de contraseña no coincide.',
  reset_token_invalid: 'El enlace de recuperación es inválido o expiró. Solicita uno nuevo.',
  reset_token_expired: 'El enlace de recuperación expiró. Solicita uno nuevo.',
  token_invalid: 'El enlace de recuperación es inválido o expiró. Solicita uno nuevo.',
  token_expired: 'El enlace de recuperación expiró. Solicita uno nuevo.',
  exam_not_found: 'No se encontró el simulacro solicitado.',
  exam_unavailable: 'Este simulacro no está disponible en este momento.',
  exam_empty: 'Este simulacro aún no tiene preguntas disponibles.',
  exam_already_completed: 'Este simulacro ya fue completado.',
  category_in_use: 'La especialidad tiene contenido asociado y no se puede eliminar.',
  category_taken: 'Ya existe una especialidad con ese nombre.',
  ai_not_configured: 'El servicio de IA no está configurado en este momento.',
  ai_connection_failed: 'No se pudo conectar con el proveedor de IA. Revisa la configuración e inténtalo de nuevo.',
  ai_provider_invalid: 'El proveedor de IA seleccionado no es válido.',
  google_token_required: 'No se pudo completar el inicio de sesión con Google.',
  google_token_invalid: 'No se pudo validar tu sesión con Google. Inténtalo de nuevo.',
  facebook_token_required: 'No se pudo completar el inicio de sesión con Facebook.',
  facebook_token_invalid: 'No se pudo validar tu sesión con Facebook. Inténtalo de nuevo.',
  validation_failed: 'Revisa los datos ingresados e inténtalo de nuevo.',
  invalid_answers: 'Las respuestas enviadas no son válidas. Inténtalo de nuevo.',
  duplicate_answer: 'Ya registraste una respuesta para una de las preguntas de este examen.',
};

const ERROR_CODE_FIELD_MAP = {
  current_password_required: { field: 'current_password', message: ERROR_CODE_MESSAGES.current_password_required },
  current_password_invalid: { field: 'current_password', message: ERROR_CODE_MESSAGES.current_password_invalid },
  current_password_incorrect: { field: 'current_password', message: 'La contraseña actual no coincide con tu cuenta.' },
  password_too_short: { field: 'password', message: ERROR_CODE_MESSAGES.password_too_short },
  password_too_long: { field: 'password', message: ERROR_CODE_MESSAGES.password_too_long },
  password_mismatch: { field: 'password_confirmation', message: ERROR_CODE_MESSAGES.password_mismatch },
  password_confirmation_mismatch: { field: 'password_confirmation', message: ERROR_CODE_MESSAGES.password_confirmation_mismatch },
  username_taken: { field: 'username', message: ERROR_CODE_MESSAGES.username_taken },
  username_invalid: { field: 'username', message: ERROR_CODE_MESSAGES.username_invalid },
  username_cooldown: { field: 'username', message: ERROR_CODE_MESSAGES.username_cooldown },
  email_taken: { field: 'email', message: ERROR_CODE_MESSAGES.email_taken },
};

const KNOWN_FIELD_FALLBACKS = {
  current_password: 'Verifica tu contraseña actual.',
  password: 'Revisa la nueva contraseña. Usa entre 6 y 72 caracteres.',
  password_confirmation: 'La confirmación de contraseña no coincide.',
  username: 'Revisa el nombre de usuario ingresado.',
  email: 'Revisa el correo electrónico ingresado.',
  name: 'Revisa el nombre ingresado.',
};

/**
 * Extrae un mapa sanitizado `{ [campo]: mensajeEnEspanol }` a partir de
 * códigos de error conocidos o claves de campo reconocidas, sin exponer
 * cadenas crudas del servidor.
 */
export const getFieldErrors = (err) => {
  const fieldErrors = {};
  const data = err?.response?.data;
  if (!data || typeof data !== 'object') return fieldErrors;

  const errorCode = data.error_code;
  if (typeof errorCode === 'string' && Object.prototype.hasOwnProperty.call(ERROR_CODE_FIELD_MAP, errorCode)) {
    const mapped = ERROR_CODE_FIELD_MAP[errorCode];
    fieldErrors[mapped.field] = mapped.message;
  }

  const rawFieldMap = (data.field_errors && typeof data.field_errors === 'object' && !Array.isArray(data.field_errors))
    ? data.field_errors
    : (data.errors && typeof data.errors === 'object' && !Array.isArray(data.errors) ? data.errors : null);

  if (rawFieldMap) {
    Object.entries(rawFieldMap).forEach(([field, rawValue]) => {
      if (!Object.prototype.hasOwnProperty.call(KNOWN_FIELD_FALLBACKS, field)) return;
      if (fieldErrors[field]) return;
      const candidates = Array.isArray(rawValue) ? rawValue : [rawValue];
      const matchedCode = candidates.find(
        (item) => typeof item === 'string' && Object.prototype.hasOwnProperty.call(ERROR_CODE_MESSAGES, item)
      );
      fieldErrors[field] = matchedCode ? ERROR_CODE_MESSAGES[matchedCode] : KNOWN_FIELD_FALLBACKS[field];
    });
  }

  return fieldErrors;
};

/**
 * Resuelve el mensaje de error normalizado por el interceptor o calcula uno
 * seguro en español como respaldo.
 */
export const resolveApiError = (err, fallback = DEFAULT_ERROR_MESSAGE) => {
  if (
    typeof err?.userMessage === 'string'
    && err.userMessage.trim()
    && err.userMessage !== DEFAULT_ERROR_MESSAGE
  ) {
    return err.userMessage;
  }
  return getErrorMessage(err, fallback);
};

/**
 * Distingue el tipo de fallo de una request para poder explicar al usuario
 * que paso, en vez de mostrar siempre "error al cargar".
 *
 * Prioriza códigos estructurados (`error_code`) del backend y nunca expone
 * cadenas crudas o técnicas de `err.response.data.error` a la interfaz.
 */
export const getErrorMessage = (err, fallback = 'No se pudo cargar la información.') => {
  const status = err?.response?.status;

  if (!status) {
    return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
  }

  if (status === 429) {
    return getRateLimitMessage(err);
  }

  const errorCode = err?.response?.data?.error_code;
  if (typeof errorCode === 'string' && Object.prototype.hasOwnProperty.call(ERROR_CODE_MESSAGES, errorCode)) {
    return ERROR_CODE_MESSAGES[errorCode];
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

  if (status === 409) {
    return 'No se pudo completar la acción por un conflicto con los datos existentes.';
  }

  return fallback;
};

/**
 * Indica si el fallo conviene reintentar (5xx o error de red).
 */
export const isRetryable = (err) => {
  const status = err?.response?.status;
  return !status || status >= 500;
};
