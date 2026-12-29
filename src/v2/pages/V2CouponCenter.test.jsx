import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2CouponCenter from './V2CouponCenter';
import V2FeedbackProvider from '../components/V2FeedbackProvider';
import CouponService from '../../services/CouponService';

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
      push: mockPush
    })
  };
});

vi.mock('../../services/CouponService');

const featureState = vi.hoisted(() => ({ stripeEnabled: true, couponsEnabled: true, loading: false }));
vi.mock('../hooks/useFeatureFlags', () => ({
  default: () => ({
    features: { stripeEnabled: featureState.stripeEnabled, couponsEnabled: featureState.couponsEnabled, specialistsEnabled: false },
    loading: featureState.loading,
  }),
}));

const activeCoupon = {
  id: 1,
  code: 'DESC10',
  description: '10% de descuento',
  expiration_date: '2027-01-15T12:00:00.000Z',
  coupon_type: 'percentage',
  percent_off: 10,
  redeemable: true,
  used: false,
  expired: false,
};

const usedCoupon = {
  id: 2,
  code: 'FREE',
  description: 'Envío gratis',
  expiration_date: '2026-12-01T12:00:00.000Z',
  coupon_type: 'fixed',
  used: true,
  expired: false,
};

const expiredCoupon = {
  id: 3,
  code: 'OLD20',
  description: 'Cupón vencido',
  expiration_date: '2025-01-01T12:00:00.000Z',
  coupon_type: 'percentage',
  used: false,
  expired: true,
};

