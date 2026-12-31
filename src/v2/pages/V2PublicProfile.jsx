import { useReducer, useEffect, useCallback, useState, useMemo } from 'react';
import { useParams, useHistory } from 'react-router-dom';
import UserService from '../../services/UserService';
import Auth from '../../modules/Auth';
import V2Spinner from '../components/V2Spinner';
import { getPublicDisplayName } from '../utils/displayName';
import { goBackOrFallback } from '../utils/navigation';
import '../styles/v2-theme.css';

const initialState = {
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
        default:
            return state;
    }
}

const isImageUrl = (value) => typeof value === 'string' && /^(https?:\/\/|\/)/.test(value);

const HONORIFIC_PREFIXES = new Set(['dr', 'dr.', 'dra', 'dra.', 'lic', 'lic.', 'med', 'med.']);

const getInitials = (displayName) => {
    if (typeof displayName !== 'string') return '';
    const words = displayName
        .trim()
        .split(/\s+/)
        .filter((word) => word && !HONORIFIC_PREFIXES.has(word.toLowerCase()));
    if (words.length === 0) return '';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
};

const V2PublicProfile = () => {
    const { userId } = useParams();
    const history = useHistory();
    const [state, dispatch] = useReducer(reducer, initialState);
    const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);

    const currentUserId = useMemo(() => {
        try {
            return Auth.getUserInfo()?.id ?? null;
        } catch {
            return null;
        }
    }, []);

    const fetchProfile = useCallback(async () => {
        dispatch({ type: 'FETCH_START' });
        try {
            const response = await UserService.getPublicProfile(userId);
            if (!response.data) throw new Error('Perfil vacío');
            dispatch({ type: 'FETCH_SUCCESS', payload: response.data });
        } catch (err) {
            console.error('Error fetching public profile:', { status: err?.response?.status ?? 'network_error' });
            dispatch({ type: 'FETCH_ERROR', payload: 'No se pudo cargar el perfil del usuario.' });
        }
    }, [userId]);

    useEffect(() => {
        fetchProfile();
    }, [fetchProfile]);

    const { loading, error, user } = state;

    if (loading) return <div className='v2-center-state v2-p-40'><V2Spinner /></div>;
    if (error) {
        return (
            <div className='v2-error-state v2-p-40' role='alert'>
                <p className='v2-body-large'>{error}</p>
                <button type='button' className='v2-btn-tonal v2-mt-16' onClick={fetchProfile}>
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
    const displayName = getPublicDisplayName(user);
    const initials = getInitials(displayName);
    const showAvatarImage = Boolean(user.avatar) && failedAvatarUrl !== user.avatar;
    const isOwnProfile = currentUserId != null && String(currentUserId) === String(user.id ?? userId);
    const messageTargetId = user.id ?? userId;

    return (
        <div className='v2-public-profile-page'>
            {/* Header / Back Navigation */}
            <header className='v2-public-profile-header'>
                <button
                    type='button'
                    className='v2-public-profile-back-btn'
                    onClick={() => goBackOrFallback(history, '/leaderboard')}
                    aria-label='Volver'
                >
                    <i className='material-icons' style={{ fontSize: '20px' }} aria-hidden='true'>arrow_back</i>
                    <span>Volver</span>
                </button>
                <h2 className='v2-title-large v2-m-0'>Perfil Público</h2>
                <span aria-hidden='true' />
            </header>

            <div className='v2-public-profile-layout'>
                {/* Left Column: Identity Card */}
                <section className='v2-public-profile-identity-card'>
                    <div className='v2-public-profile-avatar-wrap'>
                        {showAvatarImage ? (
                            <img
                                src={user.avatar}
                                alt={displayName}
                                className='v2-public-profile-avatar'
                                onError={() => setFailedAvatarUrl(user.avatar)}
                            />
                        ) : (
                            <div
                                className='v2-public-profile-avatar-fallback'
                                role='img'
                                aria-label={displayName}
                            >
                                {initials || <i className='material-icons' style={{ fontSize: '44px' }} aria-hidden='true'>person</i>}
                            </div>
                        )}
                    </div>

                    <h1 className='v2-title-large v2-m-0'>{displayName}</h1>
                    {user.specialistVerified && (
                        <span className='v2-public-profile-verified-badge'>
                            <i className='material-icons' style={{ fontSize: '16px' }} aria-hidden='true'>verified</i>
                            <span>Especialista verificado</span>
                        </span>
                    )}
                    <span className='v2-public-profile-specialty-pill'>
                        {user.specialty || 'Sin especialidad registrada'}
                    </span>

                    {!isOwnProfile && (
                        <button
                            type='button'
                            className='v2-btn-filled v2-public-profile-message-btn'
                            onClick={() => history.push(`/mensajes?userId=${encodeURIComponent(messageTargetId)}`)}
                            aria-label={`Enviar mensaje a ${displayName}`}
                        >
                            <i className='material-icons' style={{ fontSize: '20px' }} aria-hidden='true'>mail</i>
                            <span>Enviar mensaje</span>
                        </button>
                    )}
                </section>

                {/* Right Column: Stats & Achievements */}
                <div className='v2-public-profile-main'>
                    <section aria-label='Estadísticas de rendimiento' className='v2-grid-3 v2-gap-12'>
                        <div className='v2-public-profile-stat-tile'>
                            <span className='v2-public-profile-stat-value'>{totalPoints.toLocaleString('es-MX')}</span>
                            <span className='v2-public-profile-stat-label'>Puntos</span>
                        </div>
                        <div className='v2-public-profile-stat-tile'>
                            <span className='v2-public-profile-stat-value'>{casesSolved}</span>
                            <span className='v2-public-profile-stat-label'>Casos</span>
                        </div>
                        <div className='v2-public-profile-stat-tile'>
                            <span className='v2-public-profile-stat-value'>{accuracy}%</span>
                            <span className='v2-public-profile-stat-label'>Precisión</span>
                        </div>
                    </section>

                    {/* Achievements only; activity tab is not available yet. */}
                    <section className='v2-public-profile-achievements-card'>
                        <div className='v2-public-profile-tab-bar'>
                            <div className='v2-public-profile-tab-active'>
                                <h3 className='v2-title-medium v2-text-primary v2-m-0'>Logros</h3>
                            </div>
                        </div>

                        {achievements.length === 0 ? (
                            <p className='v2-body-medium v2-opacity-70 v2-text-center v2-m-0'>
                                {isOwnProfile ? 'Aún no tienes logros.' : 'Aún no tiene logros.'}
                            </p>
                        ) : (
                            <div className='v2-public-profile-achievements-grid'>
                                {achievements.map((ach) => (
                                    <div key={ach.id} className='v2-public-profile-achievement-item'>
                                        <div className='v2-public-profile-achievement-icon'>
                                            {isImageUrl(ach.icon_url) ? (
                                                <img
                                                    src={ach.icon_url}
                                                    alt=''
                                                    style={{ width: '24px', height: '24px', objectFit: 'contain' }}
                                                />
                                            ) : (
                                                <i className='material-icons' style={{ fontSize: '22px' }} aria-hidden='true'>emoji_events</i>
                                            )}
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <div className='v2-label-large'>
                                                {ach.name}
                                                {ach.points != null && (
                                                    <span className='v2-text-primary'> · {ach.points} pts</span>
                                                )}
                                            </div>
                                            {ach.description && (
                                                <p className='v2-label-small v2-text-secondary v2-m-0 v2-mt-4'>{ach.description}</p>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            </div>
        </div>
    );
};

export default V2PublicProfile;
