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
      <MemoryRouter initialEntries={[`/reset-password?token=${token}`]}>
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

  it('prefers the URL fragment token over the query string fallback', async () => {
    PasswordService.validateToken.mockResolvedValue({ data: { valid: true } });

    render(
      <MemoryRouter initialEntries={['/reset-password?token=legacy-query#token=preferred-hash']}>
        <V2ResetPassword />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(PasswordService.validateToken).toHaveBeenCalledWith('preferred-hash');
    });
  });
});
