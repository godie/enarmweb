import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { getErrorMessage, getFieldErrors, isRetryable, ERROR_CODE_MESSAGES } from './errorMessages';

const RAW_ERROR_ACCESS_PATTERN = /\b(?:response\??\.data|data)\??\.errors?\b/;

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

describe('ERROR_CODE_MESSAGES coverage', () => {
  it.each([
    ['invalid_key', /una sola respuesta correcta/i],
    ['ai_api_key_required_on_endpoint_change', /clave de API/i],
    ['current_password_incorrect', /contraseña actual es incorrecta/i],
    ['password_same_as_current', /distinta a la actual/i],
    ['password_too_short', /al menos 6 caracteres/i],
    ['password_too_long', /demasiado larga/i],
    ['password_required', /obligatoria/i],
    ['password_invalid', /formato válido/i],
    ['password_confirmation_mismatch', /no coincide/i],
    ['username_taken', /ya está en uso/i],
    ['username_invalid', /entre 3 y 30 caracteres/i],
    ['username_cooldown', /cada 30 días/i],
    ['email_invalid', /correo electrónico válido/i],
  ])('maps %s to plain Spanish copy', (code, pattern) => {
    expect(ERROR_CODE_MESSAGES[code]).toMatch(pattern);
    const err = {
      response: {
        status: 422,
        data: { error_code: code, error: 'Raw English/technical message' },
      },
    };
    expect(getErrorMessage(err)).toMatch(pattern);
  });
});

describe('getFieldErrors', () => {
  it('maps known structured field_errors codes to Spanish copy', () => {
    const err = {
      response: {
        status: 422,
        data: {
          error_code: 'validation_failed',
          field_errors: {
            username: 'username_taken',
            password: 'password_too_short',
            email: 'email_invalid',
          },
        },
      },
    };
    expect(getFieldErrors(err)).toEqual({
      username: 'Este nombre de usuario ya está en uso.',
      password: 'La contraseña debe tener al menos 6 caracteres.',
      email: 'Ingresa un correo electrónico válido.',
    });
  });

  it('drops unrecognized or raw backend strings in field_errors', () => {
    const err = {
      response: {
        status: 422,
        data: {
          field_errors: {
            username: 'ActiveRecord::RecordInvalid: Username is taken',
            password: 'password_too_short',
            other: 123,
          },
        },
      },
    };
    expect(getFieldErrors(err)).toEqual({
      password: 'La contraseña debe tener al menos 6 caracteres.',
    });
  });

  it('returns an empty object when field_errors is missing or malformed', () => {
    expect(getFieldErrors(null)).toEqual({});
    expect(getFieldErrors({ response: { status: 422, data: {} } })).toEqual({});
    expect(getFieldErrors({ response: { status: 422, data: { field_errors: ['bad'] } } })).toEqual({});
  });
});

describe('V2 pages raw API error guardrail', () => {
  it('detects direct response.data.error and data.errors reads', () => {
    expect(RAW_ERROR_ACCESS_PATTERN.test('err.response?.data?.error')).toBe(true);
    expect(RAW_ERROR_ACCESS_PATTERN.test('err.response.data.errors')).toBe(true);
    expect(RAW_ERROR_ACCESS_PATTERN.test('data?.error')).toBe(true);
    expect(RAW_ERROR_ACCESS_PATTERN.test('data.errors')).toBe(true);
    expect(RAW_ERROR_ACCESS_PATTERN.test('err?.response?.data?.error_code')).toBe(false);
    expect(RAW_ERROR_ACCESS_PATTERN.test('getErrorMessage(err, fallback)')).toBe(false);
  });

  it('ensures no V2 page reads response.data.error(s) or data.error(s) directly', () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const pagesDir = path.resolve(currentDir, '../pages');
    const pageFiles = fs
      .readdirSync(pagesDir)
      .filter((name) => /\.(js|jsx)$/.test(name) && !/\.test\.(js|jsx)$/.test(name));

    const violations = [];
    for (const fileName of pageFiles) {
      const content = fs.readFileSync(path.join(pagesDir, fileName), 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, index) => {
        if (RAW_ERROR_ACCESS_PATTERN.test(line)) {
          violations.push(`${fileName}:${index + 1}: ${line.trim()}`);
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
