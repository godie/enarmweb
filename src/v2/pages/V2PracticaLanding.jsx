import { useState } from 'react';
import { Link, useHistory } from 'react-router-dom';
import useMySpecialties, { SPECIALTIES_FALLBACK_HINT } from '../hooks/useMySpecialties';
import '../styles/v2-theme.css';

const V2PracticaLanding = () => {
    const history = useHistory();
    const [selectedCategoryId, setSelectedCategoryId] = useState(null);
    const {
        visibleSpecialties: categories,
        mySpecialties,
        loading,
        error,
        retry,
        usingFallback,
        showAll,
        showAllToggleVisible,
        toggleShowAll,
    } = useMySpecialties();

    const handleToggleShowAll = () => {
        if (showAll && selectedCategoryId != null
            && !mySpecialties.some((category) => String(category.id) === String(selectedCategoryId))) {
            setSelectedCategoryId(null);
        }
        toggleShowAll();
    };

    const handleStart = () => {
        const visibleSelection = categories.find((category) => String(category.id) === String(selectedCategoryId));
        const query = visibleSelection ? `?category_id=${encodeURIComponent(visibleSelection.id)}` : '';
        history.push(`/caso/random${query}`);
    };

    return (
        <div className='v2-page-wide'>
            <header className='v2-mb-32'>
                <h1 className='v2-headline-medium'>Configura tu Sesión</h1>
                <p className='v2-body-large v2-opacity-70'>Personaliza tu práctica diaria para el ENARM.</p>
            </header>

            <div className='v2-grid-auto-fit v2-gap-24'>
                <section className='v2-card v2-specialties-grid'>
                    <h2 className='v2-title-large v2-mb-24'>Selecciona Especialidad</h2>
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
                    {error && (
                        <div className='v2-card-tonal v2-flex-align-center v2-gap-12 v2-mb-16' role='alert'>
                            <span className='v2-body-medium v2-flex-1'>{error}</span>
                            <button className='v2-btn-tonal' onClick={retry}>Reintentar</button>
                        </div>
                    )}
                    {loading ? (
                        <p className='v2-body-medium v2-opacity-70' role='status'>Cargando especialidades…</p>
                    ) : categories.length === 0 ? (
                        <p className='v2-body-medium v2-opacity-70'>No hay especialidades disponibles.</p>
                    ) : (
                        <div id='practica-specialties-list' className='v2-grid-auto-fit-sm v2-gap-16'>
                            {categories.map((spec) => {
                                const active = selectedCategoryId === spec.id;
                                return (
                                    <button
                                        key={spec.id}
                                        type='button'
                                        className={`v2-card-tonal v2-selectable-card v2-flex-align-center v2-gap-16 ${active ? 'v2-selected' : ''}`}
                                        style={{ padding: '16px', border: 'none', textAlign: 'left' }}
                                        aria-pressed={active}
                                        onClick={() => setSelectedCategoryId(spec.id)}
                                    >
                                        <i className='material-icons v2-text-primary'>medical_services</i>
                                        <span className='v2-body-large'>{spec.name}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </section>

                <section className='v2-card'>
                    <h2 className='v2-title-large v2-mb-24'>Modo de Estudio</h2>
                    <div className='v2-flex-col v2-gap-12'>
                        <div className='v2-card-tonal v2-bg-primary v2-flex-align-center v2-gap-12' style={{ padding: '12px' }}>
                            <i className='material-icons'>timer</i>
                            <span>Simulacro (Con tiempo)</span>
                        </div>
                        <div className='v2-card-tonal v2-flex-align-center v2-gap-12' style={{ padding: '12px' }}>
                            <i className='material-icons'>menu_book</i>
                            <span>Aprendizaje (Con retroalimentación)</span>
                        </div>
                    </div>
                </section>
            </div>

            <div className='v2-mt-32 v2-text-right'>
                <button
                    className='v2-fab v2-bg-primary'
                    style={{ width: 'auto', padding: '0 48px', height: '56px', borderRadius: '16px' }}
                    onClick={handleStart}
                >
                    Comenzar <i className='material-icons' style={{ marginLeft: '8px' }}>play_arrow</i>
                </button>
            </div>
        </div>
    );
};

export default V2PracticaLanding;
