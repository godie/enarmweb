import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminUsers from './V2AdminUsers';
import UserService from '../../services/UserService';
import { confirmDialog } from '../../services/AlertService';

vi.mock('../../services/UserService');
vi.mock('../../services/AlertService', () => ({
  confirmDialog: vi.fn(),
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
}));

const mockUsers = [
  { id: 1, name: 'Admin User', email: 'admin@test.com', username: 'admin', role: 'admin' },
  { id: 2, name: 'Premium User', email: 'premium@test.com', username: 'premium', role: 'player' },
];

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminUsers />
  </MemoryRouter>
);

describe('V2AdminUsers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    UserService.getUsers.mockResolvedValue({ data: mockUsers });
  });

  it('renders user list with role selector and Próximamente controls', async () => {
    renderPage();

    expect(await screen.findByText('Admin User')).toBeTruthy();
    expect(screen.getByText('premium@test.com')).toBeTruthy();
    expect(screen.getByLabelText('Cambiar rol de admin@test.com').value).toBe('admin');
    expect(screen.getByLabelText('Cambiar rol de premium@test.com').value).toBe('player');
    expect(screen.getByLabelText('Buscar usuario (Próximamente)').disabled).toBe(true);
    expect(screen.getByLabelText('Página anterior (Próximamente)').disabled).toBe(true);
    expect(screen.getByLabelText('Página siguiente (Próximamente)').disabled).toBe(true);
    expect(screen.getByText(/Paginación: Próximamente/i)).toBeTruthy();
  });

  it('handles empty user list', async () => {
    UserService.getUsers.mockResolvedValue({ data: [] });
    renderPage();

    expect(await screen.findByText(/No hay usuarios registrados/i)).toBeTruthy();
  });

  it('shows load error with Reintentar and retries', async () => {
    UserService.getUsers.mockRejectedValueOnce(new Error('Network error'));
    renderPage();

    expect(await screen.findByText('No se pudo cargar la lista de usuarios.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Admin User')).toBeTruthy();
    expect(UserService.getUsers).toHaveBeenCalledTimes(2);
  });

  it('creates a user without sending role (disabled Próximamente) and refreshes list', async () => {
    UserService.createUser.mockResolvedValue({ data: { id: 3 } });
    renderPage();
    await screen.findByText('Admin User');

    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/i }));
    expect(screen.getByRole('heading', { name: 'Crear usuario' })).toBeTruthy();
    expect(screen.getByLabelText('Rol (Próximamente)').disabled).toBe(true);
    expect(screen.getByText(/Asignar otro rol al crear estará disponible próximamente/i)).toBeTruthy();

    UserService.getUsers.mockResolvedValue({
      data: [...mockUsers, { id: 3, name: 'Nuevo E2E', email: 'e2e@test.com', username: 'nuevo', role: 'player' }],
    });
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nuevo E2E' } });
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'nuevo' } });
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'e2e@test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña *'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña *'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear usuario/i }));

    await waitFor(() => {
      expect(UserService.createUser).toHaveBeenCalledWith({
        name: 'Nuevo E2E',
        username: 'nuevo',
        email: 'e2e@test.com',
        password: 'secret123',
        password_confirmation: 'secret123',
      });
    });
    expect(await screen.findByText('Nuevo E2E')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Crear usuario' })).toBeNull();
  });

  it('validates password confirmation without calling API', async () => {
    renderPage();
    await screen.findByText('Admin User');
    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/i }));
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'e2e@test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña *'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña *'), { target: { value: 'different' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear usuario/i }));

    expect(await screen.findByText('La confirmación de contraseña no coincide.')).toBeTruthy();
    expect(UserService.createUser).not.toHaveBeenCalled();
  });

  it('shows create error from API', async () => {
    UserService.createUser.mockRejectedValueOnce({ response: { status: 409 } });
    renderPage();
    await screen.findByText('Admin User');
    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/i }));
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'e2e@test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña *'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña *'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear usuario/i }));

    expect(await screen.findByText('Ese correo ya está registrado.')).toBeTruthy();
  });

  it('changes user role with PATCH and updates the selector', async () => {
    UserService.updateUser.mockResolvedValue({ data: { id: 2, role: 'specialist' } });
    renderPage();
    await screen.findByText('Admin User');

    fireEvent.change(screen.getByLabelText('Cambiar rol de premium@test.com'), { target: { value: 'specialist' } });
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(2, { role: 'specialist' }));
    await waitFor(() => expect(screen.getByLabelText('Cambiar rol de premium@test.com').value).toBe('specialist'));
  });

  it('does not delete when confirmation is cancelled', async () => {
    confirmDialog.mockResolvedValue(false);
    renderPage();
    await screen.findByText('Admin User');

    fireEvent.click(screen.getByLabelText('Eliminar usuario premium@test.com'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    expect(UserService.deleteUser).not.toHaveBeenCalled();
    expect(screen.getByText('premium@test.com')).toBeTruthy();
  });

  it('deletes user after confirmation', async () => {
    confirmDialog.mockResolvedValue(true);
    UserService.deleteUser.mockResolvedValue({});
    renderPage();
    await screen.findByText('Admin User');

    fireEvent.click(screen.getByLabelText('Eliminar usuario premium@test.com'));
    await waitFor(() => expect(UserService.deleteUser).toHaveBeenCalledWith(2));
    await waitFor(() => expect(screen.queryByText('premium@test.com')).toBeNull());
  });
});
