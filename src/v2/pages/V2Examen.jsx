import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { useParams, useHistory, useLocation } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import Auth from '../../modules/Auth';
import { showSnackbar } from '../../services/feedbackBus';
import {
  trackPracticeAnswerSubmitted,
  trackPracticeSessionCompleted,
} from '../../services/analyticsEvents';
import { useFeedback } from '../components/V2FeedbackProvider';
import V2AlertBanner from '../components/V2AlertBanner';
import '../styles/v2-theme.css';

const EMPTY_EXPLANATION_COPY = 'Esta pregunta aún no cuenta con explicación clínica.';

const buildAnswerFeedback = (response, currentQuestion, selected) => {
  const results = response?.data?.results;
  const result = Array.isArray(results)
    ? (results.find((item) => item?.question_id === currentQuestion.id && item?.answer_id === selected?.id)
      ?? results.find((item) => item?.question_id === currentQuestion.id))
    : null;
  const fallbackCorrect = Array.isArray(currentQuestion.answers)
    ? currentQuestion.answers.find((answer) => answer.is_correct)
    : null;

  if (result) {
    const isCorrect = typeof result.is_correct === 'boolean'
      ? result.is_correct
      : (typeof selected?.is_correct === 'boolean' ? selected.is_correct : null);
    if (isCorrect === null) return null;
    const correctAnswer = result.correct_answer || result.correctAnswer || null;
    const chosenExplanation = typeof result.explanation === 'string' ? result.explanation : '';
    const correctExplanation = typeof correctAnswer?.explanation === 'string' ? correctAnswer.explanation : '';
    return {
      questionId: currentQuestion.id,
      answerId: selected?.id,
      isCorrect,
      explanation: chosenExplanation,
      correctAnswerId: correctAnswer?.id ?? fallbackCorrect?.id ?? null,
      correctAnswerText: correctAnswer?.text ?? fallbackCorrect?.text ?? '',
      pearlText: correctExplanation || (isCorrect ? chosenExplanation : '') || fallbackCorrect?.description || '',
      xpGain: isCorrect ? 50 : 10,
    };
  }

  if (typeof selected?.is_correct === 'boolean') {
    const isCorrect = selected.is_correct;
    const chosenExplanation = typeof selected?.description === 'string' ? selected.description : '';
    return {
      questionId: currentQuestion.id,
      answerId: selected?.id,
      isCorrect,
      explanation: chosenExplanation,
      correctAnswerId: fallbackCorrect?.id ?? null,
      correctAnswerText: fallbackCorrect?.text ?? '',
      pearlText: fallbackCorrect?.description || (isCorrect ? chosenExplanation : ''),
      xpGain: isCorrect ? 50 : 10,
    };
  }

  return null;
};

const parseStudyMode = (search) => {
  const raw = new URLSearchParams(search).get('modo');
  return raw && raw.trim().toLowerCase() === 'simulacro' ? 'simulacro' : 'aprendizaje';
};

