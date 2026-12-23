import { describe, it, expect } from 'vitest';
import { getErrorMessage, getFieldErrors, isRetryable, resolveApiError } from './errorMessages';

describe('getErrorMessage', () => {
  it('explains a network failure (no response)', () => {
    const err = new Error('Network Error');
    expect(getErrorMessage(err)).toMatch(/conectar con el servidor/i);
  });

  it('explains a server error (5xx)', () => {
    const err = { response: { status: 500 } };
    expect(getErrorMessage(err)).toMatch(/servidor tuvo un problema/i);
  });

  it('explains an expired session (401)', () => {
    const err = { response: { status: 401 } };
    expect(getErrorMessage(err)).toMatch(/sesión expiró/i);
  });

  it('explains missing permissions (403)', () => {
    const err = { response: { status: 403 } };
    expect(getErrorMessage(err)).toMatch(/permisos/i);
  });

  it('explains a missing resource (404)', () => {
    const err = { response: { status: 404 } };
    expect(getErrorMessage(err)).toMatch(/no se encontró/i);
  });

  it('maps structured backend error_code to Spanish copy', () => {
    const err = {
      response: {
        status: 400,
        data: { error_code: 'parameter_missing', error: 'param is missing or the value is empty: category' },
      },
    };
    expect(getErrorMessage(err)).toBe('Faltan datos requeridos para completar la solicitud.');
  });

  it('maps current_password_incorrect error_code to Spanish copy', () => {
    const err = {
      response: {
        status: 403,
        data: { error_code: 'current_password_incorrect', error: 'current_password incorrecta' },
      },
    };
    expect(getErrorMessage(err)).toBe('La contraseña actual es incorrecta.');
  });

  it('blocks raw unrecognized backend error strings and returns fallback', () => {
    const err = {
      response: {
        status: 422,
        data: { error: 'ActiveRecord::RecordInvalid: Validation failed: Name can not be blank' },
      },
    };
    expect(getErrorMessage(err, 'No se pudo guardar.')).toBe('No se pudo guardar.');
  });

  it('falls back when there is no specific message', () => {
    const err = { response: { status: 422, data: {} } };
    expect(getErrorMessage(err, 'No se pudo cargar')).toBe('No se pudo cargar');
  });
});

describe('isRetryable', () => {
  it('is retryable for 5xx and network failures', () => {
    expect(isRetryable({ response: { status: 500 } })).toBe(true);
    expect(isRetryable({ response: { status: 503 } })).toBe(true);
    expect(isRetryable(new Error('Network Error'))).toBe(true);
  });

  it('is not retryable for client errors', () => {
    expect(isRetryable({ response: { status: 401 } })).toBe(false);
    expect(isRetryable({ response: { status: 404 } })).toBe(false);
    expect(isRetryable({ response: { status: 422 } })).toBe(false);
  });
});

describe('getFieldErrors', () => {
  it('maps current_password_incorrect error_code to sanitized current_password field error', () => {
    const err = {
      response: {
        status: 403,
        data: { error_code: 'current_password_incorrect', error: 'raw backend text' },
      },
    };
    expect(getFieldErrors(err)).toEqual({
      current_password: 'La contraseña actual no coincide con tu cuenta.',
    });
  });

  it('maps password_too_long error_code without mentioning bytes', () => {
    const err = {
      response: {
        status: 422,
        data: { error_code: 'password_too_long', error: 'bcrypt 72 bytes exceeded' },
      },
    };
    const fields = getFieldErrors(err);
    expect(fields.password).toBe('La nueva contraseña es demasiado larga. Usa entre 6 y 72 caracteres.');
    expect(fields.password).not.toMatch(/byte/i);
  });

  it('sanitizes structured field errors object without leaking raw backend strings', () => {
    const err = {
      response: {
        status: 422,
        data: {
          errors: {
            password: ['is too short (minimum is 6 characters)'],
            password_confirmation: ["doesn't match Password"],
          },
        },
      },
    };
    const fields = getFieldErrors(err);
    expect(fields.password).toBe('Revisa la nueva contraseña. Usa entre 6 y 72 caracteres.');
    expect(fields.password_confirmation).toBe('La confirmación de contraseña no coincide.');
  });
});

describe('resolveApiError', () => {
  it('prefers normalized error.userMessage when present', () => {
    const err = {
      userMessage: 'Mensaje normalizado por el interceptor.',
      response: { status: 500, data: { error: 'Raw 500 error' } },
    };
    expect(resolveApiError(err, 'Fallback')).toBe('Mensaje normalizado por el interceptor.');
  });

  it('falls back to getErrorMessage when userMessage is absent', () => {
    const err = {
      response: {
        status: 422,
        data: { error_code: 'username_taken', error: 'Username has already been taken' },
      },
    };
    expect(resolveApiError(err, 'No se pudo actualizar.')).toBe(
      'Ese nombre de usuario ya está en uso.'
    );
  });

  it('returns caller fallback for generic 422 without error_code even if interceptor attached generic default', () => {
    const err = {
      userMessage: 'No se pudo completar la solicitud. Inténtalo de nuevo.',
      response: { status: 422, data: { error: 'Validation failed: raw text' } },
    };
    expect(resolveApiError(err, 'No se pudo guardar el registro.')).toBe('No se pudo guardar el registro.');
  });
});
