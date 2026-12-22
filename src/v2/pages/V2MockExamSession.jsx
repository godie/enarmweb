import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useHistory, useLocation } from 'react-router-dom';
import UserExamService from '../../services/UserExamService';
import Auth from '../../modules/Auth';
import '../styles/v2-theme.css';

const LOW_TIME_WARNING_SECONDS = 300;

const formatTime = (seconds) => {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const normalizeDraftAnswers = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.entries(raw).reduce((acc, [eqId, answerId]) => {
    if (answerId != null && answerId !== '') {
      acc[Number(eqId)] = Number(answerId);
    }
    return acc;
  }, {});
};

const buildFallbackResults = (userExam, examQuestions) => {
  const answersByEq = new Map();
  if (Array.isArray(userExam?.user_exam_answers)) {
    userExam.user_exam_answers.forEach((uea) => {
      answersByEq.set(Number(uea.exam_question_id), uea);
    });
  }

  return examQuestions.map((eq, index) => {
    const uea = answersByEq.get(Number(eq.id));
    const options = Array.isArray(eq.question?.answers) ? eq.question.answers : [];
    const selectedAnswer = uea ? options.find((a) => Number(a.id) === Number(uea.answer_id)) : null;
    const correctAnswer = options.find((a) => a.is_correct) || null;
    const explanation = correctAnswer?.description || selectedAnswer?.description || '';
    const isCorrect = uea ? Boolean(uea.is_correct ?? selectedAnswer?.is_correct) : false;

    return {
      exam_question_id: eq.id,
      question_id: eq.question?.id,
      position: eq.position ?? index + 1,
      question_text: eq.question?.text || '',
      category_name: eq.question?.category?.name || userExam?.exam?.category?.name || null,
      selected_answer_id: uea?.answer_id ?? null,
      selected_answer_text: selectedAnswer?.text || null,
      correct_answer_id: correctAnswer?.id ?? null,
      correct_answer_text: correctAnswer?.text || null,
      is_correct: isCorrect,
      unanswered: !uea,
      points_earned: uea?.points_earned ?? (isCorrect ? (Number(eq.points) || 1) : 0),
      points: Number(eq.points) || 1,
      explanation,
    };
  });
};

