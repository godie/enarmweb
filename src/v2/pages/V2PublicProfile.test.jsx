import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2PublicProfile from './V2PublicProfile';
import UserService from '../../services/UserService';
import Auth from '../../modules/Auth';

// Mock useHistory
const mockGoBack = vi.fn();
const mockPush = vi.fn();
let mockHistoryIndex = 1;
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({
      get index() { return mockHistoryIndex; },
      goBack: mockGoBack,
      push: mockPush
    }),
    useParams: () => ({
      userId: '7'
    })
  };
});

vi.mock('../../services/UserService');
vi.mock('../../modules/Auth', () => ({
  default: {
    getUserInfo: vi.fn(() => ({ id: 99, name: 'Current Viewer' }))
  }
}));

describe('V2PublicProfile', () => {
  const mockProfile = {
    id: 7,
    nickname: "Dr. Test",
    name: "Test Name",
    specialty: "Aspirante a Todo",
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
    mockHistoryIndex = 1;
    Auth.getUserInfo.mockReturnValue({ id: 99, name: 'Current Viewer' });
    UserService.getPublicProfile.mockResolvedValue({ data: mockProfile });
  });

  it('renders flat API profile, stats and achievements correctly', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    expect(screen.getByText('Aspirante a Todo')).toBeTruthy();
    expect(screen.getByText('1,000')).toBeTruthy();
    expect(screen.getByText('50')).toBeTruthy();
    expect(screen.getByText('90%')).toBeTruthy();
    expect(screen.getByText('Test Achievement')).toBeTruthy();
    expect(screen.getByText('Descripción del logro')).toBeTruthy();
    expect(screen.getByText(/10 pts/)).toBeTruthy();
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

  it('renders active Enviar mensaje button without disabled Próximamente buttons and routes to /mensajes?userId=', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    expect(screen.queryByText(/Próximamente/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Seguir/i })).toBeNull();

    const messageBtn = screen.getByRole('button', { name: /Enviar mensaje/i });
    expect(messageBtn.disabled).toBe(false);

    fireEvent.click(messageBtn);
    expect(mockPush).toHaveBeenCalledWith('/mensajes?userId=7');
  });

  it('hides Enviar mensaje button when viewing own profile', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 7, name: 'Dr. Test' });

    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Enviar mensaje/i })).toBeNull();
  });

  it('shows second-person empty achievements copy when viewing own profile', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 7, name: 'Dr. Test' });
    UserService.getPublicProfile.mockResolvedValue({
      data: {
        ...mockProfile,
        achievements: []
      }
    });

    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    expect(screen.getByText('Aún no tienes logros.')).toBeTruthy();
    expect(screen.queryByText('Aún no tiene logros.')).toBeNull();
  });

  it('falls back to initials badge when avatar image fails to load', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    const img = await screen.findByRole('img', { name: 'Dr. Test' });
    expect(img.tagName).toBe('IMG');

    fireEvent.error(img);

    const fallback = screen.getByRole('img', { name: 'Dr. Test' });
    expect(fallback.tagName).toBe('DIV');
    expect(fallback.textContent).toBe('TE');
  });

  it('navigates back when in-app history exists and falls back to /leaderboard on deep link', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);

    mockHistoryIndex = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mockPush).toHaveBeenCalledWith('/leaderboard');
  });

  it('does not render verification badge for students with achievements when specialistVerified is absent or false', async () => {
    UserService.getPublicProfile.mockResolvedValue({
      data: {
        ...mockProfile,
        verified: true,
        specialistVerified: false,
      }
    });

    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    expect(screen.getByText('Test Achievement')).toBeTruthy();
    expect(screen.queryByText('Especialista verificado')).toBeNull();
    expect(screen.queryByTitle('Perfil verificado')).toBeNull();
  });

  it('renders an accessible Especialista verificado badge only when specialistVerified is true', async () => {
    UserService.getPublicProfile.mockResolvedValue({
      data: {
        ...mockProfile,
        nickname: 'Ana López',
        name: 'Ana López',
        avatar: null,
        verified: true,
        specialistVerified: true,
      }
    });

    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Ana López')).toBeTruthy();
    expect(screen.getByText('Especialista verificado')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Ana López' }).textContent).toBe('AL');
  });

  it('keeps initials extraction resilient to legacy Dra. names and falls back to Estudiante when unnamed', async () => {
    UserService.getPublicProfile.mockResolvedValueOnce({
      data: {
        ...mockProfile,
        nickname: 'Dra. Ana López',
        name: 'Dra. Ana López',
        avatar: null,
      }
    });

    const first = render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dra. Ana López')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Dra. Ana López' }).textContent).toBe('AL');
    first.unmount();

    UserService.getPublicProfile.mockResolvedValueOnce({
      data: {
        ...mockProfile,
        nickname: '',
        name: '',
        avatar: null,
      }
    });

    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Estudiante')).toBeTruthy();
  });
});
