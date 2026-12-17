import { useReducer, useEffect, useCallback } from 'react';
import { useParams, useHistory } from 'react-router-dom';
import UserService from '../../services/UserService';
import CustomPreloader from '../../components/custom/CustomPreloader';
import '../styles/v2-theme.css';

const initialState = {
    isFollowing: false,
    loading: true,
    error: null,
    user: null,
};

function reducer(state, action) {
    switch (action.type) {
        case 'FETCH_START':
            return { ...state, loading: true, error: null };
        case 'FETCH_SUCCESS':
            return { ...state, loading: false, user: action.payload, error: null };
        case 'FETCH_ERROR':
            return { ...state, loading: false, error: action.payload, user: null };
        case 'TOGGLE_FOLLOW':
            return { ...state, isFollowing: !state.isFollowing };
        default:
            return state;
    }
}

const isImageUrl = (value) => typeof value === 'string' && /^(https?:\/\/|\/)/.test(value);

const V2PublicProfile = () => {
    const { userId } = useParams();
    const history = useHistory();
    const [state, dispatch] = useReducer(reducer, initialState);

    const fetchProfile = useCallback(async () => {
        dispatch({ type: 'FETCH_START' });
        try {
            const response = await UserService.getPublicProfile(userId);
            if (!response.data) throw new Error('Perfil vacío');
            dispatch({ type: 'FETCH_SUCCESS', payload: response.data });
        } catch (err) {
            console.error("Error fetching public profile:", err);
            dispatch({ type: 'FETCH_ERROR', payload: "No se pudo cargar el perfil del usuario." });
        }
    }, [userId]);

    useEffect(() => {
        fetchProfile();
    }, [fetchProfile]);

    const { loading, error, user, isFollowing } = state;

    if (loading) return <div className='v2-center-state v2-p-40'><CustomPreloader /></div>;
    if (error) {
        return (
            <div className='v2-error-state v2-p-40' role='alert'>
                <p className='v2-body-large'>{error}</p>
                <button className='v2-btn-tonal v2-mt-16' onClick={fetchProfile}>
                    Reintentar
                </button>
            </div>
        );
    }
    if (!user) return null;

    const stats = user.stats || {};
    const achievements = Array.isArray(user.achievements) ? user.achievements : [];
    const totalPoints = Number.isFinite(Number(stats.totalPoints)) ? Number(stats.totalPoints) : 0;
    const casesSolved = Number.isFinite(Number(stats.casesSolved)) ? Number(stats.casesSolved) : 0;
    const accuracy = Number.isFinite(Number(stats.accuracy)) ? Number(stats.accuracy) : 0;

    return (
        <div className='v2-page-medium'>
            {/* Header / Back Navigation */}
            <div className='v2-page-header-back v2-flex-justify-between'>
                <button
                    className='v2-btn-icon'
                    onClick={() => history.goBack()}
                    aria-label='Volver'
                >
                    <i className='material-icons' aria-hidden='true'>arrow_back</i>
                </button>
                <h2 className='v2-title-large v2-m-0'>Perfil Público</h2>
                <button className='v2-btn-icon' aria-label='Más opciones'>
                    <i className='material-icons' aria-hidden='true'>more_vert</i>
                </button>
            </div>

            {/* Profile Header */}
            <section className='v2-card v2-text-center v2-mb-24' style={{ padding: '32px 16px' }}>
                <div className='v2-position-relative v2-mb-16' style={{ display: 'inline-block' }}>
                    {user.avatar ? (
                        <img
                            src={user.avatar}
                            alt={user.nickname}
                            style={{ width: '120px', height: '120px', borderRadius: '50%', objectFit: 'cover', border: '4px solid var(--md-sys-color-surface-variant)' }}
                        />
                    ) : (
                        <div
                            aria-label={user.nickname}
                            style={{
                                width: '120px', height: '120px', borderRadius: '50%',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                background: 'var(--md-sys-color-surface-variant)',
                                border: '4px solid var(--md-sys-color-surface-variant)'
                            }}
                        >
                            <i className='material-icons' style={{ fontSize: '56px' }} aria-hidden='true'>person</i>
                        </div>
                    )}
                    {user.verified && (
                        <div style={{
                            position: 'absolute', bottom: '5px', right: '5px',
                            backgroundColor: 'var(--md-sys-color-primary)', color: 'var(--md-sys-color-on-primary)',
                            borderRadius: '50%', width: '28px', height: '28px',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            border: '2px solid var(--md-sys-color-surface)'
                        }}>
                            <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>verified</i>
                        </div>
                    )}
                </div>
                <h1 className='v2-headline-medium v2-mb-4'>{user.nickname || user.name}</h1>
                <p className='v2-body-large v2-text-secondary v2-mb-24'>{user.specialty || 'Sin especialidad registrada'}</p>

                <div className='v2-flex v2-flex-justify-center v2-gap-12'>
                    <button
                        className={isFollowing ? 'v2-btn-outlined' : 'v2-btn-primary'}
                        onClick={() => dispatch({ type: 'TOGGLE_FOLLOW' })}
                        style={{ minWidth: '140px' }}
                    >
                        <i className='material-icons' style={{ marginRight: '8px' }} aria-hidden='true'>
                            {isFollowing ? 'person_remove' : 'person_add'}
                        </i>
                        {isFollowing ? 'Siguiendo' : 'Seguir'}
                    </button>
                    <button className='v2-btn-tonal' aria-label='Enviar mensaje'>
                        <i className='material-icons' aria-hidden='true'>mail</i>
                    </button>
                </div>
            </section>

            {/* Stats Grid */}
            <div className='v2-grid-3 v2-gap-12 v2-mb-24'>
                <div className='v2-card-tonal v2-text-center' style={{ padding: '16px 8px' }}>
                    <div className='v2-headline-small v2-text-primary'>{totalPoints.toLocaleString('es-MX')}</div>
                    <div className='v2-label-medium'>Puntos</div>
                </div>
                <div className='v2-card-tonal v2-text-center' style={{ padding: '16px 8px' }}>
                    <div className='v2-headline-small v2-text-primary'>{casesSolved}</div>
                    <div className='v2-label-medium'>Casos</div>
                </div>
                <div className='v2-card-tonal v2-text-center' style={{ padding: '16px 8px' }}>
                    <div className='v2-headline-small v2-text-primary'>{accuracy}%</div>
                    <div className='v2-label-medium'>Precisión</div>
                </div>
            </div>

            {/* Content Tabs (Simplified) */}
            <section className='v2-card v2-p-0'>
                <div className='v2-border-bottom v2-flex'>
                    <div style={{
                        padding: '16px', flex: 1, textAlign: 'center',
                        borderBottom: '3px solid var(--md-sys-color-primary)',
                        color: 'var(--md-sys-color-primary)', fontWeight: 'bold'
                    }}>Logros</div>
                    <div style={{ padding: '16px', flex: 1, textAlign: 'center', color: 'var(--md-sys-color-on-surface-variant)' }}>Actividad</div>
                </div>

                <div className='v2-p-16'>
                    {achievements.length === 0 ? (
                        <p className='v2-body-medium v2-opacity-70 v2-text-center'>Aún no tiene logros.</p>
                    ) : (
                        <div className='v2-grid-auto-fill v2-gap-16'>
                            {achievements.map((ach) => (
                                <div key={ach.id} className='v2-card-elevated v2-text-center' style={{ padding: '16px', borderRadius: '16px' }}>
                                    {isImageUrl(ach.icon_url) ? (
                                        <img
                                            src={ach.icon_url}
                                            alt=''
                                            style={{ width: '40px', height: '40px', objectFit: 'contain', marginBottom: '8px' }}
                                        />
                                    ) : (
                                        <i className='material-icons' style={{ fontSize: '40px', color: 'var(--md-sys-color-primary)', marginBottom: '8px' }} aria-hidden='true'>emoji_events</i>
                                    )}
                                    <div className='v2-label-large v2-mb-4' style={{ display: 'block' }}>{ach.name}</div>
                                    {ach.description && (
                                        <p className='v2-label-small v2-text-secondary v2-mb-4'>{ach.description}</p>
                                    )}
                                    {ach.points != null && (
                                        <div className='v2-label-small v2-text-primary'>{ach.points} pts</div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
};

export default V2PublicProfile;