const V2MockExamSession = () => {
  const { id } = useParams();
  const history = useHistory();
  const location = useLocation();

  const [userExam, setUserExam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Active session state
  const [answers, setAnswers] = useState({});
  const [flaggedIds, setFlaggedIds] = useState(() => new Set());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeElapsed, setTimeElapsed] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [paletteFilter, setPaletteFilter] = useState('all');

  // Persistence & modal state
  const [saveStatus, setSaveStatus] = useState('idle'); // idle | saving | saved | error
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [showExitDialog, setShowExitDialog] = useState(false);
  const [showFinishDialog, setShowFinishDialog] = useState(false);

  // Completed review filter
  const [reviewFilter, setReviewFilter] = useState(
    location.state?.initialFilter === 'all' ? 'all' : 'errors'
  );

  // Refs for stable timers, auto-submit guard, and latest state
  const deadlineMsRef = useRef(null);
  const autoSubmittedRef = useRef(false);
  const exitingRef = useRef(false);
  const saveSeqRef = useRef(0);
  const latestStateRef = useRef({ answers: {}, flaggedIds: new Set(), currentIndex: 0, timeElapsed: 0 });
  latestStateRef.current = { answers, flaggedIds, currentIndex, timeElapsed };

  const loadUserExam = useCallback(async () => {
    setLoading(true);
    setError(null);
    autoSubmittedRef.current = false;
    deadlineMsRef.current = null;
    try {
      const res = await UserExamService.getUserExam(id);
      const data = res?.data || null;
      setUserExam(data);

      if (data && data.status !== 'completed') {
        const questions = Array.isArray(data.exam?.exam_questions) ? data.exam.exam_questions : [];
        const hydratedAnswers = normalizeDraftAnswers(data.draft_answers);
        const hydratedFlags = new Set(
          Array.isArray(data.flagged_question_ids)
            ? data.flagged_question_ids.map((fid) => Number(fid))
            : []
        );
        const maxIdx = Math.max(0, questions.length - 1);
        const hydratedIndex = Math.min(Math.max(0, Number(data.current_question_index) || 0), maxIdx);
        const hydratedElapsed = Math.max(0, Number(data.elapsed_seconds) || 0);

        setAnswers(hydratedAnswers);
        setFlaggedIds(hydratedFlags);
        setCurrentIndex(hydratedIndex);
        setTimeElapsed(hydratedElapsed);
        setSaveStatus(
          Object.keys(hydratedAnswers).length > 0 || hydratedFlags.size > 0 || hydratedIndex > 0
            ? 'saved'
            : 'idle'
        );

        const timeLimitMins = Number(data.exam?.time_limit) || 0;
        if (timeLimitMins > 0) {
          let initialRemaining = null;
          if (typeof data.remaining_seconds === 'number' && !Number.isNaN(data.remaining_seconds)) {
            initialRemaining = Math.max(0, Math.floor(data.remaining_seconds));
          } else if (data.started_at) {
            const startedMs = new Date(data.started_at).getTime();
            const serverNowMs = data.server_time ? new Date(data.server_time).getTime() : Date.now();
            if (!Number.isNaN(startedMs)) {
              initialRemaining = Math.max(0, Math.ceil((startedMs + timeLimitMins * 60000 - serverNowMs) / 1000));
            }
          }
          if (initialRemaining === null) {
            initialRemaining = timeLimitMins * 60;
          }
          deadlineMsRef.current = Date.now() + initialRemaining * 1000;
          setRemainingSeconds(initialRemaining);
        } else {
          setRemainingSeconds(null);
        }
      }
    } catch (err) {
      console.error('Error loading mock exam session:', { status: err?.response?.status ?? 'network_error' });
      setError('No se pudo cargar el simulacro. Intenta de nuevo.');
      setUserExam(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadUserExam();
  }, [loadUserExam]);

  const exam = userExam?.exam;
  const examQuestions = useMemo(() => {
    const list = Array.isArray(exam?.exam_questions) ? exam.exam_questions : [];
    return [...list].sort((a, b) => (a.position || 0) - (b.position || 0));
  }, [exam]);

  const isTimed = Boolean(Number(exam?.time_limit) > 0);
  const isActiveSession = !loading && !error && userExam?.status === 'in_progress' && examQuestions.length > 0;

  const submitExam = useCallback(async (overrideAnswers) => {
    if (!examQuestions.length || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setShowFinishDialog(false);
    setShowExitDialog(false);

    const activeAnswers = overrideAnswers || latestStateRef.current.answers;
    try {
      const payload = examQuestions
        .filter((eq) => activeAnswers[eq.id] != null)
        .map((eq) => ({ exam_question_id: eq.id, answer_id: activeAnswers[eq.id] }));

      const res = await UserExamService.completeExam(id, payload);
      const data = res?.data || {};
      const maxScore = data.max_score ?? examQuestions.reduce((sum, eq) => sum + (Number(eq.points) || 1), 0);
      const score = data.score ?? data.user_exam?.score ?? 0;
      const correctAnswers = typeof data.correct_answers_count === 'number'
        ? data.correct_answers_count
        : undefined;
      const resolvedElapsed = typeof data.user_exam?.elapsed_seconds === 'number'
        ? data.user_exam.elapsed_seconds
        : latestStateRef.current.timeElapsed;
      const user = Auth.getUserInfo();

      exitingRef.current = true;
      history.push({
        pathname: '/simulacro/resumen',
        state: {
          userExamId: userExam?.id ?? id,
          examName: exam?.name || 'Simulacro',
          totalQuestions: examQuestions.length,
          score,
          maxScore,
          ...(correctAnswers !== undefined ? { correctAnswers } : {}),
          timeElapsed: resolvedElapsed,
          userId: user?.id,
        },
      });
    } catch (err) {
      console.error('Error completing mock exam:', { status: err?.response?.status ?? 'network_error' });
      setSubmitError(err?.response?.data?.error || 'No se pudo finalizar el simulacro. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  }, [examQuestions, submitting, id, userExam?.id, exam?.name, history]);

  const persistProgress = useCallback(async (nextAnswers, nextFlaggedSet, nextIndex) => {
    if (typeof UserExamService.saveProgress !== 'function') return;
    const seq = ++saveSeqRef.current;
    setSaveStatus('saving');

    try {
      const res = await UserExamService.saveProgress(id, {
        answers: nextAnswers,
        flagged_question_ids: Array.from(nextFlaggedSet),
        current_question_index: nextIndex,
        elapsed_seconds: latestStateRef.current.timeElapsed,
      });

      if (saveSeqRef.current !== seq) return;
      setSaveStatus('saved');

      const serverRemaining = res?.data?.remaining_seconds;
      if (typeof serverRemaining === 'number' && !Number.isNaN(serverRemaining) && isTimed) {
        deadlineMsRef.current = Date.now() + Math.max(0, serverRemaining) * 1000;
        setRemainingSeconds(Math.max(0, Math.floor(serverRemaining)));
      }
    } catch (err) {
      if (saveSeqRef.current !== seq) return;
      if (err?.response?.data?.expired && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        submitExam(nextAnswers);
        return;
      }
      console.error('Error saving mock exam progress:', { status: err?.response?.status ?? 'network_error' });
      setSaveStatus('error');
    }
  }, [id, isTimed, submitExam]);

  // Active timer: starts ONLY after exam loads in in_progress state
  useEffect(() => {
    if (!isActiveSession || submitting) return undefined;

    if (isTimed && (userExam?.expired || (remainingSeconds !== null && remainingSeconds <= 0))) {
      if (!autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        submitExam();
      }
      return undefined;
    }

    const timer = setInterval(() => {
      setTimeElapsed((prev) => prev + 1);
      if (isTimed && deadlineMsRef.current !== null) {
        const nextRemaining = Math.max(0, Math.ceil((deadlineMsRef.current - Date.now()) / 1000));
        setRemainingSeconds(nextRemaining);
        if (nextRemaining <= 0 && !autoSubmittedRef.current) {
          autoSubmittedRef.current = true;
          clearInterval(timer);
          submitExam();
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isActiveSession, submitting, isTimed, userExam?.expired, remainingSeconds, submitExam]);

  // Browser unload guard while active
  useEffect(() => {
    if (!isActiveSession) return undefined;
    const handleBeforeUnload = (e) => {
      if (exitingRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isActiveSession]);

  const currentQuestion = examQuestions[currentIndex];
  const selectedAnswerId = currentQuestion ? answers[currentQuestion.id] : undefined;
  const isCurrentFlagged = currentQuestion ? flaggedIds.has(currentQuestion.id) : false;

  const answeredCount = useMemo(
    () => examQuestions.filter((eq) => answers[eq.id] != null).length,
    [examQuestions, answers]
  );
  const unansweredCount = examQuestions.length - answeredCount;
  const flaggedCount = useMemo(
    () => examQuestions.filter((eq) => flaggedIds.has(eq.id)).length,
    [examQuestions, flaggedIds]
  );

  const selectAnswer = useCallback((answerId) => {
    if (!currentQuestion || submitting) return;
    const nextAnswers = { ...latestStateRef.current.answers, [currentQuestion.id]: answerId };
    setAnswers(nextAnswers);
    persistProgress(nextAnswers, latestStateRef.current.flaggedIds, latestStateRef.current.currentIndex);
  }, [currentQuestion, submitting, persistProgress]);

  const toggleFlag = useCallback(() => {
    if (!currentQuestion || submitting) return;
    const nextFlags = new Set(latestStateRef.current.flaggedIds);
    if (nextFlags.has(currentQuestion.id)) {
      nextFlags.delete(currentQuestion.id);
    } else {
      nextFlags.add(currentQuestion.id);
    }
    setFlaggedIds(nextFlags);
    persistProgress(latestStateRef.current.answers, nextFlags, latestStateRef.current.currentIndex);
  }, [currentQuestion, submitting, persistProgress]);

  const navigateToQuestion = useCallback((targetIndex) => {
    if (submitting) return;
    const clamped = Math.min(Math.max(0, targetIndex), Math.max(0, examQuestions.length - 1));
    if (clamped === latestStateRef.current.currentIndex) return;
    setCurrentIndex(clamped);
    persistProgress(latestStateRef.current.answers, latestStateRef.current.flaggedIds, clamped);
  }, [examQuestions.length, submitting, persistProgress]);

  const handleRequestFinish = useCallback(() => {
    if (!examQuestions.length || submitting) return;
    if (unansweredCount > 0) {
      setShowFinishDialog(true);
    } else {
      submitExam();
    }
  }, [examQuestions.length, submitting, unansweredCount, submitExam]);

  const handleConfirmExit = useCallback(async () => {
    exitingRef.current = true;
    setShowExitDialog(false);
    if (typeof UserExamService.saveProgress === 'function' && isActiveSession) {
      try {
        await UserExamService.saveProgress(id, {
          answers: latestStateRef.current.answers,
          flagged_question_ids: Array.from(latestStateRef.current.flaggedIds),
          current_question_index: latestStateRef.current.currentIndex,
          elapsed_seconds: latestStateRef.current.timeElapsed,
        });
      } catch {
        // Navigate safely even if final checkpoint fails
      }
    }
    history.push('/dashboard');
  }, [history, id, isActiveSession]);

  // Keyboard shortcuts matching practice mode + mock exam navigation & flag
  const keyHandlerRef = useRef(null);
  keyHandlerRef.current = (e) => {
    if (
      e.target?.tagName === 'INPUT' ||
      e.target?.tagName === 'TEXTAREA' ||
      e.target?.tagName === 'SELECT' ||
      e.target?.isContentEditable
    ) {
      return;
    }
    if (!isActiveSession || submitting) return;

    const key = e.key.toLowerCase();

    if (showExitDialog || showFinishDialog) {
      if (key === 'escape') {
        setShowExitDialog(false);
        setShowFinishDialog(false);
      }
      return;
    }

    const questionOptions = Array.isArray(currentQuestion?.question?.answers)
      ? currentQuestion.question.answers
      : [];

    const optionKeys = ['1', '2', '3', '4'];
    const alphaKeys = ['a', 'b', 'c', 'd'];
    let optIdx = -1;
    if (optionKeys.includes(key)) {
      optIdx = optionKeys.indexOf(key);
    } else if (alphaKeys.includes(key)) {
      optIdx = alphaKeys.indexOf(key);
    }

    if (optIdx !== -1 && optIdx < questionOptions.length) {
      selectAnswer(questionOptions[optIdx].id);
      return;
    }

    if (e.key === 'ArrowRight' || key === 'n') {
      if (currentIndex < examQuestions.length - 1) {
        navigateToQuestion(currentIndex + 1);
      }
      return;
    }

    if (e.key === 'ArrowLeft' || key === 'p') {
      if (currentIndex > 0) {
        navigateToQuestion(currentIndex - 1);
      }
      return;
    }

    if (key === 'm' || key === 'f') {
      toggleFlag();
      return;
    }

    if (key === 'escape') {
      setShowExitDialog(true);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => keyHandlerRef.current?.(e);
    window.addEventListener('keydown', handleKeyDown, { passive: true });
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (loading) {
    return (
      <div className='v2-center-state v2-min-h-60vh' role='status' aria-live='polite'>
        <i className='material-icons v2-text-primary' style={{ fontSize: '48px' }} aria-hidden='true'>quiz</i>
        <p className='v2-headline-medium'>Cargando simulacro...</p>
      </div>
    );
  }

  if (error || !userExam) {
    return (
      <div className='v2-center-state v2-min-h-60vh v2-gap-16' role='alert'>
        <i className='material-icons v2-text-primary' style={{ fontSize: '64px' }} aria-hidden='true'>error_outline</i>
        <h2 className='v2-title-large'>No se pudo cargar el simulacro</h2>
        <p className='v2-body-large v2-opacity-70'>{error}</p>
        <div className='v2-flex v2-gap-12'>
          <button type='button' className='v2-btn-filled' onClick={loadUserExam}>Reintentar</button>
          <button type='button' className='v2-btn-tonal' onClick={() => history.push('/dashboard')}>Volver al Inicio</button>
        </div>
      </div>
    );
  }

  if (userExam.status === 'completed') {
    const results = Array.isArray(userExam.results)
      ? userExam.results
      : buildFallbackResults(userExam, examQuestions);
    const totalQuestions = results.length;
    const correctCount = typeof userExam.correct_answers_count === 'number'
      ? userExam.correct_answers_count
      : results.filter((r) => r.is_correct).length;
    const incorrectCount = typeof userExam.incorrect_answers_count === 'number'
      ? userExam.incorrect_answers_count
      : totalQuestions - correctCount;
    const maxScore = userExam.max_score ?? results.reduce((sum, r) => sum + (Number(r.points) || 1), 0);
    const score = Number(userExam.score) || 0;
    const accuracy = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    const activeReviewFilter = incorrectCount === 0 ? 'all' : reviewFilter;
    const displayedResults = activeReviewFilter === 'errors'
      ? results.filter((r) => !r.is_correct)
      : results;

    return (
      <div className='v2-mock-session-page'>
        <section className='v2-card v2-mb-24'>
          <div className='v2-flex-justify-between v2-flex-align-center v2-flex-wrap v2-gap-16 v2-mb-20'>
            <div>
              <span className='v2-badge v2-mb-8'>Simulacro completado</span>
              <h1 className='v2-headline-medium v2-m-0'>{exam?.name || 'Este simulacro ya fue completado'}</h1>
              <p className='v2-body-medium v2-opacity-70 v2-mt-4 v2-mb-0'>
                Este simulacro ya fue completado. Revisa tus respuestas y las explicaciones médicas.
              </p>
            </div>
            <div className='v2-flex v2-gap-12 v2-flex-wrap'>
              <button type='button' className='v2-btn-tonal' onClick={() => history.push('/simulacro/setup')}>
                <i className='material-icons' aria-hidden='true'>quiz</i>
                Nuevo Simulacro
              </button>
              <button type='button' className='v2-btn-filled' onClick={() => history.push('/dashboard')}>
                <i className='material-icons' aria-hidden='true'>home</i>
                Volver al Inicio
              </button>
            </div>
          </div>

          <div className='v2-grid-auto-fit-sm v2-gap-16' style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            <div className='v2-card-outlined v2-p-16 v2-text-center'>
              <div className='v2-headline-medium v2-text-primary'>{score}/{maxScore}</div>
              <span className='v2-label-medium v2-opacity-70'>Puntaje</span>
            </div>
            <div className='v2-card-outlined v2-p-16 v2-text-center'>
              <div className='v2-headline-medium v2-text-primary'>{accuracy}%</div>
              <span className='v2-label-medium v2-opacity-70'>Precisión</span>
            </div>
            <div className='v2-card-outlined v2-p-16 v2-text-center'>
              <div className='v2-headline-medium v2-text-primary'>{correctCount}</div>
              <span className='v2-label-medium v2-opacity-70'>Correctas</span>
            </div>
            <div className='v2-card-outlined v2-p-16 v2-text-center'>
              <div className='v2-headline-medium v2-text-error'>{incorrectCount}</div>
              <span className='v2-label-medium v2-opacity-70'>Incorrectas / Sin responder</span>
            </div>
          </div>
        </section>

        {totalQuestions > 0 && (
          <section aria-label='Revisión de respuestas del simulacro'>
            <div className='v2-flex-justify-between v2-flex-align-center v2-flex-wrap v2-gap-12 v2-mb-16'>
              <h2 className='v2-title-large v2-m-0'>Revisión de Preguntas</h2>
              {incorrectCount > 0 && (
                <div className='v2-flex v2-gap-8' role='tablist' aria-label='Filtrar revisión'>
                  <button
                    type='button'
                    role='tab'
                    aria-selected={activeReviewFilter === 'errors'}
                    className={activeReviewFilter === 'errors' ? 'v2-btn-filled' : 'v2-btn-tonal'}
                    onClick={() => setReviewFilter('errors')}
                  >
                    Solo errores ({incorrectCount})
                  </button>
                  <button
                    type='button'
                    role='tab'
                    aria-selected={activeReviewFilter === 'all'}
                    className={activeReviewFilter === 'all' ? 'v2-btn-filled' : 'v2-btn-tonal'}
                    onClick={() => setReviewFilter('all')}
                  >
                    Todas ({totalQuestions})
                  </button>
                </div>
              )}
            </div>

            <div className='v2-flex-col v2-gap-16'>
              {displayedResults.map((item, idx) => (
                <article key={item.exam_question_id || idx} className='v2-card'>
                  <div className='v2-flex-justify-between v2-flex-align-center v2-flex-wrap v2-gap-8 v2-mb-12'>
                    <div className='v2-flex-align-center v2-gap-8'>
                      <span className='v2-title-medium'>Pregunta {item.position ?? idx + 1}</span>
                      {item.category_name && (
                        <span className='v2-mock-specialty-pill'>{item.category_name}</span>
                      )}
                    </div>
                    <span
                      className={`v2-badge ${item.is_correct ? 'v2-bg-primary-container v2-text-primary' : 'v2-bg-error-container v2-text-error'}`}
                    >
                      {item.is_correct ? 'Correcta' : item.unanswered ? 'Sin responder' : 'Incorrecta'}
                    </span>
                  </div>

                  <p className='v2-body-large v2-text-semibold v2-mb-16'>{item.question_text}</p>

                  <div className='v2-flex-col v2-gap-8 v2-mb-16'>
                    <div
                      className={`v2-card-tonal v2-flex-align-center v2-gap-12 ${item.is_correct ? 'v2-bg-primary-container' : 'v2-bg-error-container'}`}
                    >
                      <i className='material-icons' aria-hidden='true' style={{ fontSize: '20px' }}>
                        {item.is_correct ? 'check_circle' : 'cancel'}
                      </i>
                      <span className='v2-body-medium'>
                        Tu respuesta: <strong>{item.unanswered ? 'Sin responder' : (item.selected_answer_text || 'Sin responder')}</strong>
                      </span>
                    </div>

                    {!item.is_correct && item.correct_answer_text && (
                      <div className='v2-card-tonal v2-bg-primary-container v2-flex-align-center v2-gap-12'>
                        <i className='material-icons v2-text-primary' aria-hidden='true' style={{ fontSize: '20px' }}>
                          check_circle
                        </i>
                        <span className='v2-body-medium'>
                          Respuesta correcta: <strong>{item.correct_answer_text}</strong>
                        </span>
                      </div>
                    )}
                  </div>

                  <div className='v2-border-top v2-pt-12'>
                    <h3 className='v2-label-large v2-text-primary v2-mb-4'>
                      <i className='material-icons' aria-hidden='true' style={{ fontSize: '16px', verticalAlign: 'middle', marginRight: '4px' }}>
                        lightbulb
                      </i>
                      Explicación
                    </h3>
                    <p className='v2-body-medium v2-opacity-80 v2-m-0'>
                      {item.explanation || 'Próximamente'}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className='v2-center-state v2-min-h-60vh v2-gap-16' role='alert'>
        <i className='material-icons v2-text-primary' style={{ fontSize: '64px' }} aria-hidden='true'>error_outline</i>
        <h2 className='v2-title-large'>Este simulacro no tiene preguntas. Próximamente.</h2>
        <button type='button' className='v2-btn-filled' onClick={() => history.push('/dashboard')}>Volver al Inicio</button>
      </div>
    );
  }

  const question = currentQuestion.question;
  const options = Array.isArray(question?.answers) ? question.answers : [];
  const specialtyName = question?.category?.name || exam?.category?.name || null;
  const isLowTime = isTimed && remainingSeconds !== null && remainingSeconds <= LOW_TIME_WARNING_SECONDS;

  const filteredPaletteQuestions = examQuestions
    .map((eq, index) => ({ eq, index }))
    .filter(({ eq }) => {
      if (paletteFilter === 'unanswered') return answers[eq.id] == null;
      if (paletteFilter === 'flagged') return flaggedIds.has(eq.id);
      return true;
    });

  return (
    <div className='v2-mock-session-page'>
      {/* Top Session Bar */}
      <header className='v2-mock-session-topbar'>
        <div className='v2-mock-session-brand'>
          <span className='v2-mock-session-brand-icon' aria-hidden='true'>
            <i className='material-icons' style={{ fontSize: '20px' }}>medical_services</i>
          </span>
          <h1 className='v2-mock-session-title'>{exam?.name || 'Simulacro'}</h1>
          {saveStatus === 'saved' && (
            <span className='v2-mock-save-pill' role='status' aria-live='polite'>
              <i className='material-icons' style={{ fontSize: '15px' }} aria-hidden='true'>cloud_done</i>
              Guardado en servidor
            </span>
          )}
          {saveStatus === 'saving' && (
            <span className='v2-mock-save-pill' role='status' aria-live='polite'>
              <i className='material-icons' style={{ fontSize: '15px' }} aria-hidden='true'>sync</i>
              Guardando...
            </span>
          )}
          {saveStatus === 'error' && (
            <button
              type='button'
              className='v2-mock-save-pill v2-mock-save-pill--error'
              onClick={() => persistProgress(answers, flaggedIds, currentIndex)}
            >
              <i className='material-icons' style={{ fontSize: '15px' }} aria-hidden='true'>cloud_off</i>
              Sin guardar — reintentar
            </button>
          )}
        </div>

        <div className='v2-mock-session-metrics'>
          <div
            className={`v2-mock-timer ${isLowTime ? 'v2-mock-timer--warning' : ''}`}
            role={isLowTime ? 'alert' : undefined}
            aria-label={
              isTimed
                ? `Tiempo restante ${formatTime(remainingSeconds)}`
                : `Tiempo transcurrido ${formatTime(timeElapsed)}`
            }
          >
            <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>timer</i>
            <span className='v2-label-medium'>
              {isTimed ? 'Tiempo restante' : 'Tiempo'}
            </span>
            <span data-testid='mock-exam-timer'>
              {isTimed ? formatTime(remainingSeconds) : formatTime(timeElapsed)}
            </span>
          </div>
          <span className='v2-mock-metrics-divider' aria-hidden='true' />
          <span className='v2-label-large'>
            Pregunta <strong>{currentIndex + 1}</strong> de {examQuestions.length}
          </span>
        </div>

        <button
          type='button'
          className='v2-btn-tonal'
          style={{ padding: '8px 16px' }}
          onClick={() => setShowExitDialog(true)}
        >
          <i className='material-icons' aria-hidden='true'>close</i>
          Salir
        </button>
      </header>

      {/* Main Two-Column Workspace */}
      <div className='v2-mock-session-grid'>
        {/* Left Primary Column */}
        <section className='v2-mock-question-card' aria-label={`Pregunta ${currentIndex + 1}`}>
          <div className='v2-mock-question-header'>
            <div className='v2-flex-align-center v2-gap-12 v2-flex-wrap'>
              <h2 className='v2-headline-medium v2-m-0'>Pregunta {currentIndex + 1}</h2>
              {specialtyName && (
                <span className='v2-mock-specialty-pill'>{specialtyName}</span>
              )}
            </div>

            <button
              type='button'
              aria-pressed={isCurrentFlagged}
              className={`v2-mock-flag-btn ${isCurrentFlagged ? 'v2-mock-flag-btn--active' : ''}`}
              onClick={toggleFlag}
              title='Atajo: M'
            >
              <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>
                {isCurrentFlagged ? 'bookmark' : 'bookmark_border'}
              </i>
              <span>Marcar para revisar</span>
            </button>
          </div>

          <p className='v2-body-large v2-m-0' style={{ lineHeight: 1.7 }}>
            {question?.text}
          </p>

          <div className='v2-flex-col v2-gap-12' role='radiogroup' aria-label='Opciones de respuesta'>
            {options.map((answer, index) => {
              const selected = selectedAnswerId === answer.id;
              const letter = String.fromCharCode(65 + index);
              return (
                <button
                  key={answer.id}
                  type='button'
                  role='radio'
                  aria-checked={selected}
                  onClick={() => selectAnswer(answer.id)}
                  aria-label={`Opción ${letter}: ${answer.text}`}
                  className={`v2-mock-option-btn ${selected ? 'v2-mock-option-btn--selected' : ''}`}
                >
                  <div className='v2-flex-align-center v2-gap-12'>
                    <span className='v2-mock-option-badge'>{letter}</span>
                    <span className='v2-body-large'>{answer.text}</span>
                  </div>
                  <span className='v2-mock-kbd-hint' aria-hidden='true'>[{index + 1}]</span>
                </button>
              );
            })}
          </div>

          {submitError && (
            <div className='v2-card-tonal v2-bg-error-container' role='alert'>
              <p className='v2-body-medium v2-m-0'>{submitError}</p>
            </div>
          )}

          <div className='v2-mock-question-footer'>
            <button
              type='button'
              className='v2-btn-tonal'
              onClick={() => navigateToQuestion(currentIndex - 1)}
              disabled={currentIndex === 0 || submitting}
            >
              <i className='material-icons' aria-hidden='true'>arrow_back</i>
              Anterior
            </button>

            {currentIndex < examQuestions.length - 1 ? (
              <button
                type='button'
                className='v2-btn-filled'
                onClick={() => navigateToQuestion(currentIndex + 1)}
                disabled={submitting}
              >
                Siguiente
                <i className='material-icons' aria-hidden='true'>arrow_forward</i>
              </button>
            ) : (
              <button
                type='button'
                className='v2-btn-filled'
                onClick={handleRequestFinish}
                disabled={submitting}
              >
                {submitting ? 'Finalizando...' : 'Finalizar Simulacro'}
                <i className='material-icons' aria-hidden='true'>emoji_events</i>
              </button>
            )}
          </div>
        </section>

        {/* Right Persistent Question Navigator Sidebar */}
        <aside className='v2-mock-navigator' aria-label='Navegador de preguntas'>
          <div className='v2-flex-justify-between v2-flex-align-center'>
            <h2 className='v2-title-large v2-m-0' style={{ fontSize: '18px' }}>Navegador de preguntas</h2>
            <span className='v2-label-medium v2-opacity-70'>1 – {examQuestions.length}</span>
          </div>

          <div className='v2-mock-filter-tabs' role='tablist' aria-label='Filtrar preguntas'>
            <button
              type='button'
              role='tab'
              aria-selected={paletteFilter === 'all'}
              className={`v2-mock-filter-tab ${paletteFilter === 'all' ? 'v2-mock-filter-tab--active' : ''}`}
              onClick={() => setPaletteFilter('all')}
            >
              Todas
            </button>
            <button
              type='button'
              role='tab'
              aria-selected={paletteFilter === 'unanswered'}
              className={`v2-mock-filter-tab ${paletteFilter === 'unanswered' ? 'v2-mock-filter-tab--active' : ''}`}
              onClick={() => setPaletteFilter('unanswered')}
            >
              Sin responder
            </button>
            <button
              type='button'
              role='tab'
              aria-selected={paletteFilter === 'flagged'}
              className={`v2-mock-filter-tab ${paletteFilter === 'flagged' ? 'v2-mock-filter-tab--active' : ''}`}
              onClick={() => setPaletteFilter('flagged')}
            >
              Marcadas
            </button>
          </div>

          {filteredPaletteQuestions.length === 0 ? (
            <p className='v2-body-medium v2-opacity-70 v2-text-center v2-m-0' style={{ padding: '16px 0' }}>
              {paletteFilter === 'unanswered'
                ? 'Todas las preguntas tienen respuesta.'
                : 'No hay preguntas marcadas para revisar.'}
            </p>
          ) : (
            <div className='v2-mock-palette-grid'>
              {filteredPaletteQuestions.map(({ eq, index }) => {
                const isAnswered = answers[eq.id] != null;
                const isFlagged = flaggedIds.has(eq.id);
                const isCurrent = index === currentIndex;
                return (
                  <button
                    key={eq.id}
                    type='button'
                    onClick={() => navigateToQuestion(index)}
                    aria-label={`Ir a pregunta ${index + 1}${isAnswered ? ', respondida' : ', sin responder'}${isFlagged ? ', marcada' : ''}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`v2-mock-palette-btn ${isAnswered ? 'v2-mock-palette-btn--answered' : ''} ${isCurrent ? 'v2-mock-palette-btn--current' : ''}`}
                  >
                    {index + 1}
                    {isFlagged && (
                      <span className='v2-mock-palette-flag-badge' aria-hidden='true'>
                        <i className='material-icons' style={{ fontSize: '11px' }}>bookmark</i>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className='v2-mock-legend'>
            Respondidas: <strong>{answeredCount}</strong> · Pendientes: <strong>{unansweredCount}</strong> · Marcadas: <strong>{flaggedCount}</strong>
          </div>

          <button
            type='button'
            className='v2-btn-tonal v2-btn-full v2-btn-justify-center'
            onClick={handleRequestFinish}
            disabled={submitting}
          >
            <i className='material-icons' aria-hidden='true'>fact_check</i>
            <span>{submitting ? 'Finalizando...' : 'Finalizar Simulacro'}</span>
          </button>
        </aside>
      </div>

      {/* Exit Confirmation Dialog */}
      {showExitDialog && (
        <div className='v2-dialog-backdrop' role='presentation' onClick={() => setShowExitDialog(false)}>
          <div
            className='v2-dialog-card'
            role='dialog'
            aria-modal='true'
            aria-labelledby='exit-mock-exam-title'
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id='exit-mock-exam-title' className='v2-title-large v2-mb-12'>¿Salir del simulacro?</h2>
            <p className='v2-body-medium v2-opacity-80 v2-mb-20'>
              Tu progreso se guarda automáticamente en el servidor y podrás retomarlo desde Configurar Simulacro.
              {isTimed ? ' El tiempo límite del simulacro continuará corriendo.' : ''}
            </p>
            <div className='v2-flex v2-gap-12' style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button
                type='button'
                className='v2-btn-filled'
                onClick={() => setShowExitDialog(false)}
              >
                Continuar simulacro
              </button>
              <button
                type='button'
                className='v2-btn-tonal'
                onClick={handleConfirmExit}
              >
                Salir al inicio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unanswered Questions Finish Warning Dialog */}
      {showFinishDialog && (
        <div className='v2-dialog-backdrop' role='presentation' onClick={() => setShowFinishDialog(false)}>
          <div
            className='v2-dialog-card'
            role='dialog'
            aria-modal='true'
            aria-labelledby='finish-mock-exam-title'
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id='finish-mock-exam-title' className='v2-title-large v2-mb-12'>¿Finalizar simulacro con preguntas pendientes?</h2>
            <p className='v2-body-medium v2-opacity-80 v2-mb-12'>
              Tienes <strong>{unansweredCount}</strong> {unansweredCount === 1 ? 'pregunta sin responder' : 'preguntas sin responder'}.
              Las preguntas sin responder se calificarán como incorrectas.
            </p>
            <div className='v2-card-tonal v2-mb-20'>
              <p className='v2-label-medium v2-m-0'>
                Respondidas: <strong>{answeredCount}</strong> · Pendientes: <strong>{unansweredCount}</strong> · Marcadas: <strong>{flaggedCount}</strong>
              </p>
            </div>
            <div className='v2-flex v2-gap-12' style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button
                type='button'
                className='v2-btn-tonal'
                onClick={() => setShowFinishDialog(false)}
              >
                Revisar preguntas
              </button>
              <button
                type='button'
                className='v2-btn-filled'
                onClick={() => submitExam()}
                disabled={submitting}
              >
                Finalizar de todas formas
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default V2MockExamSession;
