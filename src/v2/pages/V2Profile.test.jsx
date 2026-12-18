import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Profile from './V2Profile';
import Auth from '../../modules/Auth';
import Util from '../../commons/Util';
import ExamService from '../../services/ExamService';
import UserService from '../../services/UserService';

vi.mock('../../modules/Auth');
vi.mock('../../commons/Util');
vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn() },
}));
vi.mock('../../services/UserService', () => ({
  default: {
    updateUser: vi.fn(),
    getUser: vi.fn(),
    changePassword: vi.fn(),
    changeUsername: vi.fn(),
  },
}));

const mockCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
  { id: 3, name: 'General' },
];

const renderPage = () => render(
  <MemoryRouter>
    <V2Profile />
  </MemoryRouter>
);

describe('V2Profile', () => {
  const mockUser = {
    name: 'Test Doctor',
    email: 'test@doctor.com',
    id: 123,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    Auth.getUserInfo.mockReturnValue(mockUser);
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    UserService.updateUser.mockResolvedValue({ data: mockUser });
    UserService.getUser.mockResolvedValue({ data: mockUser });
    UserService.changePassword.mockResolvedValue({ data: { message: 'Contrasena actualizada' } });
    UserService.changeUsername.mockResolvedValue({
      data: {
        username: 'doctor_nuevo',
        username_changed_at: '2026-12-17T12:00:00Z',
        username_changeable_at: '2099-01-16T12:00:00Z',
      },
    });

    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockImplementation(() => Promise.resolve()),
      },
    });
  });

  it('renders profile information and real categories from API', async () => {
    renderPage();

    expect(screen.getByText('Dr. Test Doctor')).toBeTruthy();
    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByText('Pediatria')).toBeTruthy();
    expect(screen.getByText('General')).toBeTruthy();
    expect(screen.queryByText('Aspirante: Pediatría')).toBeNull();
  });

  it('handles copy email to clipboard', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Urgencias')).toBeDefined());

    const copyButtons = screen.getAllByLabelText('Copiar correo');
    expect(copyButtons.length).toBe(2);

    fireEvent.click(copyButtons[0]);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('test@doctor.com');
    expect(Util.showToast).toHaveBeenCalledWith('Correo copiado al portapapeles');
    await waitFor(() => {});
  });

  it('does not show copy buttons if email is missing', async () => {
    Auth.getUserInfo.mockReturnValue({ name: 'No Email Doctor', email: '' });

    renderPage();
    await waitFor(() => expect(screen.getByText('Urgencias')).toBeDefined());

    expect(screen.queryByLabelText('Copiar correo')).toBeNull();
    expect(screen.getByText('Correo no asignado')).toBeTruthy();
    expect(screen.getByText('Asignar Correo')).toBeTruthy();
  });

  it('toggles a specialty and saves preferences with updateUser (PATCH)', async () => {
    renderPage();
    const button = await screen.findByRole('button', { name: 'Pediatria' });
    expect(button.className).not.toContain('v2-selected');

    fireEvent.click(button);

    await waitFor(() => {
      expect(UserService.updateUser).toHaveBeenCalledWith(123, {
        preferences: { specialties: [2], priority_category_id: 2 },
      });
    });
    expect(button.className).toContain('v2-selected');
    expect(Auth.saveUserInfo).toHaveBeenCalledWith({
      ...mockUser,
      preferences: { specialties: [2], priority_category_id: 2 },
    });
  });

  it('shows real priority specialty from saved preferences when present', async () => {
    Auth.getUserInfo.mockReturnValue({
      ...mockUser,
      preferences: { priority_category_id: 2, specialties: [2] },
    });
    renderPage();

    expect(await screen.findByText('Aspirante: Pediatria')).toBeTruthy();
    expect(screen.queryByText('Aspirante: Pediatría')).toBeNull();
  });

  it('derives displayed priority from valid selected ids, not legacy priority alone', async () => {
    Auth.getUserInfo.mockReturnValue({
      ...mockUser,
      preferences: { priority_category_id: 2, specialties: [] },
    });
    const first = renderPage();
    await screen.findByText('General');
    expect(screen.queryByText(/Aspirante:/)).toBeNull();
    first.unmount();

    Auth.getUserInfo.mockReturnValue({
      ...mockUser,
      preferences: { priority_category_id: 2, specialties: [1] },
    });
    renderPage();
    expect(await screen.findByText('Aspirante: Urgencias')).toBeTruthy();
    expect(screen.queryByText('Aspirante: Pediatria')).toBeNull();
  });

  it('clears priority_category_id when removing the priority or clearing the list', async () => {
    Auth.getUserInfo.mockReturnValue({
      ...mockUser,
      preferences: { priority_category_id: 2, specialties: [2, 3] },
    });
    const first = renderPage();
    await screen.findByText('Aspirante: Pediatria');
    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(123, {
      preferences: { specialties: [3], priority_category_id: null },
    }));
    expect(screen.queryByText('Aspirante: Pediatria')).toBeNull();
    first.unmount();

    UserService.updateUser.mockClear();
    Auth.getUserInfo.mockReturnValue({
      ...mockUser,
      preferences: { priority_category_id: 2, specialties: [2] },
    });
    renderPage();
    await screen.findByText('Aspirante: Pediatria');
    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(123, {
      preferences: { specialties: [], priority_category_id: null },
    }));
    expect(screen.queryByText(/Aspirante:/)).toBeNull();
  });

  it('updates the name with PATCH and updates local session', async () => {
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: '  Nueva Doctora  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));

    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(123, { name: 'Nueva Doctora' }));
    expect((await screen.findAllByText('Dr. Nueva Doctora')).length).toBeGreaterThan(0);
    expect(await screen.findByText('Nombre actualizado.')).toBeTruthy();
    expect(Auth.saveUserInfo).toHaveBeenCalledWith(expect.objectContaining({ name: 'Nueva Doctora' }));
  });

  it('loads username/cooldown from API and changes username with updated cooldown dates', async () => {
    UserService.getUser.mockResolvedValue({
      data: {
        ...mockUser,
        username: 'doctor_viejo',
        username_changed_at: '2026-01-10T12:00:00Z',
        username_changeable_at: null,
      },
    });
    renderPage();
    expect(await screen.findByText('doctor_viejo')).toBeTruthy();
    expect(screen.getByText(/Último cambio:/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'doctor_nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));

    await waitFor(() => expect(UserService.changeUsername).toHaveBeenCalledWith('doctor_nuevo'));
    expect(await screen.findByText('doctor_nuevo')).toBeTruthy();
    expect(await screen.findByText('Nombre de usuario actualizado.')).toBeTruthy();
    expect(screen.getByText(/Podrás cambiar tu usuario de nuevo el .*2099/)).toBeTruthy();
    expect(screen.getByLabelText('Nuevo nombre de usuario').disabled).toBe(true);
    expect(Auth.saveUserInfo).toHaveBeenCalledWith(expect.objectContaining({
      username: 'doctor_nuevo',
      username_changeable_at: '2099-01-16T12:00:00Z',
    }));
  });

  it('disables username change while API cooldown is active', async () => {
    UserService.getUser.mockResolvedValue({
      data: {
        ...mockUser,
        username: 'doctor_bloqueado',
        username_changeable_at: '2099-01-15T12:00:00Z',
      },
    });
    renderPage();
    expect(await screen.findByText('doctor_bloqueado')).toBeTruthy();
    expect(screen.getByText(/Podrás cambiar tu usuario de nuevo el .*2099/)).toBeTruthy();
    expect(screen.getByLabelText('Nuevo nombre de usuario').disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Cambiar usuario' }).disabled).toBe(true);
  });

  it('changes password with current_password and clears the form on success', async () => {
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: 'Actual1!' } });
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: 'Nueva123!' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: 'Nueva123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    await waitFor(() => expect(UserService.changePassword).toHaveBeenCalledWith({
      current_password: 'Actual1!',
      password: 'Nueva123!',
      password_confirmation: 'Nueva123!',
    }));
    expect(await screen.findByText('Contraseña actualizada.')).toBeTruthy();
    expect(screen.getByLabelText('Contraseña actual').value).toBe('');
    expect(screen.getByLabelText('Nueva contraseña').value).toBe('');
    expect(screen.getByLabelText('Confirmar contraseña').value).toBe('');
  });

  it('shows API error for wrong current password', async () => {
    UserService.changePassword.mockRejectedValueOnce({
      response: { status: 403, data: { error: 'La contrasena actual no es correcta' } },
    });
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: 'Mala1!' } });
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: 'Nueva123!' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: 'Nueva123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(await screen.findByText('La contrasena actual no es correcta')).toBeTruthy();
  });

  it('degrades gracefully with 404 on password and username endpoints', async () => {
    UserService.changePassword.mockRejectedValueOnce({ response: { status: 404, data: {} } });
    UserService.changeUsername.mockRejectedValueOnce({ response: { status: 404, data: {} } });
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: 'Actual1!' } });
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: 'Nueva123!' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: 'Nueva123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(await screen.findByText(/El cambio de contraseña todavía no está disponible/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'doctor_nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
    expect(await screen.findByText(/El cambio de nombre de usuario todavía no está disponible/)).toBeTruthy();
  });

  it('updates cooldown and shows username validation errors from API', async () => {
    UserService.changeUsername.mockRejectedValueOnce({
      response: {
        status: 422,
        data: { error: 'El username solo se puede cambiar cada 30 días', next_change_at: '2099-02-20T12:00:00Z' },
      },
    });
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'otro_usuario' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
    expect(await screen.findByText('El username solo se puede cambiar cada 30 días')).toBeTruthy();
    expect(screen.getByText(/Podrás cambiar tu usuario de nuevo el .*2099/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cambiar usuario' }).disabled).toBe(true);
  });
});
