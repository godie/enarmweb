import { describe, it, expect } from 'vitest';
import {
  formatCurrencyCents,
  formatCouponDiscountSummary,
  formatCouponChipSuffix,
} from './couponFormatting';

describe('couponFormatting', () => {
  it('formats currency cents in MXN', () => {
    expect(formatCurrencyCents(9900, 'mxn')).toBe('$99.00 MXN');
    expect(formatCurrencyCents(2000)).toBe('$20.00 MXN');
    expect(formatCurrencyCents(null)).toBeNull();
  });

  it('formats percentage coupon summaries for integers and decimals', () => {
    expect(formatCouponDiscountSummary({ percent_off: 20 })).toBe('20% de descuento');
    expect(formatCouponDiscountSummary({ percent_off: 12.5 })).toBe('12.50% de descuento');
  });

  it('formats fixed-amount coupon summaries from preview or amount_off_cents', () => {
    expect(formatCouponDiscountSummary({ amount_off_cents: 2000 })).toBe('$20.00 MXN de descuento');
    expect(formatCouponDiscountSummary({}, { discount_cents: 3500, currency: 'mxn' })).toBe('$35.00 MXN de descuento');
  });

  it('falls back to description or a neutral label when no numeric discount is present', () => {
    expect(formatCouponDiscountSummary({ description: 'Envío gratis' })).toBe('Envío gratis');
    expect(formatCouponDiscountSummary({})).toBe('Cupón de descuento');
    expect(formatCouponDiscountSummary({ description: '   ' })).toBe('Cupón de descuento');
    expect(
      formatCouponDiscountSummary({}, null, { fallback: 'descuento aplicado' })
    ).toBe('descuento aplicado');
  });

  it('formats coupon chip suffix', () => {
    expect(formatCouponChipSuffix({ percent_off: 15 })).toBe(' (15%)');
    expect(formatCouponChipSuffix({ amount_off_cents: 2000 })).toBe(' ($20.00 MXN)');
    expect(formatCouponChipSuffix({})).toBe('');
  });
});
