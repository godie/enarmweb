import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import PaymentService from '../../services/PaymentService';
import { getErrorMessage } from '../utils/errorMessages';
import '../styles/v2-theme.css';

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(', ');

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
        fetchSubscription();
    }, [fetchSubscription]);

    const openCancelDialog = () => {
        setCancelError(null);
        setShowCancelDialog(true);
    };

    const closeCancelDialog = useCallback(() => {
        if (cancellingRef.current) return;
        setCancelError(null);
        setShowCancelDialog(false);
    }, []);

    useEffect(() => {
        if (!showCancelDialog) return undefined;
        const previousFocus = cancelTriggerRef.current || document.activeElement;
        maintainBtnRef.current?.focus();

        const getFocusable = () => Array.from(
            cancelDialogRef.current?.querySelectorAll(FOCUSABLE_SELECTOR) || []
        );

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeCancelDialog();
                return;
            }
            if (event.key !== 'Tab') return;

            const focusable = getFocusable();
            if (focusable.length === 0) {
                event.preventDefault();
                cancelDialogRef.current?.focus?.();
                return;
            }

            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement;

            if (!cancelDialogRef.current?.contains(active)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            } else if (event.shiftKey && active === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && active === last) {
                event.preventDefault();
                first.focus();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            previousFocus?.focus?.();
        };
    }, [showCancelDialog, closeCancelDialog]);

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

    const isCancellable =
        subscription &&
        (subscription.status === 'active' || subscription.status === 'trialing');
    const isCancellationScheduled = Boolean(subscription?.cancel_at_period_end);
    const formattedEndDate = formatDate(subscription?.current_period_end);

    return (
        <div className='v2-page-medium'>
            {/* Header */}
            <header className='v2-page-header-back v2-gap-16'>
                <button
                    className='v2-btn-icon'
                    onClick={() => history.goBack()}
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
                    <section className='v2-card v2-card-elevated v2-bg-primary-container v2-mb-24'>
                        <div className='v2-flex-justify-between' style={{ alignItems: 'flex-start' }}>
                            <div>
                                <div className='v2-label-large v2-opacity-80 v2-mb-4'>Plan Actual</div>
                                <h2 className='v2-headline-small v2-mb-8' style={{ margin: 0 }}>{subscription.plan}</h2>
                                <div className='v2-flex-align-center v2-gap-8'>
                                    <span style={{
                                        backgroundColor: 'var(--md-sys-color-primary)', color: 'var(--md-sys-color-on-primary)',
                                        padding: '2px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold'
                                    }}>
                                        {subscription.status}
                                    </span>
                                    {isCancellationScheduled && (
                                        <span className="v2-label-large" style={{ color: 'var(--md-sys-color-on-primary-container)' }}>
                                            Cancelación programada
                                        </span>
                                    )}
                                </div>
                            </div>
                            <i className="material-icons" style={{ fontSize: '48px', opacity: 0.3 }}>workspace_premium</i>
                        </div>
                    </section>

                    {/* Details Grid */}
                    <div className='v2-grid-auto-fit v2-gap-24 v2-mb-32'>
                        <section className="v2-card">
                            <h2 className='v2-title-large v2-mb-16'>Facturación</h2>
                            <div className='v2-flex-col v2-gap-12'>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span className='v2-label-large v2-opacity-70'>
                                        {isCancellationScheduled ? 'Acceso disponible hasta' : 'Próximo cobro'}
                                    </span>
                                    <span className="v2-body-large">
                                        {subscription.current_period_end
                                            ? new Date(subscription.current_period_end).toLocaleDateString('es-MX')
                                            : '—'}
                                    </span>
                                </div>
                            </div>
                        </section>

                        <section className="v2-card">
                            <h2 className='v2-title-large v2-mb-16'>Historial</h2>
                            <p className='v2-body-medium v2-opacity-70'>
                                El historial de facturas aún no está disponible.
                            </p>
                        </section>
                    </div>

                    {/* Scheduled Cancellation Banner or Danger Zone */}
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
                    ) : null}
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
