import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2Login from '../pages/V2Login';
import V2FeedbackProvider from '../components/V2FeedbackProvider';
import UserService from '../../services/UserService';

// Mock UserService
vi.mock('../../services/UserService', () => ({
  default: {
    login: vi.fn(),
    googleLogin: vi.fn(),
    createUser: vi.fn()
  }
}));

// Mock Auth
vi.mock('../../modules/Auth', () => ({
  default: {
    authenticateUser: vi.fn(),
    saveUserInfo: vi.fn()
  }
}));

// Helper to render with feedback provider
const renderLogin = (initialEntries) => render(
  <MemoryRouter initialEntries={initialEntries}>
    <V2FeedbackProvider>
      <V2Login />
    </V2FeedbackProvider>
  </MemoryRouter>
);

describe('V2Login', () => {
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

  it('renders login form correctly with social buttons', () => {
    render(
      <MemoryRouter>
        <V2Login />
      </MemoryRouter>
    );
    expect(screen.getByText('ENARM')).toBeDefined();
    expect(screen.getByAltText('Pixcomp')).toBeDefined();
    expect(screen.queryByText('ENARM V2')).toBeNull();
    const identifierInput = screen.getByLabelText('Correo o usuario');
    expect(identifierInput).toBeDefined();
    expect(identifierInput.getAttribute('type')).toBe('text');
    expect(identifierInput.getAttribute('placeholder')).toBe('doctor@medical.com o usuario');
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDefined();
    // Social buttons should be present - use aria-label
    expect(screen.getByRole('button', { name: /Iniciar sesión con Google/i })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Iniciar sesión con Facebook/i })).toBeNull();
  });

  it('shows the message passed in route state after password change', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { message: 'Contraseña actualizada, inicia sesión de nuevo' } }]}>
        <V2Login />
      </MemoryRouter>
    );
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Contraseña actualizada, inicia sesión de nuevo');
  });

  it('clears the password-changed message from history state after displaying it', async () => {
    const history = createMemoryHistory({
      initialEntries: [{
        pathname: '/login',
        state: { message: 'Contraseña actualizada, inicia sesión de nuevo' },
      }],
    });

    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Login />
        </V2FeedbackProvider>
      </Router>
    );

    expect(screen.getByRole('status')).toHaveTextContent('Contraseña actualizada, inicia sesión de nuevo');
    await waitFor(() => expect(history.location.state).toBeUndefined());
    expect(screen.getByRole('status')).toHaveTextContent('Contraseña actualizada, inicia sesión de nuevo');
  });

  it('shows divider between social and email login', () => {
    render(
      <MemoryRouter>
        <V2Login />
      </MemoryRouter>
    );
    expect(screen.getByText('o')).toBeDefined();
  });

  it('calls login with correct credentials', async () => {
    UserService.login.mockResolvedValue({
      data: {
        token: 'test-token',
        name: 'Test User',
        email: 'test@example.com',
        id: '123',
        role: 'player'
      }
    });

    render(
      <MemoryRouter>
        <V2Login />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Correo o usuario'), {
      target: { value: 'test@example.com' }
    });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'password123' }
    });

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => {
      expect(UserService.login).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123'
      });
    });
  });


  it('sends username with space and @ intact without inferring the identifier type', async () => {
    UserService.login.mockResolvedValue({
      data: { token: 'test-token', name: 'Test User', email: 'test@example.com', id: '123', role: 'player' }
    });
    render(<MemoryRouter><V2Login /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Correo o usuario'), { target: { value: 'dr garcia@home' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(UserService.login).toHaveBeenCalledWith({ email: 'dr garcia@home', password: 'password123' }));
  });

  it('sends mixed-case email intact to the API', async () => {
    UserService.login.mockResolvedValue({
      data: { token: 'test-token', name: 'Test User', email: 'doctor@example.com', id: '123', role: 'player' }
    });
    render(<MemoryRouter><V2Login /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Correo o usuario'), { target: { value: 'Doctor@Example.COM' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(UserService.login).toHaveBeenCalledWith({ email: 'Doctor@Example.COM', password: 'password123' }));
  });

  it('only rejects an empty identifier after trim and delegates the rest to the API', async () => {
    renderLogin();
    const identifierInput = screen.getByLabelText('Correo o usuario');
    fireEvent.change(identifierInput, { target: { value: '   ' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Ingresa tu correo o usuario.');
    expect(identifierInput.getAttribute('aria-invalid')).toBe('true');
    expect(UserService.login).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Contraseña').getAttribute('autocomplete')).toBe('current-password');
  });

  it('does not log sensitive axios config on login or Google login errors', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fakeToken = 'header.eyJzdWIiOiJmYWtlLWdvb2dsZS1pZCIsImVtYWlsIjoiZmFrZUBleGFtcGxlLmNvbSIsIm5hbWUiOiJGYWtlIn0=.sig';
    const googleError = {
      message: 'Request failed with status code 401',
      config: { data: JSON.stringify({ google_id: 'fake-google-id', id_token: fakeToken, email: 'fake@example.com' }), headers: { Authorization: 'bearer google-secret-token' } },
      response: { status: 401, data: { error: 'Unauthorized' } }
    };
    UserService.googleLogin.mockRejectedValueOnce(googleError);
    render(<MemoryRouter><V2Login /></MemoryRouter>);
    const script = document.querySelector('script[src*="gsi/client"]');
    script?.onload?.();
    await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];
    await act(async () => { callback({ credential: fakeToken }); });
    await waitFor(() => expect(UserService.googleLogin).toHaveBeenCalled());
    let serialized = JSON.stringify(consoleSpy.mock.calls);
    expect(serialized).not.toContain(fakeToken);
    expect(serialized).not.toContain('fake-google-id');
    expect(serialized).not.toContain('fake@example.com');
    expect(serialized).not.toContain('google-secret-token');
    expect(consoleSpy.mock.calls.flat()).not.toContain(googleError);

    const loginError = {
      message: 'login failed secret-message-value',
      config: { data: JSON.stringify({ email: 'fake@example.com', password: 'fake-secret-password' }), headers: { Authorization: 'bearer login-secret-token' } },
      response: { status: 401, data: { error_code: 'invalid_credentials', error: 'Credenciales inválidas' } }
    };
    UserService.login.mockRejectedValueOnce(loginError);
    fireEvent.change(screen.getByLabelText('Correo o usuario'), { target: { value: 'fake@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'fake-secret-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(screen.getByText('Correo o contraseña incorrectos. Revisa tus datos e intenta de nuevo.')).toBeTruthy());
    expect(screen.getByText('Verifica tus credenciales o recupera tu contraseña.')).toBeTruthy();
    serialized = JSON.stringify(consoleSpy.mock.calls);
    expect(serialized).not.toContain('fake-secret-password');
    expect(serialized).not.toContain('login-secret-token');
    expect(serialized).not.toContain('login failed secret-message-value');
    expect(consoleSpy.mock.calls.flat()).not.toContain(loginError);
    consoleSpy.mockRestore();
  });

  it('shows a friendly rate limit message when Google login returns 429', async () => {
    const googleCredential = 'header.eyJzdWIiOiJmYWtlLWdvb2dsZS1pZCIsImVtYWlsIjoiZmFrZUBleGFtcGxlLmNvbSIsIm5hbWUiOiJGYWtlIn0=.sig';
    UserService.googleLogin.mockRejectedValueOnce({
      response: { status: 429, headers: { 'Retry-After': '20' }, data: { error: 'Too Many Requests' } }
    });
    renderLogin();
    const script = document.querySelector('script[src*="gsi/client"]');
    script?.onload?.();
    await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];
    await act(async () => { callback({ credential: googleCredential }); });
    await waitFor(() => expect(screen.getByText(
      'Demasiados intentos, espera un momento e intenta de nuevo en 20 segundos.'
    )).toBeTruthy());
    expect(screen.getByText('No se pudo iniciar sesión')).toBeTruthy();
    expect(screen.queryByText('No se pudo iniciar sesión con Google.')).toBeNull();
  });

  it('shows password toggle button', () => {
    render(
      <MemoryRouter>
        <V2Login />
      </MemoryRouter>
    );
    
    const toggleButton = screen.getByRole('button', { name: /Mostrar contraseña/i });
    expect(toggleButton).toBeDefined();
    
    fireEvent.click(toggleButton);
    const hideButton = screen.getByRole('button', { name: /Ocultar contraseña/i });
    expect(hideButton).toBeDefined();
  });

  it('shows a friendly rate limit message with retry seconds on 429', async () => {
    UserService.login.mockRejectedValueOnce({
      response: { status: 429, headers: { 'Retry-After': '15' }, data: { error: 'Too Many Requests' } }
    });
    renderLogin();
    fireEvent.change(screen.getByLabelText('Correo o usuario'), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => expect(screen.getByText(
      'Demasiados intentos, espera un momento e intenta de nuevo en 15 segundos.'
    )).toBeTruthy());
    expect(screen.queryByText('Too Many Requests')).toBeNull();
  });

  it('has forgot password link', () => {
    render(
      <MemoryRouter>
        <V2Login />
      </MemoryRouter>
    );
    expect(screen.getByText('¿Olvidaste tu contraseña?')).toBeDefined();
  });

  it('has signup link', () => {
    render(
      <MemoryRouter>
        <V2Login />
      </MemoryRouter>
    );
    expect(screen.getByText('Regístrate aquí')).toBeDefined();
  });

  it('restores saved deep link with pathname, search, and hash after email login', async () => {
    const history = createMemoryHistory({
      initialEntries: [{
        pathname: '/login',
        state: {
          from: { pathname: '/caso/42', search: '?mode=review', hash: '#q2' },
        },
      }],
    });
    UserService.login.mockResolvedValueOnce({
      data: { token: 't', name: 'Dr. Uno', email: 'uno@example.com', id: 1, role: 'player' },
    });

    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Login />
        </V2FeedbackProvider>
      </Router>
    );

    fireEvent.change(screen.getByLabelText('Correo o usuario'), { target: { value: 'uno@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => expect(history.location.pathname).toBe('/caso/42'));
    expect(history.location.search).toBe('?mode=review');
    expect(history.location.hash).toBe('#q2');
  });

  it('falls back to /dashboard for non-admin /admin/* or malicious from targets on email login', async () => {
    for (const badFrom of [{ pathname: '/admin/usuarios' }, 'https://evil.example', '//evil.example']) {
      const history = createMemoryHistory({
        initialEntries: [{ pathname: '/login', state: { from: badFrom } }],
      });
      UserService.login.mockResolvedValueOnce({
        data: { token: 't', name: 'Dr. Uno', email: 'uno@example.com', id: 1, role: 'player' },
      });

      const { unmount } = render(
        <Router history={history}>
          <V2FeedbackProvider>
            <V2Login />
          </V2FeedbackProvider>
        </Router>
      );

      fireEvent.change(screen.getByLabelText('Correo o usuario'), { target: { value: 'uno@example.com' } });
      fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'secret' } });
      fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

      await waitFor(() => expect(history.location.pathname).toBe('/dashboard'));
      unmount();
    }
  });

  it('retains location.state.from after clearing location.state.message', async () => {
    const history = createMemoryHistory({
      initialEntries: [{
        pathname: '/login',
        state: {
          message: 'Tu sesión expiró',
          from: { pathname: '/caso/42', search: '?mode=review' },
        },
      }],
    });

    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Login />
        </V2FeedbackProvider>
      </Router>
    );

    expect(screen.getByRole('status')).toHaveTextContent('Tu sesión expiró');
    await waitFor(() => expect(history.location.state?.message).toBeUndefined());
    expect(history.location.state?.from).toEqual({ pathname: '/caso/42', search: '?mode=review' });
  });

  it('routes new Google players (HTTP 201) to /onboarding preserving saved deep link', async () => {
    const history = createMemoryHistory({
      initialEntries: [{
        pathname: '/login',
        state: { from: { pathname: '/caso/42', search: '?mode=review' } },
      }],
    });
    const credential = 'header.eyJzdWIiOiJnLTIwMSIsImVtYWlsIjoibmV3QGV4YW1wbGUuY29tIiwibmFtZSI6IkRyLiBOdWV2byJ9.sig';
    UserService.googleLogin.mockResolvedValueOnce({
      status: 201,
      data: { token: 't-new', id: 10, role: 'player', preferences: {} },
    });

    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Login />
        </V2FeedbackProvider>
      </Router>
    );

    const script = document.querySelector('script[src*="gsi/client"]');
    script?.onload?.();
    await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];

    await act(async () => {
      await callback({ credential });
    });

    expect(history.location.pathname).toBe('/onboarding');
    expect(history.location.state).toEqual({ from: '/caso/42?mode=review' });
  });

  it('routes returning Google users (HTTP 200) to saved deep link and forwards from to /signup link', async () => {
    const history = createMemoryHistory({
      initialEntries: [{
        pathname: '/login',
        state: { from: { pathname: '/admin/usuarios', search: '?page=2', hash: '#top' } },
      }],
    });
    const credential = 'header.eyJzdWIiOiJnLTIwMCIsImVtYWlsIjoiYWRtaW5AZXhhbXBsZS5jb20iLCJuYW1lIjoiQWRtaW4ifQ==.sig';
    UserService.googleLogin.mockResolvedValueOnce({
      status: 200,
      data: { token: 't-admin', id: 11, role: 'admin', preferences: {} },
    });

    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Login />
        </V2FeedbackProvider>
      </Router>
    );

    // Clicking signup link before Google auth should preserve state.from
    fireEvent.click(screen.getByText('Regístrate aquí'));
    expect(history.location.pathname).toBe('/signup');
    expect(history.location.state).toEqual({
      from: { pathname: '/admin/usuarios', search: '?page=2', hash: '#top' },
    });

    // Go back to /login and complete Google 200 sign-in as admin
    act(() => {
      history.replace({
        pathname: '/login',
        state: { from: { pathname: '/admin/usuarios', search: '?page=2', hash: '#top' } },
      });
    });

    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];
    await act(async () => {
      await callback({ credential });
    });

    expect(history.location.pathname).toBe('/admin/usuarios');
    expect(history.location.search).toBe('?page=2');
    expect(history.location.hash).toBe('#top');
  });
});