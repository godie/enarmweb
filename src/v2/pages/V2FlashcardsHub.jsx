import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import useMySpecialties from '../hooks/useMySpecialties';
import { getErrorStatus, loadPendingReviews } from '../utils/flashcardReviewQueue';
import '../styles/v2-theme.css';

const HubLoadingSkeleton = () => (
  <div className='v2-flashcards-hub-grid' aria-busy='true' aria-label='Cargando flashcards'>
    {[1, 2, 3, 4].map((item) => (
      <div key={item} className='v2-card v2-flashcards-hub-card'>
        <div className='skeleton-bar v2-mb-12' style={{ width: '96px', height: '20px' }} />
        <div className='skeleton-text v2-mb-8' style={{ width: '90%' }} />
        <div className='skeleton-text' style={{ width: '65%' }} />
      </div>
    ))}
  </div>
);

const V2FlashcardsHub = () => {
  const { allSpecialties } = useMySpecialties();

  const [flashcards, setFlashcards] = useState([]);
  const [dueCount, setDueCount] = useState(0);
  const [dueLoaded, setDueLoaded] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [expandedCards, setExpandedCards] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pendingSyncCount] = useState(() => loadPendingReviews().length);

  const requestIdRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const categoryNameById = useMemo(() => {
    const map = new Map();
    for (const spec of allSpecialties) {
      if (spec && spec.id !== undefined && spec.id !== null) {
        map.set(String(spec.id), spec.name);
      }
    }
    return map;
  }, [allSpecialties]);

  const fetchFlashcards = useCallback(async (categoryId) => {
    const currentRequestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const res = await FlashcardService.getFlashcards(categoryId || undefined);
      if (!isMountedRef.current || currentRequestId !== requestIdRef.current) return;
      setFlashcards(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      if (!isMountedRef.current || currentRequestId !== requestIdRef.current) return;
      console.error('Error loading flashcards hub:', { status: getErrorStatus(err) });
      setFlashcards([]);
      setError('No se pudieron cargar las flashcards. Inténtalo de nuevo.');
    } finally {
      if (isMountedRef.current && currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const fetchDueCount = useCallback(async () => {
    try {
      const res = await FlashcardService.getDueFlashcards();
      if (!isMountedRef.current) return;
      const list = Array.isArray(res?.data) ? res.data : [];
      setDueCount(list.length);
      setDueLoaded(true);
    } catch (err) {
      if (!isMountedRef.current) return;
      console.error('Error loading due flashcards summary:', { status: getErrorStatus(err) });
      setDueCount(0);
      setDueLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchDueCount();
  }, [fetchDueCount]);

  useEffect(() => {
    fetchFlashcards(selectedCategoryId);
  }, [fetchFlashcards, selectedCategoryId]);

  const handleSelectCategory = (categoryId) => {
    setSelectedCategoryId(categoryId);
    setExpandedCards({});
  };

  const toggleCardAnswer = (cardId) => {
    setExpandedCards((prev) => ({
      ...prev,
      [cardId]: !prev[cardId],
    }));
  };

  const getCategoryLabel = (card) => {
    if (card?.category && typeof card.category === 'string') {
      return card.category;
    }
    if (card?.category?.name) {
      return card.category.name;
    }
    if (card?.category_id !== undefined && card?.category_id !== null) {
      return categoryNameById.get(String(card.category_id)) || 'General';
    }
    return 'General';
  };

  return (
    <div className='v2-page-container v2-flashcards-hub-container'>
      {/* Header */}
      <header className='v2-flashcards-hub-header'>
        <div>
          <h1 className='v2-headline-medium v2-m-0'>Flashcards</h1>
          <p className='v2-body-medium v2-opacity-70 v2-mt-4 v2-mb-0'>
            Explora tus tarjetas por especialidad o inicia tu repaso espaciado
          </p>
        </div>
        <div className='v2-flashcard-header-actions'>
          <Link to='/flashcards/crear' className='v2-btn-tonal v2-text-decoration-none'>
            <i className='material-icons' aria-hidden='true'>add</i>
            Crear flashcard
          </Link>
          <Link to='/flashcards/generar' className='v2-btn-tonal v2-text-decoration-none'>
            <i className='material-icons' aria-hidden='true'>auto_awesome</i>
            Generar con IA
          </Link>
        </div>
      </header>

      {/* Due Summary Banner */}
      <section className='v2-card v2-flashcards-hub-summary' aria-label='Resumen de repasos pendientes'>
        <div className='v2-flashcards-hub-summary-info'>
          <div className='v2-flashcards-hub-summary-icon'>
            <i className='material-icons' aria-hidden='true'>style</i>
          </div>
          <div>
            <h2 className='v2-title-large v2-m-0'>
              {dueLoaded
                ? dueCount > 0
                  ? `${dueCount} ${dueCount === 1 ? 'flashcard pendiente' : 'flashcards pendientes'} para hoy`
                  : '¡Todo al día con tus repasos!'
                : 'Consultando repasos pendientes...'}
            </h2>
            <p className='v2-body-medium v2-opacity-70 v2-mt-4 v2-mb-0'>
              {dueCount > 0
                ? 'Continúa tu sesión de repetición espaciada para consolidar lo aprendido.'
                : 'No tienes tarjetas vencidas hoy. Explora el mazo o crea nuevas tarjetas.'}
            </p>
            {pendingSyncCount > 0 && (
              <p className='v2-label-medium v2-text-error v2-mt-8 v2-mb-0'>
                Tienes {pendingSyncCount} {pendingSyncCount === 1 ? 'repaso pendiente' : 'repasos pendientes'} por sincronizar en la sesión de repaso.
              </p>
            )}
          </div>
        </div>
        <Link to='/flashcards/repaso' className='v2-btn-filled v2-text-decoration-none'>
          <i className='material-icons' aria-hidden='true'>play_arrow</i>
          Repasar pendientes
        </Link>
      </section>

      {/* Specialty Filter Chips */}
      {allSpecialties.length > 0 && (
        <section className='v2-flashcards-hub-filters' aria-label='Filtrar por especialidad'>
          <button
            type='button'
            className={`v2-flashcards-filter-chip ${selectedCategoryId === '' ? 'is-selected' : ''}`}
            onClick={() => handleSelectCategory('')}
            aria-pressed={selectedCategoryId === ''}
          >
            Todas
          </button>
          {allSpecialties.map((spec) => {
            const specId = String(spec.id);
            const isSelected = selectedCategoryId === specId;
            return (
              <button
                key={spec.id}
                type='button'
                className={`v2-flashcards-filter-chip ${isSelected ? 'is-selected' : ''}`}
                onClick={() => handleSelectCategory(specId)}
                aria-pressed={isSelected}
              >
                {spec.name}
              </button>
            );
          })}
        </section>
      )}

      {/* Deck List */}
      <section aria-label='Mazo de flashcards'>
        {loading ? (
          <HubLoadingSkeleton />
        ) : error ? (
          <div className='v2-error-state'>
            <div className='v2-icon-box-md v2-icon-box-error'>
              <i className='material-icons' style={{ fontSize: '40px' }} aria-hidden='true'>
                error_outline
              </i>
            </div>
            <h2 className='v2-title-large'>No se pudieron cargar las flashcards</h2>
            <p className='v2-body-large v2-opacity-70'>{error}</p>
            <button
              type='button'
              className='v2-btn-filled'
              onClick={() => fetchFlashcards(selectedCategoryId)}
            >
              <i className='material-icons' aria-hidden='true'>refresh</i>
              Reintentar
            </button>
          </div>
        ) : flashcards.length === 0 ? (
          <div className='v2-card v2-center-state v2-p-32'>
            <div className='v2-icon-box-md v2-icon-box-primary'>
              <i className='material-icons' aria-hidden='true'>style</i>
            </div>
            <h2 className='v2-title-large v2-mt-12'>
              {selectedCategoryId
                ? 'No hay flashcards en esta especialidad'
                : 'Aún no tienes flashcards visibles'}
            </h2>
            <p className='v2-body-medium v2-opacity-70' style={{ maxWidth: '420px' }}>
              {selectedCategoryId
                ? 'Prueba seleccionando otra especialidad o crea una nueva flashcard para este tema.'
                : 'Crea tu primera flashcard manualmente o genera sugerencias con inteligencia artificial.'}
            </p>
            <div className='v2-flex v2-flex-wrap v2-flex-justify-center v2-gap-12 v2-mt-16'>
              {selectedCategoryId && (
                <button
                  type='button'
                  className='v2-btn-tonal'
                  onClick={() => handleSelectCategory('')}
                >
                  Ver todas las especialidades
                </button>
              )}
              <Link to='/flashcards/crear' className='v2-btn-filled v2-text-decoration-none'>
                <i className='material-icons' aria-hidden='true'>add</i>
                Crear flashcard
              </Link>
              <Link to='/flashcards/generar' className='v2-btn-tonal v2-text-decoration-none'>
                <i className='material-icons' aria-hidden='true'>auto_awesome</i>
                Generar con IA
              </Link>
            </div>
          </div>
        ) : (
          <div className='v2-flashcards-hub-grid'>
            {flashcards.map((card, index) => {
              const cardKey = card.id ?? `card-${index}`;
              const isExpanded = Boolean(expandedCards[cardKey]);
              return (
                <article key={cardKey} className='v2-card v2-flashcards-hub-card'>
                  <div className='v2-flex-justify-between v2-flex-align-center v2-gap-8 v2-mb-12'>
                    <span className='v2-badge v2-badge-primary'>
                      {getCategoryLabel(card)}
                    </span>
                    {card.status === 'waiting_approval' && (
                      <span className='v2-badge v2-badge-secondary'>En revisión</span>
                    )}
                  </div>
                  <h3 className='v2-title-medium v2-flashcards-hub-question'>
                    {card.front}
                  </h3>
                  {isExpanded && (
                    <div className='v2-flashcard-answer-panel v2-mt-12'>
                      <span className='v2-label-small v2-text-primary v2-text-uppercase'>
                        Respuesta clínica
                      </span>
                      <p className='v2-body-medium v2-whitespace-preline v2-line-height-relaxed v2-mt-8 v2-mb-0'>
                        {card.back}
                      </p>
                    </div>
                  )}
                  <div className='v2-flashcards-hub-card-footer'>
                    <button
                      type='button'
                      className='v2-btn-tonal v2-flashcards-hub-toggle-btn'
                      onClick={() => toggleCardAnswer(cardKey)}
                      aria-expanded={isExpanded}
                    >
                      <i className='material-icons' aria-hidden='true'>
                        {isExpanded ? 'visibility_off' : 'visibility'}
                      </i>
                      {isExpanded ? 'Ocultar respuesta' : 'Ver respuesta'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default V2FlashcardsHub;
