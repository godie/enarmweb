import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useHistory, useLocation } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import V2Spinner from '../components/V2Spinner';
import useMySpecialties, { SPECIALTIES_FALLBACK_HINT } from '../hooks/useMySpecialties';
import '../styles/v2-theme.css';

const STUDY_MODES = [
    {
        id: 'aprendizaje',
        icon: 'menu_book',
        title: 'Aprendizaje (Con retroalimentación)',
        description: 'Explicaciones inmediatas y perla médica al responder',
    },
    {
        id: 'simulacro',
        icon: 'timer',
        title: 'Simulacro (Con tiempo)',
        description: 'Cronómetro activo y retroalimentación al finalizar',
    },
];

const parseSpecialtyParam = (search) => {
    const raw = new URLSearchParams(search).get('especialidad');
    if (!raw) return null;
    const trimmed = raw.trim();
    return /^\d+$/.test(trimmed) ? trimmed : null;
};

const parseStudyModeParam = (search) => {
    const raw = new URLSearchParams(search).get('modo');
    if (!raw) return null;
    const normalized = raw.trim().toLowerCase();
    return normalized === 'aprendizaje' || normalized === 'simulacro' ? normalized : null;
};

const PRACTICE_ALTERNATIVES = [
    {
        to: '/flashcards/repaso',
        icon: 'style',
        title: 'Repasar flashcards',
        description: 'Refuerza conceptos clave con repetición espaciada',
    },
    {
        to: '/biblioteca',
        icon: 'menu_book',
        title: 'Revisar la biblioteca',
        description: 'Consulta guías de práctica clínica y resúmenes',
    },
    {
        to: '/perfil',
        icon: 'tune',
        title: 'Completar tu perfil de estudio',
        description: 'Ajusta tu meta y especialidades de interés',
    },
];

const PracticeEmptyState = () => (
    <>
        <div className='v2-practica-empty-grid'>
            <section className='v2-card v2-practica-empty-main'>
                <div className='v2-icon-box-3xl v2-icon-box-primary'>
                    <i className='material-icons' style={{ fontSize: '48px' }} aria-hidden='true'>assignment_ind</i>
                </div>
                <h2 className='v2-headline-medium v2-m-0'>Todavía no hay casos clínicos publicados</h2>
                <p className='v2-body-large v2-opacity-80 v2-line-height-relaxed v2-m-0' style={{ maxWidth: '520px' }}>
                    El equipo académico está revisando los casos antes de publicarlos. Mientras tanto puedes avanzar con estas alternativas:
                </p>
                <div className='v2-practica-empty-actions'>
                    <Link to='/flashcards/repaso' className='v2-btn-filled v2-text-decoration-none'>
                        <i className='material-icons' aria-hidden='true'>style</i>
                        Repasar flashcards
                    </Link>
                    <Link to='/biblioteca' className='v2-btn-tonal v2-text-decoration-none'>
                        <i className='material-icons' aria-hidden='true'>menu_book</i>
                        Explorar la biblioteca
                    </Link>
                </div>
            </section>

            <aside className='v2-card v2-practica-alternatives'>
                <h2 className='v2-title-large v2-mb-16'>Mientras publicamos casos</h2>
                <div className='v2-flex-col v2-gap-12'>
                    {PRACTICE_ALTERNATIVES.map((item) => (
                        <Link key={item.to} to={item.to} className='v2-practica-alternative'>
                            <span className='v2-icon-box-md v2-icon-box-primary'>
                                <i className='material-icons' style={{ fontSize: '22px' }} aria-hidden='true'>{item.icon}</i>
                            </span>
                            <span className='v2-flex-col'>
                                <span className='v2-title-small v2-text-bold v2-practica-alternative-title'>{item.title}</span>
                                <span className='v2-body-small v2-practica-alternative-desc'>{item.description}</span>
                            </span>
                        </Link>
                    ))}
                </div>
            </aside>
        </div>

        <section className='v2-card v2-bg-surface-variant v2-mt-24 v2-flex v2-flex-wrap v2-flex-justify-between v2-flex-align-center v2-gap-16'>
            <div>
                <h2 className='v2-title-large v2-mb-4'>Especialidades</h2>
                <p className='v2-body-medium v2-m-0'>Podrás elegir especialidades cuando haya casos disponibles</p>
            </div>
            <Link to='/perfil' className='v2-btn-ghost v2-label-large v2-text-primary v2-text-decoration-none'>
                Editar mis especialidades
                <i className='material-icons' aria-hidden='true'>arrow_forward</i>
            </Link>
        </section>
    </>
);

const CasesErrorState = ({ onRetry }) => (
    <section className='v2-card v2-practica-empty-main' role='alert'>
        <div className='v2-icon-box-xl v2-icon-box-error'>
            <i className='material-icons' style={{ fontSize: '32px' }} aria-hidden='true'>error_outline</i>
        </div>
        <h2 className='v2-title-large v2-m-0'>No pudimos verificar los casos clínicos</h2>
        <p className='v2-body-large v2-opacity-80 v2-m-0' style={{ maxWidth: '520px' }}>
            No pudimos confirmar si hay casos publicados. Reintenta o continúa con otra actividad mientras tanto.
        </p>
        <div className='v2-practica-empty-actions'>
            <button type='button' className='v2-btn-filled' onClick={onRetry}>
                <i className='material-icons' aria-hidden='true'>refresh</i>
                Reintentar
            </button>
            <Link to='/flashcards/repaso' className='v2-btn-tonal v2-text-decoration-none'>
                <i className='material-icons' aria-hidden='true'>style</i>
                Repasar flashcards
            </Link>
        </div>
    </section>
);

