import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useHistory, Link } from 'react-router-dom';
import Auth from '../../modules/Auth';
import UserService from '../../services/UserService';
import ExamService from '../../services/ExamService';
import { copyTextWithFeedback } from '../utils/clipboard';
import { clearAnalyticsConsent, isAnalyticsConfigured, useAnalyticsConsent } from '../../services/analytics';
import { requestAnalyticsConsentFocus } from '../../utils/analyticsConsentFocus';
import { normalizePreferences } from '../utils/preferences';
import { getErrorMessage, getFieldErrors } from '../utils/errorMessages';
import V2AlertBanner from '../components/V2AlertBanner';
import { filterSpecialtyOptions, getOrderedPreferredIds } from '../hooks/useMySpecialties';
import { clearStoredHubSpecialtyIds } from '../utils/flashcardHubSpecialties';
import { getDisplayName } from '../utils/displayName';
import { formatDateEsMx } from '../utils/dateTimeFormatting';
import '../styles/v2-theme.css';

const readSession = () => {
    try {
        return Auth.getUserInfo();
    } catch {
        return null;
    }
};

const readToken = () => {
    try {
        return Auth.getToken();
    } catch {
        return null;
    }
};

const isSessionCurrent = (session) => {
    if (!session || session.id == null) return false;
    if (typeof session.token !== 'string' || !session.token.trim()) return false;
    const stored = readSession();
    return Boolean(stored && String(stored.id) === String(session.id) && readToken() === session.token);
};

const SESSION_CHANGED_MESSAGE = 'Tu sesión cambió. Recarga la página antes de continuar.';
const PASSWORD_CHANGED_LOGIN_MESSAGE = 'Contraseña actualizada, inicia sesión de nuevo';

const validateNewPassword = (currentPassword, newPassword, confirmation) => {
    if (!currentPassword || !newPassword || !confirmation) {
        const fieldErrors = {};
        if (!currentPassword) fieldErrors.current_password = 'Ingresa tu contraseña actual.';
        if (!newPassword) fieldErrors.password = 'Ingresa una nueva contraseña.';
        if (!confirmation) fieldErrors.password_confirmation = 'Confirma tu nueva contraseña.';
        return { message: 'Completa todos los campos de contraseña.', fieldErrors };
    }
    if (newPassword !== confirmation) {
        return {
            message: 'La confirmación de contraseña no coincide.',
            fieldErrors: { password_confirmation: 'La confirmación de contraseña no coincide.' },
        };
    }
    if (currentPassword.includes('\0')) {
        return {
            message: 'La contraseña no puede contener caracteres nulos.',
            fieldErrors: { current_password: 'La contraseña no puede contener caracteres nulos.' },
        };
    }
    if (newPassword.includes('\0')) {
        return {
            message: 'La contraseña no puede contener caracteres nulos.',
            fieldErrors: { password: 'La contraseña no puede contener caracteres nulos.' },
        };
    }
    if (confirmation.includes('\0')) {
        return {
            message: 'La contraseña no puede contener caracteres nulos.',
            fieldErrors: { password_confirmation: 'La contraseña no puede contener caracteres nulos.' },
        };
    }
    if ([...newPassword].length < 6) {
        return {
            message: 'La nueva contraseña debe tener al menos 6 caracteres.',
            fieldErrors: { password: 'La nueva contraseña debe tener al menos 6 caracteres.' },
        };
    }
    if (new TextEncoder().encode(newPassword).length > 72) {
        return {
            message: 'La nueva contraseña es demasiado larga. Usa menos caracteres.',
            fieldErrors: { password: 'La nueva contraseña es demasiado larga. Usa menos caracteres.' },
        };
    }
    return null;
};

