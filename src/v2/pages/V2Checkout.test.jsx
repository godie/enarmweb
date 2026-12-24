import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Checkout from './V2Checkout';
import PaymentService from '../../services/PaymentService';

// Mock useHistory
const mockGoBack = vi.fn();
const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockHistoryIndex = 1;
const mockHistory = {
  get index() { return mockHistoryIndex; },
  goBack: mockGoBack,
  push: mockPush,
  replace: mockReplace,
};
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => mockHistory,
  };
});

vi.mock('../../services/PaymentService');

const featureState = vi.hoisted(() => ({ stripeEnabled: true, loading: false }));
vi.mock('../hooks/useFeatureFlags', () => ({
  default: () => ({
    features: { stripeEnabled: featureState.stripeEnabled, specialistsEnabled: false },
    loading: featureState.loading,
  }),
}));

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
    featureState.stripeEnabled = true;
    featureState.loading = false;
    PaymentService.getPlans.mockResolvedValue({ data: { plans: [premiumPlan] } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('shows Próximamente with disabled CTA when stripeEnabled is false', () => {
    featureState.stripeEnabled = false;
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Pago Seguro' })).toBeTruthy();
    expect(screen.getByText('Próximamente')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Continuar con Stripe/i }).disabled).toBe(true);
    expect(screen.queryByText(/Transacción cifrada/i)).toBeNull();
    expect(screen.queryByText('Método de Pago')).toBeNull();
    expect(PaymentService.getPlans).not.toHaveBeenCalled();
    expect(PaymentService.createCheckoutSession).not.toHaveBeenCalled();
  });

  it('waits for feature flags without rendering checkout CTAs while loading', () => {
    featureState.loading = true;
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(screen.getByRole('status')).toHaveTextContent('Cargando...');
    expect(screen.getByRole('heading', { name: 'Pago Seguro' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Continuar con Stripe/i })).toBeNull();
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
    featureState.stripeEnabled = false;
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

  it('shows a dismissible neutral payment return notice and clears the query string on /checkout?payment=cancelled', async () => {
    render(
      <MemoryRouter initialEntries={['/checkout?payment=cancelled']}>
        <V2Checkout />
      </MemoryRouter>
    );

    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent(/Regresaste del proceso de pago/i);
    expect(notice).toHaveTextContent(/No podemos confirmar desde aquí si el pago se completó/i);
    expect(notice).not.toHaveTextContent(/No se realizó ningún cargo/i);
    expect(mockReplace).toHaveBeenCalledWith('/checkout');

    fireEvent.click(screen.getByRole('button', { name: /Cerrar mensaje/i }));
    expect(screen.queryByText(/Regresaste del proceso de pago/i)).toBeNull();
  });

  it('does not show the payment return notice when payment query param is absent', async () => {
    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <V2Checkout />
      </MemoryRouter>
    );

    await screen.findByText(/Precio:.*99\.00 MXN/);
    expect(screen.queryByText(/Regresaste del proceso de pago/i)).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
