import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2ResetPassword from './V2ResetPassword';
import PasswordService from '../../services/PasswordService';

vi.mock('../../services/PasswordService');

describe('V2ResetPassword', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderAt = (token = 'abc123') =>
    render(
      <MemoryRouter initialEntries={[`/reset-password#token=${token}`]}>
        <V2ResetPassword />
      </MemoryRouter>
    );

  it('shows an invalid-link message when there is no token', async () => {
    render(
      <MemoryRouter initialEntries={['/reset-password']}>
        <V2ResetPassword />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Enlace inválido o expirado/i)).toBeTruthy();
    });
    expect(PasswordService.validateToken).not.toHaveBeenCalled();
  });

  it('shows an invalid-link message when the token is not valid', async () => {
    PasswordService.validateToken.mockResolvedValue({ data: { valid: false } });

    renderAt();

    await waitFor(() => {
      expect(screen.getByText(/Enlace inválido o expirado/i)).toBeTruthy();
    });
  });

  it('shows the form when the token is valid', async () => {
    PasswordService.validateToken.mockResolvedValue({ data: { valid: true } });

    renderAt();

    await waitFor(() => {
      expect(screen.getByLabelText(/Nueva contraseña/i)).toBeTruthy();
    });
    expect(screen.getByLabelText(/Confirma tu contraseña/i)).toBeTruthy();
  });

  it('shows an error when the passwords do not match', async () => {
    PasswordService.validateToken.mockResolvedValue({ data: { valid: true } });

    renderAt();

    await waitFor(() => screen.getByLabelText(/Nueva contraseña/i));
    fireEvent.change(screen.getByLabelText(/Nueva contraseña/i), { target: { value: 'nueva123' } });
    fireEvent.change(screen.getByLabelText(/Confirma tu contraseña/i), { target: { value: 'otra123' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/i }));

    await waitFor(() => {
      expect(screen.getByText(/Las contraseñas no coinciden/i)).toBeTruthy();
    });
    expect(PasswordService.resetPassword).not.toHaveBeenCalled();
  });

  it('resets the password and confirms it', async () => {
    PasswordService.validateToken.mockResolvedValue({ data: { valid: true } });
    PasswordService.resetPassword.mockResolvedValue({ data: { message: 'ok' } });

    renderAt();

    await waitFor(() => screen.getByLabelText(/Nueva contraseña/i));
    fireEvent.change(screen.getByLabelText(/Nueva contraseña/i), { target: { value: 'nueva123' } });
    fireEvent.change(screen.getByLabelText(/Confirma tu contraseña/i), { target: { value: 'nueva123' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/i }));

    await waitFor(() => {
      expect(PasswordService.resetPassword).toHaveBeenCalledWith({
        token: 'abc123',
        password: 'nueva123',
        password_confirmation: 'nueva123'
      });
    });
    expect(await screen.findByText(/Contraseña actualizada/i)).toBeTruthy();
  });

  it('shows a friendly rate limit message with retry seconds on 429', async () => {
    PasswordService.validateToken.mockResolvedValue({ data: { valid: true } });
    PasswordService.resetPassword.mockRejectedValueOnce({
      response: { status: 429, headers: { 'retry-after': '30' }, data: { error: 'Too Many Requests' } },
    });

    renderAt();
    await waitFor(() => screen.getByLabelText(/Nueva contraseña/i));
    fireEvent.change(screen.getByLabelText(/Nueva contraseña/i), { target: { value: 'nueva123' } });
    fireEvent.change(screen.getByLabelText(/Confirma tu contraseña/i), { target: { value: 'nueva123' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/i }));

    expect(await screen.findByText(
      'Demasiados intentos, espera un momento e intenta de nuevo en 30 segundos.'
    )).toBeTruthy();
    expect(screen.queryByText('Too Many Requests')).toBeNull();
  });

  it('reads the token from the URL fragment and clears browser history on mount', async () => {
    PasswordService.validateToken.mockResolvedValue({ data: { valid: true } });
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');

    render(
      <MemoryRouter initialEntries={['/reset-password#token=hash-token-456']}>
        <V2ResetPassword />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(PasswordService.validateToken).toHaveBeenCalledWith('hash-token-456');
    });
    expect(replaceStateSpy).toHaveBeenCalledWith({}, document.title, '/reset-password');
    expect(screen.getByLabelText(/Nueva contraseña/i)).toBeTruthy();
    replaceStateSpy.mockRestore();
  });

  it('ignores legacy query-string tokens and still strips the URL from browser history', async () => {
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');

    render(
      <MemoryRouter initialEntries={['/reset-password?token=legacy-query-token']}>
        <V2ResetPassword />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Enlace inválido o expirado/i)).toBeTruthy();
    });
    expect(PasswordService.validateToken).not.toHaveBeenCalled();
    expect(replaceStateSpy).toHaveBeenCalledWith({}, document.title, '/reset-password');
    replaceStateSpy.mockRestore();
  });

  it('logs status-only diagnostics when token validation fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sensitiveError = {
      response: { status: 500, data: { error: 'server error' } },
      config: { data: JSON.stringify({ token: 'secret-validate-token' }) }
    };
    PasswordService.validateToken.mockRejectedValue(sensitiveError);

    render(
      <MemoryRouter initialEntries={['/reset-password#token=secret-validate-token']}>
        <V2ResetPassword />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Enlace inválido o expirado/i)).toBeTruthy();
    });

    expect(errorSpy).toHaveBeenCalledWith('Error validating token', { status: 500 });
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain('secret-validate-token');
    errorSpy.mockRestore();
  });

  it('logs status-only diagnostics when password reset submission fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    PasswordService.validateToken.mockResolvedValue({ data: { valid: true } });
    const sensitiveError = {
      response: { status: 422, data: { error: 'Token expirado' } },
      config: {
        data: JSON.stringify({
          token: 'secret-submit-token',
          password: 'SuperSecretPassword123!'
        })
      }
    };
    PasswordService.resetPassword.mockRejectedValue(sensitiveError);

    render(
      <MemoryRouter initialEntries={['/reset-password#token=secret-submit-token']}>
        <V2ResetPassword />
      </MemoryRouter>
    );

    await waitFor(() => screen.getByLabelText(/Nueva contraseña/i));
    fireEvent.change(screen.getByLabelText(/Nueva contraseña/i), {
      target: { value: 'SuperSecretPassword123!' }
    });
    fireEvent.change(screen.getByLabelText(/Confirma tu contraseña/i), {
      target: { value: 'SuperSecretPassword123!' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/i }));

    await waitFor(() => {
      expect(screen.getByText(/No pudimos restablecer tu contraseña/i)).toBeTruthy();
    });
    expect(screen.queryByText(/Token expirado/i)).toBeNull();
    expect(screen.getByRole('link', { name: /Volver al inicio de sesión/i })).toHaveAttribute('href', '/login');

    expect(errorSpy).toHaveBeenCalledWith('Error resetting password', { status: 422 });
    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).not.toContain('secret-submit-token');
    expect(logged).not.toContain('SuperSecretPassword123!');
    errorSpy.mockRestore();
  });

  it('uses the V2Spinner primitive while validating the token', () => {
    PasswordService.validateToken.mockReturnValue(new Promise(() => {}));
    const { container } = renderAt();

    const spinner = screen.getByRole('progressbar');
    expect(spinner.className).toContain('v2-spinner');
    expect(spinner.className).toContain('v2-spinner-lg');
    expect(container.querySelector('.preloader-wrapper')).toBeNull();
  });

  it('uses the V2Spinner primitive in the submit button while saving', async () => {
    PasswordService.validateToken.mockResolvedValue({ data: { valid: true } });
    PasswordService.resetPassword.mockReturnValue(new Promise(() => {}));
    const { container } = renderAt();

    await waitFor(() => screen.getByLabelText(/Nueva contraseña/i));
    fireEvent.change(screen.getByLabelText(/Nueva contraseña/i), { target: { value: 'nueva123' } });
    fireEvent.change(screen.getByLabelText(/Confirma tu contraseña/i), { target: { value: 'nueva123' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/i }));

    const savingButton = await screen.findByRole('button', { name: /Guardando/i });
    const spinner = savingButton.querySelector('.v2-spinner');
    expect(spinner).not.toBeNull();
    expect(spinner.className).toContain('v2-spinner-sm');
    expect(container.querySelector('.preloader-wrapper')).toBeNull();
  });
});