const V2Profile = () => {
    const analyticsConsent = useAnalyticsConsent();
    const history = useHistory();
    const initialUser = useMemo(() => {
        try {
            return Auth.getUserInfo() || { name: '', email: '' };
        } catch {
            return { name: '', email: '' };
        }
    }, []);
    const [user, setUser] = useState(initialUser);
    const [viewSession, setViewSession] = useState(() => ({ id: initialUser?.id, token: readToken() }));
    const [preferences, setPreferences] = useState(() => normalizePreferences(initialUser.preferences));
    const [categories, setCategories] = useState([]);
    const [categoriesError, setCategoriesError] = useState(null);
    const [saveError, setSaveError] = useState(null);
    const [saving, setSaving] = useState(false);
    const [specialtySearch, setSpecialtySearch] = useState('');
    const [profileLoading, setProfileLoading] = useState(() => Boolean(initialUser?.id && typeof UserService.getUser === 'function'));
    const [profileError, setProfileError] = useState(null);
    const [profileReloadNonce, setProfileReloadNonce] = useState(0);
    const mountedRef = useRef(true);
    const usernameMutationVersionRef = useRef(0);
    const [nameValue, setNameValue] = useState(initialUser.name || '');
    const [savingName, setSavingName] = useState(false);
    const [nameError, setNameError] = useState(null);
    const [nameSuccess, setNameSuccess] = useState(null);
    const [usernameValue, setUsernameValue] = useState('');
    const [savingUsername, setSavingUsername] = useState(false);
    const [usernameError, setUsernameError] = useState(null);
    const [usernameFieldError, setUsernameFieldError] = useState(null);
    const [usernameSuccess, setUsernameSuccess] = useState(null);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [savingPassword, setSavingPassword] = useState(false);
    const [passwordError, setPasswordError] = useState(null);
    const [passwordFieldErrors, setPasswordFieldErrors] = useState({});
    const [passwordSuccess, setPasswordSuccess] = useState(null);

    const usernameChangeableDate = user?.username_changeable_at ? new Date(user.username_changeable_at) : null;
    const usernameOnCooldown = Boolean(
        usernameChangeableDate
        && !Number.isNaN(usernameChangeableDate.getTime())
        && usernameChangeableDate.getTime() > Date.now()
    );

    const selectedSpecialties = useMemo(
        () => getOrderedPreferredIds(preferences).ids.map((id) => (Number.isFinite(Number(id)) ? Number(id) : id)),
        [preferences]
    );
    const savedPriorityId = preferences.priority_category_id;
    const validPrioritySelected = savedPriorityId != null
        && selectedSpecialties.some((id) => String(id) === String(savedPriorityId));
    const displayedPriorityId = validPrioritySelected
        ? savedPriorityId
        : (selectedSpecialties[0] ?? null);
    const filteredCategories = useMemo(
        () => filterSpecialtyOptions(categories, specialtySearch),
        [categories, specialtySearch]
    );

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        };
    }, []);

    const commitSessionFields = (session, fields) => {
        if (!mountedRef.current || !isSessionCurrent(session)) return false;
        const stored = readSession();
        if (!stored) return false;
        Auth.saveUserInfo({ ...stored, ...fields });
        setUser((prev) => ({ ...prev, ...fields }));
        return true;
    };

    const commitPreferences = (session, confirmedPreferences) => {
        if (!mountedRef.current || !isSessionCurrent(session)) return false;
        const stored = readSession();
        if (!stored) return false;
        const merged = { ...normalizePreferences(stored.preferences), ...confirmedPreferences };
        Auth.saveUserInfo({ ...stored, preferences: merged });
        setPreferences(merged);
        setUser((prev) => ({ ...prev, preferences: merged }));
        return true;
    };

    const loadCategories = useCallback(async (forceRefresh = false) => {
        setCategoriesError(null);
        try {
            const res = forceRefresh
                ? await ExamService.loadCategories({ forceRefresh: true })
                : await ExamService.loadCategories();
            setCategories(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            console.error('Error loading categories:', err?.response?.status ?? 'sin estado');
            setCategories([]);
            setCategoriesError(getErrorMessage(err, 'No se pudieron cargar las especialidades.'));
        }
    }, []);

    useEffect(() => {
        loadCategories(false);
    }, [loadCategories]);

    useEffect(() => {
        let active = true;
        if (!user?.id || typeof UserService.getUser !== 'function') return undefined;
        const session = viewSession;
        if (!isSessionCurrent(session)) return undefined;
        const versionAtRequest = usernameMutationVersionRef.current;
        UserService.getUser(user.id)
            .then((res) => {
                if (!active || !mountedRef.current || !isSessionCurrent(session)) return;
                if (usernameMutationVersionRef.current !== versionAtRequest) {
                    setProfileLoading(false);
                    return;
                }
                const profile = res?.data || {};
                const fields = {};
                ['username', 'username_changed_at', 'username_changeable_at'].forEach((key) => {
                    if (Object.prototype.hasOwnProperty.call(profile, key)) fields[key] = profile[key];
                });
                if (Object.keys(fields).length > 0) {
                    setUser((prev) => ({ ...prev, ...fields }));
                }
                setProfileLoading(false);
                setProfileError(null);
            })
            .catch((err) => {
                if (!active || !mountedRef.current || !isSessionCurrent(session)) return;
                console.error('Error loading profile:', err?.response?.status ?? 'sin estado');
                setProfileError(getErrorMessage(err, 'No se pudo cargar tu usuario actual.'));
                setProfileLoading(false);
            });
        return () => { active = false; };
    }, [user?.id, profileReloadNonce, viewSession]);

    const handleRetryProfileLoad = () => {
        setProfileLoading(true);
        setProfileError(null);
        setProfileReloadNonce((nonce) => nonce + 1);
    };

    const handleNameSubmit = async (event) => {
        event.preventDefault();
        const trimmed = nameValue.trim();
        if (!trimmed) {
            setNameError('El nombre es obligatorio.');
            return;
        }
        if (!user?.id || savingName) return;
        if (!isSessionCurrent(viewSession)) {
            setNameError(SESSION_CHANGED_MESSAGE);
            return;
        }
        const session = viewSession;
        setSavingName(true);
        setNameError(null);
        setNameSuccess(null);
        try {
            const res = await UserService.updateUser(user.id, { name: trimmed });
            if (!mountedRef.current || !isSessionCurrent(session)) return;
            const data = res?.data || {};
            const canonicalName = typeof data.name === 'string' && data.name.trim() ? data.name : trimmed;
            if (commitSessionFields(session, { name: canonicalName })) {
                setNameValue(canonicalName);
                setNameSuccess('Nombre actualizado.');
            }
        } catch (err) {
            if (mountedRef.current && isSessionCurrent(session)) {
                setNameError(getErrorMessage(err, 'No se pudo actualizar el nombre.'));
            }
        } finally {
            if (mountedRef.current) setSavingName(false);
        }
    };

    const handleUsernameSubmit = async (event) => {
        event.preventDefault();
        const trimmed = usernameValue.trim();
        if (!trimmed) {
            setUsernameFieldError('Ingresa un nombre de usuario.');
            setUsernameError(null);
            return;
        }
        if (!/^[a-zA-Z0-9_.]{3,30}$/.test(trimmed)) {
            setUsernameFieldError('El usuario debe tener entre 3 y 30 caracteres y usar solo letras, números, _ y .');
            setUsernameError(null);
            setUsernameSuccess(null);
            return;
        }
        if (!user?.id || savingUsername || usernameOnCooldown || profileLoading || profileError) return;
        if (!isSessionCurrent(viewSession)) {
            setUsernameError(SESSION_CHANGED_MESSAGE);
            setUsernameFieldError(null);
            return;
        }
        usernameMutationVersionRef.current += 1;
        const session = viewSession;
        setSavingUsername(true);
        setUsernameError(null);
        setUsernameFieldError(null);
        setUsernameSuccess(null);
        try {
            const res = await UserService.changeUsername(trimmed);
            if (!mountedRef.current || !isSessionCurrent(session)) return;
            const data = res?.data || {};
            if (typeof data.username !== 'string' || !data.username.trim()) {
                setUsernameError('No se pudo confirmar el nuevo nombre de usuario. Intenta de nuevo.');
                return;
            }
            const fields = { username: data.username };
            if (Object.prototype.hasOwnProperty.call(data, 'username_changed_at')) {
                fields.username_changed_at = data.username_changed_at;
            }
            if (Object.prototype.hasOwnProperty.call(data, 'username_changeable_at')) {
                fields.username_changeable_at = data.username_changeable_at;
            }
            if (commitSessionFields(session, fields)) {
                setUsernameValue('');
                setUsernameSuccess('Nombre de usuario actualizado.');
            }
        } catch (err) {
            if (!mountedRef.current || !isSessionCurrent(session)) return;
            if (err?.response?.status === 404) {
                setUsernameError('El cambio de nombre de usuario todavía no está disponible. Intenta de nuevo más tarde.');
            } else if (err?.response?.status === 401) {
                setUsernameError('Tu sesión expiró. Inicia sesión de nuevo.');
            } else {
                const nextChange = err?.response?.data?.next_change_at;
                if (typeof nextChange === 'string' && nextChange) {
                    commitSessionFields(session, { username_changeable_at: nextChange });
                }
                const errorCode = err?.response?.data?.error_code;
                const mappedFields = getFieldErrors(err);
                if (errorCode === 'username_cooldown') {
                    const formattedNext = formatDateEsMx(nextChange, { preset: 'longNumeric', fallback: null });
                    const cooldownMessage = formattedNext
                        ? `${getErrorMessage(err)} Podrás cambiarlo de nuevo el ${formattedNext}.`
                        : getErrorMessage(err);
                    setUsernameFieldError(cooldownMessage);
                    setUsernameError(null);
                } else if (mappedFields.username) {
                    setUsernameFieldError(mappedFields.username);
                    setUsernameError('Revisa el campo marcado para cambiar tu usuario.');
                } else {
                    setUsernameError(getErrorMessage(err, 'No se pudo cambiar el nombre de usuario.'));
                }
            }
        } finally {
            if (mountedRef.current) setSavingUsername(false);
        }
    };

    const clearPasswordFields = () => {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
    };

    const clearPasswordFieldError = (field) => {
        if (passwordFieldErrors[field]) {
            setPasswordFieldErrors((prev) => {
                const next = { ...prev };
                delete next[field];
                return next;
            });
        }
    };

    const clearProfileRetryState = () => {
        setProfileError(null);
        setProfileReloadNonce(0);
    };

    const clearRouteState = () => {
        const current = history.location;
        if (!current?.state) return;
        history.replace({
            pathname: current.pathname,
            search: current.search || '',
            hash: current.hash || '',
        });
    };

    const handlePasswordCancel = () => {
        clearPasswordFields();
        setPasswordError(null);
        setPasswordFieldErrors({});
        setPasswordSuccess(null);
    };

    const handlePasswordSubmit = async (event) => {
        event.preventDefault();
        if (!user?.id || savingPassword) return;
        const validation = validateNewPassword(currentPassword, newPassword, confirmPassword);
        if (validation) {
            setPasswordFieldErrors(validation.fieldErrors);
            setPasswordError('Revisa los campos marcados para cambiar tu contraseña.');
            setPasswordSuccess(null);
            return;
        }
        if (!isSessionCurrent(viewSession)) {
            setPasswordError(SESSION_CHANGED_MESSAGE);
            setPasswordFieldErrors({});
            setPasswordSuccess(null);
            return;
        }
        const session = viewSession;
        setSavingPassword(true);
        setPasswordError(null);
        setPasswordFieldErrors({});
        setPasswordSuccess(null);
        try {
            const response = await UserService.changePassword({
                current_password: currentPassword,
                password: newPassword,
                password_confirmation: confirmPassword,
            });
            if (mountedRef.current && isSessionCurrent(session)) {
                clearPasswordFields();
                const newToken = typeof response?.data?.token === 'string'
                    ? response.data.token.trim()
                    : '';
                if (newToken) {
                    Auth.authenticateUser(newToken);
                    setViewSession({ id: session.id, token: newToken });
                    setPasswordSuccess('Contraseña actualizada.');
                    clearProfileRetryState();
                    clearRouteState();
                } else {
                    Auth.deauthenticateUser();
                    setPasswordError(null);
                    setPasswordSuccess(null);
                    clearProfileRetryState();
                    history.push({
                        pathname: '/login',
                        state: { message: PASSWORD_CHANGED_LOGIN_MESSAGE },
                    });
                }
            }
        } catch (err) {
            if (mountedRef.current && isSessionCurrent(session)) {
                if (err?.response?.status === 404) {
                    setPasswordError('El cambio de contraseña todavía no está disponible. Intenta de nuevo más tarde.');
                } else if (err?.response?.status === 401) {
                    setPasswordError('Tu sesión expiró. Inicia sesión de nuevo.');
                } else {
                    const mappedFields = getFieldErrors(err);
                    const errorCode = err?.response?.data?.error_code;
                    if (errorCode === 'current_password_incorrect' && !mappedFields.current_password) {
                        mappedFields.current_password = getErrorMessage(err);
                    }
                    if (errorCode === 'password_same_as_current' && !mappedFields.password) {
                        mappedFields.password = getErrorMessage(err);
                    }
                    if (Object.keys(mappedFields).length > 0) {
                        setPasswordFieldErrors(mappedFields);
                        setPasswordError('Revisa los campos marcados para cambiar tu contraseña.');
                    } else {
                        setPasswordError(getErrorMessage(err, 'No se pudo cambiar la contraseña.'));
                    }
                }
            }
        } finally {
            if (mountedRef.current) {
                setSavingPassword(false);
            }
        }
    };

    const handleCopyEmail = () => {
        if (user.email) {
            copyTextWithFeedback(user.email, {
                successMessage: 'Correo copiado al portapapeles',
                errorMessage: 'Error al copiar al portapapeles',
            });
        }
    };

    const handleLogout = () => {
        Auth.deauthenticateUser();
        history.push('/login');
    };

    const toggleSpecialty = async (categoryId) => {
        if (!user?.id || saving) return;
        const previous = preferences;
        const removing = selectedSpecialties.includes(categoryId);
        const next = removing
            ? selectedSpecialties.filter((id) => id !== categoryId)
            : [...selectedSpecialties, categoryId];
        const removingPriority = removing
            && displayedPriorityId != null
            && String(displayedPriorityId) === String(categoryId);
        const updatedPreferences = {
            ...previous,
            specialties: next,
            priority_category_id: removingPriority || next.length === 0 ? null : next[0],
        };
        if (!isSessionCurrent(viewSession)) {
            setSaveError(SESSION_CHANGED_MESSAGE);
            return;
        }
        const session = viewSession;
        const preferencesPayload = {
            specialties: updatedPreferences.specialties,
            priority_category_id: updatedPreferences.priority_category_id,
        };
        setPreferences(updatedPreferences);
        setSaveError(null);
        setSaving(true);
        try {
            await UserService.updateUser(user.id, { preferences: preferencesPayload });
            if (mountedRef.current && isSessionCurrent(session)) {
                commitPreferences(session, preferencesPayload);
                clearStoredHubSpecialtyIds(session.id);
            }
        } catch (err) {
            console.error('Error saving preferences:', err?.response?.status ?? 'sin estado');
            if (mountedRef.current && isSessionCurrent(session)) {
                setPreferences(previous);
                setSaveError(getErrorMessage(err, 'No se pudieron guardar las preferencias. Intenta de nuevo.'));
            }
        } finally {
            if (mountedRef.current) setSaving(false);
        }
    };

    const priorityCategory = displayedPriorityId != null
        ? categories.find((cat) => String(cat.id) === String(displayedPriorityId))
        : null;
    const displayName = getDisplayName(user);

    return (
        <div className='v2-page-wide'>
            <header className='v2-mb-40'>
                <h1 className='v2-headline-medium'>Perfil del Estudiante</h1>
                <p className='v2-body-large v2-opacity-70'>Gestiona tus datos y preferencias de estudio.</p>
            </header>

            <div className='v2-grid v2-profile-grid'>
                {/* User Info Card */}
                <section className='v2-card v2-card-elevated v2-text-center'>
                   <div className='v2-flex-col v2-flex-align-center v2-gap-20'>
                      <div className='v2-icon-box-4xl v2-icon-box-primary'>
                         <i className='material-icons' style={{ fontSize: '64px' }}>person</i>
                      </div>
                      <div>
                        <h2 className='v2-title-large'>{displayName}</h2>
                        <div className='v2-flex-align-center v2-flex-justify-center v2-gap-8'>
                            <p className='v2-label-large v2-opacity-60'>{user.email || 'Correo no asignado'}</p>
                            {user.email && (
                                <button
                                    className='v2-btn-icon v2-btn-icon-sm'
                                    onClick={handleCopyEmail}
                                    aria-label='Copiar correo'
                                    title='Copiar correo'
                                >
                                    <i className='material-icons' style={{ fontSize: '16px' }}>content_copy</i>
                                </button>
                            )}
                        </div>
                      </div>
                      {priorityCategory && (
                        <div className='v2-card-tonal v2-flex-align-center v2-gap-8' style={{ padding: '12px 24px', borderRadius: '24px' }}>
                           <i className='material-icons v2-text-primary' style={{ fontSize: '20px' }}>workspace_premium</i>
                           <span className='v2-label-large'>Aspirante: {priorityCategory.name}</span>
                        </div>
                      )}
                      {user?.id && (
                        <Link
                          to={`/perfil/publico/${user.id}`}
                          className='v2-btn-tonal v2-text-decoration-none'
                        >
                          <i className='material-icons' style={{ fontSize: '20px' }} aria-hidden='true'>emoji_events</i>
                          Ver perfil público y logros
                        </Link>
                      )}
                   </div>
                </section>

                <div className='v2-flex-col v2-gap-32'>
                    {/* Specialty Preferences */}
                    <section className='v2-card'>
                        <h2 className='v2-title-large v2-mb-16'>Preferencias de Especialidad</h2>
                        <p className='v2-body-large v2-opacity-70 v2-mb-24'>
                            Selecciona las áreas en las que deseas enfocarte. Adaptaremos tus simulacros a estas elecciones.
                        </p>
                        {saveError && (
                            <V2AlertBanner
                                variant='error'
                                message={saveError}
                                onDismiss={() => setSaveError(null)}
                                className='v2-mb-16'
                            />
                        )}
                        {categoriesError ? (
                            <V2AlertBanner
                                variant='error'
                                message={categoriesError}
                                onRetry={() => loadCategories(true)}
                            />
                        ) : categories.length === 0 ? (
                            <p className='v2-body-medium v2-opacity-70'>No hay especialidades disponibles.</p>
                        ) : (
                            <>
                                <div className='v2-form-group v2-mb-16'>
                                    <label htmlFor='profile-specialty-search' className='v2-label-large'>Buscar especialidad</label>
                                    <input
                                        id='profile-specialty-search'
                                        className='v2-input'
                                        type='search'
                                        placeholder='Buscar especialidad...'
                                        value={specialtySearch}
                                        onChange={(event) => setSpecialtySearch(event.target.value)}
                                    />
                                </div>
                                {filteredCategories.length === 0 ? (
                                    <p className='v2-body-medium v2-opacity-70'>No se encontraron especialidades.</p>
                                ) : (
                                    <div className='v2-flex v2-flex-wrap v2-gap-12'>
                                        {filteredCategories.map((cat) => {
                                            const active = selectedSpecialties.some((id) => String(id) === String(cat.id));
                                            return (
                                                <button
                                                    key={cat.id}
                                                    type='button'
                                                    onClick={() => toggleSpecialty(cat.id)}
                                                    className={`v2-btn-selectable ${active ? 'v2-selected' : ''}`}
                                                    aria-pressed={active}
                                                    disabled={saving || !user?.id}
                                                >
                                                    {active && <i className='material-icons' style={{ fontSize: '18px' }}>check</i>}
                                                    {cat.name}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </>
                        )}
                    </section>

                    {/* Personal Data */}
                    <section className='v2-card'>
                        <h2 className='v2-title-large v2-mb-16'>Datos Personales</h2>
                        <form onSubmit={handleNameSubmit}>
                            <div className='v2-form-group'>
                                <label htmlFor='profile-name' className='v2-label-large'>Nombre</label>
                                <input
                                    id='profile-name'
                                    className='v2-input'
                                    type='text'
                                    value={nameValue}
                                    onChange={(event) => setNameValue(event.target.value)}
                                    disabled={savingName || !user?.id}
                                    autoComplete='name'
                                />
                            </div>
                            <p className='v2-body-medium v2-opacity-70 v2-mb-16'>
                                El correo electrónico no se puede cambiar desde este perfil.
                            </p>
                            {nameError && (
                                <V2AlertBanner
                                    variant='error'
                                    message={nameError}
                                    onDismiss={() => setNameError(null)}
                                    className='v2-mb-16'
                                />
                            )}
                            {nameSuccess && (
                                <p className='v2-body-medium v2-text-primary v2-mb-16' role='status'>{nameSuccess}</p>
                            )}
                            <button
                                type='submit'
                                className='v2-btn-filled'
                                disabled={savingName || !user?.id || !nameValue.trim()}
                            >
                                {savingName ? 'Guardando…' : 'Guardar nombre'}
                            </button>
                        </form>
                    </section>

                    {/* Security */}
                    <section className='v2-card'>
                        <h2 className='v2-title-large v2-mb-24'>Seguridad</h2>
                        <form onSubmit={handleUsernameSubmit}>
                            <h3 className='v2-title-medium v2-mb-8'>Cambiar nombre de usuario</h3>
                            <p className='v2-body-medium v2-mb-8'>
                                Usuario actual:{' '}
                                {profileLoading
                                    ? 'Cargando…'
                                    : user.username
                                        ? <strong>{user.username}</strong>
                                        : (profileError ? 'No disponible' : <strong>No asignado</strong>)}
                            </p>
                            {profileError && (
                                <V2AlertBanner
                                    variant='error'
                                    message={profileError}
                                    onRetry={handleRetryProfileLoad}
                                    className='v2-mb-16'
                                />
                            )}
                            {formatDateEsMx(user.username_changed_at, { preset: 'longNumeric', fallback: null }) && (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0 v2-mb-8'>
                                    Último cambio: {formatDateEsMx(user.username_changed_at, { preset: 'longNumeric', fallback: null })}
                                </p>
                            )}
                            {usernameOnCooldown && formatDateEsMx(user.username_changeable_at, { preset: 'longNumeric', fallback: null }) && (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0 v2-mb-8'>
                                    Podrás cambiar tu usuario de nuevo el {formatDateEsMx(user.username_changeable_at, { preset: 'longNumeric', fallback: null })}.
                                </p>
                            )}
                            <div className={`v2-form-group${usernameFieldError ? ' v2-input-error' : ''}`}>
                                <label htmlFor='profile-username' className='v2-label-large'>Nuevo nombre de usuario</label>
                                <input
                                    id='profile-username'
                                    className={`v2-input${usernameFieldError ? ' v2-input-error' : ''}`}
                                    type='text'
                                    value={usernameValue}
                                    onChange={(event) => {
                                        setUsernameValue(event.target.value);
                                        if (usernameFieldError) setUsernameFieldError(null);
                                    }}
                                    placeholder='3 a 30 caracteres: letras, números, _ y .'
                                    disabled={savingUsername || usernameOnCooldown || !user?.id || profileLoading || Boolean(profileError)}
                                    autoComplete='username'
                                    aria-invalid={usernameFieldError ? 'true' : undefined}
                                    aria-describedby={usernameFieldError ? 'profile-username-error' : 'profile-username-hint'}
                                />
                                {usernameFieldError ? (
                                    <p id='profile-username-error' className='v2-input-helper-error'>
                                        {usernameFieldError}
                                    </p>
                                ) : (
                                    <p id='profile-username-hint' className='v2-input-helper'>
                                        3 a 30 caracteres: letras, números, _ y .
                                    </p>
                                )}
                            </div>
                            {usernameError && (
                                <V2AlertBanner
                                    variant='error'
                                    message={usernameError}
                                    onDismiss={() => setUsernameError(null)}
                                    className='v2-mb-16'
                                />
                            )}
                            {usernameSuccess && (
                                <p className='v2-body-medium v2-text-primary v2-mb-16' role='status'>{usernameSuccess}</p>
                            )}
                            <button
                                type='submit'
                                className='v2-btn-tonal'
                                disabled={savingUsername || usernameOnCooldown || !user?.id || profileLoading || Boolean(profileError) || !usernameValue.trim()}
                            >
                                {savingUsername ? 'Cambiando…' : 'Cambiar usuario'}
                            </button>
                        </form>

                        <form
                            onSubmit={handlePasswordSubmit}
                            noValidate
                            style={{ marginTop: '24px', paddingTop: '24px', borderTop: '1px solid var(--md-sys-color-outline-variant)' }}
                        >
                            <h3 className='v2-title-medium v2-mb-16'>Cambiar contraseña</h3>
                            <div className={`v2-form-group${passwordFieldErrors.current_password ? ' v2-input-error' : ''}`}>
                                <label htmlFor='profile-current-password' className='v2-label-large'>Contraseña actual</label>
                                <div className='v2-position-relative'>
                                    <input
                                        id='profile-current-password'
                                        className={`v2-input v2-input-with-suffix${passwordFieldErrors.current_password ? ' v2-input-error' : ''}`}
                                        type={showCurrentPassword ? 'text' : 'password'}
                                        placeholder='Mínimo 6 caracteres'
                                        minLength={6}
                                        value={currentPassword}
                                        onChange={(event) => {
                                            setCurrentPassword(event.target.value);
                                            clearPasswordFieldError('current_password');
                                        }}
                                        disabled={savingPassword || !user?.id}
                                        autoComplete='current-password'
                                        aria-invalid={passwordFieldErrors.current_password ? 'true' : undefined}
                                        aria-describedby={passwordFieldErrors.current_password ? 'profile-current-password-error' : undefined}
                                    />
                                    <button
                                        type='button'
                                        onClick={() => setShowCurrentPassword((prev) => !prev)}
                                        aria-label={showCurrentPassword ? 'Ocultar contraseña actual' : 'Mostrar contraseña actual'}
                                        title={showCurrentPassword ? 'Ocultar contraseña actual' : 'Mostrar contraseña actual'}
                                        className='v2-password-toggle'
                                    >
                                        <i className='material-icons' aria-hidden='true'>{showCurrentPassword ? 'visibility_off' : 'visibility'}</i>
                                    </button>
                                </div>
                                {passwordFieldErrors.current_password && (
                                    <p id='profile-current-password-error' className='v2-input-helper-error'>
                                        {passwordFieldErrors.current_password}
                                    </p>
                                )}
                            </div>
                            <div className={`v2-form-group${passwordFieldErrors.password ? ' v2-input-error' : ''}`}>
                                <label htmlFor='profile-new-password' className='v2-label-large'>Nueva contraseña</label>
                                <div className='v2-position-relative'>
                                    <input
                                        id='profile-new-password'
                                        className={`v2-input v2-input-with-suffix${passwordFieldErrors.password ? ' v2-input-error' : ''}`}
                                        type={showNewPassword ? 'text' : 'password'}
                                        placeholder='Mínimo 6 caracteres'
                                        minLength={6}
                                        value={newPassword}
                                        onChange={(event) => {
                                            setNewPassword(event.target.value);
                                            clearPasswordFieldError('password');
                                        }}
                                        disabled={savingPassword || !user?.id}
                                        autoComplete='new-password'
                                        aria-invalid={passwordFieldErrors.password ? 'true' : undefined}
                                        aria-describedby={passwordFieldErrors.password ? 'profile-new-password-error' : 'profile-new-password-hint'}
                                    />
                                    <button
                                        type='button'
                                        onClick={() => setShowNewPassword((prev) => !prev)}
                                        aria-label={showNewPassword ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'}
                                        title={showNewPassword ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'}
                                        className='v2-password-toggle'
                                    >
                                        <i className='material-icons' aria-hidden='true'>{showNewPassword ? 'visibility_off' : 'visibility'}</i>
                                    </button>
                                </div>
                                {passwordFieldErrors.password ? (
                                    <p id='profile-new-password-error' className='v2-input-helper-error'>
                                        {passwordFieldErrors.password}
                                    </p>
                                ) : (
                                    <p id='profile-new-password-hint' className='v2-input-helper'>
                                        Mínimo 6 caracteres.
                                    </p>
                                )}
                            </div>
                            <div className={`v2-form-group${passwordFieldErrors.password_confirmation ? ' v2-input-error' : ''}`}>
                                <label htmlFor='profile-confirm-password' className='v2-label-large'>Confirmar contraseña</label>
                                <div className='v2-position-relative'>
                                    <input
                                        id='profile-confirm-password'
                                        className={`v2-input v2-input-with-suffix${passwordFieldErrors.password_confirmation ? ' v2-input-error' : ''}`}
                                        type={showConfirmPassword ? 'text' : 'password'}
                                        placeholder='Repite tu nueva contraseña'
                                        minLength={6}
                                        value={confirmPassword}
                                        onChange={(event) => {
                                            setConfirmPassword(event.target.value);
                                            clearPasswordFieldError('password_confirmation');
                                        }}
                                        disabled={savingPassword || !user?.id}
                                        autoComplete='new-password'
                                        aria-invalid={passwordFieldErrors.password_confirmation ? 'true' : undefined}
                                        aria-describedby={passwordFieldErrors.password_confirmation ? 'profile-confirm-password-error' : undefined}
                                    />
                                    <button
                                        type='button'
                                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                                        aria-label={showConfirmPassword ? 'Ocultar confirmación de contraseña' : 'Mostrar confirmación de contraseña'}
                                        title={showConfirmPassword ? 'Ocultar confirmación de contraseña' : 'Mostrar confirmación de contraseña'}
                                        className='v2-password-toggle'
                                    >
                                        <i className='material-icons' aria-hidden='true'>{showConfirmPassword ? 'visibility_off' : 'visibility'}</i>
                                    </button>
                                </div>
                                {passwordFieldErrors.password_confirmation && (
                                    <p id='profile-confirm-password-error' className='v2-input-helper-error'>
                                        {passwordFieldErrors.password_confirmation}
                                    </p>
                                )}
                            </div>
                            {passwordError && (
                                <V2AlertBanner
                                    variant='error'
                                    message={passwordError}
                                    onDismiss={() => setPasswordError(null)}
                                    className='v2-mb-16'
                                />
                            )}
                            {passwordSuccess && (
                                <p className='v2-body-medium v2-text-primary v2-mb-16' role='status'>{passwordSuccess}</p>
                            )}
                            <div className='v2-flex v2-gap-12'>
                                <button
                                    type='button'
                                    className='v2-btn-tonal'
                                    onClick={handlePasswordCancel}
                                    disabled={savingPassword}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type='submit'
                                    className='v2-btn-filled'
                                    disabled={savingPassword || !user?.id}
                                >
                                    {savingPassword ? 'Guardando…' : 'Cambiar contraseña'}
                                </button>
                            </div>
                        </form>
                    </section>

                    {/* Account Settings */}
                    <section className='v2-card'>
                        <h2 className='v2-title-large v2-mb-24'>Ajustes de Cuenta</h2>
                        <div className='v2-flex-col v2-gap-12'>
                            <div className='v2-card-tonal v2-flex-justify-between v2-flex-align-center' style={{ padding: '16px 24px' }}>
                                <div className='v2-flex-align-center v2-gap-12'>
                                    <i className='material-icons v2-opacity-60'>mail</i>
                                    <span>Correo Electrónico</span>
                                </div>
                                {user.email ? (
                                    <div className='v2-flex-align-center v2-gap-8'>
                                        <span className='v2-opacity-60'>{user.email}</span>
                                        <button
                                            className='v2-btn-icon v2-btn-icon-sm'
                                            onClick={handleCopyEmail}
                                            aria-label='Copiar correo'
                                            title='Copiar correo'
                                        >
                                            <i className='material-icons' style={{ fontSize: '16px' }}>content_copy</i>
                                        </button>
                                    </div>
                                ) : (
                                    <span className='v2-opacity-60'>Correo no asignado</span>
                                )}
                            </div>
                            {isAnalyticsConfigured() && (
                                <div className='v2-card-tonal v2-flex-justify-between v2-flex-align-center' style={{ padding: '16px 24px' }}>
                                    <div className='v2-flex-align-center v2-gap-12'>
                                        <i className='material-icons v2-opacity-60' aria-hidden='true'>privacy_tip</i>
                                        <div>
                                            <div>Preferencias de analítica</div>
                                            <div className='v2-body-medium v2-opacity-60'>
                                                {analyticsConsent === 'accepted' ? 'Aceptadas' : analyticsConsent === 'rejected' ? 'Rechazadas' : 'Sin decidir'}
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type='button'
                                        className='v2-btn-tonal'
                                        onClick={(event) => {
                                            requestAnalyticsConsentFocus(event.currentTarget);
                                            clearAnalyticsConsent();
                                        }}
                                    >
                                        Cambiar
                                    </button>
                                </div>
                            )}
                            <div
                                className='v2-card-tonal v2-flex-justify-between v2-flex-align-center v2-cursor-pointer v2-text-error'
                                style={{ padding: '16px 24px' }}
                                role='button'
                                tabIndex={0}
                                aria-label='Cerrar sesión'
                                onClick={handleLogout}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleLogout(); } }}
                            >
                                <div className='v2-flex-align-center v2-gap-12'>
                                    <i className='material-icons'>logout</i>
                                    <span>Cerrar Sesión</span>
                                </div>
                                <i className='material-icons'>chevron_right</i>
                            </div>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
};

export default V2Profile;
