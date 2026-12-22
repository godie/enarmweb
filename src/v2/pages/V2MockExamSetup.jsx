import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import UserExamService from '../../services/UserExamService';
import useMySpecialties, { SPECIALTIES_FALLBACK_HINT } from '../hooks/useMySpecialties';
import '../styles/v2-theme.css';

const getExamQuestionCount = (exam) => {
  if (Array.isArray(exam?.exam_questions)) return exam.exam_questions.length;
  const count = exam?.questions_count;
  if (typeof count === 'number' && Number.isInteger(count) && count >= 0) return count;
  return null;
};

const isExamExplicitlyEmpty = (exam) => getExamQuestionCount(exam) === 0;

const formatRemainingCompact = (seconds) => {
  if (typeof seconds !== 'number' || Number.isNaN(seconds)) return null;
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const V2MockExamSetup = () => {
  const [exams, setExams] = useState([]);
  const [inProgressExams, setInProgressExams] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [examsError, setExamsError] = useState(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(null);
  const history = useHistory();
  const {
    allSpecialties,
    visibleSpecialties: categories,
    loading: categoriesLoading,
    error,
    retry: retryCategories,
    usingFallback,
    showAll,
    showAllToggleVisible,
    toggleShowAll,
  } = useMySpecialties();

  const loadExams = useCallback(async () => {
    setLoading(true);
    setExamsError(null);
    try {
      const result = await ExamService.getExams();
      setExams(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      console.error('Error loading exams:', { status: err?.response?.status ?? 'network_error' });
      setExams([]);
      setExamsError(
        err?.response?.status === 403
          ? 'Próximamente: los simulacros estarán disponibles cuando la API los exponga.'
          : 'No se pudieron cargar los simulacros disponibles.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadInProgressExams = useCallback(async () => {
    if (typeof UserExamService.getUserExams !== 'function') return;
    try {
      const result = await UserExamService.getUserExams();
      const list = Array.isArray(result?.data) ? result.data : [];
      setInProgressExams(list.filter((item) => item?.status === 'in_progress'));
    } catch (err) {
      console.error('Error loading in-progress exams:', { status: err?.response?.status ?? 'network_error' });
      setInProgressExams([]);
    }
  }, []);

  useEffect(() => {
    loadExams();
    loadInProgressExams();
  }, [loadExams, loadInProgressExams]);

  useEffect(() => {
    if (selectedCategory != null && !categories.some((cat) => String(cat.id) === String(selectedCategory))) {
      setSelectedCategory(null);
      setSelectedExamId(null);
    }
  }, [categories, selectedCategory]);

  const allowedExams = useMemo(() => {
    if (usingFallback || showAll) return exams;
    const visibleIds = new Set(categories.map((cat) => String(cat.id)));
    return exams.filter((exam) => visibleIds.has(String(exam.category_id)));
  }, [exams, categories, usingFallback, showAll]);

  const filteredExams = useMemo(() => {
    if (!selectedCategory) return allowedExams;
    return allowedExams.filter((exam) => String(exam.category_id) === String(selectedCategory));
  }, [allowedExams, selectedCategory]);

  useEffect(() => {
    if (selectedExamId == null) return;
    const selected = filteredExams.find((exam) => exam.id === selectedExamId);
    if (!selected || isExamExplicitlyEmpty(selected)) {
      setSelectedExamId(null);
    }
  }, [filteredExams, selectedExamId]);

  const selectedExam = useMemo(() => {
    const selected = filteredExams.find((exam) => exam.id === selectedExamId) || null;
    return selected && !isExamExplicitlyEmpty(selected) ? selected : null;
  }, [filteredExams, selectedExamId]);

  const handleSelectCategory = (categoryId) => {
    setSelectedCategory((prev) => (prev === categoryId ? null : categoryId));
    setSelectedExamId(null);
    setStartError(null);
  };

  const handleSelectAll = () => {
    setSelectedCategory(null);
    setSelectedExamId(null);
    setStartError(null);
  };

  const handleSelectExam = (examId) => {
    const exam = filteredExams.find((item) => item.id === examId);
    if (!exam || isExamExplicitlyEmpty(exam)) return;
    setSelectedExamId(examId);
    setStartError(null);
  };

  const handleStart = async () => {
    if (loading || starting || !selectedExam || isExamExplicitlyEmpty(selectedExam)) return;
    setStarting(true);
    setStartError(null);
    try {
      const res = await UserExamService.startExam(selectedExam.id);
      const userExamId = res?.data?.id;
      if (!userExamId) throw new Error('Respuesta inválida al iniciar el simulacro');
      history.push(`/simulacro/sesion/${userExamId}`);
    } catch (err) {
      console.error('Error starting mock exam:', err);
      setStartError(err.response?.data?.error || 'No se pudo iniciar el simulacro. Intenta de nuevo.');
    } finally {
      setStarting(false);
    }
  };

  const selectedCategoryName = allSpecialties.find((cat) => String(cat.id) === String(selectedCategory))?.name;
  const questionCount = getExamQuestionCount(selectedExam);
  const hasSelectableExam = filteredExams.some((exam) => !isExamExplicitlyEmpty(exam));
  const summaryHint = (() => {
    if (loading) return 'Cargando simulacros disponibles…';
    if (examsError) return 'Reintenta la carga para habilitar el simulacro.';
    if (filteredExams.length === 0) {
      return exams.length === 0
        ? 'Aún no hay simulacros disponibles.'
        : 'No hay simulacros disponibles para esta especialidad.';
    }
    return hasSelectableExam
      ? 'Se habilitará cuando elijas un simulacro con preguntas'
      : 'Se habilitará cuando el examen tenga preguntas';
  })();

  return (
    <div className='v2-page-wide'>
      <header className='v2-mb-32'>
        <h1 className='v2-headline-large'>Configurar Simulacro</h1>
        <p className='v2-body-large v2-opacity-80'>Elige uno de los simulacros disponibles para el ENARM.</p>
      </header>

      <div className='v2-mock-exam-layout'>
        <div className='v2-mock-exam-left'>
          {inProgressExams.length > 0 && (
            <section className='v2-card' aria-label='Simulacros en progreso'>
              <div className='v2-mock-exam-section-header v2-mb-16'>
                <span className='v2-icon-box-md v2-icon-box-primary'>
                  <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>play_circle</i>
                </span>
                <div>
                  <h2 className='v2-title-large v2-m-0'>Simulacros en progreso</h2>
                  <p className='v2-body-medium v2-opacity-70 v2-m-0'>
                    Continúa donde te quedaste sin perder tus respuestas guardadas.
                  </p>
                </div>
              </div>
              <div className='v2-flex-col v2-gap-12'>
                {inProgressExams.map((attempt) => {
                  const answeredCount = typeof attempt.answered_count === 'number'
                    ? attempt.answered_count
                    : Object.keys(attempt.draft_answers || {}).length;
                  const totalCount = typeof attempt.questions_count === 'number'
                    ? attempt.questions_count
                    : getExamQuestionCount(attempt.exam);
                  const remainingFormatted = formatRemainingCompact(attempt.remaining_seconds);
                  return (
                    <div key={attempt.id} className='v2-mock-resume-card'>
                      <div className='v2-flex-col v2-gap-4'>
                        <span className='v2-title-medium'>{attempt.exam?.name || 'Simulacro en progreso'}</span>
                        <span className='v2-label-medium'>
                          {totalCount != null
                            ? `${answeredCount} de ${totalCount} respondidas`
                            : `${answeredCount} respondidas`}
                          {remainingFormatted != null && (
                            <> · {attempt.expired ? 'Tiempo expirado' : `Restante: ${remainingFormatted}`}</>
                          )}
                        </span>
                      </div>
                      <button
                        type='button'
                        className='v2-btn-filled'
                        onClick={() => history.push(`/simulacro/sesion/${attempt.id}`)}
                      >
                        <i className='material-icons' aria-hidden='true'>play_arrow</i>
                        Continuar Simulacro
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className='v2-card'>
            <div className='v2-mock-exam-section-header v2-mb-20'>
              <span className='v2-icon-box-md v2-icon-box-primary'>
                <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>medical_services</i>
              </span>
              <h2 className='v2-title-large v2-m-0'>Especialidad</h2>
            </div>

            {error && (
              <div className='v2-card-tonal v2-flex-align-center v2-gap-12 v2-mb-16' role='alert'>
                <span className='v2-body-medium v2-flex-1'>{error}</span>
                <button className='v2-btn-tonal' onClick={retryCategories}>Reintentar</button>
              </div>
            )}

            <div id='mock-exam-specialties-list' className='v2-flex v2-flex-wrap' style={{ gap: '10px' }}>
              {categoriesLoading ? (
                <p className='v2-body-medium v2-opacity-70' role='status'>Cargando especialidades…</p>
              ) : (
                <>
                  <button
                    type='button'
                    aria-pressed={selectedCategory == null}
                    aria-label='Todas'
                    onClick={handleSelectAll}
                    className={`v2-btn-selectable v2-mock-exam-chip ${selectedCategory == null ? 'v2-selected' : ''}`}
                  >
                    Todas
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type='button'
                      aria-pressed={selectedCategory === cat.id}
                      aria-label={cat.name}
                      onClick={() => handleSelectCategory(cat.id)}
                      className={`v2-btn-selectable v2-mock-exam-chip ${selectedCategory === cat.id ? 'v2-selected' : ''}`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </>
              )}
            </div>

            {usingFallback && (
              <p className='v2-body-medium v2-opacity-70 v2-mt-16 v2-mb-0'>{SPECIALTIES_FALLBACK_HINT}</p>
            )}

            <div className='v2-mock-exam-links v2-border-top v2-mt-16 v2-pt-16 v2-flex v2-flex-wrap v2-flex-justify-between v2-flex-align-center v2-gap-12'>
              {showAllToggleVisible ? (
                <button
                  type='button'
                  className='v2-btn-ghost v2-label-medium v2-text-primary'
                  onClick={toggleShowAll}
                  aria-expanded={showAll}
                  aria-controls='mock-exam-specialties-list'
                >
                  {showAll ? 'Ver solo mis especialidades' : 'Ver todas las especialidades'}
                  <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>arrow_forward</i>
                </button>
              ) : <span />}
              <Link to='/perfil' className='v2-btn-ghost v2-label-medium v2-text-primary v2-text-decoration-none'>
                <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>edit</i>
                Editar mis especialidades
              </Link>
            </div>
          </section>

          <section className='v2-card'>
            <div className='v2-flex v2-flex-justify-between v2-flex-align-center v2-mb-20'>
              <div className='v2-mock-exam-section-header'>
                <span className='v2-icon-box-md v2-icon-box-primary'>
                  <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>assignment</i>
                </span>
                <h2 className='v2-title-large v2-m-0'>Simulacros Disponibles</h2>
              </div>
              <button
                type='button'
                className='v2-btn-icon'
                onClick={loadExams}
                disabled={loading}
                aria-label='Actualizar simulacros'
                title='Actualizar simulacros'
              >
                <i className='material-icons' aria-hidden='true'>refresh</i>
              </button>
            </div>
            {examsError && (
              <div className='v2-card-tonal v2-flex-align-center v2-gap-12 v2-mb-16' role='alert'>
                <span className='v2-body-medium v2-flex-1'>{examsError}</span>
                <button className='v2-btn-tonal' onClick={loadExams}>Reintentar</button>
              </div>
            )}
            {loading ? (
              <p className='v2-body-medium v2-opacity-70' role='status'>Cargando simulacros…</p>
            ) : examsError ? null : filteredExams.length === 0 ? (
              <div className='v2-empty-state v2-opacity-70'>
                <i className='material-icons' style={{ fontSize: '40px' }} aria-hidden='true'>quiz</i>
                <p className='v2-body-large'>
                  {exams.length === 0
                    ? 'No hay simulacros disponibles. Próximamente.'
                    : 'No hay simulacros disponibles para esta especialidad. Próximamente.'}
                </p>
              </div>
            ) : (
              <div className='v2-flex-col v2-gap-12'>
                {filteredExams.map((exam) => {
                  const active = selectedExam?.id === exam.id;
                  const count = getExamQuestionCount(exam);
                  const unavailable = count === 0;
                  if (unavailable) {
                    return (
                      <button
                        key={exam.id}
                        type='button'
                        disabled
                        aria-pressed={false}
                        onClick={() => handleSelectExam(exam.id)}
                        className='v2-btn-selectable v2-mock-exam-empty'
                        title='Este examen aún no tiene preguntas'
                      >
                        <span className='v2-mock-exam-empty-icon'>
                          <i className='material-icons' style={{ fontSize: '22px' }} aria-hidden='true'>hourglass_empty</i>
                        </span>
                        <span className='v2-flex-col v2-gap-4' style={{ alignItems: 'flex-start', textAlign: 'left' }}>
                          <span className='v2-title-medium'>{exam.name}</span>
                          <span className='v2-label-medium'>0 preguntas</span>
                        </span>
                        <span className='v2-badge v2-mock-exam-empty-badge'>En preparación</span>
                        <span className='v2-body-medium v2-mock-exam-empty-desc'>Este examen aún no tiene preguntas cargadas.</span>
                      </button>
                    );
                  }
                  return (
                    <button
                      key={exam.id}
                      type='button'
                      aria-pressed={active}
                      onClick={() => handleSelectExam(exam.id)}
                      className={`v2-btn-selectable v2-flex-col v2-gap-8 ${active ? 'v2-selected' : ''}`}
                      style={{ alignItems: 'flex-start', textAlign: 'left' }}
                    >
                      <span className='v2-title-medium'>{exam.name}</span>
                      <span className='v2-label-medium'>
                        {count === null ? 'Preguntas: por confirmar' : `${count} preguntas`}
                      </span>
                      <span className='v2-label-medium'>
                        {exam.time_limit ? `${exam.time_limit} min` : 'Tiempo: Próximamente'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <aside className='v2-mock-exam-summary' aria-label='Resumen del simulacro'>
          <section className='v2-card'>
            <div className='v2-mock-exam-section-header v2-mb-20'>
              <span className='v2-icon-box-md v2-icon-box-primary'>
                <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>description</i>
              </span>
              <h2 className='v2-title-large v2-m-0'>Resumen</h2>
            </div>

            {selectedExam ? (
              <>
                <div className='v2-flex-col v2-gap-8'>
                  <div className='v2-flex-justify-between'>
                    <span>Simulacro</span>
                    <span className='v2-text-bold'>{selectedExam.name}</span>
                  </div>
                  <div className='v2-flex-justify-between'>
                    <span>Especialidad</span>
                    <span className='v2-text-bold'>{selectedCategoryName || 'Todas'}</span>
                  </div>
                  <div className='v2-flex-justify-between'>
                    <span>Preguntas</span>
                    <span className='v2-text-bold'>
                      {questionCount === null ? 'Por confirmar' : questionCount}
                    </span>
                  </div>
                  <div className='v2-flex-justify-between'>
                    <span>Tiempo</span>
                    <span className='v2-text-bold'>
                      {selectedExam.time_limit ? `${selectedExam.time_limit} min` : 'Próximamente'}
                    </span>
                  </div>
                  {selectedExam.passing_score != null && (
                    <div className='v2-flex-justify-between'>
                      <span>Puntaje mínimo</span>
                      <span className='v2-text-bold'>{selectedExam.passing_score}</span>
                    </div>
                  )}
                </div>
                {startError && (
                  <div className='v2-card-tonal v2-bg-error-container v2-mt-16' role='alert'>
                    <p className='v2-body-medium'>{startError}</p>
                  </div>
                )}
                <button
                  type='button'
                  className='v2-btn-filled v2-btn-full v2-btn-justify-center v2-mt-24'
                  onClick={handleStart}
                  disabled={!selectedExam || starting || loading}
                >
                  {starting ? 'Iniciando...' : 'Comenzar Simulacro'}
                  <i className='material-icons' aria-hidden='true'>play_arrow</i>
                </button>
              </>
            ) : (
              <>
                <div className='v2-mock-exam-summary-empty'>
                  <i className='material-icons' style={{ fontSize: '32px' }} aria-hidden='true'>quiz</i>
                  <p className='v2-body-medium v2-m-0'>Elige un simulacro disponible para comenzar</p>
                </div>
                <button
                  type='button'
                  className='v2-btn-filled v2-btn-full v2-btn-justify-center v2-mt-24'
                  disabled
                >
                  Comenzar Simulacro
                  <i className='material-icons' aria-hidden='true'>play_arrow</i>
                </button>
                <p className='v2-label-medium v2-text-center v2-mt-12 v2-mb-0'>{summaryHint}</p>
                <div className='v2-border-top v2-mt-16 v2-pt-16 v2-text-center'>
                  <Link to='/flashcards/repaso' className='v2-btn-ghost v2-text-primary v2-label-large v2-text-decoration-none'>
                    <i className='material-icons' style={{ fontSize: '20px' }} aria-hidden='true'>style</i>
                    Mientras tanto, repasa flashcards
                  </Link>
                </div>
              </>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};

export default V2MockExamSetup;
