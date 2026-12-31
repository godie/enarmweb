import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useHistory, useLocation } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import AIService from '../../services/AIService';
import {
  trackFlashcardCreated,
  trackFlashcardsAiGenerated,
} from '../../services/analyticsEvents';
import useMySpecialties, { SPECIALTIES_FALLBACK_HINT } from '../hooks/useMySpecialties';
import { goBackOrFallback } from '../utils/navigation';
import { getErrorMessage } from '../utils/errorMessages';
import V2AlertBanner from '../components/V2AlertBanner';
import V2UnderConstruction from '../components/V2UnderConstruction';
import '../styles/v2-theme.css';

const getModeFromSearch = (search) => (
  new URLSearchParams(search).get('mode') === 'ai' ? 'ai' : 'manual'
);

// Loading skeleton for specialties
const SpecialtiesSkeleton = () => (
  <div className='v2-flashcard-creator-skeleton'>
    <div className='skeleton-bar' style={{ width: '120px', height: '20px', marginBottom: '8px' }}></div>
    <div className='skeleton-bar' style={{ width: '100%', height: '48px', borderRadius: '8px' }}></div>
  </div>
);

// Mini flashcard preview component
const FlashcardPreview = ({ front, back }) => (
  <div className='v2-flashcard-preview'>
    <div className='v2-flashcard-preview-inner'>
      <div className='v2-flashcard-preview-front'>
        <span className='v2-flashcard-preview-label'>Anverso</span>
        <p>{front || '...'}</p>
      </div>
      <div className='v2-flashcard-preview-divider'></div>
      <div className='v2-flashcard-preview-back'>
        <span className='v2-flashcard-preview-label'>Reverso</span>
        <p>{back || '...'}</p>
      </div>
    </div>
  </div>
);

// Success state component for manual creation
const SuccessState = ({ specialtyName, onCreateAnother, onGoToHub, onGoToStudy }) => (
  <div className='v2-success-state'>
    <div className='v2-success-icon-wrapper'>
      <i className='material-icons v2-success-icon'>check_circle</i>
    </div>
    <h2 className='v2-title-large'>¡Flashcard creada!</h2>
    <p className='v2-body-large'>Tu flashcard ha sido guardada exitosamente.</p>
    <div className='v2-success-actions'>
      <button type='button' className='v2-btn-tonal' onClick={onCreateAnother}>
        <i className='material-icons' aria-hidden='true'>add</i>
        Crear otra
      </button>
      {specialtyName && (
        <button type='button' className='v2-btn-tonal' onClick={onGoToHub}>
          <i className='material-icons' aria-hidden='true'>style</i>
          Ver en {specialtyName}
        </button>
      )}
      <button type='button' className='v2-btn-filled' onClick={onGoToStudy}>
        <i className='material-icons' aria-hidden='true'>school</i>
        Estudiar ahora
      </button>
    </div>
  </div>
);

