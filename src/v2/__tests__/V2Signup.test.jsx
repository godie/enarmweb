import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2Signup from '../pages/V2Signup';
import UserService from '../../services/UserService';
import Auth from '../../modules/Auth';

// Mock UserService
vi.mock('../../services/UserService', () => ({
  default: {
    createUser: vi.fn(),
    googleLogin: vi.fn()
  }
}));

// Mock Auth
vi.mock('../../modules/Auth', () => ({
  default: {
    authenticateUser: vi.fn(),
    saveUserInfo: vi.fn()
  }
}));

const fillSignup = ({
  firstName = 'Dr. Juan',
  lastName = 'García López',
  email = 'drgarcia@medical.com',
  username = 'drgarcialopez',
  password = 'securepass123',
} = {}) => {
  fireEvent.change(screen.getByLabelText('Nombre(s)'), { target: { value: firstName } });
  fireEvent.change(screen.getByLabelText('Apellido(s)'), { target: { value: lastName } });
  fireEvent.change(screen.getByLabelText('Nombre de Usuario'), { target: { value: username } });
  fireEvent.change(screen.getByLabelText('Correo Electrónico'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: password } });
};

const submitSignup = () => {
  const submitButton = screen.getAllByRole('button', { name: /Registrarse/i })
    .find((btn) => btn.type === 'submit');
  fireEvent.click(submitButton);
};

