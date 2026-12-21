import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2PublicProfile from './V2PublicProfile';
import UserService from '../../services/UserService';

// Mock useHistory
const mockGoBack = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({
      goBack: mockGoBack
    }),
    useParams: () => ({
      userId: 'test-user-id'
    })
  };
});

vi.mock('../../services/UserService');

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

  it('shows unavailable social actions as disabled with honest labels', async () => {
    render(
      <MemoryRouter>
        <V2PublicProfile />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dr. Test')).toBeTruthy();
    const follow = screen.getByRole('button', { name: /Seguir.*Próximamente/i });
    expect(follow.disabled).toBe(true);
    expect(follow.textContent).toMatch(/Próximamente/i);
    expect(screen.queryByRole('button', { name: /Enviar mensaje/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Más opciones/i })).toBeNull();
    expect(screen.queryByText('Actividad')).toBeNull();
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
