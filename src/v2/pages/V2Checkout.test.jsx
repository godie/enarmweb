import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Checkout from './V2Checkout';
import PaymentService from '../../services/PaymentService';

// Mock useHistory
const mockGoBack = vi.fn();
const mockPush = vi.fn();
let mockHistoryIndex = 1;
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({
      get index() { return mockHistoryIndex; },
      goBack: mockGoBack,
      push: mockPush,
    }),
  };
});

vi.mock('../../services/PaymentService');

const premiumPlan = {
  id: 'premium_monthly',
  name: 'ENARM Premium Mensual',
  amount_cents: 9900,
  currency: 'mxn',
  interval: 'month',
  tax_included: false,
};

describe('V2Checkout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHistoryIndex = 1;
    vi.stubEnv('VITE_STRIPE_ENABLED', 'true');
    PaymentService.getPlans.mockResolvedValue({ data: { plans: [premiumPlan] } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('shows pagos no disponibles aún with disabled CTA when Stripe is not enabled', () => {
    vi.stubEnv('VITE_STRIPE_ENABLED', '');
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Pago Seguro' })).toBeTruthy();
    expect(screen.getByText('Pagos no disponibles aún')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Continuar con Stripe/i }).disabled).toBe(true);
    expect(screen.queryByText(/Transacción cifrada/i)).toBeNull();
    expect(screen.queryByText('Método de Pago')).toBeNull();
    expect(PaymentService.getPlans).not.toHaveBeenCalled();
    expect(PaymentService.createCheckoutSession).not.toHaveBeenCalled();
  });

  it('renders real plan name and MXN price without invented IVA or promo', async () => {
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Precio:.*\$?99\.00 MXN/)).toBeTruthy();
    expect(screen.getAllByText('ENARM Premium Mensual').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Continuar con Stripe/i })).toBeTruthy();
    expect(screen.queryByText(/7\.84/)).toBeNull();
    expect(screen.queryByText(/46\.84/)).toBeNull();
    expect(screen.queryByText(/106\.84/)).toBeNull();
    expect(screen.queryByText(/IVA/)).toBeNull();
    expect(screen.queryByPlaceholderText('Código promo')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull();
  });

  it('shows Precio: Próximamente when plans API fails (404)', async () => {
    PaymentService.getPlans.mockRejectedValueOnce({ response: { status: 404 } });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(await screen.findByText('Precio: Próximamente')).toBeTruthy();
    expect(screen.getByText('El precio se confirma en el pago.')).toBeTruthy();
    expect(screen.getAllByText('Suscripción Premium Mensual').length).toBeGreaterThan(0);
    expect(screen.queryByText(/99\.00/)).toBeNull();
    expect(screen.getByRole('button', { name: /Continuar con Stripe/i })).toBeTruthy();
  });

  it('handles payment redirection to Stripe with planId from plans API', async () => {
    const originalLocation = window.location;
    delete window.location;
    window.location = { ...originalLocation, href: '' };

    PaymentService.createCheckoutSession.mockResolvedValue({
      data: { url: 'https://checkout.stripe.com/test' }
    });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    await screen.findByText(/Precio:.*99\.00 MXN/);
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));

    await waitFor(() => {
      expect(PaymentService.createCheckoutSession).toHaveBeenCalledWith({
        planId: premiumPlan.id,
        successUrl: window.location.origin + '/dashboard?payment=success',
        cancelUrl: window.location.origin + '/checkout?payment=cancelled'
      });
      expect(window.location.href).toBe('https://checkout.stripe.com/test');
    });

    window.location = originalLocation;
  });

  it('uses fallback planId when plans API failed', async () => {
    PaymentService.getPlans.mockRejectedValueOnce({ response: { status: 404 } });
    PaymentService.createCheckoutSession.mockRejectedValue({ response: { status: 503 } });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    await screen.findByText('Precio: Próximamente');
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));

    await waitFor(() => {
      expect(PaymentService.createCheckoutSession).toHaveBeenCalledWith(
        expect.objectContaining({ planId: 'premium_monthly' })
      );
    });
  });

  it('shows error message on payment failure (400/502)', async () => {
    PaymentService.createCheckoutSession.mockRejectedValue({ response: { status: 502 } });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    await screen.findByText(/Precio:.*99\.00 MXN/);
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));

    await waitFor(() => {
      expect(screen.getByText(/No se pudo iniciar el proceso de pago/i)).toBeTruthy();
    });
  });

  it('shows Pagos no disponibles aún when Stripe is not configured (503)', async () => {
    PaymentService.createCheckoutSession.mockRejectedValue({ response: { status: 503 } });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    await screen.findByText(/Precio:.*99\.00 MXN/);
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));

    await waitFor(() => {
      expect(screen.getByText('Pagos no disponibles aún')).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: /Continuar con Stripe/i })).toBeNull();
  });

  it('navigates back when in-app history exists and falls back to /suscripcion on deep link', async () => {
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    await screen.findByText(/Precio:.*99\.00 MXN/);
    fireEvent.click(screen.getByRole('button', { name: 'Volver', exact: true }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);

    mockHistoryIndex = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Volver', exact: true }));
    expect(mockPush).toHaveBeenCalledWith('/suscripcion');
  });

  it('falls back to /suscripcion from disabled payments state on deep link', () => {
    mockHistoryIndex = 0;
    vi.stubEnv('VITE_STRIPE_ENABLED', '');
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Volver', exact: true }));
    expect(mockPush).toHaveBeenCalledWith('/suscripcion');
  });

  it('navigates to dashboard from the not-available state', async () => {
    PaymentService.createCheckoutSession.mockRejectedValue({ response: { status: 503 } });
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    await screen.findByText(/Precio:.*99\.00 MXN/);
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));
    const homeButton = await screen.findByRole('button', { name: /Volver al inicio/i });
    fireEvent.click(homeButton);
    expect(mockPush).toHaveBeenCalledWith('/dashboard');
  });
});
