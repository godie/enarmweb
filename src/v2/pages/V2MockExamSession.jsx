import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useHistory } from 'react-router-dom';
import UserExamService from '../../services/UserExamService';
import Auth from '../../modules/Auth';
import { trackMockExamCompleted } from '../../services/analyticsEvents';
import { getErrorMessage } from '../utils/errorMessages';
import V2AlertBanner from '../components/V2AlertBanner';
import V2ClinicalVignette from '../components/V2ClinicalVignette';
import V2ExamTimer from '../components/V2ExamTimer';
import '../styles/v2-theme.css';

const V2MockExamSession = () => {
  const { id } = useParams();
  const history = useHistory();
  const [userExam, setUserExam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timerResetKey, setTimerResetKey] = useState(0);
  const timeElapsedRef = useRef(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const loadUserExam = useCallback(async () => {
    setLoading(true);
    setError(null);
    timeElapsedRef.current = 0;
    setTimerResetKey((prev) => prev + 1);
    try {
      const res = await UserExamService.getUserExam(id);
      setUserExam(res.data || null);
    } catch (err) {
      console.error('Error loading mock exam session:', err);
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

  const currentQuestion = examQuestions[currentIndex];
  const selectedAnswerId = currentQuestion ? answers[currentQuestion.id] : undefined;
  const allAnswered = useMemo(
    () => examQuestions.length > 0 && examQuestions.every((eq) => answers[eq.id] != null),
    [examQuestions, answers]
  );
  const isTimerRunning =
    !loading &&
    !error &&
    Boolean(userExam) &&
    userExam.status !== 'completed' &&
    examQuestions.length > 0 &&
    !submitting;

  const selectAnswer = (answerId) => {
    if (!currentQuestion) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: answerId }));
  };

  const handleFinish = async () => {
    if (!examQuestions.length) return;
    const elapsedSeconds = timeElapsedRef.current;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const payload = examQuestions
        .filter((eq) => answers[eq.id] != null)
        .map((eq) => ({ exam_question_id: eq.id, answer_id: answers[eq.id] }));
      const res = await UserExamService.completeExam(id, payload);
      const maxScore = examQuestions.reduce((sum, eq) => sum + (Number(eq.points) || 1), 0);
      const score = res?.data?.score ?? res?.data?.user_exam?.score ?? 0;
      const user = Auth.getUserInfo();
      trackMockExamCompleted({
        totalQuestions: examQuestions.length,
        score,
        maxScore,
        timeElapsedSeconds: elapsedSeconds,
      });
      history.push({
        pathname: '/simulacro/resumen',
        state: {
          examName: exam?.name || 'Simulacro',
          totalQuestions: examQuestions.length,
          score,
          maxScore,
          timeElapsed: elapsedSeconds,
          userId: user?.id,
        },
      });
    } catch (err) {
      console.error('Error completing mock exam:', err);
      setSubmitError(getErrorMessage(err, 'No se pudo finalizar el simulacro. Intenta de nuevo.'));
    } finally {
      setSubmitting(false);
    }
  };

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
          <button className='v2-btn-filled' onClick={loadUserExam}>Reintentar</button>
          <button className='v2-btn-tonal' onClick={() => history.push('/dashboard')}>Volver al Inicio</button>
        </div>
      </div>
    );
  }

  if (userExam.status === 'completed') {
    return (
      <div className='v2-center-state v2-min-h-60vh v2-gap-16' role='status'>
        <i className='material-icons v2-text-primary' style={{ fontSize: '64px' }} aria-hidden='true'>check_circle</i>
        <h2 className='v2-title-large'>Este simulacro ya fue completado</h2>
        <button className='v2-btn-filled' onClick={() => history.push('/dashboard')}>Volver al Inicio</button>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className='v2-center-state v2-min-h-60vh v2-gap-16' role='alert'>
        <i className='material-icons v2-text-primary' style={{ fontSize: '64px' }} aria-hidden='true'>error_outline</i>
        <h2 className='v2-title-large'>Este simulacro aún no tiene preguntas disponibles.</h2>
        <button className='v2-btn-filled' onClick={() => history.push('/dashboard')}>Volver al Inicio</button>
      </div>
    );
  }

  const question = currentQuestion.question;
  const clinicalCase = question?.clinical_case || null;
  const options = Array.isArray(question?.answers) ? question.answers : [];
  const exitButton = (
    <button
      type='button'
      className='v2-btn-tonal'
      style={{ padding: '8px 16px' }}
      onClick={() => history.push('/dashboard')}
    >
      <i className='material-icons' aria-hidden='true'>close</i>
      Salir
    </button>
  );

  return (
    <div className='v2-page-container'>
      <div className='v2-card-tonal v2-flex-justify-between v2-flex-align-center v2-mb-24' style={{ padding: '12px 24px', flexWrap: 'wrap', gap: '12px' }}>
        <span className='v2-label-large v2-text-primary'>{exam?.name || 'Simulacro'}</span>
        <div className='v2-flex-align-center' style={{ gap: '20px' }}>
          <V2ExamTimer
            isRunning={isTimerRunning}
            resetKey={timerResetKey}
            elapsedRef={timeElapsedRef}
          />
          {exam?.time_limit ? (
            <span className='v2-label-medium v2-opacity-70'>Límite: {exam.time_limit} min</span>
          ) : null}
          <div className='v2-flex-align-center v2-gap-4'>
            <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>help_outline</i>
            <span className='v2-label-large'>{currentIndex + 1}/{examQuestions.length}</span>
          </div>
        </div>
      </div>

      {clinicalCase && (
        <V2ClinicalVignette
          title={clinicalCase.name || 'Caso Clínico'}
          description={clinicalCase.description}
          imageUrl={clinicalCase.image_url}
          className='v2-card-elevated v2-mb-24'
          headerAction={exitButton}
        />
      )}

      <section className='v2-card v2-p-32'>
        <div className='v2-flex-justify-between v2-flex-align-center v2-mb-24' style={{ alignItems: 'flex-start' }}>
          <p className='v2-title-large v2-text-semibold v2-m-0'>{question?.text}</p>
          {!clinicalCase && exitButton}
        </div>

        <div className='v2-flex-col v2-gap-12'>
          {options.map((answer, index) => {
            const selected = selectedAnswerId === answer.id;
            const letter = String.fromCharCode(65 + index);
            return (
              <button
                key={answer.id}
                type='button'
                onClick={() => selectAnswer(answer.id)}
                aria-label={`Opción ${letter}: ${answer.text}`}
                aria-pressed={selected}
                className={`v2-card-outlined ${selected ? 'v2-selected' : ''}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  textAlign: 'left',
                  cursor: 'pointer',
                  width: '100%',
                  padding: '16px',
                  borderColor: selected ? 'var(--md-sys-color-primary)' : undefined,
                  backgroundColor: selected ? 'var(--md-sys-color-primary-container)' : undefined,
                }}
              >
                <span
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 'bold',
                    flexShrink: 0,
                    marginRight: '12px',
                    backgroundColor: selected ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-surface-variant)',
                    color: selected ? 'var(--md-sys-color-on-primary)' : 'inherit',
                  }}
                >
                  {letter}
                </span>
                <span className='v2-body-large'>{answer.text}</span>
              </button>
            );
          })}
        </div>

        {submitError && (
          <V2AlertBanner
            variant='error'
            message={submitError}
            onDismiss={() => setSubmitError(null)}
            className='v2-mt-24'
          />
        )}

        <div className='v2-flex v2-gap-12 v2-mt-32' style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {currentIndex > 0 && (
            <button
              type='button'
              className='v2-btn-tonal v2-btn-h-56'
              onClick={() => setCurrentIndex((prev) => prev - 1)}
            >
              Anterior
            </button>
          )}
          {currentIndex < examQuestions.length - 1 ? (
            <button
              type='button'
              className='v2-btn-filled v2-btn-h-56'
              onClick={() => setCurrentIndex((prev) => prev + 1)}
              disabled={selectedAnswerId == null}
            >
              Siguiente
              <i className='material-icons' aria-hidden='true'>arrow_forward</i>
            </button>
          ) : (
            <button
              type='button'
              className='v2-btn-filled v2-btn-h-56'
              onClick={handleFinish}
              disabled={!allAnswered || submitting}
            >
              {submitting ? 'Finalizando...' : 'Finalizar Simulacro'}
              <i className='material-icons' aria-hidden='true'>emoji_events</i>
            </button>
          )}
        </div>
        {!allAnswered && (
          <p className='v2-label-large v2-mt-8 v2-opacity-60'>
            Responde todas las preguntas para finalizar el simulacro.
          </p>
        )}
      </section>
    </div>
  );
};

export default V2MockExamSession;
