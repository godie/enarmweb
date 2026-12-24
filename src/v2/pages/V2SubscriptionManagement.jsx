import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import PaymentService from '../../services/PaymentService';
import V2UnderConstruction from '../components/V2UnderConstruction';
import useFeatureFlags from '../hooks/useFeatureFlags';
import { getErrorMessage } from '../utils/errorMessages';
import { goBackOrFallback } from '../utils/navigation';
import useModalFocusTrap from '../hooks/useModalFocusTrap';
import '../styles/v2-theme.css';

const PLAN_NAMES = {
    premium_monthly: 'ENARM Premium Mensual',
};

const STATUS_META = {
    active: {
        label: 'Activa',
        eyebrow: 'Plan Actual',
        dateCaption: 'Próximo cobro',
        badgeClass: 'v2-badge v2-bg-primary',
        cardClass: 'v2-card v2-card-elevated v2-bg-primary-container v2-mb-24',
        isActiveStyle: true,
    },
    trialing: {
        label: 'En prueba',
        eyebrow: 'Plan Actual',
        dateCaption: 'Fin de prueba',
        badgeClass: 'v2-badge v2-bg-primary',
        cardClass: 'v2-card v2-card-elevated v2-bg-primary-container v2-mb-24',
        isActiveStyle: true,
    },
    canceled: {
        label: 'Cancelada',
        eyebrow: 'Último plan',
        dateCaption: 'Finalizó el',
        badgeClass: 'v2-badge v2-badge-secondary',
        cardClass: 'v2-card v2-bg-surface-variant v2-mb-24',
        recoveryTitle: 'Reactiva tu acceso Premium',
        recoveryDescription: 'Tu suscripción ha finalizado. Renueva cuando quieras para volver a acceder a simulacros completos, bancos de preguntas y analíticas.',
        ctaLabel: 'Renovar suscripción',
    },
    past_due: {
        label: 'Pago vencido',
        eyebrow: 'Plan con pago pendiente',
        dateCaption: 'Último periodo',
        badgeClass: 'v2-badge v2-badge-error',
        cardClass: 'v2-card v2-bg-surface-variant v2-mb-24',
        recoveryTitle: 'Pago pendiente de regularizar',
        recoveryDescription: 'Tu suscripción tiene un cobro pendiente. Por ahora no es posible regularizarlo desde esta pantalla; no se iniciará una nueva suscripción.',
    },
    unpaid: {
        label: 'Impaga',
        eyebrow: 'Plan con pago pendiente',
        dateCaption: 'Último periodo',
        badgeClass: 'v2-badge v2-badge-error',
        cardClass: 'v2-card v2-bg-surface-variant v2-mb-24',
        recoveryTitle: 'Pago pendiente de regularizar',
        recoveryDescription: 'Tu suscripción fue suspendida por un pago pendiente. Por ahora no es posible regularizarlo desde esta pantalla; no se iniciará una nueva suscripción.',
    },
    incomplete: {
        label: 'Pago pendiente',
        eyebrow: 'Plan pendiente',
        dateCaption: 'Pago pendiente',
        badgeClass: 'v2-badge v2-badge-tertiary',
        cardClass: 'v2-card v2-bg-surface-variant v2-mb-24',
        recoveryTitle: 'Pago pendiente de finalizar',
        recoveryDescription: 'Tu intento de suscripción no se completó. Por ahora no es posible finalizar ese pago desde esta pantalla; no se iniciará una nueva suscripción.',
    },
    incomplete_expired: {
        label: 'Expirada',
        eyebrow: 'Último plan',
        dateCaption: 'Expiró el',
        badgeClass: 'v2-badge v2-badge-secondary',
        cardClass: 'v2-card v2-bg-surface-variant v2-mb-24',
        recoveryTitle: 'Reactiva tu acceso Premium',
        recoveryDescription: 'Tu intento de suscripción expiró antes de completarse. Inicia un nuevo pago para activar tu acceso Premium.',
        ctaLabel: 'Renovar suscripción',
    },
    paused: {
        label: 'Pausada',
        eyebrow: 'Plan pausado',
        dateCaption: 'Pausada hasta',
        badgeClass: 'v2-badge v2-badge-secondary',
        cardClass: 'v2-card v2-bg-surface-variant v2-mb-24',
        recoveryTitle: 'Reactiva tu acceso Premium',
        recoveryDescription: 'Tu suscripción está pausada. Renueva tu plan cuando quieras volver a acceder a simulacros completos, bancos de preguntas y analíticas.',
        ctaLabel: 'Renovar suscripción',
    },
};

