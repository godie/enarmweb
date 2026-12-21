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

const V2MockExamSetup = () => {
  const [exams, setExams] = useState([]);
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
      console.error('Error loading exams:', err);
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

  useEffect(() => {
    loadExams();
  }, [loadExams]);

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

  return (
    <div className='v2-page-medium'>
      <header className='v2-mb-32'>
        <h1 className='v2-headline-medium'>Configurar Simulacro</h1>
        <p className='v2-body-large v2-opacity-70'>Elige uno de los simulacros disponibles para el ENARM.</p>
      </header>

      <div className='v2-grid-auto-fit v2-gap-24 v2-mock-exam-grid'>
        <section className='v2-card'>
          <h2 className='v2-title-large v2-mb-20'>
            <i className='material-icons' aria-hidden='true' style={{ verticalAlign: 'middle', marginRight: '8px' }}>category</i>
            Especialidad
          </h2>
          <div className='v2-flex v2-flex-wrap v2-flex-align-center v2-gap-12 v2-mb-16'>
            {usingFallback && (
              <p className='v2-body-medium v2-opacity-70 v2-m-0'>{SPECIALTIES_FALLBACK_HINT}</p>
            )}
            {showAllToggleVisible && (
              <button
                type='button'
                className='v2-btn-ghost v2-label-medium'
                onClick={toggleShowAll}
                aria-expanded={showAll}
                aria-controls='mock-exam-specialties-list'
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
              <button className='v2-btn-tonal' onClick={retryCategories}>Reintentar</button>
            </div>
          )}
          <div id='mock-exam-specialties-list' className='v2-flex v2-flex-wrap' style={{ gap: '10px' }}>
            {categoriesLoading ? (
              <p className='v2-body-medium v2-opacity-70' role='status'>Cargando especialidades…</p>
            ) : categories.map((cat) => (
              <button
                key={cat.id}
                type='button'
                aria-pressed={selectedCategory === cat.id}
                aria-label={cat.name}
                onClick={() => handleSelectCategory(cat.id)}
                className={`v2-btn-selectable ${selectedCategory === cat.id ? 'v2-selected' : ''}`}
                style={{ borderRadius: '12px', padding: '8px 16px' }}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </section>

        <section className='v2-card'>
          <div className='v2-flex v2-flex-justify-between v2-flex-align-center v2-mb-20'>
            <h2 className='v2-title-large v2-m-0'>
              <i className='material-icons' aria-hidden='true' style={{ verticalAlign: 'middle', marginRight: '8px' }}>quiz</i>
              Simulacros Disponibles
            </h2>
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
          ) : filteredExams.length === 0 ? (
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
                return (
                  <button
                    key={exam.id}
                    type='button'
                    aria-pressed={active}
                    disabled={unavailable}
                    onClick={() => handleSelectExam(exam.id)}
                    className={`v2-btn-selectable v2-flex-col v2-gap-8 ${active ? 'v2-selected' : ''}`}
                    style={{ alignItems: 'flex-start', textAlign: 'left' }}
                    title={unavailable ? 'Este examen aún no tiene preguntas' : undefined}
                  >
                    <span className='v2-title-medium'>{exam.name}</span>
                    <span className='v2-label-medium'>
                      {count === null ? 'Preguntas: por confirmar' : `${count} preguntas`}
                    </span>
                    <span className='v2-label-medium'>
                      {exam.time_limit ? `${exam.time_limit} min` : 'Tiempo: Próximamente'}
                    </span>
                    {unavailable && (
                      <span className='v2-label-medium'>En preparación · sin preguntas</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className='v2-card'>
          <h2 className='v2-title-large v2-mb-20'>
            <i className='material-icons' aria-hidden='true' style={{ verticalAlign: 'middle', marginRight: '8px' }}>tune</i>
            Configuración del Simulacro
          </h2>
          {selectedExam ? (
            <div className='v2-flex-col v2-gap-8'>
              <div className='v2-flex-justify-between'>
                <span>Preguntas</span>
                <span className='v2-text-bold'>{questionCount === null ? 'Por confirmar' : questionCount}</span>
              </div>
              <div className='v2-flex-justify-between'>
                <span>Tiempo límite</span>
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
          ) : (
            <p className='v2-body-medium v2-opacity-70'>
              Selecciona un simulacro para ver su número de preguntas y tiempo. Próximamente: personalizar preguntas y duración.
            </p>
          )}
        </section>

        <section className='v2-card v2-bg-primary-container'>
          <h2 className='v2-title-large v2-mb-16'>Resumen</h2>
          <div className='v2-flex-col v2-gap-8'>
            <div className='v2-flex-justify-between'>
              <span>Simulacro</span>
              <span className='v2-text-bold'>{selectedExam ? selectedExam.name : 'Sin seleccionar'}</span>
            </div>
            <div className='v2-flex-justify-between'>
              <span>Especialidad</span>
              <span className='v2-text-bold'>{selectedCategoryName || 'Todas'}</span>
            </div>
            <div className='v2-flex-justify-between'>
              <span>Preguntas</span>
              <span className='v2-text-bold'>
                {selectedExam ? (questionCount === null ? 'Por confirmar' : questionCount) : 'Próximamente'}
              </span>
            </div>
            <div className='v2-flex-justify-between'>
              <span>Tiempo</span>
              <span className='v2-text-bold'>
                {selectedExam?.time_limit ? `${selectedExam.time_limit} min` : 'Próximamente'}
              </span>
            </div>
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
        </section>
      </div>
    </div>
  );
};

export default V2MockExamSetup;
