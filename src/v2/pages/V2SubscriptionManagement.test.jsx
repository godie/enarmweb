import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2SubscriptionManagement from './V2SubscriptionManagement';
import PaymentService from '../../services/PaymentService';

vi.mock('../../services/PaymentService');

const featureState = vi.hoisted(() => ({ stripeEnabled: true, loading: false }));
vi.mock('../hooks/useFeatureFlags', () => ({
  default: () => ({
    features: { stripeEnabled: featureState.stripeEnabled, specialistsEnabled: false },
    loading: featureState.loading,
  }),
}));

describe('V2SubscriptionManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    featureState.stripeEnabled = true;
    featureState.loading = false;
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
      expect(screen.getByText('ENARM Premium Mensual')).toBeTruthy();
    });
    expect(screen.getByText('Activa')).toBeTruthy();
    expect(screen.getByText('Plan Actual')).toBeTruthy();
    expect(screen.getByText('Próximo cobro')).toBeTruthy();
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
    expect(retryButton.className).toContain('v2-alert-banner-retry');
    fireEvent.click(retryButton);

    await waitFor(() => {
      expect(screen.getByText('ENARM Premium Mensual')).toBeTruthy();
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

  it('traps focus inside the cancel dialog, closes with Escape and restores focus to the trigger', async () => {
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

    render(
      <MemoryRouter>
        <V2SubscriptionManagement />
      </MemoryRouter>
    );

    const trigger = await screen.findByRole('button', { name: /Cancelar Suscripción/i });
    trigger.focus();
    fireEvent.click(trigger);

    const maintain = screen.getByRole('button', { name: 'Mantener' });
    const confirm = screen.getByRole('button', { name: /Sí, cancelar/i });
    expect(maintain).toHaveFocus();

    // Shift+Tab on the first focusable wraps to the last one inside the dialog.
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(confirm).toHaveFocus();

    // Tab on the last focusable wraps to the first one inside the dialog.
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(maintain).toHaveFocus();

    // If focus escapes to the background, Tab pulls it back into the dialog.
    trigger.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(maintain).toHaveFocus();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('returns focus to the trigger when Mantener closes the dialog', async () => {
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

    render(
      <MemoryRouter>
        <V2SubscriptionManagement />
      </MemoryRouter>
    );

    const trigger = await screen.findByRole('button', { name: /Cancelar Suscripción/i });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Mantener' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('disables both dialog actions and makes a single API call on double click while cancelling', async () => {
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
    let resolveCancel;
    PaymentService.cancelSubscription.mockReturnValue(new Promise((resolve) => {
      resolveCancel = resolve;
    }));

    render(
      <MemoryRouter>
        <V2SubscriptionManagement />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Cancelar Suscripción/i }));
    const maintain = screen.getByRole('button', { name: 'Mantener' });
    const confirm = screen.getByRole('button', { name: /Sí, cancelar/i });

    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(PaymentService.cancelSubscription).toHaveBeenCalledTimes(1);
    expect(confirm).toBeDisabled();
    expect(maintain).toBeDisabled();

    // Escape and backdrop click are blocked while cancelling is in progress
    fireEvent.keyDown(window, { key: 'Escape' });
    const portalBackdrop = screen.getByRole('dialog').closest('[data-v2-overlay-portal="true"]');
    fireEvent.click(portalBackdrop);
    expect(screen.getByRole('dialog')).toBeTruthy();

    await act(async () => {
      resolveCancel({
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
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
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

  it('falls back to /perfil on deep link and navigates back when prior history exists', async () => {
    PaymentService.getSubscription.mockResolvedValue({ data: { has_subscription: false, subscription: null } });

    const deepLinkHistory = createMemoryHistory({ initialEntries: ['/suscripcion'] });
    const { unmount } = render(
      <Router history={deepLinkHistory}>
        <V2SubscriptionManagement />
      </Router>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(deepLinkHistory.location.pathname).toBe('/perfil');
    await waitFor(() => {});
    unmount();

    const inAppHistory = createMemoryHistory({
      initialEntries: ['/dashboard', '/suscripcion'],
      initialIndex: 1,
    });
    render(
      <Router history={inAppHistory}>
        <V2SubscriptionManagement />
      </Router>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(inAppHistory.location.pathname).toBe('/dashboard');
    await waitFor(() => {});
  });

  it('shows Próximamente and does not fetch subscription when stripeEnabled is false', async () => {
    featureState.stripeEnabled = false;
    render(
      <MemoryRouter>
        <V2SubscriptionManagement />
      </MemoryRouter>
    );

    expect(await screen.findByText('Próximamente')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Gestionar Suscripción' })).toBeTruthy();
    expect(PaymentService.getSubscription).not.toHaveBeenCalled();
  });

  it('renders localized label and Fin de prueba caption for trialing subscription with cancel option', async () => {
    PaymentService.getSubscription.mockResolvedValue({
      data: {
        has_subscription: true,
        subscription: {
          id: 2,
          plan: 'premium_monthly',
          plan_name: 'ENARM Premium Mensual',
          status: 'trialing',
          cancel_at_period_end: false,
          current_period_end: '2027-04-15T12:00:00Z',
        },
      },
    });

    render(
      <MemoryRouter>
        <V2SubscriptionManagement />
      </MemoryRouter>
    );

    expect(await screen.findByText('En prueba')).toBeTruthy();
    expect(screen.getByText('Plan Actual')).toBeTruthy();
    expect(screen.getByText('Fin de prueba')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Cancelar Suscripción/i })).toBeTruthy();
  });

  const mockEndedSubscription = (status) => {
    PaymentService.getSubscription.mockResolvedValue({
      data: {
        has_subscription: false,
        subscription: {
          id: 10,
          plan: 'premium_monthly',
          plan_name: 'ENARM Premium Mensual',
          status,
          cancel_at_period_end: status === 'canceled',
          current_period_end: '2026-11-15T12:00:00Z',
        },
      },
    });
  };

  it.each([
    ['canceled', 'Cancelada', 'Último plan', 'Finalizó el', 'Renovar suscripción'],
    ['incomplete_expired', 'Expirada', 'Último plan', 'Expiró el', 'Renovar suscripción'],
    ['paused', 'Pausada', 'Plan pausado', 'Pausada hasta', 'Renovar suscripción'],
  ])(
    'renders localized status, date caption, and /checkout renewal CTA for ended %s subscriptions',
    async (status, expectedLabel, expectedEyebrow, expectedDateCaption, expectedCta) => {
      mockEndedSubscription(status);

      const history = createMemoryHistory({ initialEntries: ['/suscripcion'] });
      render(
        <Router history={history}>
          <V2SubscriptionManagement />
        </Router>
      );

      expect(await screen.findByText('ENARM Premium Mensual')).toBeTruthy();
      expect(screen.getAllByText(expectedLabel).length).toBeGreaterThan(0);
      expect(screen.getByText(expectedEyebrow)).toBeTruthy();
      expect(screen.getAllByText(expectedDateCaption).length).toBeGreaterThan(0);
      expect(screen.queryByRole('button', { name: /Cancelar Suscripción/i })).toBeNull();

      const ctaButton = screen.getByRole('button', { name: new RegExp(expectedCta, 'i') });
      fireEvent.click(ctaButton);
      expect(history.location.pathname).toBe('/checkout');
    }
  );

  it.each([
    ['past_due', 'Pago vencido', 'Plan con pago pendiente', 'Último periodo', 'Pago pendiente de regularizar'],
    ['incomplete', 'Pago pendiente', 'Plan pendiente', 'Pago pendiente', 'Pago pendiente de finalizar'],
    ['unpaid', 'Impaga', 'Plan con pago pendiente', 'Último periodo', 'Pago pendiente de regularizar'],
  ])(
    'renders localized status and informational note without checkout CTA for pending-payment %s subscriptions',
    async (status, expectedLabel, expectedEyebrow, expectedDateCaption, expectedRecoveryTitle) => {
      mockEndedSubscription(status);

      const history = createMemoryHistory({ initialEntries: ['/suscripcion'] });
      render(
        <Router history={history}>
          <V2SubscriptionManagement />
        </Router>
      );

      expect(await screen.findByText('ENARM Premium Mensual')).toBeTruthy();
      expect(screen.getAllByText(expectedLabel).length).toBeGreaterThan(0);
      expect(screen.getByText(expectedEyebrow)).toBeTruthy();
      expect(screen.getAllByText(expectedDateCaption).length).toBeGreaterThan(0);
      expect(screen.getByText(expectedRecoveryTitle)).toBeTruthy();
      expect(screen.getByText(/no se iniciará una nueva suscripción/i)).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Completar pago/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Renovar suscripción/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Cancelar Suscripción/i })).toBeNull();
      expect(history.location.pathname).toBe('/suscripcion');
    }
  );
});
