import { useState, useMemo, useEffect, useCallback } from 'react';
import { useHistory } from 'react-router-dom';
import Auth from '../../modules/Auth';
import UserService from '../../services/UserService';
import ExamService from '../../services/ExamService';
import { alertSuccess } from '../../services/AlertService';
import Util from '../../commons/Util';
import { normalizePreferences } from '../utils/preferences';
import { filterSpecialtyOptions, getOrderedPreferredIds } from '../hooks/useMySpecialties';
import '../styles/v2-theme.css';

const formatDate = (value) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
};

const extractApiError = (err, fallback) => {
    const data = err?.response?.data;
    if (typeof data?.error === 'string' && data.error.trim()) return data.error;
    if (Array.isArray(data?.errors)) {
        const messages = data.errors.filter(Boolean);
        return messages.length > 0 ? messages.join(' ') : fallback;
    }
    if (data?.errors && typeof data.errors === 'object') {
        const entries = Object.entries(data.errors);
        if (entries.length > 0) {
            const [field, value] = entries[0];
            const messages = (Array.isArray(value) ? value : [value]).filter(Boolean).map(String);
            if (messages.length > 0) {
                if (field === 'username') return `Usuario: ${messages.join(', ')}`;
                if (field === 'password_confirmation') return `La confirmación de contraseña ${messages.join(', ')}.`;
                if (field === 'password') return `Contraseña: ${messages.join(' ')}`;
                return messages.join(' ');
            }
        }
    }
    return fallback;
};

