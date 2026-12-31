import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2PlayerDashboard from '../pages/V2PlayerDashboard';
import UserService from '../../services/UserService';
import Auth from '../../modules/Auth';
import UnreadMessagesContext from '../contexts/UnreadMessagesContext';

vi.mock('../../services/UserService', () => ({
  default: {
    getUserStats: vi.fn(),
    getAchievements: vi.fn(),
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
    Auth.getUserInfo.mockReturnValue({ name: 'García', id: 7 });
    UserService.getUserStats.mockResolvedValue({
      data: {
        total_answers: 20,
        correct_answers: 15,
        incorrect_answers: 5,
        accuracy_percentage: 75,
        questions_answered: 12,
        total_points: 150,
        progress_by_specialty: [
          { category_id: 1, name: 'Urgencias', answered: 3, correct: 2, total_questions: 10, accuracy: 66.67, progress: 30 },
          { category_id: 2, name: 'Pediatria', answered: 1, correct: 1, total_questions: 5, accuracy: 100, progress: 20 },
        ],
      },
    });
    UserService.getAchievements.mockResolvedValue({
      data: [{ id: 1, name: 'Primer logro real' }],
    });
  });

  it('renders loading state initially', () => {
    UserService.getUserStats.mockReturnValue(new Promise(() => {}));
    UserService.getAchievements.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText('Cargando...')).toBeDefined();
  });

  it('renders user name and real stats from /users/me/stats', async () => {
    renderPage();

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading.textContent).toBe('¡Hola, García!');
    expect(heading.textContent).not.toContain('Dr.');
    expect(screen.getByText('75%')).toBeDefined();
    expect(screen.getByText('Preguntas')).toBeDefined();
    expect(screen.getByText('12')).toBeDefined();
    expect(screen.getByText('150 XP')).toBeDefined();
    const precisionIcon = screen.getByText('Precisión Global')
      .closest('.v2-card-outlined')
      .querySelector('.v2-icon-box-lg');
    expect(precisionIcon.className).toContain('v2-icon-box');
    expect(precisionIcon.querySelector('.material-icons').textContent).toBe('track_changes');
  });

  it('loads achievements for the current user, not the global catalog', async () => {
    renderPage();

    expect(await screen.findByText('Primer logro real')).toBeDefined();
    expect(UserService.getAchievements).toHaveBeenCalledWith(7);
  });

  it('renders progress_by_specialty from /users/me/stats', async () => {
    renderPage();

    expect(await screen.findByText('Urgencias')).toBeDefined();
    expect(screen.getByText('Pediatria')).toBeDefined();
    expect(screen.getByText('30%')).toBeDefined();
    expect(screen.getByText('3/10 preguntas')).toBeDefined();
    expect(screen.getByText('66.67% precisión')).toBeDefined();
    const bar = screen.getByRole('progressbar', { name: 'Progreso en Urgencias' });
    expect(bar).toHaveAttribute('aria-valuenow', '30');
    expect(screen.queryByText('Progreso: Próximamente')).toBeNull();
  });

  it('shows empty state when progress_by_specialty is empty', async () => {
    UserService.getUserStats.mockResolvedValueOnce({
      data: { accuracy_percentage: 0, questions_answered: 0, total_points: 0, progress_by_specialty: [] },
    });
    renderPage();

    expect(await screen.findByText('Aún no hay respuestas. Practica para ver tu progreso por especialidad.')).toBeDefined();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('shows quick action buttons and routes Flashcards de Repaso to /flashcards', async () => {
    const history = createMemoryHistory({ initialEntries: ['/dashboard'] });
    render(
      <Router history={history}>
        <V2PlayerDashboard />
      </Router>
    );
    expect(await screen.findByText('Caso Aleatorio')).toBeDefined();
    expect(screen.getByText('Simulacro Completo')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Estudiar flashcards' }));
    expect(history.location.pathname).toBe('/flashcards');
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

  it('shows a dismissible neutral payment return notice with /suscripcion link and clears query string on /dashboard?payment=success', async () => {
    const history = createMemoryHistory({ initialEntries: ['/dashboard?payment=success'] });
    const replaceSpy = vi.spyOn(history, 'replace');

    render(
      <Router history={history}>
        <V2PlayerDashboard />
      </Router>
    );

    expect(await screen.findByText(/Pago en proceso de confirmación/i)).toBeDefined();
    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent(/Tu suscripción se actualizará cuando Stripe confirme el cargo/i);
    expect(banner).not.toHaveTextContent(/Pago confirmado|se procesó correctamente/i);
    const subLink = screen.getByRole('link', { name: /Ver mi suscripción/i });
    expect(subLink).toHaveAttribute('href', '/suscripcion');
    expect(replaceSpy).toHaveBeenCalledWith('/dashboard');
    expect(history.location.pathname).toBe('/dashboard');
    expect(history.location.search).toBe('');

    fireEvent.click(screen.getByRole('button', { name: /Cerrar mensaje/i }));
    expect(screen.queryByText(/Pago en proceso de confirmación/i)).toBeNull();
  });

  it('does not show the payment return notice when payment query param is absent', async () => {
    renderPage();

    expect(await screen.findByText('García')).toBeDefined();
    expect(screen.queryByText(/Pago en proceso de confirmación/i)).toBeNull();
  });

  it('routes the achievements link to /perfil/publico/:userId with Ver todos label', async () => {
    renderPage();

    expect(await screen.findByText('Primer logro real')).toBeDefined();
    const achievementsLink = screen.getByRole('link', { name: 'Ver todos los logros' });
    expect(achievementsLink).toHaveAttribute('href', '/perfil/publico/7');
    expect(achievementsLink).toHaveTextContent('Ver todos');
  });

  it('hides the achievements link when user.id is absent', async () => {
    Auth.getUserInfo.mockReturnValue({ name: 'García' });
    renderPage();

    expect(await screen.findByText('García')).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Ver todos los logros' })).toBeNull();
    expect(UserService.getAchievements).not.toHaveBeenCalled();
  });

  it('renders a compact unread messages cue linking to /mensajes when totalUnread > 0', async () => {
    render(
      <UnreadMessagesContext.Provider
        value={{
          totalUnread: 3,
          unreadConversationsCount: 2,
          latestMessageAt: '2026-12-30T10:42:00Z',
          refreshUnreadSummary: vi.fn(),
        }}
      >
        <MemoryRouter>
          <V2PlayerDashboard />
        </MemoryRouter>
      </UnreadMessagesContext.Provider>
    );

    expect(await screen.findByText('Tienes 3 mensajes sin leer')).toBeDefined();
    expect(screen.getByText('En 2 conversaciones de estudio')).toBeDefined();
    const link = screen.getByRole('link', { name: /Ver mensajes/i });
    expect(link).toHaveAttribute('href', '/mensajes');
  });

  it('does not render the unread messages cue when totalUnread is 0', async () => {
    renderPage();

    expect(await screen.findByText('García')).toBeDefined();
    expect(screen.queryByText(/mensajes? sin leer/i)).toBeNull();
  });

  it('renders exact saved name without prepending Dr. and falls back to Estudiante when missing', async () => {
    Auth.getUserInfo.mockReturnValue({ name: 'Dra. Ana López', id: 7 });
    const first = renderPage();

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading.textContent).toBe('¡Hola, Dra. Ana López!');
    expect(heading.textContent).not.toContain('Dr. Dra.');
    first.unmount();

    Auth.getUserInfo.mockReturnValue(null);
    renderPage();

    const fallbackHeading = await screen.findByRole('heading', { level: 1 });
    expect(fallbackHeading.textContent).toBe('¡Hola, Estudiante!');
  });
});
