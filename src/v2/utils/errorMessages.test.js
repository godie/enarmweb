import { describe, it, expect } from 'vitest';
import { getErrorMessage, isRetryable, sanitizeErrorMessage } from './errorMessages';

describe('sanitizeErrorMessage', () => {
  it('replaces Rails ParameterMissing messages with Spanish guidance', () => {
    expect(
      sanitizeErrorMessage('param is missing or the value is empty: clinical_case')
    ).toBe('Faltan datos obligatorios en la solicitud. Verifica el formulario e inténtalo de nuevo.');
  });

  it('replaces Rails RecordNotFound messages with Spanish guidance', () => {
    expect(
      sanitizeErrorMessage("Couldn't find ClinicalCase with 'id'=42")
    ).toBe('No se encontró la información solicitada.');
  });

  it('replaces generic English not found messages with Spanish guidance', () => {
    expect(sanitizeErrorMessage('Record not found')).toBe('No se encontró la información solicitada.');
    expect(sanitizeErrorMessage('Category not found')).toBe('No se encontró la información solicitada.');
  });

  it('replaces snake_case current_password tokens with Spanish guidance', () => {
    expect(sanitizeErrorMessage('current_password is required')).toBe('Ingresa tu contraseña actual para continuar.');
    expect(sanitizeErrorMessage('current_password is invalid')).toBe('La contraseña actual es incorrecta.');
    expect(sanitizeErrorMessage('Error en current_password')).toBe('Verifica tu contraseña actual e inténtalo de nuevo.');
  });

  it('falls back on raw English HTTP status text or framework leaks', () => {
    expect(sanitizeErrorMessage('Unauthorized', 'Credenciales inválidas')).toBe('Credenciales inválidas');
    expect(sanitizeErrorMessage('ActiveRecord::RecordInvalid', 'Error de validación')).toBe('Error de validación');
  });

  it('preserves clean Spanish backend messages', () => {
    expect(sanitizeErrorMessage('El tema es obligatorio')).toBe('El tema es obligatorio');
    expect(sanitizeErrorMessage('Credenciales inválidas')).toBe('Credenciales inválidas');
  });
});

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

  it('supports custom unauthorizedMessage option for auth forms while sanitizing English errors', () => {
    expect(
      getErrorMessage(
        { response: { status: 401, data: { error: 'Unauthorized' } } },
        'Error',
        { unauthorizedMessage: 'No se pudo iniciar sesión. Verifica tu correo y contraseña.' }
      )
    ).toBe('No se pudo iniciar sesión. Verifica tu correo y contraseña.');

    expect(
      getErrorMessage(
        { response: { status: 401, data: { error: 'Credenciales inválidas' } } },
        'Error',
        { unauthorizedMessage: 'No se pudo iniciar sesión. Verifica tu correo y contraseña.' }
      )
    ).toBe('Credenciales inválidas');
  });

  it('explains missing permissions (403)', () => {
    const err = { response: { status: 403 } };
    expect(getErrorMessage(err)).toMatch(/permisos/i);
  });

  it('explains a missing resource (404)', () => {
    const err = { response: { status: 404 } };
    expect(getErrorMessage(err)).toMatch(/no se encontró/i);
  });

  it('uses the backend error message when present and in Spanish', () => {
    const err = { response: { status: 422, data: { error: 'El tema es obligatorio' } } };
    expect(getErrorMessage(err)).toBe('El tema es obligatorio');
  });

  it('sanitizes English Rails exceptions and current_password on 400/422 responses', () => {
    expect(
      getErrorMessage({ response: { status: 400, data: { error: 'param is missing or the value is empty: user' } } })
    ).toMatch(/Faltan datos obligatorios/i);

    expect(
      getErrorMessage({ response: { status: 422, data: { error: 'current_password is invalid' } } })
    ).toBe('La contraseña actual es incorrecta.');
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
