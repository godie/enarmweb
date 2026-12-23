import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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
          cancel_at_period_end: false,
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

  it('shows an error message with a Reintentar button that reloads on click', async () => {
    PaymentService.getSubscription
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({
        data: {
          has_subscription: true,
          subscription: {
            id: 1,
            plan: 'premium_monthly',
            status: 'active',
            cancel_at_period_end: false,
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
      expect(screen.getByText(/No se pudo cargar tu suscripción/i)).toBeTruthy();
    });

    const retryButton = screen.getByRole('button', { name: /Reintentar/i });
    expect(retryButton.className).toContain('v2-btn-primary');
    fireEvent.click(retryButton);

    await waitFor(() => {
      expect(screen.getByText('premium_monthly')).toBeTruthy();
    });
    expect(PaymentService.getSubscription).toHaveBeenCalledTimes(2);
  });

  it('cancels subscription via API and shows scheduled cancellation banner with end date', async () => {
    PaymentService.getSubscription.mockResolvedValue({
      data: {
        has_subscription: true,
        subscription: {
          id: 1,
          plan: 'premium_monthly',
          status: 'active',
          cancel_at_period_end: false,
          current_period_end: '2027-04-15T12:00:00Z'
        }
      }
    });
    PaymentService.cancelSubscription.mockResolvedValue({
      data: {
        has_subscription: true,
        subscription: {
          id: 1,
          plan: 'premium_monthly',
          status: 'active',
          cancel_at_period_end: true,
          current_period_end: '2027-04-15T12:00:00Z'
        }
      }
    });

    render(
      <MemoryRouter>
        <V2SubscriptionManagement />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Cancelar Suscripción/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cancelar Suscripción/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Sí, cancelar/i }));

    await waitFor(() => {
      expect(PaymentService.cancelSubscription).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.queryByRole('button', { name: /Cancelar Suscripción/i })).toBeNull();
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText(/Mantendrás acceso Premium hasta el/i)).toBeTruthy();
    expect(screen.getByText(/Acceso disponible hasta/i)).toBeTruthy();
  });

  it('shows an inline error inside the dialog when cancellation fails', async () => {
    PaymentService.getSubscription.mockResolvedValue({
      data: {
        has_subscription: true,
        subscription: {
          id: 1,
          plan: 'premium_monthly',
          status: 'active',
          cancel_at_period_end: false,
          current_period_end: '2027-04-15T12:00:00Z'
        }
      }
    });
    PaymentService.cancelSubscription.mockRejectedValue({
      response: { status: 422, data: { error: 'No se pudo cancelar la suscripción' } }
    });

    render(
      <MemoryRouter>
        <V2SubscriptionManagement />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Cancelar Suscripción/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cancelar Suscripción/i }));
    fireEvent.click(screen.getByRole('button', { name: /Sí, cancelar/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /No se pudo cancelar tu suscripción\. Intenta de nuevo\./i
      );
    });
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
