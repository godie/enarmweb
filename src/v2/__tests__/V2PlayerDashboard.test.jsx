import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2PlayerDashboard from '../pages/V2PlayerDashboard';
import UserService from '../../services/UserService';
import ExamService from '../../services/ExamService';

vi.mock('../../services/UserService', () => ({
  default: {
    getUserStats: vi.fn(),
    getAchievements: vi.fn(),
  },
}));

vi.mock('../../services/ExamService', () => ({
  default: {
    loadCategories: vi.fn(),
  },
}));

vi.mock('../../modules/Auth', () => ({
  default: {
    getUserInfo: vi.fn(() => ({ name: 'García', id: 7 })),
  },
}));

const renderPage = () => render(
  <MemoryRouter>
    <V2PlayerDashboard />
  </MemoryRouter>
);

describe('V2PlayerDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    UserService.getUserStats.mockResolvedValue({
      data: {
        total_answers: 20,
        correct_answers: 15,
        incorrect_answers: 5,
        accuracy_percentage: 75,
        questions_answered: 12,
        total_points: 150,
      },
    });
    ExamService.loadCategories.mockResolvedValue({
      data: [
        { id: 1, name: 'Urgencias' },
        { id: 2, name: 'Pediatria' },
      ],
    });
    UserService.getAchievements.mockResolvedValue({
      data: [{ id: 1, name: 'Primer logro real' }],
    });
  });

  it('renders loading state initially', () => {
    UserService.getUserStats.mockReturnValue(new Promise(() => {}));
    ExamService.loadCategories.mockReturnValue(new Promise(() => {}));
    UserService.getAchievements.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText('Cargando...')).toBeDefined();
  });

  it('renders user name and real stats from /users/me/stats', async () => {
    renderPage();

    expect(await screen.findByText(/Dr. García/)).toBeDefined();
    expect(screen.getByText('75%')).toBeDefined();
    expect(screen.getByText('Preguntas')).toBeDefined();
    expect(screen.getByText('12')).toBeDefined();
    expect(screen.getByText('150 XP')).toBeDefined();
  });

  it('loads achievements for the current user, not the global catalog', async () => {
    renderPage();

    expect(await screen.findByText('Primer logro real')).toBeDefined();
    expect(UserService.getAchievements).toHaveBeenCalledWith(7);
  });

  it('shows real categories with upcoming progress label', async () => {
    renderPage();

    expect(await screen.findByText('Urgencias')).toBeDefined();
    expect(screen.getByText('Pediatria')).toBeDefined();
    expect(screen.getAllByText('Progreso: Próximamente').length).toBe(2);
    expect(screen.queryByText('74%')).toBeNull();
  });

  it('shows quick action buttons', async () => {
    renderPage();
    expect(await screen.findByText('Caso Aleatorio')).toBeDefined();
    expect(screen.getByText('Simulacro Completo')).toBeDefined();
  });

  it('shows error state without mock data and retries', async () => {
    UserService.getUserStats.mockRejectedValueOnce(new Error('API Error'));
    renderPage();

    expect(await screen.findByText('No se pudieron cargar los datos del panel. Intenta de nuevo.')).toBeDefined();
    expect(screen.queryByText(/Usando datos de demostración/i)).toBeNull();
    expect(screen.queryByText('12')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => expect(UserService.getUserStats).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('75%')).toBeDefined();
  });
});
