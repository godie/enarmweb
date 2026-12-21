import { useState, useEffect, useMemo, useCallback } from 'react';
import { useHistory, useLocation, Link } from 'react-router-dom';
import LeaderboardService from '../../services/LeaderboardService';
import Auth from '../../modules/Auth';
import '../styles/v2-theme.css';

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

const isValidSessionData = (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (!Number.isInteger(data.totalQuestions) || data.totalQuestions <= 0) return false;
  if (!isFiniteNumber(data.timeElapsed) || data.timeElapsed < 0) return false;

  const hasPracticeShape = data.correctAnswers !== undefined || data.xpEarned !== undefined;
  if (hasPracticeShape) {
    if (data.score !== undefined || data.maxScore !== undefined) return false;
    if (!Number.isInteger(data.correctAnswers) || data.correctAnswers < 0 || data.correctAnswers > data.totalQuestions) return false;
    if (!isFiniteNumber(data.xpEarned) || data.xpEarned < 0) return false;
    return true;
  }

  const hasMockShape = data.score !== undefined || data.maxScore !== undefined;
  if (hasMockShape) {
    if (!isFiniteNumber(data.score) || data.score < 0) return false;
    if (!isFiniteNumber(data.maxScore) || data.maxScore <= 0) return false;
    return data.score <= data.maxScore;
  }

  return false;
};

const isReloadNavigation = () => {
  try {
    if (typeof performance === 'undefined') return false;
    const navEntry = typeof performance.getEntriesByType === 'function'
      ? performance.getEntriesByType('navigation')[0]
      : null;
    if (navEntry?.type) return navEntry.type === 'reload';
    return performance.navigation?.type === 1;
  } catch {
    return false;
  }
};