describe('V2Signup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock window.google with proper API
    global.window.google = {
      accounts: {
        id: {
          initialize: vi.fn(),
          prompt: vi.fn()
        }
      }
    };
    global.window.FB = {
      login: vi.fn((callback) => callback({ status: 'connected' })),
      api: vi.fn((path, options, callback) => callback({ id: '123', name: 'Test User', email: 'test@example.com' }))
    };
  });

  afterEach(() => {
    delete global.window.google;
    delete global.window.FB;
  });

  it('renders signup form with required Nombre(s) and Apellido(s) fields', () => {
    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );
    expect(screen.getByText('Crear Cuenta')).toBeDefined();
    const firstName = screen.getByLabelText('Nombre(s)');
    const lastName = screen.getByLabelText('Apellido(s)');
    expect(firstName).toBeRequired();
    expect(lastName).toBeRequired();
    expect(firstName).toHaveAttribute('name', 'firstName');
    expect(lastName).toHaveAttribute('name', 'lastName');
    expect(firstName).toHaveAttribute('placeholder', 'Juan');
    expect(screen.getByLabelText('Nombre de Usuario')).toHaveAttribute('placeholder', 'juangarcia');
    expect(screen.queryByLabelText('Nombre Completo')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Registrarse/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Registrarse con Google/i })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Registrarse con Facebook/i })).toBeNull();
  });

  it('shows divider between social and email signup', () => {
    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );
    expect(screen.getByText('o')).toBeDefined();
  });

  it('updates form fields correctly', () => {
    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );

    fillSignup({
      firstName: 'Juan Carlos',
      lastName: 'García López',
      email: 'drgarcia@medical.com',
      username: 'drgarcialopez',
      password: 'securepass123',
    });

    expect(screen.getByLabelText('Nombre(s)').value).toBe('Juan Carlos');
    expect(screen.getByLabelText('Apellido(s)').value).toBe('García López');
    expect(screen.getByLabelText('Correo Electrónico').value).toBe('drgarcia@medical.com');
    expect(screen.getByLabelText('Nombre de Usuario').value).toBe('drgarcialopez');
  });

  it('shows password toggle button', () => {
    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );

    const toggleButton = screen.getByRole('button', { name: /Mostrar contraseña/i });
    expect(toggleButton).toBeDefined();

    fireEvent.click(toggleButton);
    const hideButton = screen.getByRole('button', { name: /Ocultar contraseña/i });
    expect(hideButton).toBeDefined();
  });

  it('trims both name fields and sends them concatenated as a single name', async () => {
    UserService.createUser.mockResolvedValue({
      data: {
        token: 'test-token',
        name: 'Dr. Juan García López',
        email: 'drgarcia@medical.com',
        id: '123',
        role: 'player'
      }
    });

    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );

    fillSignup({
      firstName: '  Dr. Juan  ',
      lastName: '  García   López  ',
    });
    submitSignup();

    await waitFor(() => {
      expect(UserService.createUser).toHaveBeenCalledWith({
        name: 'Dr. Juan García López',
        email: 'drgarcia@medical.com',
        username: 'drgarcialopez',
        password: 'securepass123'
      });
    });
  });

  it.each([
    ['Nombre(s) vacío o solo espacios', { firstName: '   ', lastName: 'García' }],
    ['Apellido(s) vacío o solo espacios', { firstName: 'Juan', lastName: '   ' }],
  ])('requires both name fields when %s', async (_label, names) => {
    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );

    fillSignup(names);
    submitSignup();

    expect(await screen.findByRole('alert')).toHaveTextContent('Ingresa tu nombre y apellido.');
    expect(UserService.createUser).not.toHaveBeenCalled();
  });

  it('shows "Ese correo ya está registrado" on 409', async () => {
    UserService.createUser.mockRejectedValue({ response: { status: 409, data: {} } });
    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );
    fillSignup({ email: 'dup@medical.com', username: 'drgarcia' });
    submitSignup();
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Ese correo ya está registrado');
    });
    expect(screen.getByLabelText('Correo Electrónico')).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows proactive username format and password length hints with minLength={6}', () => {
    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );

    const usernameInput = screen.getByLabelText('Nombre de Usuario');
    const passwordInput = screen.getByLabelText('Contraseña');
    expect(passwordInput).toHaveAttribute('minLength', '6');
    expect(screen.getByText('3 a 30 caracteres: letras, números, _ y .')).toBeTruthy();
    expect(screen.getByText('Mínimo 6 caracteres.')).toBeTruthy();
    expect(usernameInput).toHaveAttribute('aria-describedby', 'signup-username-hint');
    expect(passwordInput).toHaveAttribute('aria-describedby', 'signup-password-hint');
  });

  it('renders inline field errors on HTTP 422, preserves inputs, and clears each error on edit', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    UserService.createUser.mockRejectedValueOnce({
      response: {
        status: 422,
        data: {
          error: 'Raw backend validation error',
          error_code: 'validation_failed',
          field_errors: {
            username: 'username_taken',
            password: 'password_too_short',
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );

    fillSignup({ username: 'drgarcia', password: 'securepass123' });
    submitSignup();

    expect(await screen.findByRole('alert')).toHaveTextContent('Revisa los campos marcados para completar tu registro.');
    expect(screen.getByText('Este nombre de usuario ya está en uso.')).toBeTruthy();
    expect(screen.getByText('La contraseña debe tener al menos 6 caracteres.')).toBeTruthy();
    expect(screen.queryByText('Raw backend validation error')).toBeNull();

    const usernameInput = screen.getByLabelText('Nombre de Usuario');
    const passwordInput = screen.getByLabelText('Contraseña');
    expect(usernameInput).toHaveAttribute('aria-invalid', 'true');
    expect(usernameInput).toHaveAttribute('aria-describedby', 'signup-username-error');
    expect(passwordInput).toHaveAttribute('aria-invalid', 'true');
    expect(passwordInput).toHaveAttribute('aria-describedby', 'signup-password-error');
    expect(usernameInput.value).toBe('drgarcia');
    expect(passwordInput.value).toBe('securepass123');

    fireEvent.change(usernameInput, { target: { value: 'drgarcia_nuevo' } });
    expect(screen.queryByText('Este nombre de usuario ya está en uso.')).toBeNull();
    expect(usernameInput).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('La contraseña debe tener al menos 6 caracteres.')).toBeTruthy();

    fireEvent.change(passwordInput, { target: { value: 'otraClave123' } });
    expect(screen.queryByText('La contraseña debe tener al menos 6 caracteres.')).toBeNull();
    expect(passwordInput).not.toHaveAttribute('aria-invalid', 'true');
    consoleSpy.mockRestore();
  });

  it('has login link', () => {
    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );
    expect(screen.getByText('Inicia sesión')).toBeDefined();
  });

  it('persists preferences and navigates to /onboarding on Google signup HTTP 201 success', async () => {
    const history = createMemoryHistory({
      initialEntries: [{
        pathname: '/signup',
        state: { from: { pathname: '/caso/42', search: '?mode=review' } },
      }],
    });
    const payload = btoa(JSON.stringify({ sub: 'g-signup-1', email: 'newdoc@example.com', name: 'Dr. Nuevo' }));
    const credential = `header.${payload}.sig`;
    const preferences = { specialties: [2, 5], priority_category_id: 2 };

    UserService.googleLogin.mockResolvedValueOnce({
      status: 201,
      data: {
        token: 'google-signup-token',
        id: 88,
        role: 'player',
        preferences,
      },
    });

    render(
      <Router history={history}>
        <V2Signup />
      </Router>
    );

    const script = document.querySelector('script[src*="gsi/client"]');
    script?.onload?.();
    await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
    const initArgs = window.google.accounts.id.initialize.mock.calls.at(-1)[0];
    expect(initArgs.context).toBe('signup');

    await act(async () => {
      await initArgs.callback({ credential });
    });

    await waitFor(() => expect(UserService.googleLogin).toHaveBeenCalledWith({
      google_id: 'g-signup-1',
      email: 'newdoc@example.com',
      name: 'Dr. Nuevo',
      id_token: credential,
    }));
    expect(Auth.authenticateUser).toHaveBeenCalledWith('google-signup-token');
    expect(Auth.saveUserInfo).toHaveBeenCalledWith({
      name: 'Dr. Nuevo',
      email: 'newdoc@example.com',
      id: 88,
      role: 'player',
      preferences,
    });
    expect(history.location.pathname).toBe('/onboarding');
    expect(history.location.state).toEqual({ from: '/caso/42?mode=review' });
  });

  it('bypasses /onboarding for returning Google players and admins (HTTP 200) on /signup', async () => {
    const history = createMemoryHistory({
      initialEntries: [{
        pathname: '/signup',
        state: { from: { pathname: '/caso/99', search: '?tab=summary', hash: '#score' } },
      }],
    });
    const payload = btoa(JSON.stringify({ sub: 'g-ret-1', email: 'returning@example.com', name: 'Dr. Regreso' }));
    const credential = `header.${payload}.sig`;

    UserService.googleLogin.mockResolvedValueOnce({
      status: 200,
      data: { token: 'ret-token', id: 89, role: 'player', preferences: {} },
    });

    const { unmount } = render(
      <Router history={history}>
        <V2Signup />
      </Router>
    );

    const script = document.querySelector('script[src*="gsi/client"]');
    script?.onload?.();
    await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
    let { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];

    await act(async () => {
      await callback({ credential });
    });

    expect(history.location.pathname).toBe('/caso/99');
    expect(history.location.search).toBe('?tab=summary');
    expect(history.location.hash).toBe('#score');
    unmount();

    const adminHistory = createMemoryHistory({ initialEntries: ['/signup'] });
    UserService.googleLogin.mockResolvedValueOnce({
      status: 200,
      data: { token: 'admin-token', id: 90, role: 'admin', preferences: {} },
    });

    render(
      <Router history={adminHistory}>
        <V2Signup />
      </Router>
    );

    await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
    ({ callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0]);

    await act(async () => {
      await callback({ credential });
    });

    expect(adminHistory.location.pathname).toBe('/admin');
  });

  it('forwards location.state.from when clicking the login link on /signup', () => {
    const history = createMemoryHistory({
      initialEntries: [{
        pathname: '/signup',
        state: { from: { pathname: '/caso/42', search: '?mode=review' } },
      }],
    });

    render(
      <Router history={history}>
        <V2Signup />
      </Router>
    );

    fireEvent.click(screen.getByText('Inicia sesión'));
    expect(history.location.pathname).toBe('/login');
    expect(history.location.state).toEqual({
      from: { pathname: '/caso/42', search: '?mode=review' },
    });
  });

  it('shows a friendly rate limit message on Google signup 429 without V2FeedbackProvider', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const credential = 'header.eyJzdWIiOiJnLTQyOSIsImVtYWlsIjoiZG9jQGV4YW1wbGUuY29tIiwibmFtZSI6IkRyLiBUZXN0In0=.sig';
    UserService.googleLogin.mockRejectedValueOnce({
      response: { status: 429, headers: { 'Retry-After': '25' }, data: { error: 'Too Many Requests' } },
    });

    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );

    const script = document.querySelector('script[src*="gsi/client"]');
    script?.onload?.();
    await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];

    await act(async () => {
      await callback({ credential });
    });

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(
      'Demasiados intentos, espera un momento e intenta de nuevo en 25 segundos.'
    ));
    expect(screen.queryByText('No se pudo registrar con Google.')).toBeNull();
    expect(consoleSpy).toHaveBeenCalledWith('Google Signup error', 429);
    consoleSpy.mockRestore();
  });

  it('does not log sensitive axios config on Google signup errors', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fakeToken = 'header.eyJzdWIiOiJmYWtlLWdvb2dsZS1pZCIsImVtYWlsIjoiZmFrZUBleGFtcGxlLmNvbSIsIm5hbWUiOiJGYWtlIn0=.sig';
    const googleError = {
      message: 'Request failed with status code 401',
      config: {
        data: JSON.stringify({ google_id: 'fake-google-id', id_token: fakeToken, email: 'fake@example.com' }),
        headers: { Authorization: 'bearer google-secret-token' },
      },
      response: { status: 401, data: { error: 'Unauthorized' } },
    };
    UserService.googleLogin.mockRejectedValueOnce(googleError);

    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );

    const script = document.querySelector('script[src*="gsi/client"]');
    script?.onload?.();
    await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];

    await act(async () => {
      await callback({ credential: fakeToken });
    });

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No se pudo registrar con Google.'));
    const serialized = JSON.stringify(consoleSpy.mock.calls);
    expect(serialized).not.toContain(fakeToken);
    expect(serialized).not.toContain('fake-google-id');
    expect(serialized).not.toContain('fake@example.com');
    expect(serialized).not.toContain('google-secret-token');
    expect(consoleSpy.mock.calls.flat()).not.toContain(googleError);
    consoleSpy.mockRestore();
  });
});