const V2Examen = () => {
  const { identificador } = useParams();
  const location = useLocation();
  const categoryId = new URLSearchParams(location.search).get('category_id');
  const studyMode = parseStudyMode(location.search);
  const isSimulacroMode = studyMode === 'simulacro';
  const history = useHistory();
  const { confirm } = useFeedback();
  
  // Core state
  const [caso, setCaso] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [noPublishedCases, setNoPublishedCases] = useState(false);
  
  // Session state
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [gradedAnswers, setGradedAnswers] = useState({});
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [xpEarned, setXpEarned] = useState(0);
  const [totalXp, setTotalXp] = useState(0);
  
  // Timer state
  const [timeElapsed, setTimeElapsed] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const timerRef = useRef(null);
  const submittingRef = useRef(false);
  const loadRequestIdRef = useRef(0);
  const isMountedRef = useRef(true);
  const exitDialogOpenRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      loadRequestIdRef.current += 1;
    };
  }, []);
  
  // User info for future features (user id used in session summary navigation)
  const user = Auth.getUserInfo();

  // Timer effect
  useEffect(() => {
    if (isTimerRunning) {
      timerRef.current = setInterval(() => {
        setTimeElapsed(prev => prev + 1);
      }, 1000);
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [isTimerRunning]);

  // Format time as MM:SS
  const formatTime = useCallback((seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, []);

  // Load case
  const loadCaso = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    submittingRef.current = false;
    setLoading(true);
    setError(null);
    setNoPublishedCases(false);
    setCaso(null);
    setSelectedAnswers({});
    setShowFeedback(false);
    setFeedback(null);
    setGradedAnswers({});
    setSubmittingAnswer(false);
    setSubmitError(null);
    setCurrentQuestionIndex(0);
    setXpEarned(0);
    setTotalXp(0);
    setTimeElapsed(0);
    setIsTimerRunning(false);

    try {
      const res = identificador === 'random'
        ? await ExamService.loadRandomCaso(categoryId)
        : await ExamService.getCaso(identificador);

      if (!isMountedRef.current || loadRequestIdRef.current !== requestId) return;

      setCaso(res.data);
      setIsTimerRunning(true);
    } catch (err) {
      if (!isMountedRef.current || loadRequestIdRef.current !== requestId) return;
      setCaso(null);
      if (err?.message === ExamService.NO_CLINICAL_CASES_MESSAGE) {
        setNoPublishedCases(true);
        setError(null);
      } else {
        console.error('Error loading case:', { status: err?.response?.status ?? 'network_error' });
        setError('Ocurrió un problema inesperado al cargar el contenido. Revisa tu conexión e intenta de nuevo.');
      }
    } finally {
      if (isMountedRef.current && loadRequestIdRef.current === requestId) {
        setLoading(false);
      }
    }
  }, [identificador, categoryId]);

  useEffect(() => {
    loadCaso();

    return () => {
      loadRequestIdRef.current += 1;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [loadCaso]);

  // Handle answer selection
  const handleSelectAnswer = useCallback((questionIndex, answerIndex) => {
    if (showFeedback || submittingAnswer) return;

    setSelectedAnswers(prev => ({
      ...prev,
      [questionIndex]: answerIndex
    }));
    setSubmitError(null);
  }, [showFeedback, submittingAnswer]);

  // Handle answer submission: grade and show feedback from the server response.
  const handleSubmitAnswer = useCallback(async () => {
    const selectedAnswer = selectedAnswers[currentQuestionIndex];
    if (selectedAnswer === undefined || !caso || submittingRef.current || exitDialogOpenRef.current) return;

    const currentQuestion = caso.questions[currentQuestionIndex];
    const selected = currentQuestion?.answers?.[selectedAnswer];
    if (!currentQuestion || !selected) return;

    submittingRef.current = true;
    setSubmittingAnswer(true);
    setSubmitError(null);
    try {
      const response = await ExamService.sendAnswers({
        user_answers: [{ question_id: currentQuestion.id, answer_id: selected.id }],
      });
      const nextFeedback = buildAnswerFeedback(response, currentQuestion, selected);
      if (!nextFeedback) {
        throw new Error('La respuesta no incluye resultado de calificación.');
      }
      const nextGradedAnswers = { ...gradedAnswers, [currentQuestion.id]: nextFeedback };
      const nextTotalXp = totalXp + nextFeedback.xpGain;
      setGradedAnswers(nextGradedAnswers);
      setXpEarned(prev => prev + nextFeedback.xpGain);
      setTotalXp(nextTotalXp);
      trackPracticeAnswerSubmitted({
        mode: studyMode,
        isCorrect: nextFeedback.isCorrect,
      });

      if (isSimulacroMode) {
        if (currentQuestionIndex < caso.questions.length - 1) {
          setCurrentQuestionIndex(prev => prev + 1);
          setFeedback(null);
          setShowFeedback(false);
        } else {
          setIsTimerRunning(false);
          trackPracticeSessionCompleted({
            mode: 'simulacro',
            totalQuestions: caso.questions.length,
            correctAnswers: Object.values(nextGradedAnswers).filter((item) => item?.isCorrect).length,
            timeElapsedSeconds: timeElapsed,
          });
          history.push({
            pathname: '/simulacro/resumen',
            state: {
              casoId: caso.id,
              totalQuestions: caso.questions.length,
              correctAnswers: Object.values(nextGradedAnswers).filter((item) => item?.isCorrect).length,
              xpEarned: nextTotalXp,
              timeElapsed,
              userId: user?.id,
              modo: 'simulacro',
            }
          });
        }
      } else {
        setFeedback(nextFeedback);
        setShowFeedback(true);
        setIsTimerRunning(false);
      }
    } catch (err) {
      console.error('Error sending answer:', err);
      setSubmitError('No se pudo registrar tu respuesta. Revisa tu conexión e intenta de nuevo.');
    } finally {
      submittingRef.current = false;
      setSubmittingAnswer(false);
    }
  }, [selectedAnswers, currentQuestionIndex, caso, gradedAnswers, totalXp, isSimulacroMode, studyMode, timeElapsed, user, history]);

  // Handle next question / finish
  const handleNext = useCallback(() => {
    if (currentQuestionIndex < caso.questions.length - 1) {
      setCurrentQuestionIndex(prev => prev + 1);
      setShowFeedback(false);
      setFeedback(null);
      setSubmitError(null);
      setIsTimerRunning(true);
    } else {
      trackPracticeSessionCompleted({
        mode: studyMode,
        totalQuestions: caso.questions.length,
        correctAnswers: Object.values(gradedAnswers).filter((item) => item?.isCorrect).length,
        timeElapsedSeconds: timeElapsed,
      });
      // Navigate to session summary using server-graded results.
      history.push({
        pathname: '/simulacro/resumen',
        state: {
          casoId: caso.id,
          totalQuestions: caso.questions.length,
          correctAnswers: Object.values(gradedAnswers).filter((item) => item?.isCorrect).length,
          xpEarned: totalXp,
          timeElapsed,
          userId: user?.id
        }
      });
    }
  }, [currentQuestionIndex, caso, gradedAnswers, totalXp, studyMode, timeElapsed, user, history]);

  // Skip / Exit session
  const handleExit = useCallback(async () => {
    if (exitDialogOpenRef.current || submittingRef.current) return;

    const hasActiveProgress =
      isSimulacroMode ||
      currentQuestionIndex > 0 ||
      Object.keys(selectedAnswers).length > 0 ||
      Object.keys(gradedAnswers).length > 0;

    if (!hasActiveProgress) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      history.push('/dashboard');
      return;
    }

    const wasTimerRunning = isTimerRunning;
    exitDialogOpenRef.current = true;
    if (wasTimerRunning) {
      setIsTimerRunning(false);
    }

    try {
      const confirmed = await confirm({
        title: '¿Salir de la sesión?',
        text: 'Perderás el progreso del caso actual si sales ahora.',
        confirmText: 'Salir de la sesión',
        cancelText: 'Seguir practicando',
        destructive: true,
      });

      if (!isMountedRef.current) return;

      if (confirmed) {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        history.push('/dashboard');
      } else if (wasTimerRunning) {
        setIsTimerRunning(true);
      }
    } finally {
      exitDialogOpenRef.current = false;
    }
  }, [
    confirm,
    currentQuestionIndex,
    gradedAnswers,
    history,
    isSimulacroMode,
    isTimerRunning,
    selectedAnswers,
  ]);

  // Keyboard shortcuts: listener único montado una vez; el layout effect actualiza el handler
  // en cada commit antes de pintar o recibir la siguiente tecla, sin ventana de handler obsoleto.
  const keyHandlerRef = useRef(null);
  useLayoutEffect(() => {
    keyHandlerRef.current = (e) => {
      if (exitDialogOpenRef.current) return;
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      if (loading || !caso) return;

      const currentQuestion = caso?.questions?.[currentQuestionIndex];
      if (!currentQuestion) return;

      const key = e.key.toLowerCase();

      // Select answer options (1-4 or A-D)
      if (!showFeedback && !submittingAnswer) {
        const optionKeys = ['1', '2', '3', '4'];
        const alphaKeys = ['a', 'b', 'c', 'd'];

        let index = -1;
        if (optionKeys.includes(key)) {
          index = optionKeys.indexOf(key);
        } else if (alphaKeys.includes(key)) {
          index = alphaKeys.indexOf(key);
        }

        if (index !== -1 && index < currentQuestion.answers.length) {
          handleSelectAnswer(currentQuestionIndex, index);
        }
      }

      // Submit or Next (Enter)
      if (key === 'enter') {
        if (!showFeedback) {
          if (selectedAnswers[currentQuestionIndex] !== undefined) {
            handleSubmitAnswer();
          }
        } else {
          handleNext();
        }
      }
    };
  });

  useLayoutEffect(() => {
    const handleKeyDown = (e) => keyHandlerRef.current?.(e);
    window.addEventListener('keydown', handleKeyDown, { passive: true });
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (loading) {
    return (
      <div className='v2-center-state v2-min-h-60vh' role='status' aria-live='polite' aria-label='Cargando caso clínico'>
        <div className='v2-card-tonal v2-flex-align-center v2-gap-16' style={{ padding: '24px 48px' }}>
          <i className='material-icons v2-text-primary' style={{ fontSize: '32px' }}>quiz</i>
          <span className='v2-headline-medium'>Cargando caso...</span>
        </div>
        <div className='v2-linear-progress' role='progressbar' aria-label='Cargando caso clínico' style={{ width: '300px', height: '8px' }}>
          <div className='v2-linear-progress-bar' style={{ width: '60%', animation: 'v2-loading 1.5s ease-in-out infinite' }}></div>
        </div>
      </div>
    );
  }

  if (!caso) {
    if (noPublishedCases) {
      return (
        <div className='v2-center-state v2-min-h-60vh v2-gap-16' role='status' aria-live='polite'>
          <i className='material-icons v2-text-primary' style={{ fontSize: '64px' }} aria-hidden='true'>menu_book</i>
          <h2 className='v2-title-large'>Aún no hay casos clínicos publicados</h2>
          <p className='v2-body-large v2-opacity-70'>
            Estamos revisando los casos antes de publicarlos. Mientras tanto puedes repasar flashcards o explorar la biblioteca.
          </p>
          <button className='v2-btn-filled' onClick={() => history.push('/dashboard')}>
            Volver al Inicio
          </button>
        </div>
      );
    }
    return (
      <div className='v2-center-state v2-min-h-60vh' role='alert' aria-live='assertive'>
        <section className='v2-card v2-recovery-card'>
          <div className='v2-recovery-badge' aria-hidden='true'>
            <i className='material-icons'>error_outline</i>
          </div>
          <h2 className='v2-headline-small v2-m-0'>No se pudo cargar el caso</h2>
          <p className='v2-body-large v2-opacity-70 v2-m-0'>
            {error || 'Ocurrió un problema inesperado al cargar el contenido. Revisa tu conexión e intenta de nuevo.'}
          </p>
          <div className='v2-recovery-actions'>
            <button type='button' className='v2-btn-filled' onClick={loadCaso}>
              <i className='material-icons' aria-hidden='true'>refresh</i>
              Reintentar
            </button>
            <button type='button' className='v2-btn-tonal' onClick={() => history.push('/dashboard')}>
              <i className='material-icons' aria-hidden='true'>home</i>
              Volver al Inicio
            </button>
          </div>
        </section>
      </div>
    );
  }

  const currentQuestion = caso?.questions?.[currentQuestionIndex];

  // Guard: if no question at current index, show error
  if (!currentQuestion) {
    return (
      <div className='v2-center-state v2-min-h-60vh v2-gap-16' role='alert' aria-live='assertive'>
        <i className='material-icons v2-text-primary' style={{ fontSize: '64px' }}>error_outline</i>
        <h2 className='v2-title-large'>Este caso no tiene preguntas</h2>
        <button className='v2-btn-filled' onClick={() => history.push('/dashboard')}>
          Volver al Inicio
        </button>
      </div>
    );
  }
  
  const selectedAnswer = selectedAnswers[currentQuestionIndex];
  const isCurrentCorrect = Boolean(feedback?.isCorrect);
  const correctAnswerId = feedback?.correctAnswerId ?? null;
  const pearlText = feedback?.pearlText || '';

  return (
    <div className='v2-page-container'>
      {/* Session Header */}
      <div className='v2-card-tonal v2-flex-justify-between v2-flex-align-center v2-mb-24' style={{ padding: '12px 24px', flexWrap: 'wrap' }}>
        <div className='v2-flex-align-center v2-gap-12'>
          <span className='v2-label-large v2-text-primary'>Sesión Activa</span>
          <span className='v2-badge v2-badge-primary'>
            {isSimulacroMode ? 'Simulacro (Con tiempo)' : 'Aprendizaje'}
          </span>
          {error && (
            <span className='v2-label-large v2-badge-tertiary' style={{ borderRadius: '12px' }}>
              {error}
            </span>
          )}
        </div>
        
        <div className='v2-flex-align-center' style={{ gap: '20px' }}>
          {!isSimulacroMode && (
            <div className='v2-flex-align-center v2-gap-4' aria-label={`XP ganado: ${xpEarned}`}>
              <i className='material-icons v2-text-primary' style={{ fontSize: '18px' }} aria-hidden='true'>bolt</i>
              <span className='v2-label-large'>+{xpEarned} XP</span>
            </div>
          )}
          
          <div className='v2-flex-align-center v2-gap-4' aria-label={`Tiempo transcurrido: ${formatTime(timeElapsed)}`}>
            <i className='material-icons' style={{ fontSize: '18px', color: timeElapsed > 300 ? 'var(--md-sys-color-error)' : 'inherit' }} aria-hidden='true'>timer</i>
            <span className='v2-label-large' style={{ 
              color: timeElapsed > 300 ? 'var(--md-sys-color-error)' : 'inherit',
              fontWeight: timeElapsed > 300 ? 'bold' : 'normal'
            }}>
              {formatTime(timeElapsed)}
            </span>
          </div>
          
          <div className='v2-flex-align-center v2-gap-4' aria-label={`Pregunta ${currentQuestionIndex + 1} de ${caso.questions.length}`}>
            <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>help_outline</i>
            <span className='v2-label-large'>{currentQuestionIndex + 1}/{caso.questions.length}</span>
          </div>
        </div>
      </div>

      {/* Case Text */}
      <section className='v2-card v2-card-elevated v2-mb-32'>
        <div className='v2-flex-justify-between' style={{ alignItems: 'flex-start', marginBottom: '16px' }}>
          <h2 className='v2-title-large v2-text-primary'>
            {caso.name || 'Caso Clínico'}
          </h2>
          <button
            type='button'
            className='v2-btn-tonal'
            style={{ padding: '8px 16px' }}
            onClick={handleExit}
            disabled={submittingAnswer}
            aria-label='Salir de la sesión'
          >
            <i className='material-icons' aria-hidden='true'>close</i>
            Salir
          </button>
        </div>
        <p className='v2-body-large' style={{ lineHeight: '1.8' }}>
          {caso.description}
        </p>
      </section>

      {/* Question */}
      <section className='v2-card v2-p-32'>
        <div className='v2-flex-justify-between v2-flex-align-center v2-mb-24'>
          <p className='v2-title-large v2-text-semibold v2-m-0'>
            {currentQuestion.text}
          </p>
          {showFeedback && (
            <div 
              className='v2-card-tonal' 
              role='status'
              aria-live='polite'
              style={{ 
                padding: '8px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: isCurrentCorrect 
                  ? 'var(--md-sys-color-primary-container)' 
                  : 'var(--md-sys-color-error-container)'
              }}
            >
              <i className='material-icons' style={{ 
                color: isCurrentCorrect 
                  ? 'var(--md-sys-color-primary)' 
                  : 'var(--md-sys-color-error)'
              }} aria-hidden='true'>
                {isCurrentCorrect ? 'check_circle' : 'cancel'}
              </i>
              <span className='v2-label-large'>
                {isCurrentCorrect ? 'Correcto' : 'Incorrecto'}
              </span>
              <span className='v2-label-large'>
                {isCurrentCorrect ? '+50 XP' : '+10 XP'}
              </span>
            </div>
          )}
        </div>

        {/* Answer Options */}
        <div className='v2-flex-col v2-gap-12'>
          {currentQuestion.answers.map((resp, rIdx) => {
            const isSelected = selectedAnswer === rIdx;
            const isCorrectAnswer = correctAnswerId != null
              ? resp.id === correctAnswerId
              : Boolean(resp.is_correct);
            
            let borderColor = 'var(--md-sys-color-outline-variant)';
            let bgColor = 'transparent';
            let iconBg = 'var(--md-sys-color-surface-variant)';
            let iconColor = 'inherit';
            let iconContent = String.fromCharCode(65 + rIdx);
            let opacity = 1;
            
            if (showFeedback) {
              if (isCorrectAnswer) {
                borderColor = 'var(--md-sys-color-primary)';
                bgColor = 'var(--md-sys-color-primary-container)';
                iconBg = 'var(--md-sys-color-primary)';
                iconColor = 'var(--md-sys-color-on-primary)';
                iconContent = '✓';
              } else if (isSelected) {
                borderColor = 'var(--md-sys-color-error)';
                bgColor = 'var(--md-sys-color-error-container)';
                iconBg = 'var(--md-sys-color-error)';
                iconColor = 'var(--md-sys-color-on-error)';
                iconContent = '✗';
              } else {
                opacity = 0.5;
              }
            } else if (isSelected) {
              borderColor = 'var(--md-sys-color-primary)';
              bgColor = 'var(--md-sys-color-primary-container)';
              iconBg = 'var(--md-sys-color-primary)';
              iconColor = 'var(--md-sys-color-on-primary)';
            }
            
            const shortcut = rIdx + 1;
            return (
              <button
                key={rIdx}
                onClick={() => !showFeedback && !submittingAnswer && handleSelectAnswer(currentQuestionIndex, rIdx)}
                disabled={showFeedback || submittingAnswer}
                className='v2-card-outlined'
                aria-label={`Opción ${String.fromCharCode(65 + rIdx)} (atajo: ${shortcut}): ${resp.text}${showFeedback ? (isCorrectAnswer ? ' - Correcta' : (isSelected ? ' - Incorrecta' : '')) : ''}`}
                title={`Atajo: ${shortcut} o ${String.fromCharCode(65 + rIdx)}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  textAlign: 'left',
                  cursor: showFeedback ? 'default' : 'pointer',
                  borderColor,
                  backgroundColor: bgColor,
                  opacity,
                  width: '100%',
                  padding: '16px',
                  transition: 'all 0.2s ease'
                }}
              >
                <div className='v2-flex-col v2-flex-align-center v2-flex-shrink-0' style={{ marginRight: '16px' }}>
                  <span style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    backgroundColor: iconBg,
                    color: iconColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 'bold',
                    fontSize: '14px'
                  }}>
                    {iconContent}
                  </span>
                  {!showFeedback && (
                    <span className='v2-label-small v2-opacity-50' style={{ marginTop: '4px', fontSize: '10px' }}>
                      [{shortcut}]
                    </span>
                  )}
                </div>
                <span className='v2-body-large'>{resp.text}</span>
              </button>
            );
          })}
        </div>

        {/* Action Buttons */}
        <div className='v2-mt-40'>
          {!showFeedback ? (
            <div className='v2-text-right'>
              {submitError && (
                <V2AlertBanner
                  variant='error'
                  message={submitError}
                  onRetry={handleSubmitAnswer}
                  retryDisabled={submittingAnswer || selectedAnswer === undefined}
                  className='v2-mb-16'
                />
              )}
              <button
                className='v2-btn-filled v2-btn-h-56'
                style={{ padding: '0 40px' }}
                onClick={handleSubmitAnswer}
                disabled={selectedAnswer === undefined || submittingAnswer}
                aria-label='Confirmar respuesta (atajo: Enter)'
                title='Atajo: Enter'
              >
                {submittingAnswer ? 'Enviando respuesta…' : 'Confirmar Respuesta'}{' '}
                {!submittingAnswer && (
                  <span className='v2-opacity-50' style={{ fontSize: '0.8em', marginLeft: '4px' }}>[Enter]</span>
                )}
                <i className='material-icons' aria-hidden='true'>check_circle</i>
              </button>
              {selectedAnswer === undefined && (
                <p className='v2-label-large v2-mt-8 v2-opacity-60'>
                  Selecciona una respuesta para continuar
                </p>
              )}
            </div>
          ) : (
            <div>
              {/* Medical Pearl */}
              <div className='v2-card-outlined v2-bg-tertiary-container v2-mb-24' style={{ padding: '24px', border: 'none' }}>
                <div className='v2-flex-justify-between v2-flex-align-center v2-mb-12'>
                  <h4 className='v2-title-large v2-flex-align-center v2-gap-8 v2-m-0'>
                    <i className='material-icons' aria-hidden='true'>lightbulb</i>
                    <span>Perla Médica</span>
                  </h4>
                  {pearlText && (
                    <button
                      className='v2-btn-icon'
                      onClick={() => {
                        navigator.clipboard.writeText(pearlText)
                          .then(() => showSnackbar('Perla copiada al portapapeles', { variant: 'success' }))
                          .catch(() => showSnackbar('Error al copiar al portapapeles', { variant: 'error' }));
                      }}
                      aria-label='Copiar perla médica'
                      title='Copiar perla médica'
                    >
                      <i className='material-icons' style={{ fontSize: '20px' }}>content_copy</i>
                    </button>
                  )}
                </div>
                {feedback?.correctAnswerText && (
                  <p className='v2-body-large v2-mb-12'>
                    <strong>Respuesta correcta:</strong> {feedback.correctAnswerText}
                  </p>
                )}
                {!feedback?.isCorrect && feedback?.explanation && (
                  <p className='v2-body-medium v2-opacity-80 v2-mb-12'>
                    <strong>Tu respuesta:</strong> {feedback.explanation}
                  </p>
                )}
                <p className='v2-body-large v2-line-height-relaxed'>
                  {pearlText || EMPTY_EXPLANATION_COPY}
                </p>
              </div>

              <div className='v2-flex v2-gap-12' style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                {currentQuestionIndex < caso.questions.length - 1 && (
                  <button
                    className='v2-btn-filled v2-btn-h-56'
                    style={{ padding: '0 40px' }}
                    onClick={handleNext}
                    aria-label='Siguiente pregunta (atajo: Enter)'
                    title='Atajo: Enter'
                  >
                    Siguiente <span className='v2-opacity-50' style={{ fontSize: '0.8em', marginLeft: '4px' }}>[Enter]</span>
                    <i className='material-icons' aria-hidden='true'>arrow_forward</i>
                  </button>
                )}
                {currentQuestionIndex === caso.questions.length - 1 && (
                  <button
                    className='v2-btn-filled v2-btn-h-56'
                    style={{ padding: '0 40px' }}
                    onClick={handleNext}
                    aria-label='Ver resumen de sesión (atajo: Enter)'
                    title='Atajo: Enter'
                  >
                    Ver Resumen <span className='v2-opacity-50' style={{ fontSize: '0.8em', marginLeft: '4px' }}>[Enter]</span>
                    <i className='material-icons' aria-hidden='true'>emoji_events</i>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Progress Indicator */}
      <div className='v2-flex v2-flex-justify-center v2-gap-8 v2-mt-24'>
        {caso.questions.map((_, qIdx) => (
          <div
            key={qIdx}
            style={{
              width: qIdx === currentQuestionIndex ? '24px' : '8px',
              height: '8px',
              borderRadius: '4px',
              backgroundColor: qIdx < currentQuestionIndex 
                ? 'var(--md-sys-color-primary)' 
                : qIdx === currentQuestionIndex 
                  ? 'var(--md-sys-color-secondary)' 
                  : 'var(--md-sys-color-surface-variant)',
              transition: 'all 0.3s ease'
            }}
            aria-label={`Pregunta ${qIdx + 1}${qIdx < currentQuestionIndex ? ' - respondida' : qIdx === currentQuestionIndex ? ' - actual' : ''}`}
          />
        ))}
      </div>
    </div>
  );
};

export default V2Examen;