const V2SessionSummary = () => {
  const history = useHistory();
  const location = useLocation();
  
  // Get session data from navigation state. Direct entry/reload has no session.
  const sessionData = location.state && typeof location.state === 'object' ? location.state : null;
  const hasSessionData = !isReloadNavigation() && isValidSessionData(sessionData);
  const {
    totalQuestions = 5,
    correctAnswers = 0,
    xpEarned = 0,
    timeElapsed = 0,
    score,
    maxScore,
  } = sessionData || {};
  const hasScore = typeof score === 'number';

  // Calculate derived stats
  const accuracy = hasScore
    ? (maxScore > 0 ? Math.round((score / maxScore) * 100) : 0)
    : (totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0);
  const isGoodPerformance = accuracy >= 70;
  const hasErrors = !hasScore && totalQuestions - correctAnswers > 0;

  // Local state
  const [currentRank, setCurrentRank] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // User info
  const user = useMemo(() => Auth.getUserInfo(), []);

  // History state is not a safe source after a reload; consume and clear it once.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.history?.replaceState) return;
    const historyState = window.history.state;
    if (historyState && typeof historyState === 'object' && historyState.state != null) {
      window.history.replaceState({ ...historyState, state: null }, document.title);
    }
  }, []);
  
  // Format time
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Fetch current rank from the real national leaderboard
  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        const res = await LeaderboardService.getNationalLeaderboard();
        setCurrentRank(res?.data?.currentUser?.rank ?? null);
      } catch (err) {
        console.error('Error fetching leaderboard:', err);
        setCurrentRank(null);
      } finally {
        setLoading(false);
      }
    };

    if (!hasSessionData) {
      setLoading(false);
      return;
    }
    if (user?.id) {
      fetchLeaderboard();
    } else {
      setLoading(false);
    }
  }, [user, hasSessionData]);

  // Get performance message
  const getPerformanceMessage = () => {
    if (accuracy >= 90) return '¡Excelente! Dominas este tema.';
    if (accuracy >= 70) return 'Buen trabajo, sigue así.';
    if (accuracy >= 50) return 'Necesitas más práctica en este tema.';
    return 'Sigue estudiando, mejorarás con el tiempo.';
  };

  // Get performance icon
  const getPerformanceIcon = () => {
    if (accuracy >= 80) return 'emoji_events';
    if (accuracy >= 60) return 'thumb_up';
    if (accuracy >= 40) return 'trending_up';
    return 'school';
  };

  // Get performance color
  const getPerformanceColor = () => {
    if (accuracy >= 80) return 'var(--md-sys-color-primary)';
    if (accuracy >= 60) return 'var(--md-sys-color-tertiary)';
    return 'var(--md-sys-color-error)';
  };

  const handleNewSession = useCallback(() => {
    history.push('/practica');
  }, [history]);

  const handleGoToDashboard = useCallback(() => {
    history.push('/dashboard');
  }, [history]);

  const handleReviewMistakes = useCallback(() => {
    history.push('/errores');
  }, [history]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!hasSessionData) return undefined;
    const handleKeyDown = (e) => {
      // Avoid triggering shortcuts when typing in inputs/textareas or if contentEditable
      if (
        e.target.tagName === 'INPUT' ||
        e.target.tagName === 'TEXTAREA' ||
        e.target.isContentEditable
      ) return;

      const key = e.key.toLowerCase();

      if (key === 'enter') {
        // Only trigger if not already on a button or link to avoid double activation
        if (e.target.tagName !== 'BUTTON' && e.target.tagName !== 'A') {
          handleNewSession();
        }
      } else if (key === 'i') {
        handleGoToDashboard();
      } else if (key === 'r' && hasErrors) {
        handleReviewMistakes();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasSessionData, hasErrors, handleNewSession, handleGoToDashboard, handleReviewMistakes]);

  if (!hasSessionData) {
    return (
      <div className='v2-page-medium v2-text-center'>
        <div className='v2-icon-box-2xl v2-icon-box-tertiary v2-mx-auto v2-mb-20'>
          <i className='material-icons' style={{ fontSize: '48px' }} aria-hidden='true'>history_toggle_off</i>
        </div>
        <h1 className='v2-headline-medium v2-mb-8'>Resumen de la Sesión</h1>
        <p className='v2-body-large v2-opacity-70 v2-mb-24' role='status'>
          No hay una sesión para mostrar. Inicia una práctica o un simulacro para ver tu resumen aquí.
        </p>
        <div className='v2-flex v2-gap-12 v2-flex-justify-center v2-flex-wrap'>
          <button className='v2-btn-filled' onClick={handleNewSession}>
            <i className='material-icons' aria-hidden='true'>refresh</i>
            Ir a Práctica
          </button>
          <button className='v2-btn-tonal' onClick={handleGoToDashboard}>
            <i className='material-icons' aria-hidden='true'>home</i>
            Volver al Inicio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className='v2-page-medium v2-text-center'>
      {/* Header / Celebration */}
      <header className='v2-mb-40'>
        <div className={`v2-icon-box-2xl ${isGoodPerformance ? 'v2-icon-box-primary' : 'v2-icon-box-tertiary'} v2-mx-auto v2-mb-20`}>
          <i className='material-icons' style={{ fontSize: '48px' }} aria-hidden='true'>
            {getPerformanceIcon()}
          </i>
        </div>
        <h1 className='v2-headline-medium v2-mb-8'>
          {isGoodPerformance ? '¡Sesión Completada!' : 'Sesión en Revisión'}
        </h1>
        <p className='v2-body-large v2-opacity-70'>
          {user?.name ? `Buen trabajo, Dr. ${user.name}.` : 'Buen trabajo, Doctor.'} {getPerformanceMessage()}
        </p>
      </header>

      {/* Stats Grid */}
      <div className='v2-grid-auto-fit-sm v2-gap-16 v2-mb-32' style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        {/* Accuracy */}
        <div className='v2-card v2-p-20'>
          <i className='material-icons' style={{ color: getPerformanceColor(), fontSize: '32px' }} aria-hidden='true'>track_changes</i>
          <h2 className='v2-headline-medium' style={{ margin: '12px 0 4px', color: getPerformanceColor() }}>
            {accuracy}%
          </h2>
          <span className='v2-label-large v2-opacity-70'>Precisión</span>
        </div>

        {/* XP Earned / Exam Score */}
        <div className='v2-card v2-p-20'>
          <i className='material-icons v2-text-primary' style={{ fontSize: '32px' }} aria-hidden='true'>bolt</i>
          <h2 className='v2-headline-medium' style={{ margin: '12px 0 4px' }}>
            {hasScore ? score : `+${xpEarned}`}
          </h2>
          <span className='v2-label-large v2-opacity-70'>{hasScore ? 'Puntaje' : 'XP Ganado'}</span>
        </div>

        {/* Time */}
        <div className='v2-card v2-p-20'>
          <i className='material-icons' style={{ color: 'var(--md-sys-color-tertiary)', fontSize: '32px' }} aria-hidden='true'>timer</i>
          <h2 className='v2-headline-medium' style={{ margin: '12px 0 4px' }}>
            {formatTime(timeElapsed)}
          </h2>
          <span className='v2-label-large v2-opacity-70'>Tiempo Total</span>
        </div>

        {/* Current National Rank */}
        <div className='v2-card v2-p-20'>
          <i className='material-icons' style={{ color: currentRank != null ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-outline)', fontSize: '32px' }} aria-hidden='true'>leaderboard</i>
          <h2 className='v2-headline-medium' style={{ margin: '12px 0 4px' }}>
            {loading ? '...' : currentRank != null ? `#${currentRank}` : 'Próximamente'}
          </h2>
          <span className='v2-label-large v2-opacity-70'>
            {loading ? 'Cargando' : currentRank != null ? 'Posición actual' : 'Ranking'}
          </span>
        </div>
      </div>

      {/* Detailed Stats */}
      <section className='v2-card v2-text-left v2-mb-32'>
        <h2 className='v2-title-large v2-mb-16'>Resumen de la Sesión</h2>
        
        <div className='v2-flex-col v2-gap-16'>
          {hasScore ? (
            <div className='v2-card-outlined v2-flex-justify-between v2-flex-align-center v2-p-16'>
              <div className='v2-flex-align-center v2-gap-12'>
                <i className='material-icons v2-text-primary' aria-hidden='true'>emoji_events</i>
                <span className='v2-label-large'>Puntaje Obtenido</span>
              </div>
              <span className='v2-title-large v2-text-primary'>
                {score}/{maxScore}
              </span>
            </div>
          ) : (
            <>
              {/* Correct/Incorrect breakdown */}
              <div className='v2-card-outlined v2-flex-justify-between v2-flex-align-center v2-p-16'>
                <div className='v2-flex-align-center v2-gap-12'>
                  <i className='material-icons v2-text-primary' aria-hidden='true'>check_circle</i>
                  <span className='v2-label-large'>Respuestas Correctas</span>
                </div>
                <span className='v2-title-large v2-text-primary'>
                  {correctAnswers}/{totalQuestions}
                </span>
              </div>

              <div className='v2-card-outlined v2-flex-justify-between v2-flex-align-center v2-p-16'>
                <div className='v2-flex-align-center v2-gap-12'>
                  <i className='material-icons v2-text-error' aria-hidden='true'>cancel</i>
                  <span className='v2-label-large'>Respuestas Incorrectas</span>
                </div>
                <span className='v2-title-large v2-text-error'>
                  {totalQuestions - correctAnswers}/{totalQuestions}
                </span>
              </div>
            </>
          )}

          {/* Performance bar */}
          <div>
            <div className='v2-flex-justify-between v2-mb-8'>
              <span className='v2-label-large'>Rendimiento General</span>
              <span className='v2-label-large' style={{ color: getPerformanceColor() }}>{accuracy}%</span>
            </div>
            <div className='v2-linear-progress' style={{ height: '12px' }}>
              <div 
                className='v2-linear-progress-bar' 
                style={{ 
                  width: `${accuracy}%`,
                  backgroundColor: getPerformanceColor()
                }}
              ></div>
            </div>
          </div>
        </div>
      </section>

      {/* Action Buttons */}
      <div className='v2-flex v2-gap-16 v2-flex-justify-center v2-flex-wrap'>
        <button 
          className='v2-btn-tonal v2-btn-h-56 v2-gap-4'
          onClick={handleGoToDashboard}
          style={{ padding: '0 32px' }}
          aria-label='Volver al inicio (atajo: i)'
          title='Atajo: i'
        >
          <i className='material-icons' aria-hidden='true'>home</i>
          Inicio <span className='v2-opacity-50 v2-label-small'>[i]</span>
        </button>
        
        {hasErrors && (
          <button 
            className='v2-btn-tonal v2-btn-h-56 v2-gap-4'
            onClick={handleReviewMistakes}
            style={{ padding: '0 32px' }}
            aria-label='Revisar errores (atajo: r)'
            title='Atajo: r'
          >
            <i className='material-icons' aria-hidden='true'>error_outline</i>
            Revisar Errores <span className='v2-opacity-50 v2-label-small'>[r]</span>
          </button>
        )}
        
        <button 
          className='v2-btn-filled v2-btn-h-56 v2-gap-4'
          onClick={handleNewSession}
          style={{ padding: '0 32px' }}
          aria-label='Nueva sesión de práctica (atajo: Enter)'
          title='Atajo: Enter'
        >
          <i className='material-icons' aria-hidden='true'>refresh</i>
          Nueva Sesión <span className='v2-opacity-50 v2-label-small'>[Enter]</span>
        </button>
      </div>

      {/* Quick Links */}
      <div className='v2-mt-40 v2-pt-24 v2-border-top'>
        <p className='v2-label-large v2-opacity-60 v2-mb-16'>
          Explora más contenido
        </p>
        <div className='v2-flex v2-gap-12 v2-flex-justify-center v2-flex-wrap'>
          <Link 
            to='/flashcards/repaso' 
            className='v2-btn-outlined'
            style={{ 
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '12px 20px',
              textDecoration: 'none'
            }}
            aria-label='Estudiar flashcards'
          >
            <i className='material-icons' aria-hidden='true'>style</i>
            Flashcards
          </Link>
          
          <Link 
            to='/leaderboard' 
            className='v2-btn-outlined'
            style={{ 
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '12px 20px',
              textDecoration: 'none'
            }}
            aria-label='Ver ranking'
          >
            <i className='material-icons' aria-hidden='true'>leaderboard</i>
            Ranking
          </Link>
          
          <Link 
            to='/biblioteca' 
            className='v2-btn-outlined'
            style={{ 
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '12px 20px',
              textDecoration: 'none'
            }}
            aria-label='Ver biblioteca'
          >
            <i className='material-icons' aria-hidden='true'>menu_book</i>
            Biblioteca
          </Link>
        </div>
      </div>
    </div>
  );
};

export default V2SessionSummary;