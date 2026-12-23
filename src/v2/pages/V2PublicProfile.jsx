import { useReducer, useEffect, useCallback, useState, useRef } from 'react';
import { useParams, useHistory } from 'react-router-dom';
import UserService from '../../services/UserService';
import MessageService from '../../services/MessageService';
import Auth from '../../modules/Auth';
import { getRateLimitMessage, getErrorMessage } from '../utils/errorMessages';
import V2Spinner from '../components/V2Spinner';
import '../styles/v2-theme.css';

const MAX_MESSAGE_LENGTH = 2000;

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(', ');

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

const getInitials = (name) => {
    if (typeof name !== 'string' || !name.trim()) return '?';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const getCurrentUserSafely = () => {
    try {
        return Auth.getUserInfo();
    } catch {
        return null;
    }
};

const V2PublicProfile = () => {
    const { userId } = useParams();
    const history = useHistory();
    const [state, dispatch] = useReducer(reducer, initialState);
    const [avatarError, setAvatarError] = useState(false);
    const [messageModalOpen, setMessageModalOpen] = useState(false);
    const [messageText, setMessageText] = useState('');
    const [sendingMessage, setSendingMessage] = useState(false);
    const [modalError, setModalError] = useState(null);
    const [sentToast, setSentToast] = useState(null);

    const dialogRef = useRef(null);
    const textareaRef = useRef(null);
    const toastTimerRef = useRef(null);
    const sendingRef = useRef(false);
    sendingRef.current = sendingMessage;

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

    const { loading, error, user } = state;

    useEffect(() => {
        setAvatarError(false);
    }, [userId, user?.avatar]);

    useEffect(() => () => {
        if (toastTimerRef.current) {
            clearTimeout(toastTimerRef.current);
        }
    }, []);

    const closeMessageModal = useCallback(() => {
        if (sendingRef.current) return;
        setMessageModalOpen(false);
        setModalError(null);
    }, []);

    const openMessageModal = () => {
        setModalError(null);
        setMessageModalOpen(true);
    };

    const dismissToast = useCallback(() => {
        if (toastTimerRef.current) {
            clearTimeout(toastTimerRef.current);
            toastTimerRef.current = null;
        }
        setSentToast(null);
    }, []);

    useEffect(() => {
        if (!messageModalOpen) return undefined;

        const previousFocus = document.activeElement;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const dialog = dialogRef.current;
        const getFocusable = () => Array.from(dialog?.querySelectorAll(FOCUSABLE_SELECTOR) || []);
        (textareaRef.current || getFocusable()[0] || dialog)?.focus?.();

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                if (!sendingRef.current) {
                    closeMessageModal();
                }
                return;
            }
            if (event.key !== 'Tab' || !dialog) return;

            const focusable = getFocusable();
            if (focusable.length === 0) {
                event.preventDefault();
                dialog.focus();
                return;
            }
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement;
            if (!dialog.contains(active)) {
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

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = previousOverflow;
            previousFocus?.focus?.();
        };
    }, [messageModalOpen, closeMessageModal]);

    if (loading) return <div className='v2-center-state v2-p-40'><V2Spinner /></div>;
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
    const displayName = user.nickname || user.name || 'Usuario';
    const showAvatarImage = Boolean(user.avatar) && !avatarError;

    const currentUser = getCurrentUserSafely();
    const isOwnProfile = currentUser?.id != null && String(currentUser.id) === String(user.id);

    const handleSendMessage = async (event) => {
        event.preventDefault();
        if (sendingMessage) return;

        const trimmed = messageText.trim();
        if (!trimmed) {
            setModalError('Escribe un mensaje antes de enviar.');
            textareaRef.current?.focus();
            return;
        }
        if (trimmed.length > MAX_MESSAGE_LENGTH) {
            setModalError(`El mensaje no puede superar los ${MAX_MESSAGE_LENGTH} caracteres.`);
            textareaRef.current?.focus();
            return;
        }

        setSendingMessage(true);
        setModalError(null);
        try {
            await MessageService.sendMessage({
                receiver_id: user.id,
                content: trimmed,
            });
            setMessageText('');
            setMessageModalOpen(false);
            if (toastTimerRef.current) {
                clearTimeout(toastTimerRef.current);
            }
            setSentToast(`Mensaje enviado a ${displayName}.`);
            toastTimerRef.current = setTimeout(() => {
                setSentToast(null);
                toastTimerRef.current = null;
            }, 6000);
        } catch (err) {
            const rateLimitMessage = getRateLimitMessage(err);
            if (rateLimitMessage) {
                setModalError(rateLimitMessage);
            } else if (err?.response?.status === 422) {
                setModalError('No se pudo enviar el mensaje. Revisa el contenido e inténtalo de nuevo.');
            } else {
                setModalError(getErrorMessage(err, 'No se pudo enviar el mensaje. Intenta de nuevo.'));
            }
        } finally {
            setSendingMessage(false);
        }
    };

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
                <span aria-hidden='true' style={{ width: '40px', height: '40px' }} />
            </div>

            {/* Profile Header */}
            <section className='v2-card v2-text-center v2-mb-24' style={{ padding: '32px 16px' }}>
                <div className='v2-position-relative v2-mb-16' style={{ display: 'inline-block' }}>
                    {showAvatarImage ? (
                        <img
                            src={user.avatar}
                            alt={displayName}
                            onError={() => setAvatarError(true)}
                            style={{ width: '120px', height: '120px', borderRadius: '50%', objectFit: 'cover', border: '4px solid var(--md-sys-color-surface-variant)' }}
                        />
                    ) : (
                        <div
                            aria-label={displayName}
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
                <h1 className='v2-headline-medium v2-mb-4'>{displayName}</h1>
                <p className='v2-body-large v2-text-secondary v2-mb-24'>{user.specialty || 'Sin especialidad registrada'}</p>

                {!isOwnProfile && (
                    <div className='v2-flex v2-flex-justify-center v2-flex-wrap v2-gap-12'>
                        <button
                            type='button'
                            className='v2-btn-primary'
                            onClick={openMessageModal}
                        >
                            <i className='material-icons' aria-hidden='true'>mail</i>
                            Enviar mensaje
                        </button>
                    </div>
                )}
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

            {/* Achievements only; activity tab is not available yet. */}
            <section className='v2-card v2-p-0'>
                <div className='v2-border-bottom'>
                    <h3 className='v2-title-medium v2-text-primary' style={{
                        padding: '16px', margin: 0, textAlign: 'center',
                        borderBottom: '3px solid var(--md-sys-color-primary)'
                    }}>Logros</h3>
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

            {/* Inline Direct Message Modal */}
            {messageModalOpen && (
                <div
                    className='v2-profile-msg-backdrop'
                    role='presentation'
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !sendingMessage) {
                            closeMessageModal();
                        }
                    }}
                >
                    <div
                        ref={dialogRef}
                        className='v2-profile-msg-dialog'
                        role='dialog'
                        aria-modal='true'
                        aria-labelledby='v2-profile-msg-title'
                        tabIndex={-1}
                    >
                        <div className='v2-profile-msg-header'>
                            <div className='v2-profile-msg-recipient'>
                                <div className='v2-profile-msg-avatar' aria-hidden='true'>
                                    {showAvatarImage ? (
                                        <img
                                            src={user.avatar}
                                            alt=''
                                            onError={() => setAvatarError(true)}
                                        />
                                    ) : (
                                        <span>{getInitials(displayName)}</span>
                                    )}
                                </div>
                                <div>
                                    <h2 id='v2-profile-msg-title' className='v2-title-large v2-m-0'>
                                        Mensaje para {displayName}
                                    </h2>
                                    {user.specialty && (
                                        <p className='v2-body-medium v2-text-secondary v2-m-0'>
                                            {user.specialty}
                                        </p>
                                    )}
                                </div>
                            </div>
                            <button
                                type='button'
                                className='v2-btn-icon'
                                aria-label='Cerrar'
                                onClick={closeMessageModal}
                                disabled={sendingMessage}
                            >
                                <i className='material-icons' aria-hidden='true'>close</i>
                            </button>
                        </div>

                        <form onSubmit={handleSendMessage} noValidate>
                            <div className='v2-profile-msg-field'>
                                <label htmlFor='v2-profile-msg-textarea' className='v2-profile-msg-label'>
                                    Tu mensaje
                                </label>
                                <textarea
                                    ref={textareaRef}
                                    id='v2-profile-msg-textarea'
                                    className='v2-textarea'
                                    rows={4}
                                    placeholder={`Escribe un mensaje para ${displayName}...`}
                                    value={messageText}
                                    onChange={(event) => {
                                        setMessageText(event.target.value);
                                        if (modalError) setModalError(null);
                                    }}
                                    disabled={sendingMessage}
                                />
                            </div>

                            <p className='v2-profile-msg-helper'>
                                El mensaje aparecerá en tu bandeja de Mensajes.
                            </p>

                            {modalError && (
                                <div className='v2-profile-msg-error' role='alert'>
                                    {modalError}
                                </div>
                            )}

                            <div className='v2-profile-msg-actions'>
                                <button
                                    type='button'
                                    className='v2-btn-tonal'
                                    onClick={closeMessageModal}
                                    disabled={sendingMessage}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type='submit'
                                    className='v2-btn-primary'
                                    disabled={sendingMessage}
                                >
                                    <span>{sendingMessage ? 'Enviando...' : 'Enviar'}</span>
                                    <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>send</i>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Delivery Confirmation Toast */}
            {sentToast && (
                <div className='v2-snackbar v2-snackbar--success' role='status' aria-live='polite'>
                    <span className='v2-snackbar-message'>{sentToast}</span>
                    <div className='v2-snackbar-actions'>
                        <button
                            type='button'
                            className='v2-snackbar-action'
                            onClick={() => {
                                dismissToast();
                                history.push('/mensajes');
                            }}
                        >
                            Ir a Mensajes
                        </button>
                        <button
                            type='button'
                            className='v2-snackbar-action'
                            onClick={dismissToast}
                            aria-label='Cerrar notificación'
                        >
                            Cerrar
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default V2PublicProfile;
