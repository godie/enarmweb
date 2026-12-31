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
  email_invalid: 'Ingresa un correo electrónico válido.',
  current_password_required: 'Debes confirmar tu contraseña actual.',
  current_password_invalid: 'La contraseña actual no tiene un formato válido.',
  current_password_incorrect: 'La contraseña actual es incorrecta.',
  password_same_as_current: 'La nueva contraseña debe ser distinta a la actual.',
  password_too_short: 'La contraseña debe tener al menos 6 caracteres.',
  password_too_long: 'La contraseña es demasiado larga. Usa menos caracteres.',
  password_required: 'La contraseña es obligatoria.',
  password_invalid: 'La contraseña no tiene un formato válido.',
  password_confirmation_mismatch: 'La confirmación de contraseña no coincide.',
  username_taken: 'Este nombre de usuario ya está en uso.',
  username_invalid: 'El usuario debe tener entre 3 y 30 caracteres y usar solo letras, números, _ y .',
  username_cooldown: 'Solo puedes cambiar tu nombre de usuario una vez cada 30 días.',
  category_in_use: 'La especialidad tiene contenido asociado y no se puede eliminar.',
  google_token_required: 'No se pudo completar el inicio de sesión con Google.',
  google_token_invalid: 'No se pudo validar tu sesión con Google. Inténtalo de nuevo.',
  facebook_token_required: 'No se pudo completar el inicio de sesión con Facebook.',
  facebook_token_invalid: 'No se pudo validar tu sesión con Facebook. Inténtalo de nuevo.',
  validation_failed: 'Revisa los datos ingresados e inténtalo de nuevo.',
  invalid_answers: 'Las respuestas enviadas no son válidas. Inténtalo de nuevo.',
  duplicate_answer: 'Ya registraste una respuesta para una de las preguntas de este examen.',
  invalid_key: 'Cada pregunta debe tener una sola respuesta correcta confirmada.',
  invalid_transition: 'No se puede cambiar el estado a borrador desde publicado.',
  ai_api_key_required_on_endpoint_change: 'Debes ingresar una clave de API al cambiar el proveedor o la URL base.',
  pending_flashcard_cap_exceeded: 'Has alcanzado el límite de 50 flashcards pendientes de aprobación.',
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
 * Mapea `field_errors` estructurados del backend a mensajes en español por campo.
 * Nunca expone cadenas crudas ni códigos no reconocidos en la interfaz.
 */
export const getFieldErrors = (err) => {
  const raw = err?.response?.data?.field_errors;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const mapped = {};
  Object.entries(raw).forEach(([field, code]) => {
    if (typeof code === 'string' && Object.prototype.hasOwnProperty.call(ERROR_CODE_MESSAGES, code)) {
      mapped[field] = ERROR_CODE_MESSAGES[code];
    }
  });
  return mapped;
};

/**
 * Indica si el fallo conviene reintentar (5xx o error de red).
 */
export const isRetryable = (err) => {
  const status = err?.response?.status;
  return !status || status >= 500;
};