const DEFAULT_STATUS_META = {
    label: 'Inactiva',
    eyebrow: 'Último plan',
    dateCaption: 'Último periodo',
    badgeClass: 'v2-badge v2-badge-secondary',
    cardClass: 'v2-card v2-bg-surface-variant v2-mb-24',
    recoveryTitle: 'Reactiva tu acceso Premium',
    recoveryDescription: 'Tu suscripción no está activa. Renueva tu plan para acceder a simulacros completos, bancos de preguntas y analíticas.',
    ctaLabel: 'Renovar suscripción',
};

const formatDate = (dateValue) => {
    if (!dateValue) return null;
    const parsed = new Date(dateValue);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleDateString('es-MX', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
};

const V2SubscriptionManagement = () => {
    const history = useHistory();
    const { features, loading: flagsLoading } = useFeatureFlags();
    const stripeEnabled = features.stripeEnabled === true;
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [subscription, setSubscription] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [cancelling, setCancelling] = useState(false);
    const [cancelError, setCancelError] = useState(null);
    const cancelDialogRef = useRef(null);
    const cancelTriggerRef = useRef(null);
    const maintainBtnRef = useRef(null);
    const cancellingRef = useRef(false);

    const fetchSubscription = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            const response = await PaymentService.getSubscription();
            setSubscription(response.data?.subscription || null);
        } catch (err) {
            console.error('Error loading subscription:', err);
            setError('No se pudo cargar tu suscripción.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (flagsLoading) return;
        if (!stripeEnabled) {
            setLoading(false);
            setError(null);
            setSubscription(null);
            return;
        }
        fetchSubscription();
    }, [flagsLoading, stripeEnabled, fetchSubscription]);

    const openCancelDialog = () => {
        setCancelError(null);
        setShowCancelDialog(true);
    };

    const closeCancelDialog = useCallback(() => {
        if (cancellingRef.current) return;
        setCancelError(null);
        setShowCancelDialog(false);
    }, []);

    useModalFocusTrap({
        isOpen: showCancelDialog,
        containerRef: cancelDialogRef,
        onEscape: closeCancelDialog,
        canEscape: () => !cancellingRef.current,
        initialFocusRef: maintainBtnRef,
        returnFocusRef: cancelTriggerRef,
        lockScroll: false,
    });

    const handleCancel = async () => {
        if (cancellingRef.current) return;
        try {
            cancellingRef.current = true;
            setCancelling(true);
            setCancelError(null);
            const response = await PaymentService.cancelSubscription();
            const updatedSubscription = response.data?.subscription;
            setSubscription((prev) =>
                updatedSubscription
                    ? updatedSubscription
                    : prev
                        ? { ...prev, cancel_at_period_end: true }
                        : prev
            );
            setShowCancelDialog(false);
        } catch (err) {
            console.error('Error cancelling subscription:', err);
            setCancelError(
                getErrorMessage(err, 'No se pudo cancelar tu suscripción. Intenta de nuevo.')
            );
        } finally {
            cancellingRef.current = false;
            setCancelling(false);
        }
    };

    const isCancellable = Boolean(
        subscription &&
        (subscription.status === 'active' || subscription.status === 'trialing')
    );
    const isCancellationScheduled = Boolean(isCancellable && subscription?.cancel_at_period_end);
    const formattedEndDate = formatDate(subscription?.current_period_end);
    const statusMeta = STATUS_META[subscription?.status] || DEFAULT_STATUS_META;
    const planDisplayName =
        subscription?.plan_name ||
        PLAN_NAMES[subscription?.plan] ||
        subscription?.plan ||
        '';
    const billingDateLabel = isCancellationScheduled
        ? 'Acceso disponible hasta'
        : statusMeta.dateCaption;

    if (flagsLoading) {
        return (
            <div className='v2-page-medium'>
                <header className='v2-page-header-back v2-gap-16'>
                    <button
                        className='v2-btn-icon'
                        onClick={() => goBackOrFallback(history, '/perfil')}
                        aria-label='Volver'
                    >
                        <i className="material-icons">arrow_back</i>
                    </button>
                    <h1 className='v2-headline-medium v2-m-0'>Gestionar Suscripción</h1>
                </header>
                <p className="v2-body-medium v2-opacity-70" role="status">Cargando...</p>
            </div>
        );
    }

    if (!stripeEnabled) {
        return (
            <div className='v2-page-medium'>
                <header className='v2-page-header-back v2-gap-16'>
                    <button
                        className='v2-btn-icon'
                        onClick={() => goBackOrFallback(history, '/perfil')}
                        aria-label='Volver'
                    >
                        <i className="material-icons">arrow_back</i>
                    </button>
                    <h1 className='v2-headline-medium v2-m-0'>Gestionar Suscripción</h1>
                </header>
                <V2UnderConstruction
                    icon='card_membership'
                    title='Próximamente'
                    description='La gestión de suscripción y pagos estará disponible pronto.'
                >
                    <button type='button' className='v2-btn-tonal' onClick={() => history.push('/dashboard')}>
                        Volver al inicio
                    </button>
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
                    onClick={() => goBackOrFallback(history, '/perfil')}
                    aria-label='Volver'
                >
                    <i className="material-icons">arrow_back</i>
                </button>
                <h1 className='v2-headline-medium v2-m-0'>Gestionar Suscripción</h1>
            </header>

            {loading && (
                <p className="v2-body-medium v2-opacity-70">Cargando tu suscripción...</p>
            )}

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium v2-mb-16">{error}</p>
                    <button
                        type="button"
                        className="v2-btn-primary"
                        onClick={fetchSubscription}
                    >
                        Reintentar
                    </button>
                </div>
            )}

            {!loading && !error && !subscription && (
                <section className='v2-card v2-mb-24'>
                    <h2 className='v2-title-large v2-mb-8'>No tienes una suscripción activa</h2>
                    <p className='v2-body-medium v2-opacity-70 v2-mb-20'>
                        Contrata el plan Premium para desbloquear simulacros, bancos de preguntas y análisis detallado.
                    </p>
                    <button className='v2-btn-primary' onClick={() => history.push('/checkout')}>
                        Ir al checkout
                    </button>
                </section>
            )}

            {subscription && (
                <>
                    {/* Plan Info Card */}
                    <section className={statusMeta.cardClass}>
                        <div className='v2-flex-justify-between' style={{ alignItems: 'center', gap: '16px' }}>
                            <div>
                                <div className='v2-label-medium v2-opacity-80 v2-mb-4'>{statusMeta.eyebrow}</div>
                                <div className='v2-flex-align-center v2-gap-12 v2-flex-wrap'>
                                    <h2 className='v2-headline-small v2-m-0'>{planDisplayName}</h2>
                                    <span
                                        className={`${statusMeta.badgeClass} v2-label-medium`}
                                        style={{ borderRadius: 'var(--md-sys-shape-corner-full)' }}
                                    >
                                        {statusMeta.label}
                                    </span>
                                    {isCancellationScheduled && (
                                        <span className="v2-label-large" style={{ color: 'var(--md-sys-color-on-primary-container)' }}>
                                            Cancelación programada
                                        </span>
                                    )}
                                </div>
                            </div>
                            <i className="material-icons" style={{ fontSize: '44px', opacity: 0.35 }} aria-hidden="true">workspace_premium</i>
                        </div>
                    </section>

                    {/* Details Grid */}
                    <div className='v2-grid-auto-fit v2-gap-24 v2-mb-32'>
                        <section className="v2-card">
                            <h2 className='v2-title-large v2-mb-16'>Facturación</h2>
                            <div className='v2-flex-col v2-gap-12'>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingTop: '12px', borderTop: '1px solid var(--md-sys-color-outline-variant)' }}>
                                    <span className='v2-body-medium v2-opacity-70'>
                                        {billingDateLabel}
                                    </span>
                                    <span className="v2-label-large">
                                        {formattedEndDate || '—'}
                                    </span>
                                </div>
                            </div>
                        </section>

                        <section className="v2-card">
                            <h2 className='v2-title-large v2-mb-16'>Historial</h2>
                            <p className='v2-body-medium v2-opacity-70 v2-m-0' style={{ paddingTop: '12px', borderTop: '1px solid var(--md-sys-color-outline-variant)' }}>
                                El historial de facturas aún no está disponible.
                            </p>
                        </section>
                    </div>

                    {/* Scheduled Cancellation Banner, Danger Zone, or Recovery Card */}
                    {isCancellationScheduled ? (
                        <section className="v2-card-tonal" role="status">
                            <div className="v2-flex-align-center v2-gap-8 v2-mb-8">
                                <i className="material-icons v2-text-primary" aria-hidden="true">event_busy</i>
                                <h2 className="v2-title-large v2-m-0">Cancelación programada</h2>
                            </div>
                            <p className="v2-body-medium v2-m-0">
                                {formattedEndDate
                                    ? `Tu suscripción no se renovará automáticamente. Mantendrás acceso Premium hasta el ${formattedEndDate}.`
                                    : 'Tu suscripción no se renovará automáticamente. Mantendrás acceso Premium hasta el final de tu periodo actual.'}
                            </p>
                        </section>
                    ) : isCancellable ? (
                        <section className='v2-card' style={{ border: '1px solid var(--md-sys-color-error)', backgroundColor: 'transparent' }}>
                            <h2 className='v2-title-large v2-text-error v2-mb-8'>Zona de Peligro</h2>
                            <p className='v2-body-medium v2-mb-20'>
                                Si cancelas tu suscripción, perderás el acceso a los simulacros y analíticas al finalizar tu periodo actual.
                            </p>
                            <button
                                ref={cancelTriggerRef}
                                type="button"
                                className='v2-btn-destructive'
                                onClick={openCancelDialog}
                            >
                                <i className="material-icons" aria-hidden='true'>block</i>
                                Cancelar Suscripción
                            </button>
                        </section>
                    ) : (
                        <section className='v2-card-tonal v2-p-24'>
                            <h2 className='v2-headline-small v2-m-0 v2-mb-8'>{statusMeta.recoveryTitle}</h2>
                            <p className='v2-body-medium v2-opacity-80 v2-mb-20' style={{ maxWidth: '580px' }}>
                                {statusMeta.recoveryDescription}
                            </p>
                            {statusMeta.ctaLabel && (
                                <button
                                    type='button'
                                    className='v2-btn-filled'
                                    onClick={() => history.push('/checkout')}
                                >
                                    {statusMeta.ctaLabel}
                                    <i className='material-icons' aria-hidden='true'>arrow_forward</i>
                                </button>
                            )}
                        </section>
                    )}
                </>
            )}

            {/* Cancel Confirmation Dialog */}
            {showCancelDialog && (
                <div
                    role='presentation'
                    style={{
                        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                        backgroundColor: 'var(--v2-scrim)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
                    }}
                    onClick={(e) => { if (e.target === e.currentTarget) closeCancelDialog(); }}
                >
                    <div
                        ref={cancelDialogRef}
                        className="v2-card"
                        style={{ maxWidth: '400px', width: '90%' }}
                        role='dialog'
                        aria-modal='true'
                        aria-labelledby='cancel-dialog-title'
                        tabIndex={-1}
                    >
                        <h3 id='cancel-dialog-title' className="v2-headline-small">¿Estás seguro?</h3>
                        <p className="v2-body-medium" style={{ margin: '16px 0 20px 0' }}>
                            Tu acceso premium terminará al final del periodo actual. No se te cobrará de nuevo.
                        </p>
                        {cancelError && (
                            <div className="v2-card v2-bg-error-container v2-mb-16" style={{ padding: '12px 16px' }} role="alert">
                                <p className="v2-body-medium v2-m-0">{cancelError}</p>
                            </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                            <button
                                ref={maintainBtnRef}
                                type="button"
                                className="v2-btn-ghost"
                                onClick={closeCancelDialog}
                                disabled={cancelling}
                            >
                                Mantener
                            </button>
                            <button
                                type="button"
                                className="v2-btn-destructive-filled"
                                onClick={handleCancel}
                                disabled={cancelling}
                            >
                                {cancelling ? 'Cancelando...' : 'Sí, cancelar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default V2SubscriptionManagement;
