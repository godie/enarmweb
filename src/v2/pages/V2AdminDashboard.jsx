import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import UserService from '../../services/UserService';
import V2Spinner from '../components/V2Spinner';
import '../styles/v2-theme.css';

const ADMIN_QUICK_ACTIONS = [
    { label: 'Nuevo caso clínico', icon: 'add', to: '/admin/new/caso' },
    { label: 'Nueva pregunta', icon: 'add_circle', to: '/admin/questions/new' },
    { label: 'Nuevo examen', icon: 'note_add', to: '/admin/new/exam' },
    { label: 'Moderar flashcards', icon: 'style', to: '/admin/flashcards/moderacion' },
    { label: 'Revisar contribuciones', icon: 'volunteer_activism', to: '/admin/contribuciones' },
    { label: 'Revisión clínica', icon: 'fact_check', to: '/admin/revision-clinica' },
];

const formatRevenue = (value) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
        try {
            return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
        } catch {
            return `$${value.toFixed(2)}`;
        }
    }
    return value || '$0.00';
};

const ServiceStatus = ({ label, online }) => {
    let statusLabel = 'Sin dato';
    let icon = 'help_outline';
    let className = 'v2-opacity-70';
    if (online === true) {
        statusLabel = 'En línea';
        icon = 'check_circle';
        className = 'v2-text-primary';
    } else if (online === false) {
        statusLabel = 'Sin conexión';
        icon = 'error_outline';
        className = 'v2-text-error';
    }
    return (
        <div className="v2-flex-justify-between v2-flex-align-center v2-admin-service-row">
            <span className="v2-body-medium">{label}</span>
            <span className={`${className} v2-flex-align-center v2-gap-4`}>
                <i className="material-icons" style={{ fontSize: '16px' }} aria-hidden="true">{icon}</i>
                {statusLabel}
            </span>
        </div>
    );
};

const V2AdminDashboard = () => {
    const history = useHistory();
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const mountedRef = useRef(true);
    const requestIdRef = useRef(0);

    const fetchStats = useCallback(async () => {
        const requestId = ++requestIdRef.current;
        setLoading(true);
        setError(null);
        try {
            const response = await UserService.getAdminStats();
            if (!mountedRef.current || requestId !== requestIdRef.current) return;
            setStats(response.data);
        } catch (err) {
            if (!mountedRef.current || requestId !== requestIdRef.current) return;
            console.error("Error fetching admin stats:", { status: err?.response?.status ?? 'network_error' });
            setError("Error al cargar estadísticas generales.");
        } finally {
            if (mountedRef.current && requestId === requestIdRef.current) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        fetchStats();
        return () => {
            mountedRef.current = false;
        };
    }, [fetchStats]);

    if (loading) return (
        <div className="v2-center-state v2-min-h-60vh" role="status" aria-live="polite" aria-label="Cargando estadísticas">
            <V2Spinner size="big" label="Cargando estadísticas" />
        </div>
    );

    if (error || !stats) return (
        <div className="v2-center-state v2-min-h-60vh" role="alert" aria-live="assertive">
            <div className="v2-card v2-text-center v2-p-32">
                <i className="material-icons v2-error-icon v2-mb-16">error</i>
                <h2 className="v2-title-large">Error</h2>
                <p className="v2-body-large">{error || "No se pudieron obtener los datos."}</p>
                <button type="button" className="v2-btn-filled v2-mt-24" onClick={fetchStats}>Reintentar</button>
            </div>
        </div>
    );

    return (
        <div className="v2-page-container">
            <header className="v2-page-header-row v2-mb-32">
                <div>
                    <h1 className="v2-headline-small v2-m-0">Panel de Administración</h1>
                    <p className="v2-body-medium v2-opacity-70 v2-mt-4 v2-mb-0">Resumen general de la plataforma</p>
                </div>
                <button
                    type="button"
                    className="v2-btn-outlined"
                    onClick={fetchStats}
                >
                    <i className="material-icons" aria-hidden="true">refresh</i>
                    <span>Actualizar</span>
                </button>
            </header>

            <div className="v2-admin-kpi-grid v2-gap-24 v2-mb-40">
                <div className="v2-card v2-text-center">
                    <div className="v2-label-medium">Usuarios Totales</div>
                    <div className="v2-headline-medium v2-mt-8">{stats.totalUsers || 0}</div>
                </div>
                <div className="v2-card v2-text-center">
                    <div className="v2-label-medium">Activos Hoy</div>
                    <div className="v2-headline-medium v2-mt-8">{stats.activeUsersToday || 0}</div>
                </div>
                <div className="v2-card v2-text-center">
                    <div className="v2-label-medium">Nuevas Suscripciones</div>
                    <div className="v2-headline-medium v2-mt-8">+{stats.newSubscriptions || 0}</div>
                </div>
                <div className="v2-card v2-text-center">
                    <div className="v2-label-medium">Ingresos Hoy (estimado)</div>
                    <div className="v2-headline-medium v2-mt-8 v2-text-primary">{formatRevenue(stats.revenueToday)}</div>
                </div>
            </div>

            <div className="v2-admin-dashboard-panels v2-gap-32">
                <section className="v2-card">
                    <h2 className="v2-title-large v2-mb-24">Acciones Rápidas</h2>
                    <div className="v2-admin-quick-actions-grid">
                        {ADMIN_QUICK_ACTIONS.map((action) => (
                            <button
                                key={action.to}
                                type="button"
                                className="v2-btn-tonal v2-btn-justify-start v2-admin-quick-action-btn"
                                onClick={() => history.push(action.to)}
                            >
                                <i className="material-icons" aria-hidden="true">{action.icon}</i>
                                <span>{action.label}</span>
                            </button>
                        ))}
                    </div>
                </section>

                <section className="v2-card">
                    <h2 className="v2-title-large v2-mb-24">Estado de Servicios</h2>
                    <div className="v2-admin-service-list">
                        <ServiceStatus label="Servidor principal" online={stats.services?.server ?? stats.services?.api} />
                        <ServiceStatus label="Servicio de IA" online={stats.services?.ai} />
                        <ServiceStatus label="Pagos (Stripe)" online={stats.services?.stripe} />
                    </div>
                </section>
            </div>
        </div>
    );
};

export default V2AdminDashboard;
