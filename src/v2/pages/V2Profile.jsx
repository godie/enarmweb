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

const V2Profile = () => {
    const history = useHistory();
    const initialUser = useMemo(() => {
        try {
            return Auth.getUserInfo() || { name: 'García', email: '' };
        } catch {
            return { name: 'García', email: '' };
        }
    }, []);
    const [user] = useState(initialUser);
    const [preferences, setPreferences] = useState(() => normalizePreferences(initialUser.preferences));
    const [categories, setCategories] = useState([]);
    const [categoriesError, setCategoriesError] = useState(null);
    const [saveError, setSaveError] = useState(null);
    const [saving, setSaving] = useState(false);
    const [isVerifying, setIsVerifying] = useState(false);
    const [specialtySearch, setSpecialtySearch] = useState('');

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
                                className='v2-card-tonal v2-flex-justify-between v2-flex-align-center v2-cursor-pointer'
                                style={{ padding: '16px 24px' }}
                                role='button'
                                tabIndex={0}
                                aria-label='Seguridad y contraseña — próximamente'
                                onClick={() => alertSuccess('Próximamente', 'La sección de seguridad estará disponible pronto.')}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alertSuccess('Próximamente', 'La sección de seguridad estará disponible pronto.'); } }}
                            >
                                <div className='v2-flex-align-center v2-gap-12'>
                                    <i className='material-icons v2-opacity-60'>lock</i>
                                    <span>Seguridad y Contraseña</span>
                                </div>
                                <i className='material-icons'>chevron_right</i>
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
