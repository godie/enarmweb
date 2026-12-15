import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2SubscriptionManagement from './V2SubscriptionManagement';
import PaymentService from '../../services/PaymentService';

vi.mock('../../services/PaymentService');

describe('V2SubscriptionManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the subscription returned by the backend', async () => {
    PaymentService.getSubscription.mockResolvedValue({
      data: {
        has_subscription: true,
        subscription: {
          id: 1,
          plan: 'premium_monthly',
          status: 'active',
          current_period_end: '2027-04-15T00:00:00Z'
        }
      }
    });

    render(
      <MemoryRouter>
        <V2SubscriptionManagement />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('premium_monthly')).toBeTruthy();
    });
    expect(screen.getByText('active')).toBeTruthy();
    expect(PaymentService.getSubscription).toHaveBeenCalled();
  });

  it('shows an empty state when there is no subscription', async () => {
    PaymentService.getSubscription.mockResolvedValue({
      data: { has_subscription: false, subscription: null }
    });

    render(
      <MemoryRouter>
        <V2SubscriptionManagement />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No tienes una suscripción activa/i)).toBeTruthy();
    });
    expect(screen.getByText('Ir al checkout')).toBeTruthy();
  });

  it('shows an error message when the request fails', async () => {
    PaymentService.getSubscription.mockRejectedValue(new Error('boom'));

    render(
      <MemoryRouter>
        <V2SubscriptionManagement />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No se pudo cargar tu suscripción/i)).toBeTruthy();
    });
  });
});
