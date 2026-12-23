import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminDashboard from './V2AdminDashboard';
import { ADMIN_SECTIONS } from '../layouts/V2AdminApp';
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
    expect(screen.getByText('Servidor principal')).toBeTruthy();
    expect(screen.getByText('Servicio de IA')).toBeTruthy();
    expect(screen.getByText('Pagos (Stripe)')).toBeTruthy();
    expect(screen.getAllByText('En línea')).toHaveLength(2);
    expect(screen.getByText('Sin conexión')).toBeTruthy();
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

  it('shows En línea for IA and Stripe when services are true', async () => {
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
    expect(screen.getAllByText('En línea')).toHaveLength(3);
  });

  it('renders quick actions from ADMIN_SECTIONS in sidebar order', async () => {
    UserService.getAdminStats.mockResolvedValue({
      data: { totalUsers: 1, activeUsersToday: 1, newSubscriptions: 0, revenueToday: 0, services: { ai: true, stripe: true } }
    });
    render(
      <MemoryRouter>
        <V2AdminDashboard />
      </MemoryRouter>
    );
    await screen.findByText('Panel de Administración');

    const expected = ADMIN_SECTIONS.filter((section) => section.to !== '/admin');
    const buttons = [...document.querySelectorAll('section')]
      .find((section) => section.querySelector('h2')?.textContent === 'Acciones Rápidas')
      .querySelectorAll('button');
    expect([...buttons].map((button) => button.querySelector('span')?.textContent)).toEqual(expected.map((section) => section.label));
    expect([...buttons].map((button) => button.querySelector('i')?.textContent)).toEqual(expected.map((section) => section.icon));
    expect(screen.queryByText('Moderar Flashcards (IA)')).toBeNull();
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
