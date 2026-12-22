import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import V2ForgotPassword from '../pages/V2ForgotPassword';
import PasswordService from '../../services/PasswordService';
import { alertError } from '../../services/AlertService';

const mockPush = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({
      push: mockPush,
    }),
  };
});

vi.mock('../../services/AlertService', () => ({
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
}));

vi.mock('../../services/PasswordService');

describe('V2ForgotPassword', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    PasswordService.requestReset.mockResolvedValue({ data: { message: 'ok' } });
  });

  it('renders initial recovery form with email input and back link', () => {
    render(
      <MemoryRouter>
        <V2ForgotPassword />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /Recuperar Acceso/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Correo Electrónico/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enviar Instrucciones/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Regresar al Login/i })).toHaveAttribute('href', '/v2/login');
  });

  it('requests the reset and confirms the generic message', async () => {
    render(
      <MemoryRouter>
        <V2ForgotPassword />
      </MemoryRouter>
    );

    const emailInput = screen.getByLabelText(/Correo Electrónico/i);
    fireEvent.change(emailInput, { target: { value: 'user@example.com' } });

    const submitBtn = screen.getByRole('button', { name: /Enviar Instrucciones/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(PasswordService.requestReset).toHaveBeenCalledWith('user@example.com');
    });
    expect(screen.getByText(/Si el correo está registrado/i)).toBeInTheDocument();

    const backBtn = screen.getByRole('button', { name: /Volver al Inicio de Sesión/i });
    fireEvent.click(backBtn);
    expect(mockPush).toHaveBeenCalledWith('/v2/login');
  });

  it('shows a friendly rate limit message with and without Retry-After seconds on 429', async () => {
    render(
      <MemoryRouter>
        <V2ForgotPassword />
      </MemoryRouter>
    );
    const emailInput = screen.getByLabelText(/Correo Electrónico/i);
    fireEvent.change(emailInput, { target: { value: 'user@example.com' } });

    PasswordService.requestReset.mockRejectedValueOnce({
      response: { status: 429, data: { error: 'Too Many Requests' } },
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar Instrucciones/i }));
    await waitFor(() => expect(alertError).toHaveBeenCalledWith(
      'Error',
      'Demasiados intentos, espera un momento e intenta de nuevo'
    ));

    PasswordService.requestReset.mockRejectedValueOnce({
      response: { status: 429, headers: { 'retry-after': '1' }, data: { error: 'Too Many Requests' } },
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar Instrucciones/i }));
    await waitFor(() => expect(alertError).toHaveBeenCalledWith(
      'Error',
      'Demasiados intentos, espera un momento e intenta de nuevo en 1 segundo.'
    ));
    expect(alertError).not.toHaveBeenCalledWith('Error', 'No pudimos procesar tu solicitud. Intenta más tarde.');
  });
});
