import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import PaymentService from '../../services/PaymentService';
import V2UnderConstruction from '../components/V2UnderConstruction';
import useFeatureFlags from '../hooks/useFeatureFlags';
import { formatCurrencyCents } from '../utils/couponFormatting';
import { getErrorMessage } from '../utils/errorMessages';
import { goBackOrFallback } from '../utils/navigation';
import V2AlertBanner from '../components/V2AlertBanner';
import V2OverlayShell from '../components/V2OverlayShell';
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
        recoveryDescription: 'Tu suscripción tiene un cobro pendiente. Puedes abrir el portal de facturación de Stripe para revisar tus métodos de pago y facturas asociadas a tu cuenta.',
        portalCtaLabel: 'Abrir portal de facturación',
    },
    unpaid: {
        label: 'Impaga',
        eyebrow: 'Plan con pago pendiente',
        dateCaption: 'Último periodo',
        badgeClass: 'v2-badge v2-badge-error',
        cardClass: 'v2-card v2-bg-surface-variant v2-mb-24',
        recoveryTitle: 'Pago pendiente de regularizar',
        recoveryDescription: 'Tu suscripción fue suspendida por un pago pendiente. Puedes abrir el portal de facturación de Stripe para revisar tus métodos de pago y facturas asociadas a tu cuenta.',
        portalCtaLabel: 'Abrir portal de facturación',
    },
    incomplete: {
        label: 'Pago pendiente',
        eyebrow: 'Plan pendiente',
        dateCaption: 'Pago pendiente',
        badgeClass: 'v2-badge v2-badge-tertiary',
        cardClass: 'v2-card v2-bg-surface-variant v2-mb-24',
        recoveryTitle: 'Pago pendiente de finalizar',
        recoveryDescription: 'Tu intento de suscripción no se completó. Puedes abrir el portal de facturación de Stripe para revisar tus métodos de pago y facturas asociadas a tu cuenta.',
        portalCtaLabel: 'Abrir portal de facturación',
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

const INVOICE_STATUS_META = {
    paid: { label: 'Pagada', badgeClass: 'v2-badge v2-badge-primary' },
    open: { label: 'Pendiente', badgeClass: 'v2-badge v2-badge-error' },
    draft: { label: 'Borrador', badgeClass: 'v2-badge v2-badge-secondary' },
    void: { label: 'Anulada', badgeClass: 'v2-badge v2-badge-secondary' },
    uncollectible: { label: 'Incobrable', badgeClass: 'v2-badge v2-badge-error' },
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

const formatShortDate = (dateValue) => {
    if (!dateValue) return '—';
    const parsed = new Date(dateValue);
    if (Number.isNaN(parsed.getTime())) return '—';
    return parsed.toLocaleDateString('es-MX', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
};

const getSafeReceiptUrl = (invoice) => {
    const candidate = invoice?.hosted_invoice_url || invoice?.invoice_pdf;
    if (typeof candidate !== 'string') return null;
    return candidate.startsWith('https://') ? candidate : null;
};

const formatInvoiceAmount = (invoice) => {
    const amountCents =
        invoice?.status === 'paid' || (invoice?.amount_paid_cents ?? 0) > 0
            ? invoice?.amount_paid_cents
            : (invoice?.amount_due_cents ?? invoice?.amount_paid_cents);
    return formatCurrencyCents(amountCents, invoice?.currency || 'mxn') || '—';
};

const V2SubscriptionManagement = () => {
    const history = useHistory();
    const { features, loading: flagsLoading } = useFeatureFlags();
    const stripeEnabled = features.stripeEnabled === true;
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [subscription, setSubscription] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [invoices, setInvoices] = useState([]);
    const [invoicesLoading, setInvoicesLoading] = useState(false);
    const [invoicesError, setInvoicesError] = useState(null);
    const [portalLoading, setPortalLoading] = useState(false);
    const [portalError, setPortalError] = useState(null);
    const [portalUnavailable, setPortalUnavailable] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [cancelError, setCancelError] = useState(null);
    const cancelTriggerRef = useRef(null);
    const maintainBtnRef = useRef(null);
    const cancellingRef = useRef(false);
    const portalLoadingRef = useRef(false);

    const fetchSubscription = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            setPortalError(null);
            setPortalUnavailable(false);
            const response = await PaymentService.getSubscription();
            setSubscription(response.data?.subscription || null);
        } catch (err) {
            console.error('Error loading subscription:', { status: err?.response?.status ?? 'network_error' });
            setError('No se pudo cargar tu suscripción.');
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchInvoices = useCallback(async () => {
        try {
            setInvoicesLoading(true);
            setInvoicesError(null);
            const response = await PaymentService.getInvoices();
            const list = Array.isArray(response?.data?.invoices) ? response.data.invoices : [];
            setInvoices(list);
        } catch (err) {
            console.error('Error loading invoices:', { status: err?.response?.status ?? 'network_error' });
            setInvoices([]);
            setInvoicesError('No se pudo cargar el historial de facturas.');
        } finally {
            setInvoicesLoading(false);
        }
    }, []);

    useEffect(() => {
        if (flagsLoading) return;
        if (!stripeEnabled) {
            setLoading(false);
            setError(null);
            setSubscription(null);
            setInvoices([]);
            setInvoicesLoading(false);
            setInvoicesError(null);
            setPortalError(null);
            setPortalUnavailable(false);
            return;
        }
        fetchSubscription();
        fetchInvoices();
    }, [flagsLoading, stripeEnabled, fetchSubscription, fetchInvoices]);

    const handleOpenBillingPortal = async () => {
        if (portalLoadingRef.current) return;
        try {
            portalLoadingRef.current = true;
            setPortalLoading(true);
            setPortalError(null);
            const response = await PaymentService.createBillingPortalSession();
            const url = response?.data?.url;
            if (typeof url === 'string' && url.startsWith('https://')) {
                window.location.href = url;
            } else {
                throw new Error('URL de portal inválida');
            }
        } catch (err) {
            console.error('Error opening billing portal:', { status: err?.response?.status ?? 'network_error' });
            if (err?.response?.status === 404) {
                setPortalUnavailable(true);
                setPortalError('No encontramos una cuenta de facturación asociada a esta suscripción.');
            } else if (err?.response?.status === 503) {
                setPortalError('El portal de facturación no está disponible temporalmente. Intenta de nuevo más tarde.');
            } else {
                setPortalError(
                    getErrorMessage(err, 'No se pudo abrir el portal de facturación. Intenta de nuevo.')
                );
            }
        } finally {
            portalLoadingRef.current = false;
            setPortalLoading(false);
        }
    };

    const openCancelDialog = () => {
        setCancelError(null);
        setShowCancelDialog(true);
    };

    const closeCancelDialog = useCallback(() => {
        if (cancellingRef.current) return;
        setCancelError(null);
        setShowCancelDialog(false);
    }, []);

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
    const hasBillingAccount =
        subscription?.has_billing_account !== false &&
        subscription?.billing_portal_available !== false &&
        !portalUnavailable;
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
                <V2AlertBanner
                    variant="error"
                    message={error}
                    onRetry={fetchSubscription}
                    className="v2-mb-24"
                />
            )}

            {!loading && !error && !subscription && (
                <section className='v2-card v2-mb-24'>
                    <h2 className='v2-title-large v2-mb-8'>No tienes una suscripción activa</h2>
                    <p className='v2-body-medium v2-opacity-70 v2-mb-20'>
                        Contrata el plan Premium para desbloquear simulacros, bancos de preguntas y análisis detallado.
                    </p>
                    <button className='v2-btn-filled' onClick={() => history.push('/checkout')}>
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
                            {invoicesLoading ? (
                                <p
                                    className='v2-body-medium v2-opacity-70 v2-m-0'
                                    role='status'
                                    style={{ paddingTop: '12px', borderTop: '1px solid var(--md-sys-color-outline-variant)' }}
                                >
                                    Cargando historial de facturas...
                                </p>
                            ) : invoicesError ? (
                                <V2AlertBanner
                                    variant="error"
                                    message={invoicesError}
                                    onRetry={fetchInvoices}
                                />
                            ) : invoices.length === 0 ? (
                                <p
                                    className='v2-body-medium v2-opacity-70 v2-m-0'
                                    style={{ paddingTop: '12px', borderTop: '1px solid var(--md-sys-color-outline-variant)' }}
                                >
                                    Aún no tienes facturas registradas.
                                </p>
                            ) : (
                                <div className='v2-flex-col'>
                                    {invoices.map((invoice) => {
                                        const invStatus = INVOICE_STATUS_META[invoice.status] || {
                                            label: invoice.status || 'Procesando',
                                            badgeClass: 'v2-badge v2-badge-secondary',
                                        };
                                        const receiptUrl = getSafeReceiptUrl(invoice);
                                        return (
                                            <div
                                                key={invoice.id}
                                                style={{
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    gap: '12px',
                                                    padding: '12px 0',
                                                    borderTop: '1px solid var(--md-sys-color-outline-variant)',
                                                }}
                                            >
                                                <span className='v2-body-medium' style={{ fontVariantNumeric: 'tabular-nums' }}>
                                                    {formatShortDate(invoice.created_at)} · {formatInvoiceAmount(invoice)}
                                                </span>
                                                <div className='v2-flex-align-center v2-gap-12' style={{ flexShrink: 0 }}>
                                                    <span
                                                        className={`${invStatus.badgeClass} v2-label-small`}
                                                        style={{ borderRadius: 'var(--md-sys-shape-corner-full)' }}
                                                    >
                                                        {invStatus.label}
                                                    </span>
                                                    {receiptUrl && (
                                                        <a
                                                            href={receiptUrl}
                                                            target='_blank'
                                                            rel='noopener noreferrer'
                                                            className='v2-label-medium v2-text-primary'
                                                            style={{ textDecoration: 'none' }}
                                                        >
                                                            Ver recibo
                                                        </a>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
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
                                {statusMeta.portalCtaLabel && !hasBillingAccount
                                    ? 'Esta suscripción no tiene una cuenta de facturación asociada en Stripe, por lo que no es posible abrir el portal de facturación desde aquí.'
                                    : statusMeta.recoveryDescription}
                            </p>
                            {portalError && (
                                <V2AlertBanner
                                    variant='error'
                                    message={portalError}
                                    onDismiss={hasBillingAccount ? () => setPortalError(null) : undefined}
                                    className='v2-mb-16'
                                />
                            )}
                            {statusMeta.portalCtaLabel ? (
                                hasBillingAccount ? (
                                    <button
                                        type='button'
                                        className='v2-btn-filled'
                                        onClick={handleOpenBillingPortal}
                                        disabled={portalLoading}
                                    >
                                        <i className='material-icons' aria-hidden='true'>credit_card</i>
                                        <span>{portalLoading ? 'Abriendo portal...' : statusMeta.portalCtaLabel}</span>
                                        <i className='material-icons' aria-hidden='true'>open_in_new</i>
                                    </button>
                                ) : (
                                    <button
                                        type='button'
                                        className='v2-btn-filled'
                                        onClick={() => history.push('/checkout')}
                                    >
                                        Ir al checkout
                                        <i className='material-icons' aria-hidden='true'>arrow_forward</i>
                                    </button>
                                )
                            ) : statusMeta.ctaLabel && (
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
            <V2OverlayShell
                isOpen={showCancelDialog}
                onClose={closeCancelDialog}
                mode="portal"
                ariaLabelledBy="cancel-dialog-title"
                className="v2-card"
                style={{ maxWidth: '400px', width: '90%' }}
                backdropAsContainer
                backdropStyle={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'var(--v2-scrim)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
                }}
                canEscape={() => !cancellingRef.current}
                initialFocusRef={maintainBtnRef}
                returnFocusRef={cancelTriggerRef}
                lockScroll={false}
            >
                <h3 id='cancel-dialog-title' className="v2-headline-small">¿Estás seguro?</h3>
                <p className="v2-body-medium" style={{ margin: '16px 0 20px 0' }}>
                    Tu acceso premium terminará al final del periodo actual. No se te cobrará de nuevo.
                </p>
                {cancelError && (
                    <V2AlertBanner
                        variant="error"
                        message={cancelError}
                        className="v2-mb-16"
                    />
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
            </V2OverlayShell>
        </div>
    );
};

export default V2SubscriptionManagement;
