import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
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
    { rank: 1, points: 120, nickname: 'doctora_real', avatar: 'https://via.placeholder.com/150' },
    { rank: 2, points: 80, nickname: 'otorrino_real', avatar: null },
  ],
};

describe('V2NationalLeaderboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    LeaderboardService.getNationalLeaderboard.mockResolvedValue({ data: mockLeaderboard });
  });

  it('shows loading state while fetching', () => {
    LeaderboardService.getNationalLeaderboard.mockReturnValue(new Promise(() => {}));
    render(<V2NationalLeaderboard />);
    expect(screen.getByText('Cargando ranking…')).toBeTruthy();
  });

  it('renders current user and top players from the real API', async () => {
    render(<V2NationalLeaderboard />);

    expect(await screen.findByText('e2e_player')).toBeTruthy();
    const currentAvatar = screen.getByText('e2e_player')
      .closest('section')
      .querySelector('.v2-icon-box-md');
    expect(currentAvatar.className).toContain('v2-icon-box');
    expect(currentAvatar.textContent).toBe('E');
    expect(screen.getByText('doctora_real')).toBeTruthy();
    expect(screen.getByText('otorrino_real')).toBeTruthy();
    expect(screen.getByText('120 XP')).toBeTruthy();
    expect(screen.getByText('80 XP')).toBeTruthy();
    expect(screen.queryByText('Dr. House')).toBeNull();
    expect(screen.queryByText('Tú (Dr. García)')).toBeNull();
    expect(LeaderboardService.getNationalLeaderboard).toHaveBeenCalledTimes(1);
  });

  it('shows an empty state when there are no players', async () => {
    LeaderboardService.getNationalLeaderboard.mockResolvedValueOnce({ data: { currentUser: null, topPlayers: [] } });
    render(<V2NationalLeaderboard />);

    expect(await screen.findByText('Aún no hay participantes en el ranking')).toBeTruthy();
    expect(screen.getByText('Próximamente habrá posiciones disponibles.')).toBeTruthy();
  });

  it('shows error state on API failure and retries without mock data', async () => {
    LeaderboardService.getNationalLeaderboard.mockRejectedValueOnce(new Error('Network error'));
    render(<V2NationalLeaderboard />);

    expect(await screen.findByText('No se pudo cargar el ranking')).toBeTruthy();
    expect(screen.queryByText('Dr. House')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('e2e_player')).toBeTruthy();
    await waitFor(() => expect(LeaderboardService.getNationalLeaderboard).toHaveBeenCalledTimes(2));
  });

  it('disables weekly/monthly with Próximamente and keeps Histórico active', async () => {
    render(<V2NationalLeaderboard />);
    await screen.findByText('e2e_player');

    const weekly = screen.getByRole('button', { name: /Semanal/ });
    const monthly = screen.getByRole('button', { name: /Mensual/ });
    const historico = screen.getByRole('button', { name: 'Histórico' });

    expect(weekly).toBeDisabled();
    expect(monthly).toBeDisabled();
    expect(weekly.textContent).toContain('Próximamente');
    expect(monthly.textContent).toContain('Próximamente');
    expect(historico).not.toBeDisabled();
    expect(historico.className).toContain('v2-btn-filled');
    expect(LeaderboardService.getNationalLeaderboard).toHaveBeenCalledTimes(1);
  });
});
