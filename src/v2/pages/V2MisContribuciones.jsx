import { useState, useEffect } from 'react';
import { useHistory } from 'react-router-dom';
import UserService from '../../services/UserService';
import '../styles/v2-theme.css';

const V2MisContribuciones = () => {
    const history = useHistory();
    const [contributions, setContributions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchContributions = async () => {
            try {
                const response = await UserService.getContributions();
                setContributions(response.data?.contributions || []);
            } catch (err) {
                console.error('Error loading contributions:', err);
                setError('No se pudieron cargar tus contribuciones.');
            } finally {
                setLoading(false);
            }
        };

        fetchContributions();
    }, []);

    // El backend expone status como pending/published/rejected.
    const getStatusStyle = (status) => {
        switch (status) {
            case 'published': return { badgeClass: 'v2-badge v2-badge-primary', label: 'Aprobado', icon: 'check_circle' };
            case 'pending': return { badgeClass: 'v2-badge v2-badge-secondary', label: 'En Revisión', icon: 'schedule' };
            case 'rejected': return { badgeClass: 'v2-badge v2-badge-error', label: 'Rechazado', icon: 'cancel' };
            default: return { badgeClass: 'v2-badge v2-bg-surface-variant', label: 'Sin estado', icon: 'help' };
        }
    };

    return (
        <div className='v2-page-container'>
            <header className='v2-page-header-row v2-mb-40'>
                <div>
                    <h1 className="v2-headline-medium">Mis Contribuciones</h1>
                    <p className='v2-body-large v2-opacity-70'>Tu historial académico y aportes a la comunidad.</p>
                </div>
                <button
                    className="v2-btn-filled"
                    onClick={() => history.push('/contribuir')}
                    aria-label="Crear nueva contribución de caso clínico"
                >
                    Nueva Contribución
                    <i className="material-icons" aria-hidden="true">add</i>
                </button>
            </header>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                </div>
            )}

            {loading && (
                <p className="v2-body-medium v2-opacity-70">Cargando tus contribuciones...</p>
            )}

            <div className='v2-flex-col v2-gap-16'>
                {contributions.map(item => {
                    const style = getStatusStyle(item.status);
                    const handleKeyDown = (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            history.push(`/contribuir?id=${item.id}`);
                        }
                    };
                    const handleClick = () => {
                        history.push(`/contribuir?id=${item.id}`);
                    };
                    return (
                        <article
                            key={item.id}
                            tabIndex={0}
                            role="button"
                            aria-label={`Ver detalles de contribución: ${item.name}, estado: ${style.label}`}
                            onClick={handleClick}
                            onKeyDown={handleKeyDown}
                            className='v2-card v2-card-outlined v2-selectable-card v2-flex-justify-between v2-flex-align-center'
                            style={{ padding: '20px 32px' }}
                        >
                            <div className='v2-flex-align-center' style={{ gap: '20px' }}>
                                <div className='v2-icon-box-lg v2-icon-box-surface'>
                                    <i className="material-icons v2-text-primary" style={{ fontSize: '28px' }} aria-hidden="true">medical_services</i>
                                </div>
                                <div>
                                    <h3 className='v2-title-large v2-m-0 v2-text-semibold'>{item.name}</h3>
                                    <div className='v2-flex-align-center v2-gap-12 v2-mt-4 v2-opacity-60'>
                                        <span className="v2-label-large">{item.category_name || 'General'}</span>
                                        <span style={{ fontSize: '18px' }} aria-hidden="true">•</span>
                                        <span className="v2-label-large">
                                            {item.created_at ? new Date(item.created_at).toLocaleDateString('es-MX') : '—'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <span className={style.badgeClass}>
                                <i className="material-icons" style={{ fontSize: '18px' }} aria-hidden="true">{style.icon}</i>
                                {style.label}
                            </span>
                        </article>
                    );
                })}
            </div>

            {!loading && !error && contributions.length === 0 && (
                <div className='v2-text-center v2-mt-48 v2-opacity-50'>
                    <i className="material-icons" style={{ fontSize: '64px', marginBottom: '16px' }} aria-hidden="true">history_edu</i>
                    <p className="v2-headline-medium">Aún no has contribuido casos clínicos.</p>
                    <p className="v2-body-large">Comparte tus conocimientos y gana reputación académica.</p>
                </div>
            )}
        </div>
    );
};

export default V2MisContribuciones;
