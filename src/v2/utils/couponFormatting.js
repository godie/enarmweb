export const formatCurrencyCents = (amountCents, currencyCode = 'mxn') => {
    if (amountCents == null) return null;
    const amount = Number(amountCents);
    if (!Number.isFinite(amount)) return null;
    const currency = String(currencyCode || 'mxn').toUpperCase();
    try {
        const formatted = new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(amount / 100);
        return `${formatted} ${currency}`;
    } catch {
        return `$${(amount / 100).toFixed(2)} ${currency}`;
    }
};

export const formatCouponDiscountSummary = (
    coupon,
    preview,
    { fallback = 'Cupón de descuento' } = {}
) => {
    if (coupon?.percent_off != null && Number(coupon.percent_off) > 0) {
        const pct = Number(coupon.percent_off);
        const formattedPct = Number.isInteger(pct) ? pct : pct.toFixed(2);
        return `${formattedPct}% de descuento`;
    }
    if (preview?.discount_cents > 0) {
        const formatted = formatCurrencyCents(preview.discount_cents, preview.currency);
        return `${formatted} de descuento`;
    }
    if (coupon?.amount_off_cents > 0) {
        const formatted = formatCurrencyCents(coupon.amount_off_cents, 'mxn');
        return `${formatted} de descuento`;
    }
    const description = typeof coupon?.description === 'string' ? coupon.description.trim() : '';
    return description || fallback;
};

export const formatCouponChipSuffix = (coupon) => {
    if (coupon?.percent_off != null && Number(coupon.percent_off) > 0) {
        const pct = Number(coupon.percent_off);
        return ` (${Number.isInteger(pct) ? pct : pct.toFixed(2)}%)`;
    }
    if (coupon?.amount_off_cents > 0) {
        return ` (${formatCurrencyCents(coupon.amount_off_cents, 'mxn')})`;
    }
    return '';
};
