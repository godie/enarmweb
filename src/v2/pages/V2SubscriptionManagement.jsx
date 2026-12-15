import { useState, useEffect } from 'react';
import { useHistory } from 'react-router-dom';
import PaymentService from '../../services/PaymentService';
import '../styles/v2-theme.css';

const V2SubscriptionManagement = () => {
    const history = useHistory();
    const [showCancelDialog, setShowCancelDialog] = useState(false);
    const [subscription, setSubscription] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchSubscription = async () => {
            try {
                const response = await PaymentService.getSubscription();
                setSubscription(response.data?.subscription || null);
            } catch (err) {
                console.error('Error loading subscription:', err);
                setError('No se pudo cargar tu suscripción.');
            } finally {
                setLoading(false);
            }
        };

        fetchSubscription();
    }, []);

    const handleCancel = () => {
        // Cancelar requiere un endpoint de Stripe que aun no existe.
        setShowCancelDialog(false);
    };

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
                    <p className="v2-body-medium">{error}</p>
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
                                    <span className='v2-label-large v2-opacity-70'>Próximo cobro</span>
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

                    {/* Danger Zone */}
                    <section className='v2-card' style={{ border: '1px solid var(--md-sys-color-error)', backgroundColor: 'transparent' }}>
                        <h2 className='v2-title-large v2-text-error v2-mb-8'>Zona de Peligro</h2>
                        <p className='v2-body-medium v2-mb-20'>
                            Si cancelas tu suscripción, perderás el acceso a los simulacros y analíticas al finalizar tu periodo actual.
                        </p>
                        <button
                            className='v2-btn-destructive'
                            onClick={() => setShowCancelDialog(true)}
                        >
                            <i className="material-icons" aria-hidden='true'>block</i>
                            Cancelar Suscripción
                        </button>
                    </section>
                </>
            )}

            {/* Cancel Dialog Simulation */}
            {showCancelDialog && (
                <div
                    role='presentation'
                    style={{
                        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                        backgroundColor: 'var(--v2-scrim)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
                    }}
                    onClick={(e) => { if (e.target === e.currentTarget) setShowCancelDialog(false); }}
                    onKeyDown={(e) => { if (e.key === 'Escape') setShowCancelDialog(false); }}
                >
                    <div
                        className="v2-card"
                        style={{ maxWidth: '400px', width: '90%' }}
                        role='dialog'
                        aria-modal='true'
                        aria-labelledby='cancel-dialog-title'
                    >
                        <h3 id='cancel-dialog-title' className="v2-headline-small">¿Estás seguro?</h3>
                        <p className="v2-body-medium" style={{ margin: '16px 0 24px 0' }}>
                            Tu acceso premium terminará al final del periodo actual. No se te cobrará de nuevo.
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                            <button className="v2-btn-ghost" onClick={() => setShowCancelDialog(false)} autoFocus>Mantener</button>
                            <button className="v2-btn-destructive-filled" onClick={handleCancel}>Sí, cancelar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default V2SubscriptionManagement;
