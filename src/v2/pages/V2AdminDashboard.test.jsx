import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminDashboard from './V2AdminDashboard';
import UserService from '../../services/UserService';

vi.mock('../../services/UserService');

describe('V2AdminDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders admin stats with estimated revenue and service statuses', async () => {
    UserService.getAdminStats.mockResolvedValue({
      data: {
        totalUsers: 100,
        activeUsersToday: 10,
        newSubscriptions: 2,
        revenueToday: 198.5,
        services: { ai: true, stripe: false }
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
    expect(screen.getAllByText('Online')).toHaveLength(2);
    expect(screen.getByText('Offline')).toBeTruthy();
  });

  it('shows Sin dato for both services when services payload is missing', async () => {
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
    expect((await screen.findAllByText('Sin dato')).length).toBe(2);
    expect(screen.getByText(/\$0\.00/)).toBeTruthy();
  });

  it('shows Online for IA and Stripe when services are true', async () => {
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
    expect(screen.getAllByText('Online')).toHaveLength(3);
  });

  it('renders error state when API fails', async () => {
    UserService.getAdminStats.mockRejectedValue(new Error('API Error'));

    render(
      <MemoryRouter>
        <V2AdminDashboard />
      </MemoryRouter>
    );

    await screen.findByText(/Error al cargar estadísticas/i);
    expect(true).toBe(true);
  });
});