const V2FlashcardCreator = () => {
  const history = useHistory();
  const location = useLocation();

  // Mode state synced with ?mode=ai
  const [mode, setMode] = useState(() => getModeFromSearch(location.search));

  useEffect(() => {
    setMode(getModeFromSearch(location.search));
  }, [location.search]);

  // Shared specialty state
  const [specialtyId, setSpecialtyId] = useState('');

  // Manual form state
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  // Manual inline single-card AI draft state (save: false)
  const [showAIGenerator, setShowAIGenerator] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [aiError, setAiError] = useState(null);

  // Batch AI generation mode state (save: false -> preview -> POST /v2/flashcards/batch)
  const [batchTopic, setBatchTopic] = useState('');
  const [batchCount, setBatchCount] = useState('5');
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [batchResults, setBatchResults] = useState([]);
  const [batchSaving, setBatchSaving] = useState(false);
  const [batchSaveError, setBatchSaveError] = useState(null);
  const [batchSavedCards, setBatchSavedCards] = useState([]);
  const [batchError, setBatchError] = useState(null);
  const [aiNotAvailable, setAiNotAvailable] = useState(false);

  const draftAbortRef = useRef(null);
  const batchAbortRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      draftAbortRef.current?.abort();
      batchAbortRef.current?.abort();
    };
  }, []);

  const {
    allSpecialties,
    visibleSpecialties,
    loading,
    error: categoriesError,
    retry: retryCategories,
    usingFallback,
    showAll,
    showAllToggleVisible,
    toggleShowAll,
  } = useMySpecialties();
  const catalogReady = !loading && !categoriesError && allSpecialties.length > 0;
  const specialties = useMemo(
    () => (catalogReady ? visibleSpecialties : []),
    [catalogReady, visibleSpecialties]
  );
  const catalogMessage = categoriesError || (!loading && allSpecialties.length === 0 ? 'No hay especialidades disponibles.' : null);

  useEffect(() => {
    if (specialtyId && !specialties.some((spec) => String(spec.id) === String(specialtyId))) {
      setSpecialtyId('');
    }
  }, [specialties, specialtyId]);

  const selectedSpecialty = useMemo(
    () => specialties.find((spec) => String(spec.id) === String(specialtyId)) || null,
    [specialties, specialtyId]
  );

  // Validation
  const hasVisibleSpecialty = catalogReady && Boolean(selectedSpecialty);
  const isFormValid = front.trim().length > 0 && back.trim().length > 0 && hasVisibleSpecialty;
  const isBatchValid = batchTopic.trim().length > 0 && hasVisibleSpecialty;

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    draftAbortRef.current?.abort();
    draftAbortRef.current = null;
    setGeneratingDraft(false);
    batchAbortRef.current?.abort();
    batchAbortRef.current = null;
    setBatchGenerating(false);
    setMode(nextMode);
    setAiError(null);
    setBatchError(null);
    history.replace(nextMode === 'ai' ? '/flashcards/crear?mode=ai' : '/flashcards/crear');
  };

  // Handle manual save
  const handleSave = async (e) => {
    e.preventDefault();
    if (!isFormValid || !hasVisibleSpecialty || !catalogReady) return;

    setSaving(true);
    setError(null);

    try {
      await FlashcardService.createFlashcard({
        front: front.trim(),
        back: back.trim(),
        specialty_id: parseInt(specialtyId, 10),
      });
      trackFlashcardCreated();
      setShowSuccess(true);
    } catch (err) {
      console.error('Error saving flashcard:', err);
      setError('Ocurrió un error al guardar. Por favor, intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  // Handle single-card AI draft in Manual mode (save: false)
  const handleAIDraftGenerate = async () => {
    if (!aiPrompt.trim() || !hasVisibleSpecialty || !catalogReady) {
      setAiError('Por favor, ingresa un tema y selecciona una especialidad.');
      return;
    }

    draftAbortRef.current?.abort();
    const controller = new AbortController();
    draftAbortRef.current = controller;

    setGeneratingDraft(true);
    setAiError(null);

    try {
      const response = await AIService.generateFlashcards(
        {
          topic: aiPrompt.trim(),
          specialty_id: parseInt(specialtyId, 10),
          count: 1,
          save: false,
        },
        { signal: controller.signal }
      );

      if (controller.signal.aborted || !mountedRef.current) return;

      const data = response.data;
      // save=false: la IA devuelve el borrador, el usuario lo edita y lo guarda
      // desde el formulario (evita duplicados).
      const suggestion = Array.isArray(data) ? data[0] : data;
      if (suggestion && suggestion.front && suggestion.back) {
        trackFlashcardsAiGenerated({ mode: 'draft', requestedCount: 1, resultCount: 1 });
        setFront(suggestion.front);
        setBack(suggestion.back);
        setShowAIGenerator(false);
        setAiPrompt('');
      } else {
        setAiError('No se pudo generar la flashcard. Intenta de nuevo.');
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted || !mountedRef.current) return;
      console.error('Error generating flashcard with AI:', err);
      // 503 = el servicio de IA no esta configurado todavia.
      if (err.response?.status === 503) {
        setAiError('La generación con IA todavía no está disponible. Escribe la flashcard a mano.');
      } else {
        setAiError(
          getErrorMessage(err, 'Error al conectar con el servicio de IA. Intenta de nuevo.')
        );
      }
    } finally {
      if (mountedRef.current && draftAbortRef.current === controller) {
        setGeneratingDraft(false);
      }
    }
  };

  const handleCancelDraft = () => {
    draftAbortRef.current?.abort();
    draftAbortRef.current = null;
    setGeneratingDraft(false);
    setAiError(null);
  };

  const handleCancelBatch = () => {
    batchAbortRef.current?.abort();
    batchAbortRef.current = null;
    setBatchGenerating(false);
    setBatchError(null);
  };

  // Handle batch AI generation in AI mode (save: false -> preview before save)
  const runBatchGeneration = async () => {
    if (batchGenerating || !isBatchValid || !catalogReady) return;

    const parsedCount = parseInt(batchCount, 10);
    const clampedCount = Number.isNaN(parsedCount) ? 5 : Math.min(20, Math.max(1, parsedCount));
    setBatchCount(String(clampedCount));

    batchAbortRef.current?.abort();
    const controller = new AbortController();
    batchAbortRef.current = controller;

    setBatchGenerating(true);
    setBatchError(null);
    setBatchSaveError(null);
    setBatchSavedCards([]);

    try {
      const response = await AIService.generateFlashcards(
        {
          topic: batchTopic.trim(),
          count: clampedCount,
          specialty_id: parseInt(specialtyId, 10),
          save: false,
        },
        { signal: controller.signal }
      );

      if (controller.signal.aborted || !mountedRef.current) return;

      const results = Array.isArray(response?.data) ? response.data : [];
      trackFlashcardsAiGenerated({
        mode: 'batch',
        requestedCount: clampedCount,
        resultCount: results.length,
      });
      const timestamp = Date.now();
      setBatchResults(
        results.map((card, idx) => ({
          previewId: `preview-${timestamp}-${idx}`,
          front: card.front,
          back: card.back,
          selected: true,
        }))
      );
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted || !mountedRef.current) return;
      console.error('Error generating flashcards:', err?.response?.status ?? 'sin estado');
      if (err.response?.status === 503) {
        setAiNotAvailable(true);
      } else {
        setBatchError(
          getErrorMessage(err, 'Error al generar flashcards con IA. Por favor, intenta de nuevo.')
        );
      }
    } finally {
      if (mountedRef.current && batchAbortRef.current === controller) {
        setBatchGenerating(false);
      }
    }
  };

  const handleBatchGenerate = async (e) => {
    e.preventDefault();
    await runBatchGeneration();
  };

  const handleToggleBatchCard = (previewId) => {
    setBatchResults((prev) =>
      prev.map((card) =>
        card.previewId === previewId ? { ...card, selected: !card.selected } : card
      )
    );
  };

  const handleRemoveBatchCard = (previewId) => {
    setBatchResults((prev) => prev.filter((card) => card.previewId !== previewId));
  };

  const handleDiscardBatch = () => {
    setBatchResults([]);
    setBatchSaveError(null);
  };

  const selectedBatchCards = useMemo(
    () => batchResults.filter((card) => card.selected),
    [batchResults]
  );

  const handleSaveSelectedBatch = async () => {
    if (batchSaving || selectedBatchCards.length === 0 || !hasVisibleSpecialty || !catalogReady) return;

    setBatchSaving(true);
    setBatchSaveError(null);

    try {
      const response = await FlashcardService.createFlashcardsBatch({
        specialty_id: parseInt(specialtyId, 10),
        flashcards: selectedBatchCards.map(({ front: cardFront, back: cardBack }) => ({
          front: cardFront,
          back: cardBack,
        })),
      });
      if (!mountedRef.current) return;

      const saved = Array.isArray(response?.data) ? response.data : selectedBatchCards;
      trackFlashcardCreated();
      setBatchSavedCards(saved);
      setBatchResults([]);
    } catch (err) {
      if (!mountedRef.current) return;
      console.error('Error saving flashcards batch:', err?.response?.status ?? 'network_error');
      setBatchSaveError(
        getErrorMessage(err, 'No se pudieron guardar las flashcards seleccionadas. Intenta de nuevo.')
      );
    } finally {
      if (mountedRef.current) {
        setBatchSaving(false);
      }
    }
  };

  // Handle create another
  const handleCreateAnother = () => {
    setFront('');
    setBack('');
    setShowSuccess(false);
    setShowPreview(false);
  };

  const handleGoToHub = () => {
    if (specialtyId) {
      history.push(`/flashcards?especialidad=${specialtyId}`);
    } else {
      history.push('/flashcards');
    }
  };

  const handleGoToStudy = () => {
    history.push('/flashcards/repaso');
  };

  const handleBack = () => {
    goBackOrFallback(history, '/flashcards');
  };

  const togglePreview = () => {
    setShowPreview((prev) => !prev);
  };

  const toggleAIGenerator = () => {
    if (showAIGenerator) {
      draftAbortRef.current?.abort();
      draftAbortRef.current = null;
      setGeneratingDraft(false);
    }
    setShowAIGenerator((prev) => !prev);
    setAiError(null);
  };

  // If showing manual success state
  if (showSuccess) {
    return (
      <div className='v2-page-container'>
        <div className='v2-flashcard-creator-container'>
          <SuccessState
            specialtyName={selectedSpecialty?.name}
            onCreateAnother={handleCreateAnother}
            onGoToHub={handleGoToHub}
            onGoToStudy={handleGoToStudy}
          />
        </div>
      </div>
    );
  }

  return (
    <div className='v2-page-container'>
      <div className='v2-flashcard-creator-container'>
        {/* Header */}
        <header className='v2-flashcard-creator-header'>
          <button
            type='button'
            className='v2-btn-icon v2-btn-back'
            onClick={handleBack}
            aria-label='Volver atrás'
          >
            <i className='material-icons' aria-hidden='true'>arrow_back</i>
          </button>
          <div className='v2-header-content'>
            <h1 className='v2-headline-medium'>Crear Flashcard</h1>
            <p className='v2-body-large v2-text-secondary'>
              Crea una tarjeta manualmente o genera un lote con IA para tu especialidad
            </p>
          </div>
        </header>

        {/* Mode Switcher */}
        <div className='v2-creator-mode-tabs' role='tablist' aria-label='Modo de creación de flashcards'>
          <button
            type='button'
            role='tab'
            id='creator-tab-manual'
            aria-selected={mode === 'manual'}
            aria-controls='creator-panel-manual'
            className={`v2-creator-mode-tab ${mode === 'manual' ? 'is-active' : ''}`}
            onClick={() => handleModeChange('manual')}
          >
            <i className='material-icons' aria-hidden='true'>edit_note</i>
            Manual
          </button>
          <button
            type='button'
            role='tab'
            id='creator-tab-ai'
            aria-selected={mode === 'ai'}
            aria-controls='creator-panel-ai'
            className={`v2-creator-mode-tab ${mode === 'ai' ? 'is-active' : ''}`}
            onClick={() => handleModeChange('ai')}
          >
            <i className='material-icons' aria-hidden='true'>auto_awesome</i>
            Generar con IA
          </button>
        </div>

        {/* Shared Specialty Selector */}
        <section className='v2-card v2-mb-24' aria-label='Especialidad'>
          <div className='v2-form-group v2-mb-0'>
            <label htmlFor='specialty-select' className='v2-label-large'>
              <i className='material-icons' aria-hidden='true'>medical_services</i>
              Especialidad
            </label>
            {loading ? (
              <SpecialtiesSkeleton />
            ) : (
              <>
                {catalogMessage && (
                  <div className='v2-card-tonal v2-flex-align-center v2-gap-12 v2-mb-16' role='alert'>
                    <span className='v2-body-medium v2-flex-1'>{catalogMessage}</span>
                    <button type='button' className='v2-btn-tonal' onClick={retryCategories}>Reintentar</button>
                  </div>
                )}
                <select
                  id='specialty-select'
                  className='v2-input v2-select'
                  value={specialtyId}
                  onChange={(e) => setSpecialtyId(e.target.value)}
                  disabled={!catalogReady}
                  required
                >
                  <option value='' disabled>Seleccionar especialidad...</option>
                  {specialties.map((spec) => (
                    <option key={spec.id} value={spec.id}>{spec.name}</option>
                  ))}
                </select>
              </>
            )}
            <div className='v2-flex v2-flex-wrap v2-flex-align-center v2-gap-12 v2-mt-8'>
              {usingFallback && catalogReady && (
                <p className='v2-body-medium v2-opacity-70 v2-m-0'>{SPECIALTIES_FALLBACK_HINT}</p>
              )}
              {showAllToggleVisible && (
                <button
                  type='button'
                  className='v2-btn-ghost v2-label-medium'
                  onClick={toggleShowAll}
                  aria-expanded={showAll}
                  aria-controls='specialty-select'
                >
                  {showAll ? 'Ver solo mis especialidades' : 'Ver todas las especialidades'}
                </button>
              )}
              <Link to='/perfil' className='v2-btn-ghost v2-label-medium v2-text-primary v2-text-decoration-none'>
                Editar mis especialidades
              </Link>
            </div>
          </div>
        </section>

        {mode === 'manual' ? (
          <div id='creator-panel-manual' role='tabpanel' aria-labelledby='creator-tab-manual'>
            {/* Inline Single-Card AI Draft Helper */}
            {!showAIGenerator && (
              <button
                type='button'
                className='v2-btn-tonal v2-ai-toggle'
                onClick={toggleAIGenerator}
              >
                <i className='material-icons' aria-hidden='true'>auto_awesome</i>
                Sugerir borrador con IA
              </button>
            )}

            {showAIGenerator && (
              <section className='v2-card v2-bg-primary-container v2-ai-panel' aria-labelledby='ai-panel-title'>
                <div className='v2-ai-panel-header'>
                  <i className='material-icons' aria-hidden='true'>auto_awesome</i>
                  <h3 id='ai-panel-title'>Generador con Inteligencia Artificial</h3>
                  <button
                    type='button'
                    className='v2-btn-icon'
                    onClick={toggleAIGenerator}
                    aria-label='Cerrar'
                  >
                    <i className='material-icons' aria-hidden='true'>close</i>
                  </button>
                </div>
                <p className='v2-body-medium'>
                  Describe el tema o concepto y la IA generará un borrador editable de una flashcard.
                </p>
                <div className='v2-ai-input-group'>
                  <input
                    type='text'
                    className='v2-input'
                    placeholder='Ej: Tríada de Virchow, manejo de IAMCEST, clasificación de anemias...'
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    disabled={generatingDraft}
                  />
                  <button
                    type='button'
                    className='v2-btn-filled'
                    onClick={handleAIDraftGenerate}
                    disabled={generatingDraft || !hasVisibleSpecialty || !aiPrompt.trim()}
                  >
                    {generatingDraft ? (
                      <>
                        <span className='v2-spinner'></span>
                        Generando...
                      </>
                    ) : (
                      <>
                        <i className='material-icons' aria-hidden='true'>auto_awesome</i>
                        Generar borrador
                      </>
                    )}
                  </button>
                  {generatingDraft && (
                    <button
                      type='button'
                      className='v2-btn-tonal'
                      onClick={handleCancelDraft}
                    >
                      <i className='material-icons' aria-hidden='true'>stop_circle</i>
                      Detener
                    </button>
                  )}
                </div>
                {!hasVisibleSpecialty && (
                  <p className='v2-ai-hint'>
                    <i className='material-icons' aria-hidden='true'>info</i>
                    Selecciona una especialidad primero para usar el generador de IA
                  </p>
                )}
                {aiError && (
                  <p className='v2-error-text'>
                    <i className='material-icons' aria-hidden='true'>error</i>
                    {aiError}
                  </p>
                )}
              </section>
            )}

            {/* Manual Form */}
            <form className='v2-card v2-flashcard-form' onSubmit={handleSave}>
              {/* Front (Question) */}
              <div className='v2-form-group'>
                <label htmlFor='front-input' className='v2-label-large'>
                  <i className='material-icons' aria-hidden='true'>quiz</i>
                  Anverso (Pregunta)
                </label>
                <textarea
                  id='front-input'
                  className='v2-input v2-textarea'
                  rows='4'
                  placeholder='Escribe la pregunta o concepto que quieres recordar...'
                  value={front}
                  onChange={(e) => setFront(e.target.value)}
                  required
                />
                <span className='v2-char-count'>
                  {front.length} caracteres
                </span>
              </div>

              {/* Back (Answer) */}
              <div className='v2-form-group'>
                <label htmlFor='back-input' className='v2-label-large'>
                  <i className='material-icons' aria-hidden='true'>lightbulb</i>
                  Reverso (Respuesta)
                </label>
                <textarea
                  id='back-input'
                  className='v2-input v2-textarea'
                  rows='6'
                  placeholder='Escribe la respuesta detallada, explicación o definición...'
                  value={back}
                  onChange={(e) => setBack(e.target.value)}
                  required
                />
                <span className='v2-char-count'>
                  {back.length} caracteres
                </span>
              </div>

              {/* Preview Toggle */}
              {isFormValid && (
                <button
                  type='button'
                  className='v2-btn-tonal v2-preview-toggle'
                  onClick={togglePreview}
                >
                  <i className='material-icons' aria-hidden='true'>{showPreview ? 'visibility_off' : 'visibility'}</i>
                  {showPreview ? 'Ocultar' : 'Ver'} Vista previa
                </button>
              )}

              {/* Preview Card */}
              {showPreview && isFormValid && (
                <div className='v2-preview-section'>
                  <h3 className='v2-label-large'>Vista previa</h3>
                  <FlashcardPreview front={front} back={back} />
                </div>
              )}

              {/* Error Display */}
              {error && (
                <div className='v2-form-error'>
                  <i className='material-icons' aria-hidden='true'>error_outline</i>
                  <span>{error}</span>
                </div>
              )}

              {/* Form Actions */}
              <div className='v2-form-actions'>
                <button
                  type='button'
                  className='v2-btn-tonal'
                  onClick={handleBack}
                >
                  Cancelar
                </button>
                <button
                  type='submit'
                  className='v2-btn-filled'
                  disabled={!isFormValid || saving}
                >
                  {saving ? (
                    <>
                      <span className='v2-spinner'></span>
                      Guardando...
                    </>
                  ) : (
                    <>
                      <i className='material-icons' aria-hidden='true'>save</i>
                      Guardar Flashcard
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div id='creator-panel-ai' role='tabpanel' aria-labelledby='creator-tab-ai'>
            {aiNotAvailable ? (
              <V2UnderConstruction
                icon='auto_awesome'
                title='Generación con IA en construcción'
                description='El generador con inteligencia artificial todavía no está disponible. Mientras tanto puedes crear tus flashcards manualmente.'
              >
                <button
                  type='button'
                  className='v2-btn-filled'
                  onClick={() => handleModeChange('manual')}
                >
                  Crear flashcard manualmente
                </button>
              </V2UnderConstruction>
            ) : (
              <>
                <form className='v2-card v2-flashcard-form' onSubmit={handleBatchGenerate}>
                  <h2 className='v2-title-large v2-mb-8'>Generar lote con IA</h2>
                  <p className='v2-body-medium v2-opacity-70 v2-mb-20'>
                    Genera borradores con IA, revísalos y elige cuáles guardar en la especialidad seleccionada.
                  </p>

                  {batchError && (
                    <V2AlertBanner
                      variant='error'
                      message={batchError}
                      onRetry={runBatchGeneration}
                      onDismiss={() => setBatchError(null)}
                      className='v2-mb-20'
                    />
                  )}

                  <div className='v2-form-group'>
                    <label htmlFor='ai-batch-topic' className='v2-label-large'>
                      <i className='material-icons' aria-hidden='true'>topic</i>
                      Tema o Concepto Médico
                    </label>
                    <input
                      id='ai-batch-topic'
                      type='text'
                      className='v2-input'
                      placeholder='Ej: Diabetes Mellitus Tipo 2, manejo de IAMCEST...'
                      value={batchTopic}
                      onChange={(e) => setBatchTopic(e.target.value)}
                      disabled={batchGenerating}
                      required
                    />
                  </div>

                  <div className='v2-form-group'>
                    <label htmlFor='ai-batch-count' className='v2-label-large'>
                      <i className='material-icons' aria-hidden='true'>format_list_numbered</i>
                      Número de flashcards (1 a 20)
                    </label>
                    <input
                      id='ai-batch-count'
                      type='number'
                      className='v2-input'
                      min='1'
                      max='20'
                      value={batchCount}
                      onChange={(e) => setBatchCount(e.target.value)}
                      disabled={batchGenerating}
                      required
                    />
                  </div>

                  {!hasVisibleSpecialty && (
                    <p className='v2-ai-hint v2-mb-16'>
                      <i className='material-icons' aria-hidden='true'>info</i>
                      Selecciona una especialidad arriba para generar flashcards con IA.
                    </p>
                  )}

                  <div className='v2-form-actions'>
                    {batchGenerating ? (
                      <button
                        type='button'
                        className='v2-btn-tonal'
                        onClick={handleCancelBatch}
                      >
                        <i className='material-icons' aria-hidden='true'>stop_circle</i>
                        Cancelar generación
                      </button>
                    ) : (
                      <button
                        type='button'
                        className='v2-btn-tonal'
                        onClick={handleBack}
                      >
                        Cancelar
                      </button>
                    )}
                    <button
                      type='submit'
                      className='v2-btn-filled'
                      disabled={batchGenerating || !isBatchValid}
                    >
                      {batchGenerating ? (
                        <>
                          <span className='v2-spinner'></span>
                          Generando...
                        </>
                      ) : batchResults.length > 0 ? (
                        <>
                          <i className='material-icons' aria-hidden='true'>refresh</i>
                          Regenerar lote
                        </>
                      ) : (
                        <>
                          <i className='material-icons' aria-hidden='true'>auto_awesome</i>
                          Generar flashcards
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {batchResults.length > 0 && (
                  <section className='v2-card v2-creator-batch-results' aria-label='Vista previa del lote'>
                    <div className='v2-flex-justify-between v2-flex-align-center v2-flex-wrap v2-gap-8'>
                      <div>
                        <h2 className='v2-title-large v2-m-0'>Vista previa del lote</h2>
                        <p className='v2-label-medium v2-opacity-70 v2-mt-4 v2-mb-0'>
                          Revisa y elige qué tarjetas guardar antes de usar tu límite de 50 pendientes.
                        </p>
                      </div>
                      <span className='v2-badge v2-badge-primary'>
                        {selectedBatchCards.length} de {batchResults.length} seleccionadas · Sin guardar
                      </span>
                    </div>

                    {batchSaveError && (
                      <V2AlertBanner
                        variant='error'
                        message={batchSaveError}
                        onDismiss={() => setBatchSaveError(null)}
                      />
                    )}

                    <div className='v2-creator-batch-list'>
                      {batchResults.map((card, idx) => (
                        <article
                          key={card.previewId}
                          className={`v2-card-tonal v2-batch-preview-item ${card.selected ? '' : 'is-unselected'}`}
                        >
                          <div className='v2-batch-preview-checkbox-wrap'>
                            <input
                              type='checkbox'
                              className='v2-batch-preview-checkbox'
                              checked={card.selected}
                              onChange={() => handleToggleBatchCard(card.previewId)}
                              aria-label={`Seleccionar Flashcard ${idx + 1}`}
                              disabled={batchSaving}
                            />
                          </div>
                          <div className='v2-batch-preview-content'>
                            <div className='v2-label-medium v2-text-primary v2-mb-4'>
                              Flashcard {idx + 1}
                            </div>
                            <div className='v2-body-large v2-text-bold v2-mb-4'>
                              Pregunta: {card.front}
                            </div>
                            <div className='v2-body-medium v2-text-secondary'>
                              Respuesta: {card.back}
                            </div>
                          </div>
                          <button
                            type='button'
                            className='v2-btn-icon v2-batch-remove-btn'
                            onClick={() => handleRemoveBatchCard(card.previewId)}
                            aria-label={`Eliminar Flashcard ${idx + 1}`}
                            disabled={batchSaving}
                          >
                            <i className='material-icons' aria-hidden='true'>delete</i>
                          </button>
                        </article>
                      ))}
                    </div>

                    <div className='v2-batch-preview-actions'>
                      <button
                        type='button'
                        className='v2-btn-ghost'
                        onClick={handleDiscardBatch}
                        disabled={batchSaving}
                      >
                        Descartar lote
                      </button>
                      <button
                        type='button'
                        className='v2-btn-filled'
                        onClick={handleSaveSelectedBatch}
                        disabled={batchSaving || selectedBatchCards.length === 0 || !hasVisibleSpecialty}
                      >
                        {batchSaving ? (
                          <>
                            <span className='v2-spinner'></span>
                            Guardando...
                          </>
                        ) : (
                          `Guardar seleccionadas (${selectedBatchCards.length})`
                        )}
                      </button>
                    </div>
                  </section>
                )}

                {batchResults.length === 0 && batchSavedCards.length > 0 && (
                  <section className='v2-card v2-creator-batch-results' aria-label='Flashcards guardadas'>
                    <div className='v2-flex-justify-between v2-flex-align-center v2-flex-wrap v2-gap-8'>
                      <div>
                        <h2 className='v2-title-large v2-m-0'>
                          {batchSavedCards.length} {batchSavedCards.length === 1 ? 'flashcard guardada' : 'flashcards guardadas'}
                        </h2>
                        <p className='v2-label-medium v2-opacity-70 v2-mt-4 v2-mb-0'>
                          Guardadas y listas para tu repaso personal inmediato. Quedan en espera de aprobación por un administrador para mostrarse a otros estudiantes.
                        </p>
                      </div>
                      {selectedSpecialty && (
                        <span className='v2-badge v2-badge-primary'>{selectedSpecialty.name}</span>
                      )}
                    </div>

                    <div className='v2-creator-batch-list'>
                      {batchSavedCards.map((card, idx) => (
                        <article key={card.id ?? `saved-${idx}`} className='v2-card-tonal'>
                          <div className='v2-label-medium v2-opacity-70 v2-mb-8'>
                            Flashcard {idx + 1}
                          </div>
                          <div className='v2-body-large v2-text-bold v2-mb-8'>
                            Pregunta: {card.front}
                          </div>
                          <div className='v2-body-medium'>
                            Respuesta: {card.back}
                          </div>
                        </article>
                      ))}
                    </div>

                    <div className='v2-flex v2-flex-wrap v2-gap-12'>
                      <button
                        type='button'
                        className='v2-btn-filled'
                        onClick={handleGoToHub}
                      >
                        <i className='material-icons' aria-hidden='true'>style</i>
                        {selectedSpecialty ? `Ver en ${selectedSpecialty.name}` : 'Ver en Flashcards'}
                      </button>
                      <button
                        type='button'
                        className='v2-btn-tonal'
                        onClick={handleGoToStudy}
                      >
                        <i className='material-icons' aria-hidden='true'>play_arrow</i>
                        Repasar pendientes
                      </button>
                      <button
                        type='button'
                        className='v2-btn-ghost'
                        onClick={() => {
                          setBatchSavedCards([]);
                          setBatchTopic('');
                        }}
                      >
                        Generar más
                      </button>
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {/* Tips Section */}
        <aside className='v2-card v2-bg-secondary-container v2-tips-section'>
          <h3 className='v2-title-medium'>
            <i className='material-icons' aria-hidden='true'>tips_and_updates</i>
            Consejos para crear buenas flashcards
          </h3>
          <ul className='v2-tips-list'>
            <li>
              <i className='material-icons' aria-hidden='true'>check_circle</i>
              <span><strong>Una pregunta por tarjeta:</strong> Mantén el anverso simple y enfocado en un solo concepto.</span>
            </li>
            <li>
              <i className='material-icons' aria-hidden='true'>check_circle</i>
              <span><strong>Usa tus propias palabras:</strong> Esto ayuda a mejorar la retención y comprensión.</span>
            </li>
            <li>
              <i className='material-icons' aria-hidden='true'>check_circle</i>
              <span><strong>Incluye contexto:</strong> El reverso debe tener suficiente información para recordar el tema completo.</span>
            </li>
            <li>
              <i className='material-icons' aria-hidden='true'>check_circle</i>
              <span><strong>Sé específico:</strong> Evita preguntas vagas que puedan tener múltiples respuestas correctas.</span>
            </li>
          </ul>
        </aside>
      </div>
    </div>
  );
};

export default V2FlashcardCreator;
