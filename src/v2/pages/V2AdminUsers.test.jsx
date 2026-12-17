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

const baseUsers = [
  { id: 1, name: 'Admin User', email: 'admin@test.com', username: 'admin', role: 'admin' },
  { id: 2, name: 'Premium User', email: 'premium@test.com', username: 'premium', role: 'player' },
];

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminUsers />
  </MemoryRouter>
);

const openUserMenu = async (email) => {
  fireEvent.click(screen.getByRole('button', { name: `Más acciones para ${email}` }));
  return screen.findByRole('menuitem', { name: `Eliminar usuario ${email}` });
};

describe('V2AdminUsers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    UserService.getUsers.mockResolvedValue({
      data: { current_page: 1, per_page: 20, total_entries: 2, users: baseUsers },
    });
  });

  it('renders paginated users, enabled search, role selector and role on create', async () => {
    renderPage();

    expect(await screen.findByText('Admin User')).toBeTruthy();
    expect(screen.getByText('premium@test.com')).toBeTruthy();
    expect(screen.getByLabelText('Cambiar rol de admin@test.com').value).toBe('admin');
    expect(screen.getByLabelText('Buscar usuario').disabled).toBe(false);
    expect(screen.getByLabelText('Página anterior').disabled).toBe(true);
    expect(screen.getByLabelText('Página siguiente').disabled).toBe(true);
    expect(screen.getByText('Página 1 de 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Más acciones para admin@test.com' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Buscar usuarios' }).className).toContain('v2-btn-sm');
    expect(screen.getByRole('button', { name: /Nuevo usuario/i }).className).toContain('v2-btn-sm');

    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/i }));
    expect(screen.getByLabelText('Rol').disabled).toBe(false);
    expect(screen.queryByText(/Asignar rol al crear estará disponible próximamente/i)).toBeNull();
  });

  it('degrades safely with legacy flat array: hides pagination and disables role on create', async () => {
    UserService.getUsers.mockResolvedValue({ data: baseUsers });
    renderPage();

    expect(await screen.findByText('Admin User')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
    expect(screen.queryByText(/Página 1 de/)).toBeNull();
    expect(screen.getByLabelText('Buscar usuario').disabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/i }));
    expect(screen.getByLabelText('Rol (Próximamente)').disabled).toBe(true);
    expect(screen.getByText(/Asignar rol al crear estará disponible próximamente/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Buscar usuario'), { target: { value: 'premium' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar usuarios' }));
    await waitFor(() => expect(screen.queryByText('Admin User')).toBeNull());
    expect(screen.getByText('premium@test.com')).toBeTruthy();
  });

  it('searches server-side and paginates with page/per_page', async () => {
    UserService.getUsers.mockImplementation(async (params = {}) => {
      if (params.q === 'ana') {
        return { data: { current_page: 1, per_page: 20, total_entries: 1, users: [{ id: 9, name: 'Ana', email: 'ana@test.com', username: 'ana', role: 'player' }] } };
      }
      if (params.page === 2) {
        return { data: { current_page: 2, per_page: 20, total_entries: 45, users: [{ id: 21, name: 'Page Two', email: 'p2@test.com', username: 'p2', role: 'player' }] } };
      }
      return { data: { current_page: 1, per_page: 20, total_entries: 45, users: baseUsers } };
    });
    renderPage();
    await screen.findByText('Admin User');
    expect(screen.getByText('Página 1 de 3')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Página siguiente'));
    await waitFor(() => expect(UserService.getUsers).toHaveBeenCalledWith({ page: 2, per_page: 20 }));
    expect(await screen.findByText('Page Two')).toBeTruthy();
    expect(screen.getByText('Página 2 de 3')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Buscar usuario'), { target: { value: 'ana' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar usuarios' }));
    await waitFor(() => expect(UserService.getUsers).toHaveBeenCalledWith({ page: 1, per_page: 20, q: 'ana' }));
    expect(await screen.findByText('Ana')).toBeTruthy();
    expect(screen.getByText('Página 1 de 1')).toBeTruthy();
  });

  it('handles empty user list', async () => {
    UserService.getUsers.mockResolvedValue({ data: { current_page: 1, per_page: 20, total_entries: 0, users: [] } });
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

  it('creates a user with role and refreshes list', async () => {
    const createdUsers = [...baseUsers];
    UserService.getUsers.mockImplementation(async () => ({
      data: { current_page: 1, per_page: 20, total_entries: createdUsers.length, users: createdUsers },
    }));
    UserService.createUser.mockImplementation(async (payload) => {
      createdUsers.push({ id: 3, ...payload });
      return { data: { id: 3 } };
    });
    renderPage();
    await screen.findByText('Admin User');

    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/i }));
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nuevo E2E' } });
    fireEvent.change(screen.getByLabelText('Usuario'), { target: { value: 'nuevo' } });
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'e2e@test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña *'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña *'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Rol'), { target: { value: 'admin' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear usuario/i }));

    await waitFor(() => {
      expect(UserService.createUser).toHaveBeenCalledWith({
        name: 'Nuevo E2E',
        username: 'nuevo',
        email: 'e2e@test.com',
        password: 'secret123',
        password_confirmation: 'secret123',
        role: 'admin',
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

    await openUserMenu('premium@test.com');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar usuario premium@test.com' }));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    expect(UserService.deleteUser).not.toHaveBeenCalled();
    expect(screen.getByText('premium@test.com')).toBeTruthy();
  });

  it('deletes user after confirmation', async () => {
    confirmDialog.mockResolvedValue(true);
    UserService.deleteUser.mockResolvedValue({});
    renderPage();
    await screen.findByText('Admin User');

    await openUserMenu('premium@test.com');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar usuario premium@test.com' }));
    await waitFor(() => expect(UserService.deleteUser).toHaveBeenCalledWith(2));
    await waitFor(() => expect(screen.queryByText('premium@test.com')).toBeNull());
  });
});