const V2PracticaLanding = () => {
    const history = useHistory();
    const location = useLocation();
    const requestedSpecialtyId = useMemo(() => parseSpecialtyParam(location.search), [location.search]);
    const requestedMode = useMemo(() => parseStudyModeParam(location.search), [location.search]);
    const [selectedCategoryId, setSelectedCategoryId] = useState(null);
    const [studyMode, setStudyMode] = useState(() => requestedMode || 'aprendizaje');
    const [handoffSpecialtyName, setHandoffSpecialtyName] = useState(null);
    const [casesState, setCasesState] = useState({ loading: true, error: false, hasPublishedCases: false });
    const appliedSearchRef = useRef(null);
    const {
        allSpecialties,
        visibleSpecialties: categories,
        mySpecialties,
        loading: categoriesLoading,
        error: categoriesError,
        retry: retryCategories,
        usingFallback,
        showAll,
        setShowAll,
        showAllToggleVisible,
        toggleShowAll,
    } = useMySpecialties();

    useEffect(() => {
        if (requestedMode) {
            setStudyMode(requestedMode);
        }
    }, [requestedMode]);

    useEffect(() => {
        if (!requestedSpecialtyId) {
            setHandoffSpecialtyName(null);
            appliedSearchRef.current = location.search;
            return;
        }
        if (allSpecialties.length === 0) return;
        if (appliedSearchRef.current === location.search) return;

        appliedSearchRef.current = location.search;
        const matched = allSpecialties.find((cat) => String(cat.id) === requestedSpecialtyId);
        if (!matched) {
            setHandoffSpecialtyName(null);
            return;
        }

        setSelectedCategoryId(matched.id);
        setHandoffSpecialtyName(matched.name);

        if (!usingFallback && !mySpecialties.some((cat) => String(cat.id) === String(matched.id))) {
            setShowAll(true);
        }
    }, [location.search, requestedSpecialtyId, allSpecialties, mySpecialties, usingFallback, setShowAll]);

    const loadClinicalCases = useCallback(async () => {
        setCasesState({ loading: true, error: false, hasPublishedCases: false });
        try {
            const response = await ExamService.getClinicalCases(1);
            const clinicalCases = response?.data?.clinical_cases;
            if (!Array.isArray(clinicalCases)) {
                throw new Error('Respuesta inválida al cargar casos clínicos');
            }
            setCasesState({ loading: false, error: false, hasPublishedCases: clinicalCases.length > 0 });
        } catch (err) {
            console.error('Error loading clinical cases:', err?.response?.status ?? err?.message ?? 'sin estado');
            setCasesState({ loading: false, error: true, hasPublishedCases: false });
        }
    }, []);

    useEffect(() => {
        loadClinicalCases();
    }, [loadClinicalCases]);

    const handleToggleShowAll = () => {
        if (showAll && selectedCategoryId != null
            && !mySpecialties.some((category) => String(category.id) === String(selectedCategoryId))) {
            setSelectedCategoryId(null);
        }
        toggleShowAll();
    };

    const handleStart = () => {
        const visibleSelection = categories.find((category) => String(category.id) === String(selectedCategoryId));
        const params = new URLSearchParams();
        if (visibleSelection) {
            params.set('category_id', String(visibleSelection.id));
        }
        params.set('modo', studyMode);
        history.push(`/caso/random?${params.toString()}`);
    };

    const handleChangeSpecialty = () => {
        const listEl = document.getElementById('practica-specialties-list');
        if (listEl && typeof listEl.scrollIntoView === 'function') {
            listEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    };

    const renderContent = () => {
        if (casesState.loading) {
            return (
                <div className='v2-center-state v2-p-40' role='status'>
                    <V2Spinner label='Cargando casos clínicos' />
                    <p className='v2-body-medium v2-opacity-70 v2-m-0'>Cargando casos clínicos…</p>
                </div>
            );
        }
        if (casesState.error) {
            return <CasesErrorState onRetry={loadClinicalCases} />;
        }
        if (!casesState.hasPublishedCases) {
            return <PracticeEmptyState />;
        }
        return (
            <>
                {handoffSpecialtyName && (
                    <div
                        className='v2-card-tonal v2-flex v2-flex-wrap v2-flex-justify-between v2-flex-align-center v2-gap-12 v2-mb-24'
                        role='status'
                        style={{ padding: '12px 20px', borderRadius: '999px' }}
                    >
                        <div className='v2-flex-align-center v2-gap-8'>
                            <i className='material-icons v2-text-primary' style={{ fontSize: '20px' }} aria-hidden='true'>auto_awesome</i>
                            <span className='v2-label-large'>
                                {location.state?.from === 'errores'
                                    ? 'Especialidad preseleccionada desde Revisión de Errores: '
                                    : 'Especialidad preseleccionada: '}
                                <strong>{handoffSpecialtyName}</strong>
                            </span>
                        </div>
                        <button
                            type='button'
                            className='v2-btn-ghost v2-label-large v2-text-primary'
                            onClick={handleChangeSpecialty}
                        >
                            Cambiar
                        </button>
                    </div>
                )}

                <div className='v2-grid-auto-fit v2-gap-24'>
                    <section className='v2-card'>
                        <h2 className='v2-title-large v2-mb-16'>Selecciona Especialidad</h2>
                        <div className='v2-flex v2-flex-wrap v2-flex-align-center v2-gap-12 v2-mb-16'>
                            {usingFallback && (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0'>{SPECIALTIES_FALLBACK_HINT}</p>
                            )}
                            {showAllToggleVisible && (
                                <button
                                    type='button'
                                    className='v2-btn-ghost v2-label-medium'
                                    onClick={handleToggleShowAll}
                                    aria-expanded={showAll}
                                    aria-controls='practica-specialties-list'
                                >
                                    {showAll ? 'Ver solo mis especialidades' : 'Ver todas las especialidades'}
                                </button>
                            )}
                            <Link to='/perfil' className='v2-btn-ghost v2-label-medium v2-text-primary v2-text-decoration-none'>
                                Editar mis especialidades
                            </Link>
                        </div>
                        {categoriesError && (
                            <div className='v2-card-tonal v2-flex-align-center v2-gap-12 v2-mb-16' role='alert'>
                                <span className='v2-body-medium v2-flex-1'>{categoriesError}</span>
                                <button className='v2-btn-tonal' onClick={retryCategories}>Reintentar</button>
                            </div>
                        )}
                        {categoriesLoading ? (
                            <p className='v2-body-medium v2-opacity-70' role='status'>Cargando especialidades…</p>
                        ) : categories.length === 0 ? (
                            <p className='v2-body-medium v2-opacity-70'>No hay especialidades disponibles.</p>
                        ) : (
                            <div id='practica-specialties-list' className='v2-grid-auto-fit-sm v2-gap-16'>
                                {categories.map((spec) => {
                                    const active = String(selectedCategoryId) === String(spec.id);
                                    return (
                                        <button
                                            key={spec.id}
                                            type='button'
                                            className={`v2-card-tonal v2-selectable-card v2-flex-align-center v2-gap-16 ${active ? 'v2-selected' : ''}`}
                                            style={{ padding: '16px', border: 'none', textAlign: 'left' }}
                                            aria-pressed={active}
                                            onClick={() => setSelectedCategoryId(spec.id)}
                                        >
                                            <i className='material-icons v2-text-primary' aria-hidden='true'>medical_services</i>
                                            <span className='v2-body-large v2-flex-1'>{spec.name}</span>
                                            {active && (
                                                <i className='material-icons v2-text-primary' style={{ fontSize: '20px' }} aria-hidden='true'>check_circle</i>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </section>

                    <section className='v2-card'>
                        <h2 className='v2-title-large v2-mb-24'>Modo de Estudio</h2>
                        <div className='v2-flex-col v2-gap-12' role='group' aria-label='Modo de Estudio'>
                            {STUDY_MODES.map((mode) => {
                                const active = studyMode === mode.id;
                                return (
                                    <button
                                        key={mode.id}
                                        type='button'
                                        className={`v2-btn-selectable v2-flex-align-center v2-gap-12 ${active ? 'v2-selected' : ''}`}
                                        style={{ width: '100%', padding: '16px', textAlign: 'left', justifyContent: 'flex-start' }}
                                        aria-pressed={active}
                                        onClick={() => setStudyMode(mode.id)}
                                    >
                                        <i className='material-icons' aria-hidden='true'>{mode.icon}</i>
                                        <div className='v2-flex-col v2-flex-1' style={{ gap: '2px' }}>
                                            <span className='v2-title-small v2-text-semibold'>{mode.title}</span>
                                            <span className='v2-body-small v2-opacity-80'>{mode.description}</span>
                                        </div>
                                        {active && (
                                            <i className='material-icons' style={{ fontSize: '20px' }} aria-hidden='true'>check_circle</i>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </section>
                </div>

                <div className='v2-mt-32 v2-flex' style={{ justifyContent: 'flex-end' }}>
                    <button
                        type='button'
                        className='v2-btn-filled v2-btn-h-56'
                        style={{ padding: '0 40px' }}
                        onClick={handleStart}
                    >
                        Comenzar <i className='material-icons' style={{ marginLeft: '8px' }} aria-hidden='true'>play_arrow</i>
                    </button>
                </div>
            </>
        );
    };

    return (
        <div className='v2-page-wide'>
            <header className='v2-mb-32'>
                <h1 className='v2-headline-large'>Práctica</h1>
                <p className='v2-body-large v2-opacity-80'>Personaliza tu práctica diaria para el ENARM.</p>
            </header>
            {renderContent()}
        </div>
    );
};

export default V2PracticaLanding;
