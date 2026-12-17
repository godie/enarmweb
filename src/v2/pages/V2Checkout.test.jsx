import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Checkout from './V2Checkout';
import PaymentService from '../../services/PaymentService';

// Mock useHistory
const mockGoBack = vi.fn();
const mockPush = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({
      goBack: mockGoBack,
      push: mockPush,
    }),
  };
});

vi.mock('../../services/PaymentService');

describe('V2Checkout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders plan name and price note without invented breakdown or promo', () => {
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(screen.getAllByText('Suscripción Premium Mensual').length).toBeGreaterThan(0);
    expect(screen.getByText('Precio: Próximamente')).toBeTruthy();
    expect(screen.getByText('El precio se confirma en el pago.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Continuar con Stripe/i })).toBeTruthy();
    expect(screen.queryByText('99.00')).toBeNull();
    expect(screen.queryByText('7.84')).toBeNull();
    expect(screen.queryByText('46.84')).toBeNull();
    expect(screen.queryByText('106.84')).toBeNull();
    expect(screen.queryByPlaceholderText('Código promo')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull();
  });

  it('handles payment redirection to Stripe', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));

    await waitFor(() => {
      expect(PaymentService.createCheckoutSession).toHaveBeenCalledWith({
        planId: 'premium_monthly',
        successUrl: window.location.origin + '/dashboard?payment=success',
        cancelUrl: window.location.origin + '/checkout?payment=cancelled'
      });
      expect(window.location.href).toBe('https://checkout.stripe.com/test');
    });

    window.location = originalLocation;
  });

  it('shows error message on payment failure (400/502)', async () => {
    PaymentService.createCheckoutSession.mockRejectedValue({ response: { status: 502 } });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));

    await waitFor(() => {
      expect(screen.getByText(/No se pudo iniciar el proceso de pago/i)).toBeTruthy();
    });
  });

  it('shows Pagos en construcción when Stripe is not configured (503)', async () => {
    PaymentService.createCheckoutSession.mockRejectedValue({ response: { status: 503 } });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));

    await waitFor(() => {
      expect(screen.getByText('Pagos en construcción')).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: /Continuar con Stripe/i })).toBeNull();
  });

  it('navigates back when back button is clicked', () => {
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Volver', exact: true }));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('navigates to dashboard from the not-available state', async () => {
    PaymentService.createCheckoutSession.mockRejectedValue({ response: { status: 503 } });
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));
    const homeButton = await screen.findByRole('button', { name: /Volver al inicio/i });
    fireEvent.click(homeButton);
    expect(mockPush).toHaveBeenCalledWith('/dashboard');
  });
});
