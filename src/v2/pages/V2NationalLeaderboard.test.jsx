import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2NationalLeaderboard from './V2NationalLeaderboard';
import LeaderboardService from '../../services/LeaderboardService';

vi.mock('../../services/LeaderboardService', () => ({
  default: {
    getNationalLeaderboard: vi.fn(),
  },
}));

const mockLeaderboard = {
  currentUser: { rank: 7, points: 0, nickname: 'e2e_player', avatar: 'https://via.placeholder.com/150' },
  topPlayers: [
    { id: 101, rank: 1, points: 120, nickname: 'doctora_real', avatar: 'https://via.placeholder.com/150' },
    { id: 202, rank: 2, points: 80, nickname: 'otorrino_real', avatar: null },
  ],
};

const renderLeaderboard = () => render(
  <MemoryRouter>
    <V2NationalLeaderboard />
  </MemoryRouter>
);

describe('V2NationalLeaderboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    LeaderboardService.getNationalLeaderboard.mockResolvedValue({ data: mockLeaderboard });
  });

  it('shows loading state while fetching', () => {
    LeaderboardService.getNationalLeaderboard.mockReturnValue(new Promise(() => {}));
    renderLeaderboard();
    expect(screen.getByText('Cargando ranking…')).toBeTruthy();
  });

  it('renders current user and clickable top player links from the real API', async () => {
    renderLeaderboard();

    expect(await screen.findByText('e2e_player')).toBeTruthy();
    const currentAvatar = screen.getByText('e2e_player')
      .closest('section')
      .querySelector('.v2-icon-box-md');
    expect(currentAvatar.className).toContain('v2-icon-box');
    expect(currentAvatar.textContent).toBe('E');

    const firstLink = screen.getByRole('link', { name: 'Ver perfil público de doctora_real' });
    expect(firstLink.getAttribute('href')).toBe('/perfil/publico/101');
    const secondLink = screen.getByRole('link', { name: 'Ver perfil público de otorrino_real' });
    expect(secondLink.getAttribute('href')).toBe('/perfil/publico/202');

    expect(screen.getByText('120 XP')).toBeTruthy();
    expect(screen.getByText('80 XP')).toBeTruthy();
    expect(screen.queryByText('Dr. House')).toBeNull();
    expect(screen.queryByText('Tú (Dr. García)')).toBeNull();
    expect(LeaderboardService.getNationalLeaderboard).toHaveBeenCalledTimes(1);
  });

  it('shows an empty state when there are no players', async () => {
    LeaderboardService.getNationalLeaderboard.mockResolvedValueOnce({ data: { currentUser: null, topPlayers: [] } });
    renderLeaderboard();

    expect(await screen.findByText('Aún no hay participantes en el ranking')).toBeTruthy();
    expect(screen.getByText('Completa una sesión de práctica para aparecer en el ranking.')).toBeTruthy();
    expect(screen.queryByText(/Próximamente/i)).toBeNull();
  });

  it('shows error state on API failure and retries without mock data', async () => {
    LeaderboardService.getNationalLeaderboard.mockRejectedValueOnce(new Error('Network error'));
    renderLeaderboard();

    expect(await screen.findByText('No se pudo cargar el ranking')).toBeTruthy();
    expect(screen.queryByText('Dr. House')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('e2e_player')).toBeTruthy();
    await waitFor(() => expect(LeaderboardService.getNationalLeaderboard).toHaveBeenCalledTimes(2));
  });

  it('renders theme-aware medal classes for top 3 ranks without inline hex colors', async () => {
    LeaderboardService.getNationalLeaderboard.mockResolvedValueOnce({
      data: {
        currentUser: mockLeaderboard.currentUser,
        topPlayers: [
          { id: 101, rank: 1, points: 120, nickname: 'doctora_real', avatar: null },
          { id: 202, rank: 2, points: 80, nickname: 'otorrino_real', avatar: null },
          { id: 303, rank: 3, points: 60, nickname: 'cardio_real', avatar: null },
        ],
      },
    });
    const { container } = renderLeaderboard();
    await screen.findByText('cardio_real');

    const gold = container.querySelector('.v2-medal-gold');
    const silver = container.querySelector('.v2-medal-silver');
    const bronze = container.querySelector('.v2-medal-bronze');
    expect(gold).toBeTruthy();
    expect(silver).toBeTruthy();
    expect(bronze).toBeTruthy();
    expect(gold.getAttribute('style')).toBeNull();
    expect(silver.getAttribute('style')).toBeNull();
    expect(bronze.getAttribute('style')).toBeNull();
  });

  it('does not render disabled Semanal or Mensual Próximamente tabs', async () => {
    renderLeaderboard();
    await screen.findByText('e2e_player');

    expect(screen.queryByRole('button', { name: /Semanal/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Mensual/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Próximamente/i })).toBeNull();
    expect(LeaderboardService.getNationalLeaderboard).toHaveBeenCalledTimes(1);
  });
});
