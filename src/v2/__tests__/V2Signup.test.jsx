import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Signup from '../pages/V2Signup';
import UserService from '../../services/UserService';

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
  });

  it('has login link', () => {
    render(
      <MemoryRouter>
        <V2Signup />
      </MemoryRouter>
    );
    expect(screen.getByText('Inicia sesión')).toBeDefined();
  });
});
