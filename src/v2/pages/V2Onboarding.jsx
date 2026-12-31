import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useHistory, useLocation } from 'react-router-dom';
import Auth from '../../modules/Auth';
import UserService from '../../services/UserService';
import ExamService from '../../services/ExamService';
import { trackOnboardingCompleted } from '../../services/analyticsEvents';
import { normalizePreferences } from '../utils/preferences';
import { sanitizeRedirectTarget } from '../utils/postAuthRedirect';
import { filterSpecialtyOptions, getOrderedPreferredIds } from '../hooks/useMySpecialties';
import V2AlertBanner from '../components/V2AlertBanner';
import '../styles/v2-theme.css';

const V2Onboarding = () => {
    const [step, setStep] = useState(1);
    const history = useHistory();
    const location = useLocation();
    const fallbackDestination = sanitizeRedirectTarget(location?.state?.from, {
        role: Auth.getUserInfo()?.role,
        excludePaths: ['/onboarding'],
    }) || '/dashboard';
    const [categories, setCategories] = useState([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);
    const [categoriesError, setCategoriesError] = useState(null);
    const [selectedSpecs, setSelectedSpecs] = useState(() => {
        const prefs = normalizePreferences(Auth.getUserInfo()?.preferences);
        return getOrderedPreferredIds(prefs)
            .ids
            .map((id) => Number(id))
            .filter(Number.isFinite);
    });
    const [specialtySearch, setSpecialtySearch] = useState('');
    const [selectedYear, setSelectedYear] = useState(null);
    const [saving, setSaving] = useState(false);
    const [submitError, setSubmitError] = useState(null);

    const currentYear = new Date().getFullYear();
    const years = [currentYear, currentYear + 1, currentYear + 2];

    const loadCategories = useCallback(async () => {
        setCategoriesLoading(true);
        setCategoriesError(null);
        try {
            const res = await ExamService.loadCategories();
            const list = Array.isArray(res.data) ? res.data : [];
            setCategories(list);
            setSelectedSpecs((prev) => prev.filter((id) => list.some((cat) => Number(cat.id) === Number(id))));
        } catch (err) {
            console.error('Error loading categories:', err);
            setCategories([]);
            setCategoriesError('No se pudieron cargar las especialidades.');
        } finally {
            setCategoriesLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCategories();
    }, [loadCategories]);

    const filteredCategories = useMemo(
        () => filterSpecialtyOptions(categories, specialtySearch),
        [categories, specialtySearch]
    );

    const handleFinish = async (destination = 'practice') => {
        const user = Auth.getUserInfo();
        if (!user?.id) {
            setSubmitError('No hay una sesión activa para guardar tus preferencias.');
            return;
        }
        setSaving(true);
        setSubmitError(null);
        try {
            const existing = normalizePreferences(user.preferences);
            const priorityCategoryId = selectedSpecs[0] ?? null;
            const updatedPreferences = {
                ...existing,
                priority_category_id: priorityCategoryId,
                exam_year: selectedYear ?? existing.exam_year ?? null,
                specialties: selectedSpecs,
            };
            await UserService.updateUser(user.id, { preferences: updatedPreferences });
            Auth.saveUserInfo({ ...user, preferences: updatedPreferences });
            trackOnboardingCompleted({
                destination,
                hasPrioritySpecialty: priorityCategoryId != null,
                hasExamYear: updatedPreferences.exam_year != null,
            });
            if (destination === 'practice') {
                const query = priorityCategoryId != null
                    ? `?category_id=${encodeURIComponent(priorityCategoryId)}`
                    : '';
                history.push(`/caso/random${query}`);
            } else {
                history.push(fallbackDestination);
            }
        } catch (err) {
            console.error('Error saving onboarding preferences:', err);
            setSubmitError('No se pudieron guardar tus preferencias. Intenta de nuevo.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className='v2-page-narrow v2-text-center' style={{ padding: '0 20px' }}>
            <div className='v2-mb-40'>
                <div className='v2-flex v2-flex-justify-center v2-gap-8 v2-mb-24'>
                    <div style={{ width: '40px', height: '8px', borderRadius: '4px', backgroundColor: 'var(--md-sys-color-primary)' }}></div>
                    <div style={{ width: '40px', height: '8px', borderRadius: '4px', backgroundColor: step === 2 ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-surface-variant)' }}></div>
                </div>
            </div>

            {step === 1 && (
                <section className='v2-card v2-card-elevated v2-p-40'>
                    <h2 className='v2-headline-medium v2-mb-16'>Define tu Meta</h2>
                    <p className='v2-body-large v2-opacity-70 v2-mb-24'>
                        Elige una o varias especialidades para enfocar tu práctica. La primera será tu prioridad.
                    </p>
                    {categoriesError && (
                        <div className='v2-card-tonal v2-flex-align-center v2-gap-12 v2-mb-16' role='alert'>
                            <span className='v2-body-medium v2-flex-1'>{categoriesError}</span>
                            <button className='v2-btn-tonal' onClick={loadCategories}>Reintentar</button>
                        </div>
                    )}
                    {categoriesLoading ? (
                        <p className='v2-body-medium v2-opacity-70' role='status'>Cargando especialidades…</p>
                    ) : categories.length === 0 ? (
                        <p className='v2-body-medium v2-opacity-70'>No hay especialidades disponibles.</p>
                    ) : (
                        <>
                            <div className='v2-form-group v2-text-left v2-mb-16'>
                                <label htmlFor='onboarding-specialty-search' className='v2-label-large'>Buscar especialidad</label>
                                <input
                                    id='onboarding-specialty-search'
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
                                <div className='v2-grid-auto-fit-sm v2-gap-12' style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
                                    {filteredCategories.map((cat) => {
                                        const active = selectedSpecs.includes(cat.id);
                                        return (
                                            <button
                                                key={cat.id}
                                                type='button'
                                                onClick={() => setSelectedSpecs((prev) => (
                                                    prev.includes(cat.id) ? prev.filter((id) => id !== cat.id) : [...prev, cat.id]
                                                ))}
                                                aria-pressed={active}
                                                className={`v2-btn-selectable v2-flex-col v2-flex-align-center v2-gap-12 ${active ? 'v2-selected' : ''}`}
                                                style={{ padding: '20px' }}
                                            >
                                                <i className='material-icons'>medical_services</i>
                                                <span className='v2-label-large'>{cat.name}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}
                    <button
                        type='button'
                        className='v2-btn-filled v2-btn-full v2-btn-h-56 v2-mt-48'
                        disabled={selectedSpecs.length === 0 || categoriesLoading || categories.length === 0}
                        onClick={() => setStep(2)}
                    >
                        Continuar
                        <i className='material-icons' aria-hidden='true'>arrow_forward</i>
                    </button>
                    <div className='v2-mt-16'>
                        <Link to={fallbackDestination} className='v2-btn-ghost v2-label-large v2-text-decoration-none'>
                            Saltar por ahora
                        </Link>
                    </div>
                </section>
            )}

            {step === 2 && (
                <section className='v2-card v2-card-elevated v2-p-40'>
                    <h2 className='v2-headline-medium v2-mb-16'>¿Cuándo es tu examen?</h2>
                    <p className='v2-body-large v2-opacity-70 v2-mb-32'>Opcional: selecciona el año en que presentarás el examen o continúa sin elegirlo.</p>
                    <div className='v2-flex v2-gap-20 v2-flex-justify-center'>
                        {years.map((y) => (
                            <button
                                key={y}
                                type='button'
                                onClick={() => setSelectedYear(y)}
                                aria-pressed={selectedYear === y}
                                className={`v2-btn-selectable v2-flex-center v2-text-bold v2-onboarding-year-btn ${selectedYear === y ? 'v2-selected' : ''}`}
                            >
                                {y}
                            </button>
                        ))}
                    </div>
                    {submitError && (
                        <V2AlertBanner
                            variant='error'
                            message={submitError}
                            onDismiss={() => setSubmitError(null)}
                            className='v2-mt-24'
                        />
                    )}
                    <button
                        type='button'
                        className='v2-btn-filled v2-btn-full v2-btn-h-56 v2-mt-48'
                        disabled={saving}
                        onClick={() => handleFinish('practice')}
                    >
                        {saving ? 'Guardando...' : 'Practicar primer caso'}
                        <i className='material-icons' aria-hidden='true'>play_arrow</i>
                    </button>
                    <button
                        type='button'
                        className='v2-btn-tonal v2-btn-full v2-btn-h-56 v2-mt-16'
                        disabled={saving}
                        onClick={() => handleFinish('dashboard')}
                    >
                        Ir al inicio
                        <i className='material-icons' aria-hidden='true'>home</i>
                    </button>
                    <div className='v2-flex v2-flex-justify-between v2-flex-align-center v2-mt-16'>
                        <button
                            type='button'
                            className='v2-btn-ghost v2-label-large'
                            disabled={saving}
                            onClick={() => setStep(1)}
                        >
                            <i className='material-icons' aria-hidden='true'>arrow_back</i>
                            Atrás
                        </button>
                        <button
                            type='button'
                            className='v2-btn-ghost v2-label-large'
                            disabled={saving}
                            onClick={() => handleFinish('dashboard')}
                        >
                            Saltar por ahora
                        </button>
                    </div>
                </section>
            )}
        </div>
    );
};

export default V2Onboarding;
