import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2AdminDashboard from './V2AdminDashboard';
import UserService from '../../services/UserService';

vi.mock('../../services/UserService');

describe('V2AdminDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders admin stats with estimated revenue and dynamic service statuses', async () => {
    UserService.getAdminStats.mockResolvedValue({
      data: {
        totalUsers: 100,
        activeUsersToday: 10,
        newSubscriptions: 2,
        revenueToday: 198.5,
        services: { server: true, ai: true, stripe: false }
      }
    });

    render(
      <MemoryRouter>
        <V2AdminDashboard />
      </MemoryRouter>
    );

    expect(await screen.findByText('100')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
    expect(screen.getByText('+2')).toBeTruthy();
    expect(screen.getByText('Ingresos Hoy (estimado)')).toBeTruthy();
    expect(screen.getByText(/\$198\.50/)).toBeTruthy();
    expect(screen.getByText('Servidor principal')).toBeTruthy();
    expect(screen.getByText('Servicio de IA')).toBeTruthy();
    expect(screen.getByText('Pagos (Stripe)')).toBeTruthy();
    expect(screen.getAllByText('En línea')).toHaveLength(2);
    expect(screen.getByText('Sin conexión')).toBeTruthy();
  });

  it('shows Sin dato for all three services when services payload is missing', async () => {
    UserService.getAdminStats.mockResolvedValue({
      data: {
        totalUsers: 5,
        activeUsersToday: 0,
        newSubscriptions: 0,
        revenueToday: 0
      }
    });

    render(
      <MemoryRouter>
        <V2AdminDashboard />
      </MemoryRouter>
    );

    expect(await screen.findByText('5')).toBeTruthy();
    expect(screen.getAllByText('Sin dato')).toHaveLength(3);
    expect(screen.queryByText('En línea')).toBeNull();
    expect(screen.getByText(/\$0\.00/)).toBeTruthy();
  });

  it('falls back to services.api for Servidor principal and respects explicit false', async () => {
    UserService.getAdminStats
      .mockResolvedValueOnce({
        data: {
          totalUsers: 1,
          activeUsersToday: 1,
          newSubscriptions: 0,
          revenueToday: 99,
          services: { api: true, ai: true, stripe: true }
        }
      })
      .mockResolvedValueOnce({
        data: {
          totalUsers: 2,
          activeUsersToday: 2,
          newSubscriptions: 1,
          revenueToday: 150,
          services: { server: false, api: true, ai: true, stripe: true }
        }
      });

    render(
      <MemoryRouter>
        <V2AdminDashboard />
      </MemoryRouter>
    );

    expect(await screen.findByText(/\$99\.00/)).toBeTruthy();
    expect(screen.getAllByText('En línea')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: /Actualizar/i }));

    expect(await screen.findByText(/\$150\.00/)).toBeTruthy();
    expect(screen.getAllByText('En línea')).toHaveLength(2);
    expect(screen.getByText('Sin conexión')).toBeTruthy();
    expect(UserService.getAdminStats).toHaveBeenCalledTimes(2);
  });

  it('shows Sin dato for Servidor principal when server and api fields are omitted', async () => {
    UserService.getAdminStats.mockResolvedValue({
      data: {
        totalUsers: 1,
        activeUsersToday: 1,
        newSubscriptions: 0,
        revenueToday: 99,
        services: { ai: true, stripe: true }
      }
    });

    render(
      <MemoryRouter>
        <V2AdminDashboard />
      </MemoryRouter>
    );

    expect(await screen.findByText(/\$99\.00/)).toBeTruthy();
    expect(screen.getAllByText('En línea')).toHaveLength(2);
    expect(screen.getAllByText('Sin dato')).toHaveLength(1);
  });

  it('renders six operational quick action shortcuts and navigates to their routes', async () => {
    UserService.getAdminStats.mockResolvedValue({
      data: {
        totalUsers: 1,
        activeUsersToday: 1,
        newSubscriptions: 0,
        revenueToday: 0,
        services: { server: true, ai: true, stripe: true }
      }
    });
    const history = createMemoryHistory({ initialEntries: ['/admin'] });

    render(
      <Router history={history}>
        <V2AdminDashboard />
      </Router>
    );
    await screen.findByText('Panel de Administración');

    const expectedActions = [
      { label: 'Nuevo caso clínico', icon: 'add', to: '/admin/new/caso' },
      { label: 'Nueva pregunta', icon: 'add_circle', to: '/admin/questions/new' },
      { label: 'Nuevo examen', icon: 'note_add', to: '/admin/new/exam' },
      { label: 'Moderar flashcards', icon: 'style', to: '/admin/flashcards/moderacion' },
      { label: 'Revisar contribuciones', icon: 'volunteer_activism', to: '/admin/contribuciones' },
      { label: 'Revisión clínica', icon: 'fact_check', to: '/admin/revision-clinica' },
    ];

    const quickActionsSection = [...document.querySelectorAll('section')]
      .find((section) => section.querySelector('h2')?.textContent === 'Acciones Rápidas');
    const buttons = [...quickActionsSection.querySelectorAll('button')];

    expect(buttons.map((button) => button.querySelector('span')?.textContent)).toEqual(
      expectedActions.map((action) => action.label)
    );
    expect(buttons.map((button) => button.querySelector('i')?.textContent)).toEqual(
      expectedActions.map((action) => action.icon)
    );

    expectedActions.forEach((action, index) => {
      fireEvent.click(buttons[index]);
      expect(history.location.pathname).toBe(action.to);
    });
  });

  it('retries failed stats fetch in place without reloading the page', async () => {
    const reloadSpy = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, reload: reloadSpy },
    });

    UserService.getAdminStats
      .mockRejectedValueOnce(new Error('API Error'))
      .mockResolvedValueOnce({
        data: {
          totalUsers: 42,
          activeUsersToday: 7,
          newSubscriptions: 3,
          revenueToday: 500,
          services: { server: true, ai: true, stripe: true }
        }
      });

    try {
      render(
        <MemoryRouter>
          <V2AdminDashboard />
        </MemoryRouter>
      );

      expect(await screen.findByText(/Error al cargar estadísticas/i)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      expect(await screen.findByText('42')).toBeTruthy();
      expect(UserService.getAdminStats).toHaveBeenCalledTimes(2);
      expect(reloadSpy).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  });

  it('ignores stale async responses when unmounted during retry', async () => {
    let resolveRetry;
    UserService.getAdminStats
      .mockRejectedValueOnce(new Error('Initial failure'))
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveRetry = resolve;
      }));

    const { unmount } = render(
      <MemoryRouter>
        <V2AdminDashboard />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Error al cargar estadísticas/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(UserService.getAdminStats).toHaveBeenCalledTimes(2);

    unmount();
    resolveRetry({
      data: {
        totalUsers: 999,
        activeUsersToday: 1,
        newSubscriptions: 1,
        revenueToday: 100,
        services: { server: true, ai: true, stripe: true }
      }
    });

    await waitFor(() => {});
  });
});
