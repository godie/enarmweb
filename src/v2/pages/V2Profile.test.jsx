import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Router, Switch } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2Profile from './V2Profile';
import V2FeedbackProvider from '../components/V2FeedbackProvider';
import Auth from '../../modules/Auth';
import ExamService from '../../services/ExamService';
import UserService from '../../services/UserService';

vi.mock('../../modules/Auth');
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

const analyticsMock = vi.hoisted(() => ({
  configured: false,
  consent: 'unset',
  clearAnalyticsConsent: vi.fn(),
}));

vi.mock('../../services/analytics', () => ({
  isAnalyticsConfigured: () => analyticsMock.configured,
  useAnalyticsConsent: () => analyticsMock.consent,
  clearAnalyticsConsent: analyticsMock.clearAnalyticsConsent,
}));

const mockCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
  { id: 3, name: 'General' },
];

const renderPage = () => render(
  <MemoryRouter>
    <V2FeedbackProvider>
      <V2Profile />
    </V2FeedbackProvider>
  </MemoryRouter>
);

describe('V2Profile', () => {
  const mockUser = {
    name: 'Test Doctor',
    email: 'test@doctor.com',
    id: 123,
  };

  let currentSession;
  const setSession = (info) => {
    currentSession = info;
    Auth.getUserInfo.mockImplementation(() => currentSession);
    Auth.saveUserInfo.mockImplementation((saved) => {
      currentSession = saved;
    });
  };
  const activeSession = () => currentSession;
  const fillPassword = (currentPwd, newPwd, confirmationPwd) => {
    fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: currentPwd } });
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: newPwd } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: confirmationPwd } });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    analyticsMock.configured = false;
    analyticsMock.consent = 'unset';
    analyticsMock.clearAnalyticsConsent.mockClear();
    setSession(mockUser);
    Auth.getToken.mockReturnValue('test-token');
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    UserService.updateUser.mockResolvedValue({ data: mockUser });
    UserService.getUser.mockResolvedValue({ data: mockUser });
    UserService.changePassword.mockResolvedValue({ data: { token: 'new-token', message: 'Contrasena actualizada' } });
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

    expect(screen.getByRole('heading', { level: 2, name: 'Test Doctor' })).toBeTruthy();
    expect(screen.queryByText(/Dr\. Test Doctor/)).toBeNull();
    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByText('Pediatria')).toBeTruthy();
    expect(screen.getByText('General')).toBeTruthy();
    expect(screen.queryByText('Aspirante: Pediatría')).toBeNull();
  });

  it('shows neutral Estudiante fallback instead of García when session info is missing', async () => {
    setSession(null);
    renderPage();

    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Estudiante' })).toBeTruthy();
    expect(screen.queryByText(/García/)).toBeNull();
    expect(screen.getByLabelText('Nombre').value).toBe('');
  });

  it('renders legacy Dra. name verbatim without prepending Dr.', async () => {
    setSession({ ...mockUser, name: 'Dra. Ana López' });
    renderPage();

    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Dra. Ana López' })).toBeTruthy();
    expect(screen.queryByText(/Dr\. Dra\./)).toBeNull();
  });

  it('handles copy email to clipboard', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Urgencias')).toBeDefined());

    const copyButtons = screen.getAllByLabelText('Copiar correo');
    expect(copyButtons.length).toBe(2);
    copyButtons.forEach((btn) => {
      expect(btn.className).toContain('v2-btn-icon-sm');
      expect(btn.style.width).toBe('');
      expect(btn.style.height).toBe('');
    });

    fireEvent.click(copyButtons[0]);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('test@doctor.com');
    expect(await screen.findByRole('status')).toHaveTextContent('Correo copiado al portapapeles');
    await waitFor(() => {});
  });

  it('shows error snackbar and never success when copying email fails', async () => {
    navigator.clipboard.writeText.mockRejectedValueOnce(new Error('Permission denied'));
    renderPage();
    await waitFor(() => expect(screen.getByText('Urgencias')).toBeDefined());

    const copyButtons = screen.getAllByLabelText('Copiar correo');
    fireEvent.click(copyButtons[0]);

    expect(await screen.findByRole('alert')).toHaveTextContent('Error al copiar al portapapeles');
    expect(screen.queryByText('Correo copiado al portapapeles')).toBeNull();
  });

  it('does not show copy buttons if email is missing', async () => {
    Auth.getUserInfo.mockReturnValue({ name: 'No Email Doctor', email: '' });

    renderPage();
    await waitFor(() => expect(screen.getByText('Urgencias')).toBeDefined());

    expect(screen.queryByLabelText('Copiar correo')).toBeNull();
    expect(screen.getAllByText('Correo no asignado').length).toBeGreaterThan(0);
    expect(screen.queryByText('Asignar Correo')).toBeNull();
    expect(screen.queryByRole('button', { name: /Asignar Correo/i })).toBeNull();
  });

  it('toggles a specialty and saves preferences with updateUser (PATCH)', async () => {
    window.localStorage.setItem('enarm_flashcard_hub_specialties_v1:123', JSON.stringify(['1', '3']));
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
    expect(window.localStorage.getItem('enarm_flashcard_hub_specialties_v1:123')).toBeNull();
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

  it('updates the name with PATCH and updates local session without copying token', async () => {
    UserService.updateUser.mockResolvedValueOnce({ data: { ...mockUser, name: 'Nueva Doctora', token: 'fake-test-token' } });
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: '  Nueva Doctora  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));

    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(123, { name: 'Nueva Doctora' }));
    expect((await screen.findAllByText('Nueva Doctora')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Dr. Nueva Doctora')).toBeNull();
    expect(await screen.findByText('Nombre actualizado.')).toBeTruthy();
    expect(Auth.saveUserInfo).toHaveBeenCalledWith(expect.objectContaining({ name: 'Nueva Doctora' }));
    expect(activeSession()).not.toHaveProperty('token');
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

  it('replaces the stored token and keeps the session when password response includes token', async () => {
    renderPage();
    await screen.findByText('Urgencias');
    fillPassword('Actual1!', 'Nueva123!', 'Nueva123!');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(await screen.findByText('Contraseña actualizada.')).toBeTruthy();
    expect(Auth.authenticateUser).toHaveBeenCalledWith('new-token');
    expect(Auth.deauthenticateUser).not.toHaveBeenCalled();
    expect(Auth.saveUserInfo).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 2, name: 'Test Doctor' })).toBeTruthy();

    Auth.getToken.mockReturnValue('new-token');
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Doctor Renovado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(123, { name: 'Doctor Renovado' }));
    expect(screen.queryByText(/Tu sesión cambió/)).toBeNull();
  });

  it('clears profile retry state and route state after a successful password change', async () => {
    const history = createMemoryHistory({
      initialEntries: [{ pathname: '/perfil', state: { draft: true } }],
    });
    UserService.getUser.mockRejectedValueOnce({ response: { status: 500 } });

    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Profile />
        </V2FeedbackProvider>
      </Router>
    );

    expect(await screen.findByText(/El servidor tuvo un problema al procesar la solicitud/i)).toBeTruthy();
    fillPassword('Actual1!', 'Nueva123!', 'Nueva123!');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(await screen.findByText('Contraseña actualizada.')).toBeTruthy();
    expect(screen.queryByText(/El servidor tuvo un problema al procesar la solicitud/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    await waitFor(() => expect(history.location.state).toBeUndefined());
  });

  it('deauthenticates and redirects to login with a clear message when password response has no token', async () => {
    UserService.changePassword.mockResolvedValueOnce({ data: { message: 'Contrasena actualizada' } });
    const view = render(
      <MemoryRouter initialEntries={['/perfil']}>
        <Switch>
          <Route exact path='/perfil' component={V2Profile} />
          <Route
            path='/login'
            render={({ location }) => (
              <div data-testid='login-route'>{location.state?.message || ''}</div>
            )}
          />
        </Switch>
      </MemoryRouter>
    );

    await screen.findByText('Urgencias');
    fillPassword('Actual1!', 'Nueva123!', 'Nueva123!');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    const loginRoute = await screen.findByTestId('login-route');
    expect(loginRoute).toHaveTextContent('Contraseña actualizada, inicia sesión de nuevo');
    expect(Auth.deauthenticateUser).toHaveBeenCalledTimes(1);
    expect(Auth.authenticateUser).not.toHaveBeenCalled();
    expect(Auth.saveUserInfo).not.toHaveBeenCalled();
    expect(screen.queryByText('Perfil del Estudiante')).toBeNull();
    expect(view.container).toBeTruthy();
  });

  it('treats a blank token as no token and sends the user to login', async () => {
    UserService.changePassword.mockResolvedValueOnce({ data: { token: '   ' } });
    render(
      <MemoryRouter initialEntries={['/perfil']}>
        <Switch>
          <Route exact path='/perfil' component={V2Profile} />
          <Route
            path='/login'
            render={({ location }) => (
              <div data-testid='login-route'>{location.state?.message || ''}</div>
            )}
          />
        </Switch>
      </MemoryRouter>
    );
    await screen.findByText('Urgencias');
    fillPassword('Actual1!', 'Nueva123!', 'Nueva123!');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(await screen.findByTestId('login-route')).toHaveTextContent('Contraseña actualizada, inicia sesión de nuevo');
    expect(Auth.deauthenticateUser).toHaveBeenCalled();
    expect(Auth.authenticateUser).not.toHaveBeenCalled();
  });

  it('shows a friendly rate limit message with retry seconds on password change 429', async () => {
    UserService.changePassword.mockRejectedValueOnce({
      response: { status: 429, headers: { 'retry-after': '45' }, data: { error: 'Too Many Requests' } },
    });
    renderPage();
    await screen.findByText('Urgencias');
    fillPassword('Actual1!', 'Nueva123!', 'Nueva123!');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(await screen.findByText(
      'Demasiados intentos, espera un momento e intenta de nuevo en 45 segundos.'
    )).toBeTruthy();
    expect(screen.queryByText('Too Many Requests')).toBeNull();
    expect(Auth.authenticateUser).not.toHaveBeenCalled();
    expect(Auth.deauthenticateUser).not.toHaveBeenCalled();
    expect(Auth.saveUserInfo).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Contraseña actual').value).toBe('Actual1!');
  });

  it('shows mapped Spanish inline error for wrong current password and preserves inputs', async () => {
    UserService.changePassword.mockRejectedValueOnce({
      response: {
        status: 403,
        data: {
          error_code: 'current_password_incorrect',
          field_errors: { current_password: 'current_password_incorrect' },
          error: 'Raw backend password error',
        },
      },
    });
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: 'Mala1!' } });
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: 'Nueva123!' } });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña'), { target: { value: 'Nueva123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(await screen.findByText('La contraseña actual es incorrecta.')).toBeTruthy();
    expect(screen.queryByText('Raw backend password error')).toBeNull();
    expect(screen.queryByText(/No tienes permisos/i)).toBeNull();
    const currentInput = screen.getByLabelText('Contraseña actual');
    expect(currentInput).toHaveAttribute('aria-invalid', 'true');
    expect(currentInput).toHaveAttribute('aria-describedby', 'profile-current-password-error');
    expect(currentInput.value).toBe('Mala1!');
    expect(screen.getByLabelText('Nueva contraseña').value).toBe('Nueva123!');
    expect(screen.getByLabelText('Confirmar contraseña').value).toBe('Nueva123!');
    expect(Auth.saveUserInfo).not.toHaveBeenCalled();

    fireEvent.change(currentInput, { target: { value: 'Actual1!' } });
    expect(screen.queryByText('La contraseña actual es incorrecta.')).toBeNull();
    expect(currentInput).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('supports toggling password visibility and minLength={6} on all three password fields', async () => {
    renderPage();
    await screen.findByText('Urgencias');

    const fields = [
      {
        input: screen.getByLabelText('Contraseña actual'),
        showLabel: 'Mostrar contraseña actual',
        hideLabel: 'Ocultar contraseña actual',
      },
      {
        input: screen.getByLabelText('Nueva contraseña'),
        showLabel: 'Mostrar nueva contraseña',
        hideLabel: 'Ocultar nueva contraseña',
      },
      {
        input: screen.getByLabelText('Confirmar contraseña'),
        showLabel: 'Mostrar confirmación de contraseña',
        hideLabel: 'Ocultar confirmación de contraseña',
      },
    ];

    fields.forEach(({ input, showLabel, hideLabel }) => {
      expect(input).toHaveAttribute('type', 'password');
      expect(input).toHaveAttribute('minLength', '6');
      fireEvent.click(screen.getByRole('button', { name: showLabel }));
      expect(input).toHaveAttribute('type', 'text');
      fireEvent.click(screen.getByRole('button', { name: hideLabel }));
      expect(input).toHaveAttribute('type', 'password');
    });
  });

  it('shows specific inline errors for taken username and username cooldown with next date', async () => {
    UserService.getUser.mockResolvedValue({
      data: { ...mockUser, username: 'doctor_viejo', username_changeable_at: null },
    });
    UserService.changeUsername.mockRejectedValueOnce({
      response: {
        status: 422,
        data: {
          error_code: 'username_taken',
          field_errors: { username: 'username_taken' },
          errors: ['Username has already been taken'],
        },
      },
    });
    renderPage();
    expect(await screen.findByText('doctor_viejo')).toBeTruthy();

    const usernameInput = screen.getByLabelText('Nuevo nombre de usuario');
    fireEvent.change(usernameInput, { target: { value: 'doctor_ocupado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));

    expect(await screen.findByText('Este nombre de usuario ya está en uso.')).toBeTruthy();
    expect(usernameInput).toHaveAttribute('aria-invalid', 'true');
    expect(usernameInput).toHaveAttribute('aria-describedby', 'profile-username-error');

    UserService.changeUsername.mockRejectedValueOnce({
      response: {
        status: 422,
        data: {
          error: 'Raw cooldown message',
          error_code: 'username_cooldown',
          next_change_at: '2099-02-20T12:00:00Z',
          field_errors: { username: 'username_cooldown' },
        },
      },
    });
    fireEvent.change(usernameInput, { target: { value: 'doctor_nuevo2' } });
    expect(screen.queryByText('Este nombre de usuario ya está en uso.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));

    expect(await screen.findByText(/Solo puedes cambiar tu nombre de usuario una vez cada 30 días.*2099/i)).toBeTruthy();
    expect(screen.queryByText('Raw cooldown message')).toBeNull();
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

  it('updates cooldown and hides raw username validation errors from API', async () => {
    UserService.changeUsername.mockRejectedValueOnce({
      response: {
        status: 422,
        data: { error: 'Raw cooldown message', next_change_at: '2099-02-20T12:00:00Z' },
      },
    });
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'otro_usuario' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
    expect(await screen.findByText('No se pudo cambiar el nombre de usuario.')).toBeTruthy();
    expect(screen.queryByText('Raw cooldown message')).toBeNull();
    expect(screen.getByText(/Podrás cambiar tu usuario de nuevo el .*2099/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cambiar usuario' }).disabled).toBe(true);
  });

  it('validates password before POST and preserves fields on validation failure', async () => {
    renderPage();
    await screen.findByText('Urgencias');
    const cases = [
      ['Actual1!', 'Nueva123!', 'Otra123!', /no coincide/i],
      ['Actual1!', '12345', '12345', /al menos 6/i],
      ['Actual1!', 'é'.repeat(37), 'é'.repeat(37), /demasiado larga.*menos caracteres/i],
      ['Actual1!', 'abc\0def', 'abc\0def', /caracteres nulos/i],
    ];
    for (const [currentPwd, newPwd, confirmationPwd, expected] of cases) {
      fillPassword(currentPwd, newPwd, confirmationPwd);
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
      expect(await screen.findByText(expected)).toBeTruthy();
      expect(screen.getByLabelText('Contraseña actual').value).toBe(currentPwd);
      expect(screen.getByLabelText('Nueva contraseña').value).toBe(newPwd);
      expect(screen.getByLabelText('Confirmar contraseña').value).toBe(confirmationPwd);
    }
    expect(UserService.changePassword).not.toHaveBeenCalled();
  });

  it('preserves password spaces and clears fields on cancel', async () => {
    renderPage();
    await screen.findByText('Urgencias');
    fillPassword(' actual ', ' nueva pass ', ' nueva pass ');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    await waitFor(() => expect(UserService.changePassword).toHaveBeenCalledWith({
      current_password: ' actual ',
      password: ' nueva pass ',
      password_confirmation: ' nueva pass ',
    }));
    expect(await screen.findByText('Contraseña actualizada.')).toBeTruthy();
    expect(screen.getByLabelText('Contraseña actual').value).toBe('');
    expect(screen.getByLabelText('Nueva contraseña').value).toBe('');
    expect(screen.getByLabelText('Confirmar contraseña').value).toBe('');

    fillPassword('Otra1!', 'Nueva123!', 'Nueva123!');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByLabelText('Contraseña actual').value).toBe('');
    expect(screen.getByLabelText('Nueva contraseña').value).toBe('');
    expect(screen.getByLabelText('Confirmar contraseña').value).toBe('');
    expect(UserService.changePassword).toHaveBeenCalledTimes(1);
  });

  it('preserves password fields on 422/404/network errors and never saves session', async () => {
    renderPage();
    await screen.findByText('Urgencias');
    const failures = [
      { error: { response: { status: 401, data: {} } }, text: /Tu sesión expiró/ },
      { error: { response: { status: 422, data: { errors: { password: 'demasiado corta' } } } }, text: /No se pudo cambiar la contraseña/ },
      {
        error: {
          response: {
            status: 422,
            data: { error_code: 'password_same_as_current', field_errors: { password: 'password_same_as_current' } },
          },
        },
        text: /distinta a la actual/i,
      },
      { error: { response: { status: 404, data: {} } }, text: /todavía no está disponible/ },
      { error: new Error('Network Error'), text: /No se pudo conectar con el servidor/ },
    ];
    for (const failure of failures) {
      UserService.changePassword.mockRejectedValueOnce(failure.error);
      fillPassword('Actual1!', 'Nueva123!', 'Nueva123!');
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
      expect(await screen.findByText(failure.text)).toBeTruthy();
      expect(screen.getByLabelText('Contraseña actual').value).toBe('Actual1!');
      expect(screen.getByLabelText('Nueva contraseña').value).toBe('Nueva123!');
      expect(screen.getByLabelText('Confirmar contraseña').value).toBe('Nueva123!');
    }
    expect(Auth.saveUserInfo).not.toHaveBeenCalled();
  });

  it('validates username format client-side and trims valid input', async () => {
    UserService.getUser.mockResolvedValue({
      data: { ...mockUser, username: 'doctor_viejo', username_changeable_at: null },
    });
    renderPage();
    expect(await screen.findByText('doctor_viejo')).toBeTruthy();
    for (const badUsername of ['ab', 'con espacio', 'dr.é', 'x'.repeat(31)]) {
      fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: badUsername } });
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
      expect((await screen.findAllByText(/entre 3 y 30 caracteres/)).length).toBeGreaterThan(0);
    }
    expect(UserService.changeUsername).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: '  doctor_nuevo  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
    await waitFor(() => expect(UserService.changeUsername).toHaveBeenCalledWith('doctor_nuevo'));
  });

  it('does not invent username success when 200 response lacks canonical username', async () => {
    UserService.getUser.mockResolvedValue({
      data: { ...mockUser, username: 'doctor_viejo', username_changeable_at: null },
    });
    UserService.changeUsername.mockResolvedValueOnce({ data: { token: 'fake-token' } });
    renderPage();
    expect(await screen.findByText('doctor_viejo')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'doctor_nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
    expect(await screen.findByText(/No se pudo confirmar el nuevo nombre de usuario/)).toBeTruthy();
    expect(screen.queryByText('Nombre de usuario actualizado.')).toBeNull();
    expect(Auth.saveUserInfo).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Nuevo nombre de usuario').value).toBe('doctor_nuevo');
    expect(screen.getByText('doctor_viejo')).toBeTruthy();
  });

  it('handles 401 username change as expired session without writing session', async () => {
    UserService.getUser.mockResolvedValue({
      data: { ...mockUser, username: 'doctor_viejo', username_changeable_at: null },
    });
    UserService.changeUsername.mockRejectedValueOnce({
      response: { status: 401, data: { next_change_at: '2099-01-01T12:00:00Z' } },
    });
    renderPage();
    expect(await screen.findByText('doctor_viejo')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'doctor_nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
    expect(await screen.findByText(/Tu sesión expiró/)).toBeTruthy();
    expect(Auth.saveUserInfo).not.toHaveBeenCalled();
  });

  it('updates only cooldown date on 422 and preserves other session fields', async () => {
    const session = {
      id: 123,
      name: 'Test Doctor',
      email: 'test@doctor.com',
      username: 'doctor_viejo',
      username_changed_at: '2026-01-01T12:00:00Z',
      username_changeable_at: null,
      preferences: { specialties: [1], priority_category_id: 1 },
    };
    setSession(session);
    UserService.getUser.mockResolvedValue({ data: session });
    UserService.changeUsername.mockRejectedValueOnce({
      response: {
        status: 422,
        data: { error: 'Raw cooldown message', next_change_at: '2099-02-20T12:00:00Z' },
      },
    });
    renderPage();
    expect(await screen.findByText('doctor_viejo')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'otro_usuario' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
    expect(await screen.findByText('No se pudo cambiar el nombre de usuario.')).toBeTruthy();
    expect(activeSession()).toEqual(expect.objectContaining({
      id: 123,
      name: 'Test Doctor',
      username: 'doctor_viejo',
      username_changeable_at: '2099-02-20T12:00:00Z',
      preferences: { specialties: [1], priority_category_id: 1 },
    }));
  });

  it('shows GET profile failure warning with retry instead of No asignado', async () => {
    UserService.getUser.mockRejectedValueOnce(new Error('Network'));
    renderPage();
    expect(await screen.findByText(/No se pudo conectar con el servidor/i)).toBeTruthy();
    expect(screen.queryByText('No asignado')).toBeNull();
    expect(screen.getByText(/No disponible/)).toBeTruthy();
    expect(screen.getByLabelText('Nuevo nombre de usuario').disabled).toBe(true);
    UserService.getUser.mockResolvedValueOnce({
      data: { ...mockUser, username: 'doctor_retry', username_changed_at: null, username_changeable_at: null },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('doctor_retry')).toBeTruthy();
    expect(screen.getByLabelText('Nuevo nombre de usuario').disabled).toBe(false);
  });

  it('keeps updated preferences when changing username afterwards', async () => {
    const session = {
      ...mockUser,
      username: 'doctor_viejo',
      username_changeable_at: null,
      preferences: { specialties: [1], priority_category_id: 1 },
    };
    setSession(session);
    UserService.getUser.mockResolvedValue({ data: session });
    renderPage();
    expect(await screen.findByText('doctor_viejo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(123, {
      preferences: { specialties: [1, 2], priority_category_id: 1 },
    }));
    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'doctor_nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
    expect(await screen.findByText('Nombre de usuario actualizado.')).toBeTruthy();
    expect(activeSession().preferences).toEqual({ specialties: [1, 2], priority_category_id: 1 });
    expect(activeSession().username).toBe('doctor_nuevo');
    expect(activeSession()).not.toHaveProperty('token');
  });

  it('merges concurrent name and username promises in either resolution order without leaking token', async () => {
    for (const firstField of ['name', 'username']) {
      vi.clearAllMocks();
      const session = {
        ...mockUser,
        name: 'Nombre Viejo',
        username: 'doctor_viejo',
        username_changed_at: null,
        username_changeable_at: null,
        preferences: { specialties: [1], priority_category_id: 1 },
      };
      setSession(session);
      Auth.getToken.mockReturnValue('test-token');
      ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
      UserService.getUser.mockResolvedValue({ data: session });
      let resolveName;
      let resolveUsername;
      UserService.updateUser.mockImplementationOnce(() => new Promise((resolve) => { resolveName = resolve; }));
      UserService.changeUsername.mockImplementationOnce(() => new Promise((resolve) => { resolveUsername = resolve; }));
      const view = renderPage();
      expect(await screen.findByText('doctor_viejo')).toBeTruthy();
      fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nombre Nuevo' } });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
      fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'usuario_nuevo' } });
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
      expect(typeof resolveName).toBe('function');
      expect(typeof resolveUsername).toBe('function');
      const resolvePayload = (field, resolve) => {
        if (field === 'name') {
          resolve({ data: { name: 'Nombre Nuevo', token: 'fake-test-token' } });
        } else {
          resolve({ data: { username: 'usuario_nuevo', username_changed_at: null, username_changeable_at: null, token: 'fake-test-token' } });
        }
      };
      await act(async () => {
        resolvePayload(firstField, firstField === 'name' ? resolveName : resolveUsername);
        await Promise.resolve();
      });
      await act(async () => {
        const second = firstField === 'name' ? 'username' : 'name';
        resolvePayload(second, second === 'name' ? resolveName : resolveUsername);
        await Promise.resolve();
      });
      await waitFor(() => expect(activeSession().name).toBe('Nombre Nuevo'));
      expect(activeSession().username).toBe('usuario_nuevo');
      expect(activeSession().preferences).toEqual({ specialties: [1], priority_category_id: 1 });
      expect(activeSession()).not.toHaveProperty('token');
      view.unmount();
    }
  });

  it('does not write a late mutation response after session switch or logout', async () => {
    let resolveName;
    UserService.updateUser.mockImplementationOnce(() => new Promise((resolve) => { resolveName = resolve; }));
    const firstView = renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Cambio Tardio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    expect(typeof resolveName).toBe('function');
    Auth.saveUserInfo.mockClear();
    Auth.getToken.mockReturnValue('new-token');
    setSession({ id: 456, name: 'Otra Sesion', email: 'otra@test.com', username: 'otra' });
    await act(async () => {
      resolveName({ data: { name: 'Cambio Tardio', token: 'leak-token' } });
      await Promise.resolve();
    });
    expect(activeSession().id).toBe(456);
    expect(activeSession().name).toBe('Otra Sesion');
    expect(activeSession()).not.toHaveProperty('token');
    expect(Auth.saveUserInfo).not.toHaveBeenCalled();
    firstView.unmount();

    vi.clearAllMocks();
    setSession(mockUser);
    Auth.getToken.mockReturnValue('test-token');
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    UserService.getUser.mockResolvedValue({ data: mockUser });
    let resolveUsername;
    UserService.changeUsername.mockImplementationOnce(() => new Promise((resolve) => { resolveUsername = resolve; }));
    const secondView = renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'doctor_nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
    expect(typeof resolveUsername).toBe('function');
    Auth.saveUserInfo.mockClear();
    Auth.getUserInfo.mockImplementation(() => null);
    Auth.getToken.mockReturnValue(null);
    await act(async () => {
      resolveUsername({ data: { username: 'doctor_nuevo', username_changed_at: null, username_changeable_at: null } });
      await Promise.resolve();
    });
    expect(Auth.getUserInfo()).toBeNull();
    expect(Auth.saveUserInfo).not.toHaveBeenCalled();
    secondView.unmount();
  });

  it('logs only fixed labels and status for category GET errors', async () => {
    ExamService.loadCategories.mockRejectedValueOnce({
      response: { status: 500, data: { error: 'x' } },
      config: { headers: { Authorization: 'Bearer FAKE_HEADER' }, data: 'FAKE_BODY' },
    });
    renderPage();
    expect(await screen.findByText(/El servidor tuvo un problema al procesar la solicitud/i)).toBeTruthy();
    const logged = JSON.stringify(console.error.mock.calls);
    expect(logged).not.toContain('FAKE_HEADER');
    expect(logged).not.toContain('FAKE_BODY');
    expect(console.error).toHaveBeenCalledWith('Error loading categories:', 500);
  });

  it('uses default loadCategories on mount and passes forceRefresh on category retry', async () => {
    ExamService.loadCategories
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValueOnce({ data: mockCategories });

    renderPage();
    expect(await screen.findByText(/El servidor tuvo un problema al procesar la solicitud/i)).toBeTruthy();
    expect(ExamService.loadCategories).toHaveBeenCalledTimes(1);
    expect(ExamService.loadCategories).toHaveBeenNthCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(ExamService.loadCategories).toHaveBeenCalledTimes(2);
    expect(ExamService.loadCategories).toHaveBeenNthCalledWith(2, { forceRefresh: true });
  });

  it('aborts every mutation before service call when the session changed or token is empty', async () => {
    const sessionA = {
      ...mockUser,
      username: 'doctor_a',
      username_changed_at: null,
      username_changeable_at: null,
      preferences: { specialties: [1], priority_category_id: 1 },
    };
    setSession(sessionA);
    UserService.getUser.mockResolvedValue({ data: sessionA });
    const view = renderPage();
    expect(await screen.findByText('doctor_a')).toBeTruthy();
    expect(await screen.findByText('Urgencias')).toBeTruthy();

    Auth.getToken.mockReturnValue('token-B');
    setSession({ id: 999, name: 'B', email: 'b@test.com', username: 'doctor_b', preferences: { specialties: [3], priority_category_id: 3 } });

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nombre A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    await waitFor(() => expect(screen.getAllByText(/Tu sesión cambió/).length).toBeGreaterThan(0));
    expect(UserService.updateUser).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Nuevo nombre de usuario'), { target: { value: 'usuario_a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar usuario' }));
    expect(UserService.changeUsername).not.toHaveBeenCalled();

    fillPassword('Actual1!', 'Nueva123!', 'Nueva123!');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(UserService.changePassword).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    expect(UserService.updateUser).not.toHaveBeenCalled();
    view.unmount();

    vi.clearAllMocks();
    setSession(mockUser);
    Auth.getToken.mockReturnValue('');
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    UserService.getUser.mockResolvedValue({ data: mockUser });
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Sin Token' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    expect(await screen.findByText(/Tu sesión cambió/)).toBeTruthy();
    expect(UserService.updateUser).not.toHaveBeenCalled();
  });

  it('still applies username GET after a concurrent name mutation', async () => {
    let resolveProfile;
    UserService.getUser.mockImplementationOnce(() => new Promise((resolve) => { resolveProfile = resolve; }));
    UserService.updateUser.mockResolvedValueOnce({ data: { name: 'Nombre Nuevo' } });
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nombre Nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(123, { name: 'Nombre Nuevo' }));
    await act(async () => {
      resolveProfile({ data: { ...mockUser, username: 'doctor_cargado', username_changed_at: null, username_changeable_at: null } });
      await Promise.resolve();
    });
    expect(await screen.findByText('doctor_cargado')).toBeTruthy();
    expect(screen.queryByText('No asignado')).toBeNull();
    expect(screen.getByLabelText('Nuevo nombre de usuario').disabled).toBe(false);
  });

  it('keeps GET error and retry when the profile load fails concurrently with a mutation', async () => {
    let rejectProfile;
    UserService.getUser.mockImplementationOnce(() => new Promise((_, reject) => { rejectProfile = reject; }));
    UserService.updateUser.mockResolvedValueOnce({ data: { name: 'Nombre Nuevo' } });
    renderPage();
    await screen.findByText('Urgencias');
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nombre Nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(123, { name: 'Nombre Nuevo' }));
    await act(async () => {
      rejectProfile(new Error('Network'));
      await Promise.resolve();
    });
    expect(await screen.findByText(/No se pudo conectar con el servidor/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(screen.queryByText('No asignado')).toBeNull();
  });

  it('does not write optimistic preferences to Auth and restores old state after failure when navigating away', async () => {
    const session = {
      ...mockUser,
      username: 'doctor_viejo',
      username_changeable_at: null,
      preferences: { specialties: [1], priority_category_id: 1, theme: 'light', exam_year: 2026 },
    };
    setSession(session);
    UserService.getUser.mockResolvedValue({ data: session });
    let rejectUpdate;
    UserService.updateUser.mockImplementationOnce(() => new Promise((_, reject) => { rejectUpdate = reject; }));
    const first = renderPage();
    expect(await screen.findByText('Urgencias')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    expect(screen.getByRole('button', { name: /Pediatria/i }).className).toContain('v2-selected');
    expect(Auth.saveUserInfo).not.toHaveBeenCalled();
    first.unmount();
    await act(async () => {
      rejectUpdate(new Error('PATCH failed'));
      await Promise.resolve();
    });
    expect(activeSession().preferences).toEqual({
      specialties: [1], priority_category_id: 1, theme: 'light', exam_year: 2026,
    });

    UserService.getUser.mockResolvedValue({ data: session });
    renderPage();
    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Pediatria/i }).className).not.toContain('v2-selected');
  });

  it('merges confirmed specialty changes with independent preference changes made since mount', async () => {
    const session = {
      ...mockUser,
      username: 'doctor_viejo',
      username_changeable_at: null,
      preferences: { specialties: [1], priority_category_id: 1, theme: 'light', exam_year: 2026 },
    };
    setSession(session);
    UserService.getUser.mockResolvedValue({ data: session });
    let resolveUpdate;
    UserService.updateUser.mockImplementationOnce((id, payload) => new Promise((resolve) => {
      resolveUpdate = { resolve, payload };
    }));
    renderPage();
    expect(await screen.findByText('Urgencias')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    await waitFor(() => expect(resolveUpdate).toBeTruthy());
    expect(resolveUpdate.payload).toEqual({
      preferences: { specialties: [1, 2], priority_category_id: 1 },
    });
    setSession({
      ...session,
      preferences: { specialties: [1], priority_category_id: 1, theme: 'dark', exam_year: 2027 },
    });
    await act(async () => {
      resolveUpdate.resolve({ data: {} });
      await Promise.resolve();
    });
    await waitFor(() => expect(activeSession().preferences).toEqual({
      specialties: [1, 2], priority_category_id: 1, theme: 'dark', exam_year: 2027,
    }));
  });

  it('shows analytics preference state and lets the user change the choice', async () => {
    analyticsMock.configured = true;
    analyticsMock.consent = 'rejected';
    renderPage();

    expect(await screen.findByText('Preferencias de analítica')).toBeTruthy();
    expect(screen.getByText('Rechazadas')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar' }));
    expect(analyticsMock.clearAnalyticsConsent).toHaveBeenCalledTimes(1);
    await waitFor(() => {});
  });

  it('renders a public profile and achievements shortcut link when user.id is present', async () => {
    renderPage();

    expect(await screen.findByText('Urgencias')).toBeTruthy();
    const publicProfileLink = screen.getByRole('link', { name: /Ver perfil público y logros/i });
    expect(publicProfileLink).toHaveAttribute('href', '/perfil/publico/123');
    expect(publicProfileLink.className).toContain('v2-btn-tonal');
  });

  it('hides the public profile shortcut link when user.id is absent', async () => {
    Auth.getUserInfo.mockReturnValue({ name: 'No ID Doctor', email: 'noid@doctor.com' });
    renderPage();

    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Ver perfil público y logros/i })).toBeNull();
  });
});
