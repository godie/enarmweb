import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Login from '../pages/V2Login';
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
    document.querySelector('script[src*="gsi/client"]')?.remove();
  });

  it('renders login form correctly with social buttons', () => {
    render(
      <MemoryRouter>
        <V2Login />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { level: 1, name: 'ENARM' })).toBeDefined();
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
    render(<MemoryRouter><V2Login /></MemoryRouter>);
    const identifierInput = screen.getByLabelText('Correo o usuario');
    fireEvent.change(identifierInput, { target: { value: '   ' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Ingresa tu correo o usuario.');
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
      response: { status: 401, data: { error: 'Credenciales inválidas' } }
    };
    UserService.login.mockRejectedValueOnce(loginError);
    fireEvent.change(screen.getByLabelText('Correo o usuario'), { target: { value: 'fake@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'fake-secret-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Credenciales inválidas'));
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
    render(<MemoryRouter><V2Login /></MemoryRouter>);
    const script = document.querySelector('script[src*="gsi/client"]');
    script?.onload?.();
    await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
    const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];
    await act(async () => { callback({ credential: googleCredential }); });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(
      'Demasiados intentos, espera un momento e intenta de nuevo en 20 segundos.'
    ));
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
    render(<MemoryRouter><V2Login /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Correo o usuario'), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(
      'Demasiados intentos, espera un momento e intenta de nuevo en 15 segundos.'
    ));
    expect(screen.queryByText('Too Many Requests')).toBeNull();
  });

  it('sanitizes raw English Rails errors and Unauthorized responses into inline Spanish alerts', async () => {
    UserService.login.mockRejectedValueOnce({
      response: { status: 400, data: { error: 'param is missing or the value is empty: email' } }
    });
    render(<MemoryRouter><V2Login /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Correo o usuario'), { target: { value: 'test@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(
      'Faltan datos obligatorios en la solicitud. Verifica el formulario e inténtalo de nuevo.'
    ));

    UserService.login.mockRejectedValueOnce({
      response: { status: 401, data: { error: 'Unauthorized' } }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(
      'No se pudo iniciar sesión. Verifica tu correo y contraseña.'
    ));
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
});