import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2Checkout from './V2Checkout';
import PaymentService from '../../services/PaymentService';
import CouponService from '../../services/CouponService';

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
vi.mock('../../services/CouponService');

const featureState = vi.hoisted(() => ({ stripeEnabled: true, couponsEnabled: true, loading: false }));
vi.mock('../hooks/useFeatureFlags', () => ({
  default: () => ({
    features: { stripeEnabled: featureState.stripeEnabled, couponsEnabled: featureState.couponsEnabled, specialistsEnabled: false },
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

const activeCoupon = {
  id: 10,
  code: 'ENARM20',
  description: '20% de descuento',
  expiration_date: '2027-01-15T12:00:00.000Z',
  coupon_type: 'percentage',
  percent_off: 20,
  amount_off_cents: null,
  redeemable: true,
  used: false,
  expired: false,
};

const validCouponResponse = {
  data: {
    valid: true,
    coupon: activeCoupon,
    preview: {
      plan_id: 'premium_monthly',
      subtotal_cents: 9900,
      discount_cents: 1980,
      total_cents: 7920,
      currency: 'mxn',
      interval: 'month',
    },
  },
};

describe('V2Checkout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHistoryIndex = 1;
    featureState.stripeEnabled = true;
    featureState.couponsEnabled = true;
    featureState.loading = false;
    PaymentService.getPlans.mockResolvedValue({ data: { plans: [premiumPlan] } });
    CouponService.getCoupons.mockResolvedValue({ data: { active: [], used: [] } });
    CouponService.validateCoupon.mockResolvedValue({ data: { valid: false } });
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
    expect(screen.queryByText('Cupón de descuento y pago')).toBeNull();
    expect(PaymentService.getPlans).not.toHaveBeenCalled();
    expect(CouponService.getCoupons).not.toHaveBeenCalled();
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
    expect(CouponService.getCoupons).not.toHaveBeenCalled();
    expect(PaymentService.createCheckoutSession).not.toHaveBeenCalled();
  });

  it('hides coupon UI and keeps checkout working when couponsEnabled is false', async () => {
    featureState.couponsEnabled = false;
    const originalLocation = window.location;
    delete window.location;
    window.location = { ...originalLocation, href: '' };
    PaymentService.createCheckoutSession.mockResolvedValueOnce({
      data: { url: 'https://checkout.stripe.com/no-coupon' },
    });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(await screen.findByText(/\$99\.00 MXN \/ mes/)).toBeTruthy();
    expect(screen.queryByText('Cupón de descuento y pago')).toBeNull();
    expect(screen.queryByLabelText('Código de cupón')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull();
    expect(screen.getByText('Cupones: Próximamente')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Continuar con Stripe/i })).not.toBeDisabled();
    expect(CouponService.getCoupons).not.toHaveBeenCalled();
    expect(CouponService.validateCoupon).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));
    await waitFor(() => {
      expect(PaymentService.createCheckoutSession).toHaveBeenCalledWith({
        planId: premiumPlan.id,
        successUrl: window.location.origin + '/dashboard?payment=success',
        cancelUrl: window.location.origin + '/checkout?payment=cancelled',
      });
      expect(window.location.href).toBe('https://checkout.stripe.com/no-coupon');
    });
    window.location = originalLocation;
  });

  it('ignores coupon deep links without validation when couponsEnabled is false', async () => {
    featureState.couponsEnabled = false;

    render(
      <MemoryRouter initialEntries={['/checkout?coupon=ENARM20']}>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(await screen.findByText(/\$99\.00 MXN \/ mes/)).toBeTruthy();
    expect(screen.queryByText(/Cupón ENARM20/)).toBeNull();
    expect(screen.queryByLabelText('Código de cupón')).toBeNull();
    expect(screen.getByText('Cupones: Próximamente')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Continuar con Stripe/i })).not.toBeDisabled();
    expect(CouponService.validateCoupon).not.toHaveBeenCalled();
    expect(CouponService.getCoupons).not.toHaveBeenCalled();
  });

  it('renders real plan name, MXN price, coupon form, and no static payment cards or Wikimedia logo', async () => {
    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(await screen.findByText(/\$99\.00 MXN \/ mes/)).toBeTruthy();
    expect(screen.getAllByText('ENARM Premium Mensual').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Continuar con Stripe/i })).toBeTruthy();
    expect(screen.getByLabelText('Código de cupón')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeTruthy();
    expect(screen.queryByText('Tarjeta')).toBeNull();
    expect(screen.queryByText('Transferencia')).toBeNull();
    expect(document.querySelector('img[src*="wikimedia.org"]')).toBeNull();
    expect(screen.queryByText(/IVA/)).toBeNull();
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

  it('prefills and auto-validates coupon from ?coupon= query parameter', async () => {
    CouponService.validateCoupon.mockResolvedValueOnce(validCouponResponse);

    render(
      <MemoryRouter initialEntries={['/checkout?coupon=ENARM20']}>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Cupón ENARM20 aplicado: 20% de descuento/)).toBeTruthy();
    expect(screen.getByText('Descuento (ENARM20)')).toBeTruthy();
    expect(screen.getByText(/-\$19\.80 MXN/)).toBeTruthy();
    expect(screen.getByText('Primer pago estimado')).toBeTruthy();
    expect(screen.getByText('$79.20 MXN')).toBeTruthy();
    expect(screen.getByText(/La renovación y la vigencia del descuento se confirman en Stripe antes de pagar/i)).toBeTruthy();
    expect(CouponService.validateCoupon).toHaveBeenCalledWith('ENARM20', 'premium_monthly');
  });

  it('applies coupon from active coupon chip and forwards couponCode to Stripe checkout', async () => {
    const originalLocation = window.location;
    delete window.location;
    window.location = { ...originalLocation, href: '' };

    CouponService.getCoupons.mockResolvedValueOnce({ data: { active: [activeCoupon], used: [] } });
    CouponService.validateCoupon.mockResolvedValueOnce(validCouponResponse);
    PaymentService.createCheckoutSession.mockResolvedValueOnce({
      data: { url: 'https://checkout.stripe.com/discounted' }
    });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    const chip = await screen.findByRole('button', { name: /Mis cupones disponibles: ENARM20 \(20%\)/ });
    fireEvent.click(chip);

    expect(await screen.findByText('$79.20 MXN')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));

    await waitFor(() => {
      expect(PaymentService.createCheckoutSession).toHaveBeenCalledWith({
        planId: premiumPlan.id,
        successUrl: window.location.origin + '/dashboard?payment=success',
        cancelUrl: window.location.origin + '/checkout?payment=cancelled',
        couponCode: 'ENARM20',
      });
      expect(window.location.href).toBe('https://checkout.stripe.com/discounted');
    });

    window.location = originalLocation;
  });

  it('shows inline error for invalid/expired coupon without blocking standard checkout', async () => {
    const originalLocation = window.location;
    delete window.location;
    window.location = { ...originalLocation, href: '' };

    CouponService.validateCoupon.mockRejectedValueOnce({
      response: { status: 422, data: { valid: false, error: 'Este cupón ha expirado' } }
    });
    PaymentService.createCheckoutSession.mockResolvedValueOnce({
      data: { url: 'https://checkout.stripe.com/standard' }
    });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    await screen.findByText(/\$99\.00 MXN \/ mes/);
    fireEvent.change(screen.getByLabelText('Código de cupón'), { target: { value: 'OLD20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));

    expect(await screen.findByText('No se pudo validar el cupón. Inténtalo de nuevo.')).toBeTruthy();
    expect(screen.getByText(/\$99\.00 MXN \/ mes/)).toBeTruthy();
    expect(screen.queryByText('Este cupón ha expirado')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Continuar con Stripe/i }));

    await waitFor(() => {
      expect(PaymentService.createCheckoutSession).toHaveBeenCalledWith({
        planId: premiumPlan.id,
        successUrl: window.location.origin + '/dashboard?payment=success',
        cancelUrl: window.location.origin + '/checkout?payment=cancelled',
      });
      expect(window.location.href).toBe('https://checkout.stripe.com/standard');
    });

    window.location = originalLocation;
  });

  it('disables the payment CTA while a deep-link coupon is still validating', async () => {
    let resolveValidation;
    CouponService.validateCoupon.mockReturnValueOnce(new Promise((resolve) => {
      resolveValidation = resolve;
    }));

    render(
      <MemoryRouter initialEntries={['/checkout?coupon=ENARM20']}>
        <V2Checkout />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(CouponService.validateCoupon).toHaveBeenCalledWith('ENARM20', 'premium_monthly');
    });
    const payButton = screen.getByRole('button', { name: /Continuar con Stripe/i });
    expect(payButton).toBeDisabled();
    fireEvent.click(payButton);
    expect(PaymentService.createCheckoutSession).not.toHaveBeenCalled();

    await act(async () => {
      resolveValidation(validCouponResponse);
    });
    expect(await screen.findByText(/Cupón ENARM20 aplicado: 20% de descuento/)).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Continuar con Stripe/i })).not.toBeDisabled();
    });
  });

  it('ignores a stale manual validation after removing the coupon', async () => {
    let resolveSecondValidation;
    const couponOtro = { ...activeCoupon, id: 11, code: 'OTRO10' };
    const responseOtro = {
      data: {
        valid: true,
        coupon: couponOtro,
        preview: { ...validCouponResponse.data.preview, discount_cents: 990, total_cents: 8910 },
      },
    };
    CouponService.getCoupons.mockResolvedValueOnce({ data: { active: [activeCoupon], used: [] } });
    CouponService.validateCoupon
      .mockResolvedValueOnce(validCouponResponse)
      .mockReturnValueOnce(new Promise((resolve) => {
        resolveSecondValidation = resolve;
      }));

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    const chip = await screen.findByRole('button', { name: /Mis cupones disponibles: ENARM20 \(20%\)/ });
    fireEvent.click(chip);
    expect(await screen.findByText(/Cupón ENARM20 aplicado: 20% de descuento/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Código de cupón'), { target: { value: 'OTRO10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(CouponService.validateCoupon).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: /Continuar con Stripe/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Quitar' }));
    expect(screen.getByRole('button', { name: /Continuar con Stripe/i })).not.toBeDisabled();

    await act(async () => {
      resolveSecondValidation(responseOtro);
    });
    expect(screen.queryByText(/Cupón OTRO10 aplicado/)).toBeNull();
    expect(screen.queryByText(/Cupón ENARM20 aplicado/)).toBeNull();
    expect(screen.getByLabelText('Código de cupón')).toHaveValue('');
  });

  it('keeps the latest query coupon when an earlier validation resolves later', async () => {
    let resolveFirstValidation;
    const couponSegundo = { ...activeCoupon, id: 12, code: 'SEGUNDO' };
    const responseSegundo = {
      data: {
        valid: true,
        coupon: couponSegundo,
        preview: validCouponResponse.data.preview,
      },
    };
    CouponService.validateCoupon.mockImplementation((code) => {
      if (code === 'PRIMERO') {
        return new Promise((resolve) => {
          resolveFirstValidation = resolve;
        });
      }
      return Promise.resolve(responseSegundo);
    });
    const history = createMemoryHistory({ initialEntries: ['/checkout?coupon=PRIMERO'] });

    render(
      <Router history={history}>
        <V2Checkout />
      </Router>
    );

    await waitFor(() => {
      expect(CouponService.validateCoupon).toHaveBeenCalledWith('PRIMERO', 'premium_monthly');
    });
    await act(async () => {
      history.push('/checkout?coupon=SEGUNDO');
    });
    await waitFor(() => {
      expect(CouponService.validateCoupon).toHaveBeenCalledWith('SEGUNDO', 'premium_monthly');
    });
    expect(await screen.findByText(/Cupón SEGUNDO aplicado: 20% de descuento/)).toBeTruthy();

    await act(async () => {
      resolveFirstValidation(validCouponResponse);
    });
    expect(screen.queryByText(/Cupón ENARM20 aplicado/)).toBeNull();
    expect(screen.getByText(/Cupón SEGUNDO aplicado: 20% de descuento/)).toBeTruthy();
  });

  it('does not offer active unredeemable coupons as checkout chips', async () => {
    CouponService.getCoupons.mockResolvedValueOnce({
      data: { active: [{ ...activeCoupon, redeemable: false }], used: [] },
    });

    render(
      <MemoryRouter>
        <V2Checkout />
      </MemoryRouter>
    );

    expect(await screen.findByText(/\$99\.00 MXN \/ mes/)).toBeTruthy();
    await waitFor(() => expect(CouponService.getCoupons).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('button', { name: /Mis cupones disponibles/i })).toBeNull();
    expect(CouponService.validateCoupon).not.toHaveBeenCalled();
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

    await screen.findByText(/\$99\.00 MXN \/ mes/);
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

    await screen.findByText(/\$99\.00 MXN \/ mes/);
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

    await screen.findByText(/\$99\.00 MXN \/ mes/);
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

    await screen.findByText(/\$99\.00 MXN \/ mes/);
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

    await screen.findByText(/\$99\.00 MXN \/ mes/);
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

    await screen.findByText(/\$99\.00 MXN \/ mes/);
    expect(screen.queryByText(/Regresaste del proceso de pago/i)).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
