import { useState, useEffect, useCallback } from 'react';
import { useHistory } from 'react-router-dom';
import CouponService from '../../services/CouponService';
import V2AlertBanner from '../components/V2AlertBanner';
import V2Spinner from '../components/V2Spinner';
import V2UnderConstruction from '../components/V2UnderConstruction';
import useFeatureFlags from '../hooks/useFeatureFlags';
import { copyTextWithFeedback } from '../utils/clipboard';
import { formatCouponDiscountSummary } from '../utils/couponFormatting';
import { getErrorMessage } from '../utils/errorMessages';
import { goBackOrFallback } from '../utils/navigation';
import '../styles/v2-theme.css';

const EMPTY_COUPONS = { active: [], used: [] };

const TYPE_LABELS = {
    percentage: 'Porcentaje',
    fixed: 'Monto fijo',
};

const formatExpiration = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('es-MX');
};

const V2CouponCenter = () => {
    const history = useHistory();
    const { features, loading: flagsLoading } = useFeatureFlags();
    const couponsEnabled = features.couponsEnabled === true;
    const stripeEnabled = features.stripeEnabled === true;
    const [coupons, setCoupons] = useState(EMPTY_COUPONS);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const fetchCoupons = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            const response = await CouponService.getCoupons();
            const data = response.data || {};
            setCoupons({
                active: Array.isArray(data.active) ? data.active : [],
                used: Array.isArray(data.used) ? data.used : [],
            });
        } catch (err) {
            console.error("Error fetching coupons:", err);
            setCoupons(EMPTY_COUPONS);
            setError(getErrorMessage(err, "No se pudieron cargar los cupones."));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (flagsLoading) return;
        if (!couponsEnabled) {
            setLoading(false);
            setError(null);
            setCoupons(EMPTY_COUPONS);
            return;
        }
        fetchCoupons();
    }, [flagsLoading, couponsEnabled, fetchCoupons]);

    const copyToClipboard = (code) => {
        copyTextWithFeedback(code, {
            successMessage: 'Código copiado al portapapeles',
            errorMessage: 'Error al copiar al portapapeles',
        });
    };

    const sections = [
        { key: 'active', title: 'Cupones disponibles', items: coupons.active },
        { key: 'used', title: 'Cupones usados', items: coupons.used },
    ].filter(section => section.items.length > 0);

    const isEmpty = coupons.active.length === 0 && coupons.used.length === 0;

    return (
        <div className="v2-page-container">
            <header className='v2-page-header-back v2-gap-16'>
                <button
                    className='v2-btn-icon'
                    onClick={() => goBackOrFallback(history, '/perfil')}
                    aria-label='Volver'
                >
                    <i className='material-icons' aria-hidden='true'>arrow_back</i>
                </button>
                <h1 className="v2-headline-small">Centro de Cupones</h1>
            </header>

            {flagsLoading ? (
                <div className='v2-center-state v2-p-40' role='status'>
                    <V2Spinner size="big" />
                </div>
            ) : !couponsEnabled ? (
                <V2UnderConstruction
                    icon='confirmation_number'
                    title='Próximamente'
                    description='Los cupones de descuento estarán disponibles pronto.'
                >
                    <button type='button' className='v2-btn-tonal' onClick={() => history.push('/dashboard')}>
                        Volver al inicio
                    </button>
                </V2UnderConstruction>
            ) : loading ? (
                <div className='v2-center-state v2-p-40'>
                    <V2Spinner size="big" />
                </div>
            ) : error ? (
                <div className='v2-card v2-text-center v2-p-32' role='alert'>
                    <i className='material-icons v2-error-icon v2-mb-16' aria-hidden='true'>error_outline</i>
                    <p className="v2-body-large">{error}</p>
                    <button className='v2-btn-tonal v2-mt-16' onClick={fetchCoupons}>
                        Reintentar
                    </button>
                </div>
            ) : isEmpty ? (
                <div className='v2-card v2-text-center v2-p-32'>
                    <i className='material-icons v2-opacity-50 v2-mb-16' style={{ fontSize: '48px' }} aria-hidden='true'>confirmation_number</i>
                    <p className="v2-body-large">No tienes cupones disponibles en este momento.</p>
                </div>
            ) : (
                <div className='v2-flex-col v2-gap-24'>
                    {!stripeEnabled && coupons.active.length > 0 && (
                        <V2AlertBanner
                            variant='info'
                            message='El pago en línea todavía no está activo. Puedes copiar tus códigos para usarlos cuando esté disponible.'
                        />
                    )}
                    {sections.map(section => (
                        <section key={section.key}>
                            <h2 className='v2-title-large v2-mb-16'>{section.title}</h2>
                            <div className='v2-grid-auto-fill v2-gap-24' style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
                                {section.items.map(coupon => {
                                    const status = coupon.expired ? 'Expirado' : coupon.used ? 'Usado' : 'Disponible';
                                    const disabled = Boolean(coupon.expired || coupon.used);
                                    const canUseInCheckout = stripeEnabled && !disabled && coupon.redeemable === true;
                                    const discountSummary = formatCouponDiscountSummary(coupon);
                                    const showSeparateDescription = Boolean(
                                        coupon.description && coupon.description.trim() !== discountSummary.trim()
                                    );
                                    return (
                                        <div key={`${section.key}-${coupon.id}`} className='v2-card v2-position-relative v2-overflow-hidden' style={{ opacity: disabled ? 0.6 : 1 }}>
                                            <div className='v2-flex-justify-between v2-flex-align-center v2-mb-12'>
                                                <span className='v2-label-large v2-text-primary v2-text-bold'>
                                                    {TYPE_LABELS[coupon.coupon_type] || coupon.coupon_type}
                                                </span>
                                                <span className='v2-label-small v2-badge-primary'>{status}</span>
                                            </div>
                                            <div className='v2-title-medium v2-text-bold v2-mb-12'>
                                                {discountSummary}
                                            </div>
                                            <div className='v2-label-large v2-mb-16 v2-text-center v2-text-bold v2-bg-surface-variant' style={{ letterSpacing: '2px', padding: '8px', borderRadius: '4px' }}>
                                                {coupon.code}
                                            </div>
                                            {showSeparateDescription && (
                                                <p className='v2-body-medium v2-mb-8'>{coupon.description}</p>
                                            )}
                                            <div className='v2-label-small v2-opacity-70'>Vence: {formatExpiration(coupon.expiration_date)}</div>

                                            <div className='v2-flex-col v2-gap-8 v2-mt-24'>
                                                {canUseInCheckout && (
                                                    <button
                                                        type='button'
                                                        className='v2-btn-filled v2-btn-full'
                                                        onClick={() => history.push(`/checkout?coupon=${encodeURIComponent(coupon.code)}`)}
                                                    >
                                                        <i className="material-icons" style={{ marginRight: '8px' }} aria-hidden="true">local_offer</i>
                                                        Usar en el pago
                                                    </button>
                                                )}
                                                <button
                                                    type='button'
                                                    className='v2-btn-tonal v2-btn-full'
                                                    disabled={disabled}
                                                    onClick={() => copyToClipboard(coupon.code)}
                                                >
                                                    <i className="material-icons" style={{ marginRight: '8px' }} aria-hidden="true">content_copy</i>
                                                    Copiar Código
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
};

export default V2CouponCenter;
