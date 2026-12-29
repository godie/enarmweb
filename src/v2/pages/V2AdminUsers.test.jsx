import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminUsers from './V2AdminUsers';
import UserService from '../../services/UserService';
import Auth from '../../modules/Auth';
import { confirmDialog } from '../../services/AlertService';

vi.mock('../../services/UserService');
vi.mock('../../modules/Auth');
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
    Auth.getUserInfo.mockReturnValue({ id: 99, name: 'Other Admin', email: 'other@test.com', role: 'admin' });
    UserService.getUsers.mockResolvedValue({
      data: { current_page: 1, per_page: 20, total_entries: 2, users: baseUsers },
    });
  });

  it('renders paginated users, toolbar, footer and role on create', async () => {
    const { container } = renderPage();

    expect(await screen.findByText('Admin User')).toBeTruthy();
    expect(screen.getByText('premium@test.com')).toBeTruthy();
    expect(screen.getByText('Admin', { selector: 'td' })).toBeTruthy();
    expect(container.querySelector('.v2-page-full')).toBeTruthy();
    expect(screen.getByLabelText('Buscar usuario').disabled).toBe(false);
    expect(screen.getByText('Mostrando 1–2 de 2 usuarios')).toBeTruthy();
    expect(screen.queryByLabelText('Página anterior')).toBeNull();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
    expect(screen.queryByText('Página 1 de 1')).toBeNull();
    expect(screen.getByRole('button', { name: 'Más acciones para admin@test.com' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Nuevo usuario/i }).className).toContain('v2-btn-sm');

    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/i }));
    expect(screen.getByLabelText('Rol', { selector: '#new-user-role' }).disabled).toBe(false);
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
    await waitFor(() => expect(screen.queryByText('Admin User')).toBeNull(), { timeout: 1200 });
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
    await waitFor(() => expect(UserService.getUsers).toHaveBeenCalledWith({ page: 1, per_page: 20, q: 'ana' }), { timeout: 1200 });
    expect(await screen.findByText('Ana')).toBeTruthy();
    expect(screen.getByText('Mostrando 1–1 de 1 usuarios')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
  });

  it('paginates past record 50 in legacy array mode and clamps on last-page delete', async () => {
    let legacyUsers = Array.from({ length: 51 }, (_, idx) => ({
      id: idx + 1,
      name: `Legacy User ${idx + 1}`,
      email: `legacy${idx + 1}@test.com`,
      username: `legacy${idx + 1}`,
      role: 'player',
    }));
    UserService.getUsers.mockImplementation(async () => ({ data: legacyUsers }));
    UserService.deleteUser.mockImplementation(async (id) => {
      legacyUsers = legacyUsers.filter((u) => u.id !== id);
      return {};
    });
    confirmDialog.mockResolvedValue(true);

    renderPage();
    expect(await screen.findByText('Mostrando 1–20 de 51 usuarios')).toBeTruthy();
    expect(screen.getByText('Página 1 de 3')).toBeTruthy();
    expect(screen.getByLabelText('Página anterior').disabled).toBe(true);
    expect(screen.getByLabelText('Página siguiente').disabled).toBe(false);

    fireEvent.change(screen.getByLabelText('Mostrar'), { target: { value: '50' } });
    expect(await screen.findByText('Mostrando 1–50 de 51 usuarios')).toBeTruthy();
    expect(screen.getByText('Página 1 de 2')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(await screen.findByText('Mostrando 51–51 de 51 usuarios')).toBeTruthy();
    expect(screen.getByText('Legacy User 51')).toBeTruthy();
    expect(screen.getByLabelText('Página siguiente').disabled).toBe(true);

    await openUserMenu('legacy51@test.com');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar usuario legacy51@test.com' }));
    await waitFor(() => expect(UserService.deleteUser).toHaveBeenCalledWith(51));
    expect(await screen.findByText('Mostrando 1–50 de 50 usuarios')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
    expect(screen.getByText('Legacy User 1')).toBeTruthy();
  });

  it('re-slices retained legacy users on page 1 delete so user 21 stays reachable', async () => {
    const legacyUsers = Array.from({ length: 21 }, (_, idx) => ({
      id: idx + 1,
      name: `Legacy User ${idx + 1}`,
      email: `legacy${idx + 1}@test.com`,
      username: `legacy${idx + 1}`,
      role: 'player',
    }));
    UserService.getUsers.mockResolvedValue({ data: legacyUsers });
    UserService.deleteUser.mockResolvedValue({});
    confirmDialog.mockResolvedValue(true);

    renderPage();
    expect(await screen.findByText('Mostrando 1–20 de 21 usuarios')).toBeTruthy();
    expect(screen.queryByText('Legacy User 21')).toBeNull();

    await openUserMenu('legacy1@test.com');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar usuario legacy1@test.com' }));
    await waitFor(() => expect(UserService.deleteUser).toHaveBeenCalledWith(1));
    expect(await screen.findByText('Legacy User 21')).toBeTruthy();
    expect(screen.getByText('Mostrando 1–20 de 20 usuarios')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
  });

  it('reloads current server page on delete so users from later pages stay reachable', async () => {
    let serverUsers = Array.from({ length: 21 }, (_, idx) => ({
      id: idx + 1,
      name: `Server User ${idx + 1}`,
      email: `server${idx + 1}@test.com`,
      username: `server${idx + 1}`,
      role: 'player',
    }));
    UserService.getUsers.mockImplementation(async ({ page = 1, per_page = 20 } = {}) => {
      const start = (page - 1) * per_page;
      return {
        data: {
          current_page: page,
          per_page,
          total_entries: serverUsers.length,
          users: serverUsers.slice(start, start + per_page),
        },
      };
    });
    UserService.deleteUser.mockImplementation(async (id) => {
      serverUsers = serverUsers.filter((u) => u.id !== id);
      return {};
    });
    confirmDialog.mockResolvedValue(true);

    renderPage();
    expect(await screen.findByText('Mostrando 1–20 de 21 usuarios')).toBeTruthy();
    expect(screen.queryByText('Server User 21')).toBeNull();

    await openUserMenu('server1@test.com');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar usuario server1@test.com' }));
    await waitFor(() => expect(UserService.deleteUser).toHaveBeenCalledWith(1));
    expect(await screen.findByText('Server User 21')).toBeTruthy();
    expect(screen.getByText('Mostrando 1–20 de 20 usuarios')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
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
    fireEvent.change(screen.getByLabelText('Rol', { selector: '#new-user-role' }), { target: { value: 'admin' } });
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

  it('changes user role from the row menu with PATCH', async () => {
    UserService.updateUser.mockResolvedValue({ data: { id: 2, role: 'specialist' } });
    const { container } = renderPage();
    await screen.findByText('Admin User');

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones para premium@test.com' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Cambiar rol de premium@test.com' }));
    expect(screen.getByRole('heading', { name: 'Cambiar rol' })).toBeTruthy();
    expect(screen.queryByLabelText('Nombre')).toBeNull();
    fireEvent.change(screen.getByLabelText('Rol', { selector: '#edit-user-role' }), { target: { value: 'specialist' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(2, { role: 'specialist' }));
    await waitFor(() => expect(container.querySelector('table tbody tr:nth-child(2)').textContent).toContain('Especialista'));
  });

  it('edits user name, email and role from the row menu', async () => {
    UserService.updateUser.mockResolvedValue({ data: { id: 2, name: 'Premium Editado', email: 'editado@test.com', role: 'specialist' } });
    renderPage();
    await screen.findByText('Admin User');

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones para premium@test.com' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar usuario premium@test.com' }));
    expect(screen.getByRole('heading', { name: 'Editar usuario' })).toBeTruthy();
    expect(screen.getByLabelText('Email').value).toBe('premium@test.com');
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Premium Editado' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'editado@test.com' } });
    fireEvent.change(screen.getByLabelText('Rol', { selector: '#edit-user-role' }), { target: { value: 'specialist' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(2, {
      name: 'Premium Editado',
      email: 'editado@test.com',
      role: 'specialist',
    }));
    expect(await screen.findByText('Premium Editado')).toBeTruthy();
    expect(screen.getByText('editado@test.com')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Editar usuario' })).toBeNull();
  });

  it('shows update error without closing the edit form', async () => {
    UserService.updateUser.mockRejectedValueOnce(new Error('boom'));
    renderPage();
    await screen.findByText('Admin User');

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones para premium@test.com' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar usuario premium@test.com' }));
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Premium Editado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('No se pudo actualizar el usuario.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Editar usuario' })).toBeTruthy();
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
  it('omits email for own account edits and points to the profile flow', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 1, name: 'Admin User', email: 'admin@test.com', role: 'admin' });
    UserService.updateUser.mockResolvedValue({ data: { id: 1, name: 'Admin Editado', email: 'admin@test.com', role: 'admin' } });
    renderPage();
    await screen.findByText('Admin User');

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones para admin@test.com' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar usuario admin@test.com' }));
    expect(screen.getByLabelText('Email').disabled).toBe(true);
    expect(screen.getByRole('link', { name: 'tu perfil' }).getAttribute('href')).toBe('/perfil');
    expect(screen.getByText(/El correo no se puede cambiar aquí/)).toBeTruthy();
    expect(screen.queryByText(/correo y el usuario de tu propia cuenta/i)).toBeNull();

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Admin Editado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(1, { name: 'Admin Editado', role: 'admin' }));
    const payload = UserService.updateUser.mock.calls.at(-1)[1];
    expect(payload).not.toHaveProperty('email');
    expect(payload).not.toHaveProperty('username');
    expect(await screen.findByText('Admin Editado')).toBeTruthy();
  });

  it('omits unchanged email when editing another user', async () => {
    UserService.updateUser.mockResolvedValue({ data: { id: 2, name: 'Premium Editado', email: 'premium@test.com', role: 'player' } });
    renderPage();
    await screen.findByText('Admin User');

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones para premium@test.com' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar usuario premium@test.com' }));
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Premium Editado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(2, { name: 'Premium Editado', role: 'player' }));
    const payload = UserService.updateUser.mock.calls.at(-1)[1];
    expect(payload).not.toHaveProperty('email');
  });
  it('logs only fixed labels and status, never raw config headers or passwords', async () => {
    const fakeConfig = {
      headers: { Authorization: 'Bearer FAKE_ADMIN_HEADER' },
      data: JSON.stringify({ user: { password: 'FAKE_PASSWORD', password_confirmation: 'FAKE_PASSWORD' } }),
    };
    UserService.createUser.mockRejectedValueOnce({
      response: { status: 500, data: {} },
      config: fakeConfig,
    });
    UserService.getUsers.mockRejectedValueOnce({
      response: { status: 503, data: {} },
      config: fakeConfig,
    });
    renderPage();
    expect(await screen.findByText('No se pudo cargar la lista de usuarios.')).toBeTruthy();
    const getLogged = JSON.stringify(console.error.mock.calls);
    expect(getLogged).not.toContain('FAKE_ADMIN_HEADER');
    expect(getLogged).not.toContain('FAKE_PASSWORD');
    expect(console.error).toHaveBeenCalledWith('Error fetching users:', 503);

    console.error.mockClear();
    UserService.getUsers.mockResolvedValue({
      data: { current_page: 1, per_page: 20, total_entries: 2, users: baseUsers },
    });
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Admin User')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/i }));
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'nuevo@test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña *'), { target: { value: 'FAKE_PASSWORD' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña *'), { target: { value: 'FAKE_PASSWORD' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear usuario/i }));
    expect(await screen.findByText(/El servidor tuvo un problema al procesar la solicitud/i)).toBeTruthy();
    const createLogged = JSON.stringify(console.error.mock.calls);
    expect(createLogged).not.toContain('FAKE_ADMIN_HEADER');
    expect(createLogged).not.toContain('FAKE_PASSWORD');
    expect(console.error).toHaveBeenCalledWith('Error creating user:', 500);
  });

  it('filters users by role server-side, displays Verificado/Pendiente badges, and clears filters', async () => {
    const richUsers = [
      { id: 1, name: 'Dra. Sofía', email: 'sofia@test.com', username: 'sofia', role: 'admin', email_verified: true, email_verified_at: '2026-12-01T10:00:00Z' },
      { id: 2, name: 'Dr. Alejandro', email: 'alejandro@test.com', username: 'alejandro', role: 'specialist', email_verified: false, email_verified_at: null },
    ];
    UserService.getUsers.mockImplementation(async (params = {}) => {
      if (params.role === 'specialist' && params.q === 'nadie') {
        return { data: { current_page: 1, per_page: 20, total_entries: 0, users: [] } };
      }
      if (params.role === 'specialist') {
        return { data: { current_page: 1, per_page: 20, total_entries: 1, users: [richUsers[1]] } };
      }
      return { data: { current_page: 1, per_page: 20, total_entries: 2, users: richUsers } };
    });

    renderPage();
    expect(await screen.findByText('Dra. Sofía')).toBeTruthy();
    expect(screen.getByText('Verificado')).toBeTruthy();
    expect(screen.getByText('Pendiente')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Rol', { selector: '#users-filter-role' }), { target: { value: 'specialist' } });
    await waitFor(() => expect(UserService.getUsers).toHaveBeenCalledWith({ page: 1, per_page: 20, role: 'specialist' }));
    expect(await screen.findByText('Dr. Alejandro')).toBeTruthy();
    expect(screen.queryByText('Dra. Sofía')).toBeNull();

    fireEvent.change(screen.getByLabelText('Buscar usuario'), { target: { value: 'nadie' } });
    expect(await screen.findByText('No se encontraron usuarios con los filtros actuales.', {}, { timeout: 1200 })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByText('Dra. Sofía')).toBeTruthy();
    expect(screen.getByLabelText('Buscar usuario').value).toBe('');
    expect(screen.getByLabelText('Rol', { selector: '#users-filter-role' }).value).toBe('');
  });

  it('filters users by role locally in legacy array mode', async () => {
    const legacyList = [
      { id: 1, name: 'Admin Legacy', email: 'admin@legacy.com', username: 'alegacy', role: 'admin' },
      { id: 2, name: 'Spec Legacy', email: 'spec@legacy.com', username: 'slegacy', role: 'specialist' },
    ];
    UserService.getUsers.mockResolvedValue({ data: legacyList });
    renderPage();
    expect(await screen.findByText('Admin Legacy')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Rol', { selector: '#users-filter-role' }), { target: { value: 'specialist' } });
    expect(screen.getByText('Spec Legacy')).toBeTruthy();
    expect(screen.queryByText('Admin Legacy')).toBeNull();
  });

  it('shows dismissible success banner after create, edit, and delete', async () => {
    confirmDialog.mockResolvedValue(true);
    UserService.createUser.mockResolvedValue({ data: { id: 3 } });
    UserService.updateUser.mockResolvedValue({ data: { id: 2, name: 'Premium Editado', role: 'player' } });
    UserService.deleteUser.mockResolvedValue({});
    renderPage();
    await screen.findByText('Admin User');

    // Create
    fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/i }));
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: 'nuevo@test.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña *'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña *'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear usuario/i }));
    expect(await screen.findByText('Usuario creado correctamente.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByText('Usuario creado correctamente.')).toBeNull();

    // Edit
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones para premium@test.com' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar usuario premium@test.com' }));
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Premium Editado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Usuario actualizado correctamente.')).toBeTruthy();

    // Delete
    await openUserMenu('premium@test.com');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar usuario premium@test.com' }));
    expect(await screen.findByText('Usuario eliminado correctamente.')).toBeTruthy();
  });

  it('reloads filtered paged users and updates total after a role edit removes a user from the active role filter', async () => {
    let serverUsers = [
      { id: 1, name: 'Dra. Sofía', email: 'sofia@test.com', username: 'sofia', role: 'specialist' },
      { id: 2, name: 'Dr. Mateo', email: 'mateo@test.com', username: 'mateo', role: 'specialist' },
    ];
    UserService.getUsers.mockImplementation(async ({ page = 1, per_page = 20, role } = {}) => {
      const filtered = role ? serverUsers.filter((u) => u.role === role) : serverUsers;
      const start = (page - 1) * per_page;
      return {
        data: {
          current_page: page,
          per_page,
          total_entries: filtered.length,
          users: filtered.slice(start, start + per_page),
        },
      };
    });
    UserService.updateUser.mockImplementation(async (id, payload) => {
      serverUsers = serverUsers.map((u) => (u.id === id ? { ...u, ...payload } : u));
      return { data: { id, ...payload } };
    });

    renderPage();
    await screen.findByText('Dra. Sofía');

    fireEvent.change(screen.getByLabelText('Rol', { selector: '#users-filter-role' }), { target: { value: 'specialist' } });
    await waitFor(() => expect(UserService.getUsers).toHaveBeenCalledWith({ page: 1, per_page: 20, role: 'specialist' }));
    expect(screen.getByText('Mostrando 1–2 de 2 usuarios')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones para sofia@test.com' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Cambiar rol de sofia@test.com' }));
    fireEvent.change(screen.getByLabelText('Rol', { selector: '#edit-user-role' }), { target: { value: 'player' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(1, { role: 'player' }));
    await waitFor(() => expect(screen.queryByText('Dra. Sofía')).toBeNull());
    expect(screen.getByText('Dr. Mateo')).toBeTruthy();
    expect(screen.getByText('Mostrando 1–1 de 1 usuarios')).toBeTruthy();
    expect(screen.getByText('Rol actualizado correctamente.')).toBeTruthy();
  });

  it('navigates to the previous page when a role edit removes the last matching user on a paged page > 1', async () => {
    let serverUsers = Array.from({ length: 21 }, (_, idx) => ({
      id: idx + 1,
      name: `Especialista ${idx + 1}`,
      email: `esp${idx + 1}@test.com`,
      username: `esp${idx + 1}`,
      role: 'specialist',
    }));
    UserService.getUsers.mockImplementation(async ({ page = 1, per_page = 20, role } = {}) => {
      const filtered = role ? serverUsers.filter((u) => u.role === role) : serverUsers;
      const start = (page - 1) * per_page;
      return {
        data: {
          current_page: page,
          per_page,
          total_entries: filtered.length,
          users: filtered.slice(start, start + per_page),
        },
      };
    });
    UserService.updateUser.mockImplementation(async (id, payload) => {
      serverUsers = serverUsers.map((u) => (u.id === id ? { ...u, ...payload } : u));
      return { data: { id, ...payload } };
    });

    renderPage();
    await screen.findByText('Especialista 1');

    fireEvent.change(screen.getByLabelText('Rol', { selector: '#users-filter-role' }), { target: { value: 'specialist' } });
    await waitFor(() => expect(UserService.getUsers).toHaveBeenCalledWith({ page: 1, per_page: 20, role: 'specialist' }));

    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(await screen.findByText('Especialista 21')).toBeTruthy();
    expect(screen.getByText('Mostrando 21–21 de 21 usuarios')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones para esp21@test.com' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Cambiar rol de esp21@test.com' }));
    fireEvent.change(screen.getByLabelText('Rol', { selector: '#edit-user-role' }), { target: { value: 'player' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(21, { role: 'player' }));
    expect(await screen.findByText('Especialista 1')).toBeTruthy();
    expect(screen.queryByText('Especialista 21')).toBeNull();
    expect(screen.getByText('Mostrando 1–20 de 20 usuarios')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
    expect(screen.getByText('Rol actualizado correctamente.')).toBeTruthy();
  });
});
