import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import PaymentService from '../../services/PaymentService';
import CouponService from '../../services/CouponService';
import V2AlertBanner from '../components/V2AlertBanner';
import V2Button from '../components/V2Button';
import V2Spinner from '../components/V2Spinner';
import V2UnderConstruction from '../components/V2UnderConstruction';
import useFeatureFlags from '../hooks/useFeatureFlags';
import { getErrorMessage } from '../utils/errorMessages';
import { goBackOrFallback } from '../utils/navigation';
import '../styles/v2-theme.css';

const FALLBACK_PLAN_NAME = 'Suscripción Premium Mensual';
const DEFAULT_PLAN_ID = 'premium_monthly';

const INTERVAL_LABELS = {
    month: 'mes',
    year: 'año',
};

const formatCurrencyCents = (amountCents, currencyCode = 'mxn') => {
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

const formatCouponDiscountSummary = (coupon, preview) => {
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
    return coupon?.description || 'descuento aplicado';
};

const formatCouponChipSuffix = (coupon) => {
    if (coupon?.percent_off != null && Number(coupon.percent_off) > 0) {
        const pct = Number(coupon.percent_off);
        return ` (${Number.isInteger(pct) ? pct : pct.toFixed(2)}%)`;
    }
    if (coupon?.amount_off_cents > 0) {
        return ` (${formatCurrencyCents(coupon.amount_off_cents, 'mxn')})`;
    }
    return '';
};

const V2Checkout = () => {
    const history = useHistory();
    const location = useLocation();
    const { features, loading: flagsLoading } = useFeatureFlags();
    const stripeEnabled = features.stripeEnabled === true;
    const couponsEnabled = features.couponsEnabled === true;

    const initialQueryCoupon = new URLSearchParams(location.search).get('coupon')?.trim() || '';

    const [plan, setPlan] = useState(null);
    const [plansLoading, setPlansLoading] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [notAvailable, setNotAvailable] = useState(false);
    const [paymentReturnNotice, setPaymentReturnNotice] = useState(false);

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        if (params.get('payment') === 'cancelled') {
            setPaymentReturnNotice(true);
            history.replace('/checkout');
        }
    }, [location.search, history]);

    const [couponInput, setCouponInput] = useState(initialQueryCoupon);
    const [availableCoupons, setAvailableCoupons] = useState([]);
    const [appliedCoupon, setAppliedCoupon] = useState(null);
    const [couponPreview, setCouponPreview] = useState(null);
    const [couponLoading, setCouponLoading] = useState(Boolean(initialQueryCoupon));
    const [couponError, setCouponError] = useState(null);

    const couponRequestIdRef = useRef(0);

    const planId = plan?.id || DEFAULT_PLAN_ID;

    const validateAndApplyCoupon = useCallback(async (rawCode, targetPlanId = DEFAULT_PLAN_ID) => {
        const requestId = ++couponRequestIdRef.current;
        const trimmed = String(rawCode || '').trim();
        if (!trimmed) {
            setAppliedCoupon(null);
            setCouponPreview(null);
            setCouponLoading(false);
            setCouponError('Ingresa un código de cupón');
            return;
        }

        try {
            setCouponLoading(true);
            setCouponError(null);
            const response = await CouponService.validateCoupon(trimmed, targetPlanId);
            if (requestId !== couponRequestIdRef.current) return;
            const data = response.data || {};
            if (data.valid && data.coupon) {
                setAppliedCoupon(data.coupon);
                setCouponPreview(data.preview || null);
                setCouponInput(data.coupon.code || trimmed);
                setCouponError(null);
            } else {
                setAppliedCoupon(null);
                setCouponPreview(null);
                setCouponError('No se pudo aplicar el cupón.');
            }
        } catch (err) {
            if (requestId !== couponRequestIdRef.current) return;
            console.error('Coupon validation error:', { status: err?.response?.status ?? 'network_error' });
            setAppliedCoupon(null);
            setCouponPreview(null);
            setCouponError(getErrorMessage(err, 'No se pudo validar el cupón. Inténtalo de nuevo.'));
        } finally {
            if (requestId === couponRequestIdRef.current) {
                setCouponLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        if (flagsLoading) return undefined;
        if (!stripeEnabled) {
            setPlansLoading(false);
            return undefined;
        }
        let active = true;

        const loadCheckoutData = async () => {
            try {
                const response = await PaymentService.getPlans();
                const plans = Array.isArray(response.data?.plans) ? response.data.plans : [];
                if (active) {
                    setPlan(plans.find((p) => p.id === DEFAULT_PLAN_ID) || plans[0] || null);
                }
            } catch {
                if (active) setPlan(null);
            } finally {
                if (active) setPlansLoading(false);
            }
        };

        const loadActiveCoupons = async () => {
            if (!couponsEnabled) {
                if (active) setAvailableCoupons([]);
                return;
            }
            try {
                const response = await CouponService.getCoupons();
                const activeList = Array.isArray(response.data?.active) ? response.data.active : [];
                if (active) {
                    setAvailableCoupons(activeList.filter((c) => (
                        c.redeemable === true && !c.expired && !c.used
                    )));
                }
            } catch {
                if (active) setAvailableCoupons([]);
            }
        };

        loadCheckoutData();
        loadActiveCoupons();

        return () => {
            active = false;
        };
    }, [flagsLoading, stripeEnabled, couponsEnabled]);

    useEffect(() => {
        if (flagsLoading || !stripeEnabled) return undefined;
        couponRequestIdRef.current += 1;
        setAppliedCoupon(null);
        setCouponPreview(null);
        setCouponError(null);
        if (!couponsEnabled) {
            setCouponLoading(false);
            setCouponInput('');
            return undefined;
        }
        setCouponLoading(Boolean(initialQueryCoupon));
        if (!initialQueryCoupon) {
            setCouponInput('');
            return undefined;
        }
        setCouponInput(initialQueryCoupon);
        validateAndApplyCoupon(initialQueryCoupon, DEFAULT_PLAN_ID);
        return () => {
            couponRequestIdRef.current += 1;
        };
    }, [flagsLoading, stripeEnabled, couponsEnabled, initialQueryCoupon, validateAndApplyCoupon]);

    const handleCouponSubmit = (event) => {
        event.preventDefault();
        validateAndApplyCoupon(couponInput, planId);
    };

    const handleChipClick = (code) => {
        setCouponInput(code);
        validateAndApplyCoupon(code, planId);
    };

    const handleRemoveCoupon = () => {
        couponRequestIdRef.current += 1;
        setCouponLoading(false);
        setAppliedCoupon(null);
        setCouponPreview(null);
        setCouponError(null);
        setCouponInput('');
    };

    const planName = plan?.name || FALLBACK_PLAN_NAME;
    const baseAmountCents = couponPreview?.subtotal_cents ?? plan?.amount_cents ?? null;
    const currency = couponPreview?.currency || plan?.currency || 'mxn';
    const interval = couponPreview?.interval || plan?.interval || 'month';
    const intervalLabel = INTERVAL_LABELS[interval] || interval;

    const basePriceFormatted = formatCurrencyCents(baseAmountCents, currency);
    const discountCents = appliedCoupon && couponPreview?.discount_cents > 0 ? couponPreview.discount_cents : 0;
    const discountFormatted = discountCents > 0 ? formatCurrencyCents(discountCents, currency) : null;
    const finalTotalCents = appliedCoupon && couponPreview?.total_cents != null
        ? couponPreview.total_cents
        : baseAmountCents;
    const finalTotalFormatted = formatCurrencyCents(finalTotalCents, currency);

    const couponPending = couponsEnabled && couponLoading;

    const handlePayment = async () => {
        if (loading || couponPending) return;
        try {
            setLoading(true);
            setError(null);

            const payload = {
                planId,
                successUrl: window.location.origin + '/dashboard?payment=success',
                cancelUrl: window.location.origin + '/checkout?payment=cancelled'
            };
            if (couponsEnabled && appliedCoupon?.code) {
                payload.couponCode = appliedCoupon.code;
            }

            const response = await PaymentService.createCheckoutSession(payload);

            if (response.data && response.data.url) {
                window.location.href = response.data.url;
            } else {
                throw new Error('Respuesta de pago inválida');
            }
        } catch (err) {
            console.error('Payment error:', { status: err?.response?.status ?? 'network_error' });
            if (err.response?.status === 503) {
                setNotAvailable(true);
            } else if (err.response?.status === 422 && couponsEnabled) {
                setCouponError(getErrorMessage(err, 'El cupón ya no es válido. Revísalo e inténtalo de nuevo.'));
                setAppliedCoupon(null);
                setCouponPreview(null);
            } else {
                setError('No se pudo iniciar el proceso de pago. Inténtalo de nuevo.');
            }
            setLoading(false);
        }
    };

    if (flagsLoading) {
        return (
            <div className='v2-page-medium'>
                <header className='v2-page-header-back v2-gap-16'>
                    <button
                        type='button'
                        className='v2-btn-icon'
                        onClick={() => goBackOrFallback(history, '/suscripcion')}
                        aria-label='Volver'
                    >
                        <i className='material-icons' aria-hidden='true'>arrow_back</i>
                    </button>
                    <h1 className='v2-headline-medium v2-m-0'>Pago Seguro</h1>
                </header>
                <div className='v2-center-state v2-p-40' role='status'>
                    <p className='v2-body-medium v2-opacity-70 v2-m-0'>Cargando...</p>
                </div>
            </div>
        );
    }

    if (!stripeEnabled) {
        return (
            <div className='v2-page-medium'>
                <header className='v2-page-header-back v2-gap-16'>
                    <button
                        type='button'
                        className='v2-btn-icon'
                        onClick={() => goBackOrFallback(history, '/suscripcion')}
                        aria-label='Volver'
                    >
                        <i className='material-icons' aria-hidden='true'>arrow_back</i>
                    </button>
                    <h1 className='v2-headline-medium v2-m-0'>Pago Seguro</h1>
                </header>
                <V2UnderConstruction
                    icon='payments'
                    title='Próximamente'
                    description='El pago en línea todavía no está disponible. Te avisaremos cuando la suscripción Premium esté disponible.'
                >
                    <div className='v2-flex-col v2-gap-12 v2-mx-auto' style={{ maxWidth: '360px' }}>
                        <V2Button variant='filled' className='v2-btn-h-56 v2-btn-full' disabled>
                            Continuar con Stripe
                        </V2Button>
                        <button type='button' className='v2-btn-tonal v2-btn-full' onClick={() => history.push('/dashboard')}>
                            Volver al inicio
                        </button>
                    </div>
                </V2UnderConstruction>
            </div>
        );
    }

    return (
        <div className='v2-page-medium'>
            {/* Header */}
            <header className='v2-page-header-back v2-gap-16'>
                <button
                    type='button'
                    className='v2-btn-icon'
                    onClick={() => goBackOrFallback(history, '/suscripcion')}
                    aria-label='Volver'
                >
                    <i className='material-icons' aria-hidden='true'>arrow_back</i>
                </button>
                <h1 className='v2-headline-medium v2-m-0'>Pago Seguro</h1>
            </header>

            {paymentReturnNotice && (
                <V2AlertBanner
                    variant='info'
                    title='Regresaste del proceso de pago'
                    message='No podemos confirmar desde aquí si el pago se completó. Revisa el estado de tu suscripción antes de intentarlo de nuevo; cualquier cargo se reflejará cuando se confirme.'
                    onDismiss={() => setPaymentReturnNotice(false)}
                    className='v2-mb-24'
                />
            )}

            {error && (
                <V2AlertBanner
                    variant='error'
                    message={error}
                    onDismiss={() => setError(null)}
                    className='v2-mb-24'
                />
            )}

            {notAvailable && (
                <V2UnderConstruction
                    icon='payments'
                    title='Pagos no disponibles aún'
                    description='El pago de la suscripción Premium todavía no está disponible. Te avisaremos en cuanto esté listo.'
                >
                    <button type='button' className='v2-btn-tonal' onClick={() => history.push('/dashboard')}>
                        Volver al inicio
                    </button>
                </V2UnderConstruction>
            )}

            {!notAvailable && (
                <div className='v2-checkout-grid'>
                    {/* Left Column: Plan & Coupon/Stripe Payment Card */}
                    <div className='v2-flex-col v2-gap-24'>
                        {/* Plan Summary */}
                        <section className='v2-card v2-card-elevated v2-bg-primary-container'>
                            <div className='v2-label-large v2-text-primary v2-text-bold v2-mb-8'>ENARM</div>
                            <h2 className='v2-headline-small v2-m-0 v2-mb-8'>{planName}</h2>
                            <p className='v2-body-medium v2-opacity-80 v2-m-0'>
                                Acceso total a simuladores, bancos de preguntas y análisis detallado.
                            </p>
                        </section>

                        {/* Coupon & Stripe CTA */}
                        <section className='v2-card v2-flex-col v2-gap-20'>
                            <h2 className='v2-title-large v2-m-0'>
                                {couponsEnabled ? 'Cupón de descuento y pago' : 'Pago'}
                            </h2>

                            {couponsEnabled ? (
                                <>
                                    <form className='v2-flex-col v2-gap-8' onSubmit={handleCouponSubmit} noValidate>
                                        <label className='v2-label-medium v2-text-secondary' htmlFor='checkout-coupon-input'>
                                            Código de cupón
                                        </label>
                                        <div className='v2-checkout-coupon-row'>
                                            <input
                                                id='checkout-coupon-input'
                                                type='text'
                                                className='v2-checkout-coupon-input'
                                                placeholder='Ingresa tu código'
                                                value={couponInput}
                                                onChange={(e) => {
                                                    setCouponInput(e.target.value);
                                                    if (couponError) setCouponError(null);
                                                }}
                                                disabled={couponLoading || loading}
                                                autoComplete='off'
                                            />
                                            <button
                                                type='submit'
                                                className='v2-btn-tonal v2-flex-shrink-0'
                                                disabled={couponLoading || loading}
                                            >
                                                {couponLoading ? 'Validando...' : 'Aplicar'}
                                            </button>
                                        </div>

                                        {appliedCoupon && (
                                            <div className='v2-checkout-coupon-feedback v2-text-primary' role='status'>
                                                <span className='v2-flex-align-center v2-gap-8'>
                                                    <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>check_circle</i>
                                                    <span className='v2-body-small v2-text-bold'>
                                                        Cupón {appliedCoupon.code} aplicado: {formatCouponDiscountSummary(appliedCoupon, couponPreview)}
                                                    </span>
                                                </span>
                                                <button
                                                    type='button'
                                                    className='v2-btn-ghost v2-label-small'
                                                    onClick={handleRemoveCoupon}
                                                    disabled={loading}
                                                >
                                                    Quitar
                                                </button>
                                            </div>
                                        )}

                                        {couponError && (
                                            <div className='v2-checkout-coupon-feedback v2-text-error' role='alert'>
                                                <span className='v2-flex-align-center v2-gap-8'>
                                                    <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>error_outline</i>
                                                    <span className='v2-body-small'>{couponError}</span>
                                                </span>
                                            </div>
                                        )}
                                    </form>

                                    {availableCoupons.length > 0 && (
                                        <div className='v2-flex v2-flex-wrap v2-gap-8'>
                                            {availableCoupons.map((coupon, index) => (
                                                <button
                                                    key={coupon.id}
                                                    type='button'
                                                    className={`v2-checkout-coupon-chip${appliedCoupon?.code === coupon.code ? ' is-selected' : ''}`}
                                                    onClick={() => handleChipClick(coupon.code)}
                                                    disabled={couponLoading || loading}
                                                >
                                                    <i className='material-icons' style={{ fontSize: '16px' }} aria-hidden='true'>local_offer</i>
                                                    <span>
                                                        {index === 0 ? `Mis cupones disponibles: ${coupon.code}` : coupon.code}
                                                        {formatCouponChipSuffix(coupon)}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0'>Cupones: Próximamente</p>
                            )}

                            <hr className='v2-checkout-divider' />

                            <div className='v2-flex-col v2-gap-12'>
                                <V2Button
                                    variant='filled'
                                    className='v2-btn-h-56 v2-btn-full'
                                    onClick={handlePayment}
                                    disabled={loading || couponPending}
                                >
                                    {loading ? <V2Spinner /> : 'Continuar con Stripe'}
                                </V2Button>
                                <p className='v2-body-small v2-text-center v2-text-secondary v2-m-0 v2-flex-center v2-gap-8'>
                                    <i className='material-icons' style={{ fontSize: '16px' }} aria-hidden='true'>lock</i>
                                    <span>Transacción cifrada y segura</span>
                                </p>
                            </div>
                        </section>
                    </div>

                    {/* Right Column: Order Summary */}
                    <aside className='v2-card v2-flex-col v2-gap-20'>
                        <h2 className='v2-title-large v2-m-0'>Resumen del pedido</h2>

                        <div className='v2-flex-col v2-gap-12'>
                            {plansLoading ? (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0'>Cargando precio...</p>
                            ) : basePriceFormatted ? (
                                <>
                                    <div className='v2-flex-justify-between v2-flex-align-center v2-gap-16'>
                                        <span className='v2-body-medium v2-text-secondary'>{planName}</span>
                                        <span className='v2-body-medium v2-checkout-price'>
                                            {basePriceFormatted} / {intervalLabel}
                                        </span>
                                    </div>

                                    {couponsEnabled && discountFormatted && appliedCoupon && (
                                        <div className='v2-flex-justify-between v2-flex-align-center v2-gap-16'>
                                            <span className='v2-body-medium v2-text-secondary'>
                                                Descuento ({appliedCoupon.code})
                                            </span>
                                            <span className='v2-body-medium v2-text-primary v2-text-bold v2-checkout-price'>
                                                -{discountFormatted}
                                            </span>
                                        </div>
                                    )}

                                    <hr className='v2-checkout-divider' />

                                    <div className='v2-flex-justify-between v2-flex-align-center v2-gap-16'>
                                        <span className='v2-title-medium v2-checkout-total-label'>Primer pago estimado</span>
                                        <span className='v2-checkout-total-price v2-checkout-price'>
                                            {finalTotalFormatted}
                                        </span>
                                    </div>
                                    <p className='v2-label-small v2-text-secondary v2-m-0'>
                                        {couponsEnabled
                                            ? 'La renovación y la vigencia del descuento se confirman en Stripe antes de pagar.'
                                            : 'La renovación se confirma en Stripe antes de pagar.'}
                                    </p>
                                </>
                            ) : (
                                <>
                                    <div className='v2-flex-justify-between v2-gap-16'>
                                        <span className='v2-body-large'>{planName}</span>
                                    </div>
                                    <p className='v2-body-medium v2-opacity-70 v2-m-0'>Precio: Próximamente</p>
                                    <p className='v2-label-small v2-opacity-70 v2-m-0'>El precio se confirma en el pago.</p>
                                </>
                            )}
                        </div>
                    </aside>
                </div>
            )}
        </div>
    );
};

export default V2Checkout;