describe('V2CouponCenter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHistoryIndex = 1;
    featureState.stripeEnabled = true;
    featureState.couponsEnabled = true;
    featureState.loading = false;
  });

  it('renders loading state initially', () => {
    CouponService.getCoupons.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter>
        <V2CouponCenter />
      </MemoryRouter>
    );
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('renders real {active, used} coupons with real fields and no invented discount', async () => {
    CouponService.getCoupons.mockResolvedValue({
      data: { active: [activeCoupon, expiredCoupon], used: [usedCoupon] }
    });

    render(
      <MemoryRouter>
        <V2CouponCenter />
      </MemoryRouter>
    );

    await screen.findByText('DESC10');
    expect(screen.getByText('Cupones disponibles')).toBeTruthy();
    expect(screen.getByText('Cupones usados')).toBeTruthy();
    expect(screen.getByText('10% de descuento')).toBeTruthy();
    expect(screen.getByText('Envío gratis')).toBeTruthy();
    expect(screen.getByText('Cupón vencido')).toBeTruthy();
    expect(screen.getAllByText('Porcentaje')).toHaveLength(2);
    expect(screen.getByText('Monto fijo')).toBeTruthy();
    expect(screen.getByText('Disponible')).toBeTruthy();
    expect(screen.getByText('Expirado')).toBeTruthy();
    expect(screen.getByText('Usado')).toBeTruthy();
    expect(screen.getAllByText(
      `Vence: ${new Date(activeCoupon.expiration_date).toLocaleDateString('es-MX')}`
    ).length).toBeGreaterThan(0);
    expect(screen.queryByText(/OFF/)).toBeNull();

    const copyButtons = screen.getAllByRole('button', { name: /Copiar Código/i });
    expect(copyButtons).toHaveLength(3);
    expect(copyButtons[0].disabled).toBe(false);
    expect(copyButtons[1].disabled).toBe(true);
    expect(copyButtons[2].disabled).toBe(true);
  });

  it('shows Usar en el pago only for explicitly redeemable coupons and keeps copy independent', async () => {
    CouponService.getCoupons.mockResolvedValue({
      data: {
        active: [
          activeCoupon,
          { ...activeCoupon, id: 9, code: 'SINPAGO', redeemable: false },
          { ...activeCoupon, id: 10, code: 'LEGACY', redeemable: undefined },
        ],
        used: [],
      },
    });

    render(
      <MemoryRouter>
        <V2CouponCenter />
      </MemoryRouter>
    );

    await screen.findByText('DESC10');
    const useButtons = screen.getAllByRole('button', { name: /Usar en el pago/i });
    expect(useButtons).toHaveLength(1);
    fireEvent.click(useButtons[0]);
    expect(mockPush).toHaveBeenCalledWith('/checkout?coupon=DESC10');

    const copyButtons = screen.getAllByRole('button', { name: /Copiar Código/i });
    expect(copyButtons).toHaveLength(3);
    copyButtons.forEach((button) => expect(button).not.toBeDisabled());
  });

  it('shows empty state when active and used are empty', async () => {
    CouponService.getCoupons.mockResolvedValue({ data: { active: [], used: [] } });

    render(
      <MemoryRouter>
        <V2CouponCenter />
      </MemoryRouter>
    );

    await screen.findByText('No tienes cupones disponibles en este momento.');
  });

  it('handles copy to clipboard and shows toast', async () => {
    const mockClipboard = {
      writeText: vi.fn().mockResolvedValue(undefined),
    };
    Object.assign(navigator, { clipboard: mockClipboard });

    CouponService.getCoupons.mockResolvedValue({
      data: { active: [activeCoupon], used: [] }
    });

    render(
      <MemoryRouter>
        <V2FeedbackProvider>
          <V2CouponCenter />
        </V2FeedbackProvider>
      </MemoryRouter>
    );

    await screen.findByText('DESC10');
    fireEvent.click(screen.getByRole('button', { name: /Copiar Código/i }));

    expect(mockClipboard.writeText).toHaveBeenCalledWith('DESC10');
    expect(await screen.findByRole('status')).toHaveTextContent('Código copiado al portapapeles');
  });

  it('shows error with Reintentar and retries', async () => {
    CouponService.getCoupons.mockRejectedValueOnce(new Error('Network error'));

    render(
      <MemoryRouter>
        <V2CouponCenter />
      </MemoryRouter>
    );

    await screen.findByText(/No se pudo conectar con el servidor/i);
    CouponService.getCoupons.mockResolvedValue({ data: { active: [activeCoupon], used: [] } });
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));

    await screen.findByText('DESC10');
    expect(CouponService.getCoupons).toHaveBeenCalledTimes(2);
  });

  it('handles go back button and falls back to /perfil on deep link', async () => {
    CouponService.getCoupons.mockResolvedValue({ data: { active: [], used: [] } });
    render(
      <MemoryRouter>
        <V2CouponCenter />
      </MemoryRouter>
    );
    await screen.findByText(/No tienes cupones disponibles/i);
    fireEvent.click(screen.getByLabelText('Volver'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);

    mockHistoryIndex = 0;
    fireEvent.click(screen.getByLabelText('Volver'));
    expect(mockPush).toHaveBeenCalledWith('/perfil');
  });

  it('shows Próximamente and does not fetch coupons when couponsEnabled is false', async () => {
    featureState.couponsEnabled = false;
    render(
      <MemoryRouter>
        <V2CouponCenter />
      </MemoryRouter>
    );

    expect(await screen.findByText('Próximamente')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Centro de Cupones' })).toBeTruthy();
    expect(CouponService.getCoupons).not.toHaveBeenCalled();
  });

  it('still renders coupons when couponsEnabled is true even if Stripe is disabled, hides Usar en el pago, and shows inline notice', async () => {
    featureState.stripeEnabled = false;
    featureState.couponsEnabled = true;
    CouponService.getCoupons.mockResolvedValue({ data: { active: [activeCoupon], used: [] } });

    render(
      <MemoryRouter>
        <V2CouponCenter />
      </MemoryRouter>
    );

    expect(await screen.findByText('DESC10')).toBeTruthy();
    expect(CouponService.getCoupons).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Usar en el pago/i })).toBeNull();
    expect(screen.getByText(/El pago en línea todavía no está activo/i)).toBeTruthy();
  });

  it('displays formatted percentage and fixed MXN discounts on active and used coupons and styles disabled copy buttons as tonal', async () => {
    CouponService.getCoupons.mockResolvedValue({
      data: {
        active: [
          {
            id: 11,
            code: 'SAVE20',
            description: 'Descuento especial de bienvenida',
            expiration_date: '2027-01-15T12:00:00.000Z',
            coupon_type: 'percentage',
            percent_off: 20,
            redeemable: true,
            used: false,
            expired: false,
          },
          {
            id: 12,
            code: 'MXN20',
            description: 'Bono de aniversario',
            expiration_date: '2027-01-15T12:00:00.000Z',
            coupon_type: 'fixed',
            amount_off_cents: 2000,
            redeemable: true,
            used: false,
            expired: false,
          },
        ],
        used: [
          {
            id: 13,
            code: 'USED50',
            description: 'Promo aplicada',
            expiration_date: '2026-01-15T12:00:00.000Z',
            coupon_type: 'fixed',
            amount_off_cents: 5000,
            used: true,
            expired: false,
          },
        ],
      },
    });

    render(
      <MemoryRouter>
        <V2CouponCenter />
      </MemoryRouter>
    );

    expect(await screen.findByText('20% de descuento')).toBeTruthy();
    expect(screen.getByText('Descuento especial de bienvenida')).toBeTruthy();
    expect(screen.getByText('$20.00 MXN de descuento')).toBeTruthy();
    expect(screen.getByText('Bono de aniversario')).toBeTruthy();
    expect(screen.getByText('$50.00 MXN de descuento')).toBeTruthy();

    const copyButtons = screen.getAllByRole('button', { name: /Copiar Código/i });
    const disabledCopyBtn = copyButtons[2];
    expect(disabledCopyBtn).toBeDisabled();
    expect(disabledCopyBtn.className).toContain('v2-btn-tonal');
    expect(disabledCopyBtn.className).not.toContain('v2-btn-filled');
  });

  it('shows error snackbar and never success when clipboard write fails', async () => {
    const mockClipboard = {
      writeText: vi.fn().mockRejectedValue(new Error('Clipboard blocked')),
    };
    Object.assign(navigator, { clipboard: mockClipboard });

    CouponService.getCoupons.mockResolvedValue({
      data: { active: [activeCoupon], used: [] }
    });

    render(
      <MemoryRouter>
        <V2FeedbackProvider>
          <V2CouponCenter />
        </V2FeedbackProvider>
      </MemoryRouter>
    );

    await screen.findByText('DESC10');
    fireEvent.click(screen.getByRole('button', { name: /Copiar Código/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Error al copiar al portapapeles');
    expect(screen.queryByText('Código copiado al portapapeles')).toBeNull();
  });

  it('shows a neutral label instead of descuento aplicado when a coupon has no amount, percentage, or description', async () => {
    CouponService.getCoupons.mockResolvedValue({
      data: {
        active: [
          {
            id: 20,
            code: 'NEUTRAL1',
            description: '',
            expiration_date: '2027-01-15T12:00:00.000Z',
            coupon_type: 'fixed',
            redeemable: true,
            used: false,
            expired: false,
          },
        ],
        used: [],
      },
    });

    render(
      <MemoryRouter>
        <V2CouponCenter />
      </MemoryRouter>
    );

    expect(await screen.findByText('NEUTRAL1')).toBeTruthy();
    expect(screen.getByText('Cupón de descuento')).toBeTruthy();
    expect(screen.queryByText(/descuento aplicado/i)).toBeNull();
  });
});
