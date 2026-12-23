import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2PublicProfile from './V2PublicProfile';
import UserService from '../../services/UserService';
import MessageService from '../../services/MessageService';
import Auth from '../../modules/Auth';

// Mock useHistory
const mockGoBack = vi.fn();
const mockPush = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({
      goBack: mockGoBack,
      push: mockPush
    }),
    useParams: () => ({
      userId: '7'
    })
  };
});

vi.mock('../../services/UserService');
vi.mock('../../services/MessageService');

describe('V2PublicProfile', () => {
  const mockProfile = {
    id: 7,
    nickname: "Dr. Test",
    name: "Test Name",
    specialty: "Medicina Interna",
    verified: true,
    avatar: "http://example.com/avatar.png",
    stats: { totalPoints: 1000, casesSolved: 50, accuracy: 90 },
    achievements: [
      {
        id: 1,
        name: "Test Achievement",
        description: "Descripción del logro",
        icon_url: "http://example.com/icon.png",
        points: 10
      }
    ]
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    Auth.saveUserInfo({ id: 99, name: 'Current User' });
    UserService.getPublicProfile.mockResolvedValue({ data: mockProfile });
    MessageService.sendMessage.mockResolvedValue({ data: { id: 101, content: 'Hola' } });
  });

  it('renders flat API profile, stats and achievements correctly', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    expect(screen.getByText('Medicina Interna')).toBeTruthy();
    expect(screen.getByText('1,000')).toBeTruthy();
    expect(screen.getByText('50')).toBeTruthy();
    expect(screen.getByText('90%')).toBeTruthy();
    expect(screen.getByText('Test Achievement')).toBeTruthy();
    expect(screen.getByText('Descripción del logro')).toBeTruthy();
    expect(screen.getByText('10 pts')).toBeTruthy();
  });

  it('shows empty achievements and neutral avatar/specialty for null fields', async () => {
    UserService.getPublicProfile.mockResolvedValue({
      data: {
        id: 7,
        nickname: 'E2E Player',
        name: 'E2E Player',
        specialty: null,
        verified: false,
        avatar: null,
        stats: { totalPoints: 0, casesSolved: 0, accuracy: 0 },
        achievements: []
      }
    });

    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('E2E Player')).toBeTruthy();
    expect(screen.getByText('Sin especialidad registrada')).toBeTruthy();
    expect(screen.getByText('Aún no tiene logros.')).toBeTruthy();
    expect(screen.getAllByText('0').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('0%')).toBeTruthy();
    expect(screen.queryByText('Dra. Elena Martínez')).toBeNull();
  });

  it('shows error with Reintentar and retries without mock fallback', async () => {
    UserService.getPublicProfile.mockRejectedValueOnce(new Error('Network error'));

    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('No se pudo cargar el perfil del usuario.')).toBeTruthy();
    expect(screen.queryByText('Dra. Elena Martínez')).toBeNull();
    expect(screen.queryByText(/12450|12,450/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    expect(UserService.getPublicProfile).toHaveBeenCalledTimes(2);
  });

  it('removes disabled coming-soon actions and enables Enviar mensaje for peers', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Seguir/i })).toBeNull();
    expect(screen.queryByText(/Próximamente/i)).toBeNull();

    const messageBtn = screen.getByRole('button', { name: /Enviar mensaje/i });
    expect(messageBtn.disabled).toBe(false);
    expect(screen.queryByRole('button', { name: /Más opciones/i })).toBeNull();
    expect(screen.queryByText('Actividad')).toBeNull();
  });

  it('hides Enviar mensaje when viewing own profile', async () => {
    Auth.saveUserInfo({ id: 7, name: 'Dr. Test' });

    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Enviar mensaje/i })).toBeNull();
  });

  it('opens inline message modal, validates empty input, sends message, and links to /mensajes', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/i }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();
    expect(screen.getByText('Mensaje para Dr. Test')).toBeTruthy();
    expect(screen.getByText('El mensaje aparecerá en tu bandeja de Mensajes.')).toBeTruthy();

    // Empty submission shows inline validation error
    fireEvent.click(screen.getByRole('button', { name: /^Enviar$/i }));
    expect(screen.getByRole('alert').textContent).toMatch(/Escribe un mensaje/i);
    expect(MessageService.sendMessage).not.toHaveBeenCalled();

    // Type message and submit
    const textarea = screen.getByLabelText('Tu mensaje');
    fireEvent.change(textarea, { target: { value: 'Hola, repasamos casos de cardiología?' } });
    fireEvent.click(screen.getByRole('button', { name: /^Enviar$/i }));

    await waitFor(() => {
      expect(MessageService.sendMessage).toHaveBeenCalledWith({
        receiver_id: 7,
        content: 'Hola, repasamos casos de cardiología?'
      });
    });

    // Modal closes and confirmation toast with link to /mensajes appears
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const toast = screen.getByRole('status');
    expect(toast.textContent).toMatch(/Mensaje enviado a Dr\. Test/i);

    fireEvent.click(screen.getByRole('button', { name: /Ir a Mensajes/i }));
    expect(mockPush).toHaveBeenCalledWith('/mensajes');
  });

  it('shows inline rate-limit error using getRateLimitMessage on 429', async () => {
    MessageService.sendMessage.mockRejectedValueOnce({
      response: {
        status: 429,
        headers: { 'retry-after': '45' }
      }
    });

    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/i }));
    fireEvent.change(screen.getByLabelText('Tu mensaje'), { target: { value: 'Mensaje de prueba' } });
    fireEvent.click(screen.getByRole('button', { name: /^Enviar$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Demasiados intentos.*45 segundos/i);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('closes message modal on Escape key', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('falls back cleanly to placeholder icon when avatar image fails to load', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    const avatarImg = screen.getByAltText('Dr. Test');
    expect(avatarImg.tagName).toBe('IMG');

    fireEvent.error(avatarImg);

    await waitFor(() => {
      expect(screen.queryByAltText('Dr. Test')).toBeNull();
    });
    expect(screen.getByLabelText('Dr. Test')).toBeTruthy();
  });

  it('navigates back when back button is clicked', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mockGoBack).toHaveBeenCalled();
  });
});