const V2Profile = () => {
    const history = useHistory();
    const initialUser = useMemo(() => {
        try {
            return Auth.getUserInfo() || { name: 'García', email: '' };
        } catch {
            return { name: 'García', email: '' };
        }
    }, []);
    const [user, setUser] = useState(initialUser);
    const [preferences, setPreferences] = useState(() => normalizePreferences(initialUser.preferences));
    const [categories, setCategories] = useState([]);
    const [categoriesError, setCategoriesError] = useState(null);
    const [saveError, setSaveError] = useState(null);
    const [saving, setSaving] = useState(false);
    const [isVerifying, setIsVerifying] = useState(false);
    const [specialtySearch, setSpecialtySearch] = useState('');
    const [nameValue, setNameValue] = useState(initialUser.name || '');
    const [savingName, setSavingName] = useState(false);
    const [nameError, setNameError] = useState(null);
    const [nameSuccess, setNameSuccess] = useState(null);
    const [usernameValue, setUsernameValue] = useState('');
    const [savingUsername, setSavingUsername] = useState(false);
    const [usernameError, setUsernameError] = useState(null);
    const [usernameSuccess, setUsernameSuccess] = useState(null);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [savingPassword, setSavingPassword] = useState(false);
    const [passwordError, setPasswordError] = useState(null);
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

    const loadCategories = useCallback(async () => {
        setCategoriesError(null);
        try {
            const res = await ExamService.loadCategories();
            setCategories(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            console.error('Error loading categories:', err);
            setCategories([]);
            setCategoriesError('No se pudieron cargar las especialidades.');
        }
    }, []);

    useEffect(() => {
        loadCategories();
    }, [loadCategories]);

    useEffect(() => {
        let active = true;
        if (!user?.id || typeof UserService.getUser !== 'function') return undefined;
        UserService.getUser(user.id)
            .then((res) => {
                if (!active) return;
                const profile = res?.data || {};
                setUser((prev) => ({
                    ...prev,
                    ...(profile.username !== undefined ? { username: profile.username } : {}),
                    ...(profile.username_changed_at !== undefined ? { username_changed_at: profile.username_changed_at } : {}),
                    ...(profile.username_changeable_at !== undefined ? { username_changeable_at: profile.username_changeable_at } : {}),
                }));
            })
            .catch(() => {});
        return () => { active = false; };
    }, [user?.id]);

    const handleNameSubmit = async (event) => {
        event.preventDefault();
        const trimmed = nameValue.trim();
        if (!trimmed) {
            setNameError('El nombre es obligatorio.');
            return;
        }
        if (!user?.id || savingName) return;
        setSavingName(true);
        setNameError(null);
        setNameSuccess(null);
        try {
            const res = await UserService.updateUser(user.id, { name: trimmed });
            const data = res?.data || {};
            const stored = Auth.getUserInfo() || {};
            const merged = { ...stored, ...user, ...data, name: trimmed, preferences };
            setUser(merged);
            Auth.saveUserInfo(merged);
            setNameValue(trimmed);
            setNameSuccess('Nombre actualizado.');
        } catch (err) {
            setNameError(extractApiError(err, 'No se pudo actualizar el nombre.'));
        } finally {
            setSavingName(false);
        }
    };

    const handleUsernameSubmit = async (event) => {
        event.preventDefault();
        const trimmed = usernameValue.trim();
        if (!trimmed) {
            setUsernameError('Ingresa un nombre de usuario.');
            return;
        }
        if (!user?.id || savingUsername || usernameOnCooldown) return;
        setSavingUsername(true);
        setUsernameError(null);
        setUsernameSuccess(null);
        try {
            const res = await UserService.changeUsername(trimmed);
            const data = res?.data || {};
            const stored = Auth.getUserInfo() || {};
            const merged = {
                ...stored,
                ...user,
                username: data.username || trimmed,
                username_changed_at: data.username_changed_at ?? user.username_changed_at,
                username_changeable_at: data.username_changeable_at ?? user.username_changeable_at,
            };
            setUser(merged);
            Auth.saveUserInfo(merged);
            setUsernameValue('');
            setUsernameSuccess('Nombre de usuario actualizado.');
        } catch (err) {
            if (err?.response?.status === 404) {
                setUsernameError('El cambio de nombre de usuario todavía no está disponible. Intenta de nuevo más tarde.');
            } else {
                const nextChange = err?.response?.data?.next_change_at;
                if (nextChange) {
                    const stored = Auth.getUserInfo() || {};
                    const merged = { ...stored, ...user, username_changeable_at: nextChange };
                    setUser(merged);
                    Auth.saveUserInfo(merged);
                }
                setUsernameError(extractApiError(err, 'No se pudo cambiar el nombre de usuario.'));
            }
        } finally {
            setSavingUsername(false);
        }
    };

    const handlePasswordSubmit = async (event) => {
        event.preventDefault();
        if (!user?.id || savingPassword) return;
        if (!currentPassword || !newPassword || !confirmPassword) {
            setPasswordError('Completa todos los campos de contraseña.');
            return;
        }
        setSavingPassword(true);
        setPasswordError(null);
        setPasswordSuccess(null);
        try {
            await UserService.changePassword({
                current_password: currentPassword,
                password: newPassword,
                password_confirmation: confirmPassword,
            });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setPasswordSuccess('Contraseña actualizada.');
        } catch (err) {
            if (err?.response?.status === 404) {
                setPasswordError('El cambio de contraseña todavía no está disponible. Intenta de nuevo más tarde.');
            } else {
                setPasswordError(extractApiError(err, 'No se pudo cambiar la contraseña.'));
            }
        } finally {
            setSavingPassword(false);
        }
    };

    const handleCopyEmail = () => {
        if (user.email) {
            navigator.clipboard.writeText(user.email);
            Util.showToast('Correo copiado al portapapeles');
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
        setPreferences(updatedPreferences);
        Auth.saveUserInfo({ ...user, preferences: updatedPreferences });
        setSaveError(null);
        setSaving(true);
        try {
            await UserService.updateUser(user.id, { preferences: updatedPreferences });
        } catch (err) {
            console.error('Error saving preferences:', err);
            setPreferences(previous);
            Auth.saveUserInfo({ ...user, preferences: previous });
            setSaveError('No se pudieron guardar las preferencias. Intenta de nuevo.');
        } finally {
            setSaving(false);
        }
    };

    const handleAssignEmail = () => {
        setIsVerifying(true);
        // Simulate sending verification link
        setTimeout(() => {
            alertSuccess('Link enviado', 'Se ha enviado un enlace de verificación a tu nuevo correo.');
            setIsVerifying(false);
        }, 1500);
    };

    const priorityCategory = displayedPriorityId != null
        ? categories.find((cat) => String(cat.id) === String(displayedPriorityId))
        : null;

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
                        <h2 className='v2-title-large'>Dr. {user.name}</h2>
                        <div className='v2-flex-align-center v2-flex-justify-center v2-gap-8'>
                            <p className='v2-label-large v2-opacity-60'>{user.email || 'Correo no asignado'}</p>
                            {user.email && (
                                <button
                                    className='v2-btn-icon v2-btn-icon-sm'
                                    style={{ width: '28px', height: '28px', minWidth: '28px' }}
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
                            <div className='v2-card-tonal v2-bg-error-container v2-mb-16' role='alert'>
                                <p className='v2-body-medium'>{saveError}</p>
                            </div>
                        )}
                        {categoriesError ? (
                            <div className='v2-card-tonal v2-flex-align-center v2-gap-12' role='alert'>
                                <span className='v2-body-medium v2-flex-1'>{categoriesError}</span>
                                <button className='v2-btn-tonal' onClick={loadCategories}>Reintentar</button>
                            </div>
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
                                <div className='v2-card-tonal v2-bg-error-container v2-mb-16' role='alert'>
                                    <p className='v2-body-medium v2-m-0'>{nameError}</p>
                                </div>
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
                                Usuario actual: <strong>{user.username || 'No asignado'}</strong>
                            </p>
                            {formatDate(user.username_changed_at) && (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0 v2-mb-8'>
                                    Último cambio: {formatDate(user.username_changed_at)}
                                </p>
                            )}
                            {usernameOnCooldown && formatDate(user.username_changeable_at) && (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0 v2-mb-8'>
                                    Podrás cambiar tu usuario de nuevo el {formatDate(user.username_changeable_at)}.
                                </p>
                            )}
                            <div className='v2-form-group'>
                                <label htmlFor='profile-username' className='v2-label-large'>Nuevo nombre de usuario</label>
                                <input
                                    id='profile-username'
                                    className='v2-input'
                                    type='text'
                                    value={usernameValue}
                                    onChange={(event) => setUsernameValue(event.target.value)}
                                    placeholder='3 a 30 caracteres: letras, números, _ y .'
                                    disabled={savingUsername || usernameOnCooldown || !user?.id}
                                    autoComplete='username'
                                />
                            </div>
                            {usernameError && (
                                <div className='v2-card-tonal v2-bg-error-container v2-mb-16' role='alert'>
                                    <p className='v2-body-medium v2-m-0'>{usernameError}</p>
                                </div>
                            )}
                            {usernameSuccess && (
                                <p className='v2-body-medium v2-text-primary v2-mb-16' role='status'>{usernameSuccess}</p>
                            )}
                            <button
                                type='submit'
                                className='v2-btn-tonal'
                                disabled={savingUsername || usernameOnCooldown || !user?.id || !usernameValue.trim()}
                            >
                                {savingUsername ? 'Cambiando…' : 'Cambiar usuario'}
                            </button>
                        </form>

                        <form
                            onSubmit={handlePasswordSubmit}
                            style={{ marginTop: '24px', paddingTop: '24px', borderTop: '1px solid var(--md-sys-color-outline-variant)' }}
                        >
                            <h3 className='v2-title-medium v2-mb-16'>Cambiar contraseña</h3>
                            <div className='v2-form-group'>
                                <label htmlFor='profile-current-password' className='v2-label-large'>Contraseña actual</label>
                                <input
                                    id='profile-current-password'
                                    className='v2-input'
                                    type='password'
                                    value={currentPassword}
                                    onChange={(event) => setCurrentPassword(event.target.value)}
                                    disabled={savingPassword || !user?.id}
                                    autoComplete='current-password'
                                />
                            </div>
                            <div className='v2-form-group'>
                                <label htmlFor='profile-new-password' className='v2-label-large'>Nueva contraseña</label>
                                <input
                                    id='profile-new-password'
                                    className='v2-input'
                                    type='password'
                                    value={newPassword}
                                    onChange={(event) => setNewPassword(event.target.value)}
                                    disabled={savingPassword || !user?.id}
                                    autoComplete='new-password'
                                />
                            </div>
                            <div className='v2-form-group'>
                                <label htmlFor='profile-confirm-password' className='v2-label-large'>Confirmar contraseña</label>
                                <input
                                    id='profile-confirm-password'
                                    className='v2-input'
                                    type='password'
                                    value={confirmPassword}
                                    onChange={(event) => setConfirmPassword(event.target.value)}
                                    disabled={savingPassword || !user?.id}
                                    autoComplete='new-password'
                                />
                            </div>
                            {passwordError && (
                                <div className='v2-card-tonal v2-bg-error-container v2-mb-16' role='alert'>
                                    <p className='v2-body-medium v2-m-0'>{passwordError}</p>
                                </div>
                            )}
                            {passwordSuccess && (
                                <p className='v2-body-medium v2-text-primary v2-mb-16' role='status'>{passwordSuccess}</p>
                            )}
                            <button
                                type='submit'
                                className='v2-btn-filled'
                                disabled={savingPassword || !user?.id}
                            >
                                {savingPassword ? 'Guardando…' : 'Cambiar contraseña'}
                            </button>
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
                                            style={{ width: '28px', height: '28px', minWidth: '28px' }}
                                            onClick={handleCopyEmail}
                                            aria-label='Copiar correo'
                                            title='Copiar correo'
                                        >
                                            <i className='material-icons' style={{ fontSize: '16px' }}>content_copy</i>
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        className='v2-btn-tonal'
                                        style={{ height: '44px', padding: '0 16px', fontSize: '12px' }}
                                        onClick={handleAssignEmail}
                                        disabled={isVerifying}
                                    >
                                        {isVerifying ? 'Enviando...' : 'Asignar Correo'}
                                    </button>
                                )}
                            </div>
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
