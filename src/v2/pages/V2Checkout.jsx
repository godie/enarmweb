import { useState, useEffect } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import PaymentService from '../../services/PaymentService';
import V2AlertBanner from '../components/V2AlertBanner';
import V2Spinner from '../components/V2Spinner';
import V2UnderConstruction from '../components/V2UnderConstruction';
import useFeatureFlags from '../hooks/useFeatureFlags';
import { goBackOrFallback } from '../utils/navigation';
import '../styles/v2-theme.css';

const FALLBACK_PLAN_NAME = 'Suscripción Premium Mensual';

const formatPlanPrice = (plan) => {
    if (!plan || plan.amount_cents == null) return null;
    const amount = Number(plan.amount_cents);
    if (!Number.isFinite(amount)) return null;
    const currency = String(plan.currency || 'mxn').toUpperCase();
    try {
        const formatted = new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(amount / 100);
        return `${formatted} ${currency}`;
    } catch {
        return `${(amount / 100).toFixed(2)} ${currency}`;
    }
};

const V2Checkout = () => {
    const history = useHistory();
    const location = useLocation();
    const { features, loading: flagsLoading } = useFeatureFlags();
    const stripeEnabled = features.stripeEnabled === true;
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

    useEffect(() => {
        if (flagsLoading) return undefined;
        if (!stripeEnabled) {
            setPlansLoading(false);
            return undefined;
        }
        let active = true;
        const loadPlans = async () => {
            try {
                const response = await PaymentService.getPlans();
                const plans = Array.isArray(response.data?.plans) ? response.data.plans : [];
                if (active) {
                    setPlan(plans.find((p) => p.id === 'premium_monthly') || plans[0] || null);
                }
            } catch {
                if (active) setPlan(null);
            } finally {
                if (active) setPlansLoading(false);
            }
        };
        loadPlans();
        return () => {
            active = false;
        };
    }, [flagsLoading, stripeEnabled]);

    const planName = plan?.name || FALLBACK_PLAN_NAME;
    const planPrice = formatPlanPrice(plan);

    const handlePayment = async () => {
        try {
            setLoading(true);
            setError(null);

            const response = await PaymentService.createCheckoutSession({
                planId: plan?.id || 'premium_monthly',
                successUrl: window.location.origin + '/dashboard?payment=success',
                cancelUrl: window.location.origin + '/checkout?payment=cancelled'
            });

            if (response.data && response.data.url) {
                // Redirige al checkout de Stripe
                window.location.href = response.data.url;
            } else {
                throw new Error("Respuesta de pago inválida");
            }
        } catch (err) {
            console.error("Payment error:", err);
            // 503 = Stripe no esta configurado todavia.
            if (err.response?.status === 503) {
                setNotAvailable(true);
            } else {
                setError("No se pudo iniciar el proceso de pago. Inténtalo de nuevo.");
            }
            setLoading(false);
        }
    };

    if (flagsLoading) {
        return (
            <div className='v2-page-medium'>
                <header className='v2-page-header-back v2-gap-16'>
                    <button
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
                        <button type='button' className='v2-btn-primary v2-btn-h-56 v2-btn-full' disabled>
                            Continuar con Stripe
                        </button>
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
                <div className='v2-card v2-bg-error-container v2-mb-24' role='alert'>
                    {error}
                </div>
            )}

            {notAvailable && (
                <V2UnderConstruction
                    icon='payments'
                    title='Pagos no disponibles aún'
                    description='El pago de la suscripción Premium todavía no está disponible. Te avisaremos en cuanto esté listo.'
                >
                    <button className='v2-btn-tonal' onClick={() => history.push('/dashboard')}>
                        Volver al inicio
                    </button>
                </V2UnderConstruction>
            )}

            {!notAvailable && (
            <div className='v2-grid-auto-fit v2-gap-24'>
                {/* Left Column: Plan & Form */}
                <div className='v2-flex-col v2-gap-24'>
                    {/* Plan Summary */}
                    <section className='v2-card v2-card-elevated v2-bg-primary-container'>
                        <div className='v2-label-large v2-opacity-80 v2-mb-8'>ENARM</div>
                        <h2 className='v2-headline-small v2-m-0 v2-mb-8'>{planName}</h2>
                        <p className='v2-body-large v2-opacity-80 v2-m-0'>
                            Acceso total a simuladores, bancos de preguntas y análisis detallado.
                        </p>
                    </section>

                    {/* Payment Method - Stripe Placeholder */}
                    <section className="v2-card">
                        <h3 className='v2-title-large v2-mb-20'>Método de Pago</h3>
                        <div className='v2-flex v2-gap-12 v2-mb-24'>
                            <div className='v2-card-tonal v2-text-center v2-p-16' style={{ flex: 1, border: '2px solid var(--md-sys-color-primary)' }}>
                                <img src="https://upload.wikimedia.org/wikipedia/commons/5/5e/Visa_Inc._logo.svg" alt="Visa" style={{ height: '20px', marginBottom: '8px' }} />
                                <div className="v2-label-medium">Tarjeta</div>
                            </div>
                            <div className='v2-card-tonal v2-text-center v2-opacity-60' style={{ flex: 1, padding: '12px' }}>
                                <i className="material-icons" style={{ fontSize: '24px', marginBottom: '8px' }} aria-hidden='true'>account_balance</i>
                                <div className="v2-label-medium">Transferencia</div>
                            </div>
                        </div>

                        <div className='v2-flex-col v2-gap-16'>
                            <button className='v2-btn-primary v2-btn-h-56' onClick={handlePayment} disabled={loading}>
                                {loading ? <V2Spinner /> : 'Continuar con Stripe'}
                            </button>
                            <p className='v2-label-small v2-text-center v2-text-secondary'>
                                <i className="material-icons" style={{ fontSize: '12px', verticalAlign: 'middle', marginRight: '4px' }} aria-hidden='true'>lock</i>
                                Transacción cifrada y segura
                            </p>
                        </div>
                    </section>
                </div>

                {/* Right Column: Order Summary */}
                <div className='v2-flex-col v2-gap-24'>
                    <section className="v2-card">
                        <h3 className='v2-title-large v2-mb-20'>Resumen del pedido</h3>

                        <div className='v2-flex-col v2-gap-12'>
                            <div className='v2-flex-justify-between v2-gap-16'>
                                <span className="v2-body-large">{planName}</span>
                            </div>
                            {plansLoading ? (
                                <p className='v2-body-medium v2-opacity-70'>Cargando precio...</p>
                            ) : planPrice ? (
                                <p className='v2-body-medium v2-opacity-70'>Precio: {planPrice}</p>
                            ) : (
                                <>
                                    <p className='v2-body-medium v2-opacity-70'>Precio: Próximamente</p>
                                    <p className='v2-label-small v2-opacity-70'>El precio se confirma en el pago.</p>
                                </>
                            )}
                        </div>
                    </section>
                </div>
            </div>
            )}
        </div>
    );
};

export default V2Checkout;
