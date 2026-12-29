import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link, useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import Auth from '../../modules/Auth';
import { getOrderedPreferredIds, SPECIALTIES_FALLBACK_HINT } from '../hooks/useMySpecialties';
import '../styles/v2-theme.css';

const getSpecialtyColor = (specialty) => {
  const colors = {
    'Cardiología': 'var(--v2-specialty-cardiology)',
    'Ginecología y Obstetricia': 'var(--v2-specialty-obgyn)',
    'Pediatría': 'var(--v2-specialty-pediatrics)',
    'Neurología': 'var(--v2-specialty-neurology)',
    'Endocrinología': 'var(--v2-specialty-endocrinology)',
    'Medicina Interna': 'var(--v2-specialty-internal)',
    'Cirugía': 'var(--v2-specialty-surgery)',
    'Psiquiatría': 'var(--v2-specialty-psychiatry)',
    'General': 'var(--v2-specialty-general)',
  };
  return colors[specialty] || 'var(--v2-specialty-general)';
};

const LoadingSkeleton = () => (
  <div className='v2-page-container'>
    <div className='v2-mb-32'>
      <div className='v2-card' style={{ height: '120px' }}>
        <div className='skeleton-title' style={{ height: '28px', width: '60%' }} />
        <div className='skeleton-text' style={{ height: '16px', width: '80%' }} />
      </div>
    </div>
    <div className='v2-grid-auto-fit v2-gap-24'>
      <div className='v2-card v2-grid-span-2' style={{ height: '200px' }}>
        <div className='skeleton-title' style={{ height: '22px', width: '40%' }} />
        {[1, 2, 3].map((i) => (
          <div key={i} className='v2-mb-16'>
            <div className='skeleton-text' style={{ height: '20px', width: '30%', marginBottom: '8px' }} />
            <div className='skeleton-bar' style={{ height: '8px', width: '100%' }} />
          </div>
        ))}
      </div>
    </div>
    <div className='v2-mt-40'>
      <div className='skeleton-title' style={{ height: '22px', width: '50%' }} />
      <div className='v2-flex-col v2-gap-24'>
        {[1, 2, 3].map((i) => (
          <div key={i} className='v2-card v2-card-elevated' style={{ height: '200px' }}>
            <div className='skeleton-bar' style={{ height: '20px', width: '30%' }} />
            <div className='skeleton-text' style={{ height: '16px', width: '90%', marginBottom: '12px' }} />
            <div className='skeleton-text' style={{ height: '16px', width: '70%' }} />
          </div>
        ))}
      </div>
    </div>
  </div>
);

const PageHeader = () => (
  <header className='v2-page-header'>
    <div className='v2-page-header-row'>
      <div>
        <h1 className='v2-headline-medium'>Revisión de Errores</h1>
        <p className='v2-body-large v2-opacity-70'>
          Analiza tus debilidades para convertirlas en fortalezas
        </p>
      </div>
    </div>
  </header>
);

const ErrorState = ({ message, onRetry }) => (
  <div className='v2-error-state'>
    <div className='v2-icon-box-md v2-icon-box-error'>
      <i className='material-icons' style={{ fontSize: '40px' }} aria-hidden='true'>
        error_outline
      </i>
    </div>
    <h2 className='v2-title-large'>No se pudieron cargar los errores</h2>
    <p className='v2-body-large v2-opacity-70' style={{ maxWidth: '400px' }}>{message}</p>
    <button className='v2-btn-filled' onClick={onRetry}>
      <i className='material-icons' aria-hidden='true'>refresh</i>
      Reintentar
    </button>
  </div>
);

const EmptyState = () => (
  <div className='v2-empty-state'>
    <div className='v2-icon-box-3xl v2-icon-box-primary'>
      <i className='material-icons' style={{ fontSize: '56px' }} aria-hidden='true'>
        check_circle
      </i>
    </div>
    <h2 className='v2-headline-medium'>¡Excelente trabajo!</h2>
    <p className='v2-body-large v2-opacity-70' style={{ maxWidth: '500px' }}>
      No has cometido errores recientemente. ¡Sigue así! Practica más casos clínicos para mantener tu racha.
    </p>
    <div className='v2-flex v2-gap-16 v2-mt-16'>
      <Link to='/practica' className='v2-btn-filled v2-text-decoration-none'>
        <i className='material-icons' aria-hidden='true'>school</i>
        Practicar más
      </Link>
      <Link to='/dashboard' className='v2-btn-tonal v2-text-decoration-none'>
        <i className='material-icons' aria-hidden='true'>home</i>
        Ir al Inicio
      </Link>
    </div>
  </div>
);

const EMPTY_EXPLANATION_COPY = 'Esta pregunta aún no cuenta con explicación clínica.';
const PAGE_SIZE = 10;

const QuestionCard = ({ error, isExpanded, onToggle, onPracticeCase }) => {
  const isCorrect = error.userAnswer === error.correctAnswer;
  const trimmedExplanation = typeof error.explanation === 'string' ? error.explanation.trim() : '';
  const explanationParagraphs = trimmedExplanation
    ? trimmedExplanation.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean)
    : [];
  const explanationId = `error-explanation-${error.id}`;
  const hasCaseId = error.clinical_case_id != null && error.clinical_case_id !== '';
  const hasCategoryId = error.category_id != null && error.category_id !== '';
  const specialtyColor = error.specialty ? getSpecialtyColor(error.specialty) : null;

  return (
    <article className='v2-card v2-card-elevated v2-mb-16'>
      <div className='v2-flex-justify-between v2-flex-align-center v2-flex-wrap v2-gap-12 v2-mb-16'>
        {error.specialty ? (
          <span
            className='v2-label-large v2-error-specialty-badge'
            style={{ color: specialtyColor }}
          >
            {error.specialty}
          </span>
        ) : (
          <span className='v2-label-large v2-badge v2-badge-primary'>Pregunta fallada</span>
        )}

        {hasCaseId ? (
          <button
            type='button'
            className='v2-btn-outlined v2-btn-sm'
            onClick={() => onPracticeCase(error.clinical_case_id)}
          >
            <i className='material-icons' aria-hidden='true' style={{ fontSize: '18px' }}>
              school
            </i>
            Practicar caso
          </button>
        ) : hasCategoryId ? (
          <Link
            to={`/practica?especialidad=${encodeURIComponent(error.category_id)}`}
            className='v2-btn-outlined v2-btn-sm v2-text-decoration-none'
          >
            <i className='material-icons' aria-hidden='true' style={{ fontSize: '18px' }}>
              school
            </i>
            Practicar especialidad
          </Link>
        ) : null}
      </div>

      <p className='v2-body-large v2-text-semibold v2-mb-20'>
        {error.question}
      </p>

      <div className='v2-flex-col v2-gap-12 v2-mb-16'>
        <div
          className={`v2-card-tonal v2-flex-align-center v2-gap-12 ${isCorrect ? 'v2-bg-primary-container' : 'v2-bg-error-container'}`}
        >
          <i className='material-icons' aria-hidden='true' style={{ fontSize: '20px' }}>
            {isCorrect ? 'check' : 'close'}
          </i>
          <span className='v2-body-large'>
            Tu respuesta: <strong>{error.userAnswer}</strong>
          </span>
        </div>
        {!isCorrect && error.correctAnswer && (
          <div className='v2-card-tonal v2-bg-primary-container v2-flex-align-center v2-gap-12'>
            <i className='material-icons' aria-hidden='true' style={{ fontSize: '20px' }}>
              check
            </i>
            <span className='v2-body-large'>
              Respuesta correcta: <strong>{error.correctAnswer}</strong>
            </span>
          </div>
        )}
      </div>

      <div
        id={explanationId}
        className={`v2-error-explanation-collapse ${isExpanded ? 'is-expanded' : ''}`}
        aria-hidden={!isExpanded}
      >
        <div className='v2-error-explanation-inner'>
          <div className='v2-border-top v2-pt-16'>
            <h4 className='v2-label-large v2-text-primary v2-mb-8'>
              <i className='material-icons' aria-hidden='true' style={{ fontSize: '16px', verticalAlign: 'middle', marginRight: '4px' }}>
                lightbulb
              </i>
              EXPLICACIÓN
            </h4>
            {explanationParagraphs.length > 0 ? (
              <div className='v2-error-explanation-body'>
                {explanationParagraphs.map((paragraph, idx) => (
                  <p key={idx} className='v2-body-medium v2-line-height-relaxed v2-opacity-80'>
                    {paragraph}
                  </p>
                ))}
              </div>
            ) : (
              <p className='v2-body-medium v2-line-height-relaxed v2-opacity-70'>
                {EMPTY_EXPLANATION_COPY}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className='v2-error-card-footer'>
        <button
          type='button'
          className='v2-btn-ghost v2-text-primary'
          aria-expanded={isExpanded}
          aria-controls={explanationId}
          onClick={onToggle}
        >
          <span>{isExpanded ? 'Ocultar explicación' : 'Ver explicación'}</span>
          <i className='material-icons' aria-hidden='true' style={{
            transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s',
          }}>
            expand_more
          </i>
        </button>
      </div>
    </article>
  );
};

const SpecialtyProgress = ({ specialty, maxCount, isMine, onSelect }) => {
  const percentage = (specialty.count / maxCount) * 100;
  const content = (
    <>
      <div className='v2-flex-justify-between v2-mb-8'>
        <span className='v2-label-large'>
          {specialty.name}
          {isMine && <span className='v2-badge' style={{ marginLeft: '8px' }}>Tu especialidad</span>}
        </span>
        <span className='v2-label-large' style={{ color: specialty.color }}>
          {specialty.count} {specialty.count === 1 ? 'error' : 'errores'}
        </span>
      </div>
      <div className='v2-linear-progress'>
        <div
          className='v2-linear-progress-bar'
          style={{ width: `${percentage}%`, backgroundColor: specialty.color }}
        />
      </div>
    </>
  );

  if (onSelect) {
    return (
      <button
        type='button'
        className='v2-mb-16 v2-btn-ghost'
        onClick={onSelect}
        aria-label={`Practicar ${specialty.name}`}
        style={{
          display: 'block',
          width: '100%',
          textAlign: 'left',
          padding: '8px 10px',
          borderRadius: '12px',
        }}
      >
        {content}
      </button>
    );
  }

  return (
    <div className='v2-mb-16'>
      {content}
    </div>
  );
};

const V2ErrorReview = () => {
  const history = useHistory();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [loadMoreError, setLoadMoreError] = useState(null);
  const [failedAnswers, setFailedAnswers] = useState([]);
  const [weaknesses, setWeaknesses] = useState([]);
  const [totalFailedCount, setTotalFailedCount] = useState(null);
  const [totalSpecialtiesCount, setTotalSpecialtiesCount] = useState(0);
  const [hasMoreQuestions, setHasMoreQuestions] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const requestGenRef = useRef(0);
  const preferredIds = useMemo(() => {
    try {
      return getOrderedPreferredIds(Auth.getUserInfo()?.preferences).ids;
    } catch {
      return [];
    }
  }, []);
  const hasPreferences = preferredIds.length > 0;

  const rawSpecialtyId = (item) => String(item?.id || '').replace(/^esp/, '');

  const sortedWeaknesses = useMemo(() => {
    if (!hasPreferences) return weaknesses;
    return [...weaknesses].sort((a, b) => {
      const aIndex = preferredIds.indexOf(rawSpecialtyId(a));
      const bIndex = preferredIds.indexOf(rawSpecialtyId(b));
      if (aIndex >= 0 && bIndex >= 0) return aIndex - bIndex;
      if (aIndex >= 0) return -1;
      if (bIndex >= 0) return 1;
      return 0;
    });
  }, [weaknesses, preferredIds, hasPreferences]);

  const displayedWeaknesses = sortedWeaknesses;
  const chartMax = Math.max(1, ...displayedWeaknesses.map((item) => Number(item.count) || 0));

  const stats = useMemo(() => {
    const computedErrors = weaknesses.reduce((sum, item) => sum + (item.count || 0), 0) || failedAnswers.length;
    const totalErrors = typeof totalFailedCount === 'number' ? totalFailedCount : computedErrors;
    const mostFailedSpecialty = displayedWeaknesses.reduce((weakest, item) => (
      !weakest || (Number(item.count) || 0) > (Number(weakest.count) || 0) ? item : weakest
    ), null);
    return { totalErrors, mostFailedSpecialty };
  }, [failedAnswers, weaknesses, displayedWeaknesses, totalFailedCount]);

  const fetchFailedAnswers = useCallback(async () => {
    const generation = ++requestGenRef.current;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setLoadMoreError(null);

    try {
      const res = await ExamService.getErrorSummary();
      if (generation !== requestGenRef.current) return;
      const summary = res.data || {};
      const recentFailed = Array.isArray(summary.recentFailedQuestions) ? summary.recentFailedQuestions : [];
      const specialties = Array.isArray(summary.mostFailedSpecialties)
        ? summary.mostFailedSpecialties.map((s) => ({ ...s, color: getSpecialtyColor(s.name) }))
        : [];
      setFailedAnswers(recentFailed);
      setWeaknesses(specialties);
      setTotalFailedCount(typeof summary.totalFailedCount === 'number' ? summary.totalFailedCount : null);
      setTotalSpecialtiesCount(
        typeof summary.totalSpecialtiesCount === 'number' ? summary.totalSpecialtiesCount : specialties.length
      );
      setHasMoreQuestions(Boolean(summary.hasMoreQuestions));
    } catch (err) {
      if (generation !== requestGenRef.current) return;
      console.error('Error fetching error summary:', { status: err?.response?.status ?? 'network_error' });
      setFailedAnswers([]);
      setWeaknesses([]);
      setTotalFailedCount(null);
      setTotalSpecialtiesCount(0);
      setHasMoreQuestions(false);
      setError('No se pudieron cargar los errores. Intenta de nuevo.');
    } finally {
      if (generation === requestGenRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchFailedAnswers();
  }, [fetchFailedAnswers]);

  const handleLoadMore = useCallback(async () => {
    if (loadingMore || !hasMoreQuestions) return;
    const generation = requestGenRef.current;
    setLoadingMore(true);
    setLoadMoreError(null);

    try {
      const res = await ExamService.getErrorSummary({ offset: failedAnswers.length, limit: PAGE_SIZE });
      if (generation !== requestGenRef.current) return;
      const summary = res.data || {};
      const nextItems = Array.isArray(summary.recentFailedQuestions) ? summary.recentFailedQuestions : [];
      setFailedAnswers((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNext = nextItems.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNext];
      });
      if (typeof summary.totalFailedCount === 'number') {
        setTotalFailedCount(summary.totalFailedCount);
      }
      if (typeof summary.totalSpecialtiesCount === 'number') {
        setTotalSpecialtiesCount(summary.totalSpecialtiesCount);
      }
      setHasMoreQuestions(Boolean(summary.hasMoreQuestions));
    } catch (err) {
      if (generation !== requestGenRef.current) return;
      console.error('Error loading more failed questions:', { status: err?.response?.status ?? 'network_error' });
      setLoadMoreError('No se pudieron cargar más preguntas. Intenta de nuevo.');
    } finally {
      if (generation === requestGenRef.current) {
        setLoadingMore(false);
      }
    }
  }, [loadingMore, hasMoreQuestions, failedAnswers.length]);

  const toggleExpanded = useCallback((id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  const handleRetry = () => {
    fetchFailedAnswers();
  };

  const handlePracticeCase = useCallback((caseId) => {
    if (caseId == null || caseId === '') return;
    history.push(`/caso/${encodeURIComponent(caseId)}`);
  }, [history]);

  const navigateToSpecialtyPractice = useCallback((specialty) => {
    const rawId = rawSpecialtyId(specialty).trim();
    if (rawId) {
      history.push({
        pathname: '/practica',
        search: `?especialidad=${encodeURIComponent(rawId)}`,
        state: { from: 'errores' },
      });
      return;
    }
    history.push('/practica');
  }, [history]);

  const handlePracticeMore = () => {
    navigateToSpecialtyPractice(stats.mostFailedSpecialty);
  };

  if (loading) {
    return (
      <div className='v2-error-review-container'>
        <LoadingSkeleton />
      </div>
    );
  }

  if (error && failedAnswers.length === 0 && weaknesses.length === 0) {
    return (
      <div className='v2-error-review-container'>
        <PageHeader />
        <ErrorState message={error} onRetry={handleRetry} />
      </div>
    );
  }

  if (failedAnswers.length === 0 && weaknesses.length === 0) {
    return (
      <div className='v2-error-review-container'>
        <PageHeader />
        <EmptyState />
      </div>
    );
  }

  const remainingQuestions = Math.max(0, stats.totalErrors - failedAnswers.length);

  return (
    <div className='v2-error-review-container'>
      <PageHeader />

      <div className='v2-grid-auto-fit v2-gap-24 v2-mb-40'>
        <section className='v2-card v2-grid-span-2'>
          <h3 className='v2-title-large v2-flex-align-center v2-gap-8 v2-mb-8'>
            <i className='material-icons' aria-hidden='true'>analytics</i>
            Debilidades por Especialidad
          </h3>
          {totalSpecialtiesCount > 5 && (
            <p className='v2-body-medium v2-opacity-70 v2-mb-12'>
              Mostrando top {Math.min(5, displayedWeaknesses.length)} de {totalSpecialtiesCount} especialidades
            </p>
          )}
          <div className='v2-flex v2-flex-wrap v2-flex-align-center v2-gap-12 v2-mb-24'>
            {!hasPreferences && (
              <p className='v2-body-medium v2-opacity-70 v2-m-0'>{SPECIALTIES_FALLBACK_HINT}</p>
            )}
            <Link to='/perfil' className='v2-label-medium v2-text-primary'>Editar mis especialidades</Link>
          </div>
          <div id='error-weaknesses-list' className='v2-flex-col v2-gap-16'>
            {displayedWeaknesses.length === 0 ? (
              <p className='v2-body-medium v2-opacity-70'>No hay debilidades por especialidad en el resumen.</p>
            ) : (
              displayedWeaknesses.slice(0, 5).map((specialty) => {
                const rawId = rawSpecialtyId(specialty).trim();
                return (
                  <SpecialtyProgress
                    key={specialty.id || specialty.name}
                    specialty={specialty}
                    maxCount={chartMax}
                    isMine={hasPreferences && preferredIds.includes(rawId)}
                    onSelect={rawId ? () => navigateToSpecialtyPractice(specialty) : undefined}
                  />
                );
              })
            )}
          </div>
        </section>

        <section
          className='v2-card v2-flex-col v2-flex-center v2-text-center'
          style={{
            background: 'linear-gradient(135deg, var(--md-sys-color-error-container) 0%, var(--md-sys-color-surface) 100%)',
          }}
        >
          <div className='v2-icon-box-md v2-icon-box-error v2-mb-16'>
            <i className='material-icons' aria-hidden='true' style={{ fontSize: '40px' }}>warning</i>
          </div>
          <h4 className='v2-headline-medium v2-text-error' style={{ margin: '0 0 4px 0' }}>
            {stats.totalErrors}
          </h4>
          <span className='v2-label-large v2-opacity-70'>
            {stats.totalErrors === 1 ? 'Error registrado' : 'Errores totales'}
          </span>

          {stats.mostFailedSpecialty && (
            <div className='v2-card v2-mt-20' style={{ width: '100%' }}>
              <span className='v2-label-large v2-opacity-60'>Área más débil</span>
              <p className='v2-body-large v2-text-semibold' style={{ color: stats.mostFailedSpecialty.color }}>
                {stats.mostFailedSpecialty.name}
              </p>
            </div>
          )}
        </section>
      </div>

      <div className='v2-flex v2-gap-12 v2-mb-32 v2-flex-wrap'>
        <button className='v2-btn-filled' onClick={handlePracticeMore}>
          <i className='material-icons' aria-hidden='true'>school</i>
          Practicar Especialidad Débil
        </button>
        <button className='v2-btn-tonal' onClick={handleRetry}>
          <i className='material-icons' aria-hidden='true'>refresh</i>
          Actualizar
        </button>
        <Link to='/dashboard' className='v2-btn-outlined v2-text-decoration-none'>
          <i className='material-icons' aria-hidden='true'>home</i>
          Volver al Inicio
        </Link>
      </div>

      <div className='v2-flex-justify-between v2-flex-align-center v2-flex-wrap v2-gap-12 v2-mb-24'>
        <h3 className='v2-title-large v2-flex-align-center v2-gap-8 v2-m-0'>
          <i className='material-icons' aria-hidden='true'>quiz</i>
          Preguntas Falladas ({failedAnswers.length})
        </h3>
        {hasMoreQuestions && (
          <span className='v2-label-large v2-badge v2-badge-secondary'>
            Mostrando {failedAnswers.length} de {stats.totalErrors}
          </span>
        )}
      </div>

      <div className='v2-flex-col v2-gap-16'>
        {failedAnswers.map((item) => (
          <QuestionCard
            key={item.id}
            error={item}
            isExpanded={expandedId === item.id}
            onToggle={() => toggleExpanded(item.id)}
            onPracticeCase={handlePracticeCase}
          />
        ))}
      </div>

      {hasMoreQuestions && (
        <div className='v2-error-load-more'>
          {loadMoreError && (
            <p className='v2-body-medium v2-text-error v2-m-0'>{loadMoreError}</p>
          )}
          <button
            type='button'
            className='v2-btn-tonal'
            onClick={handleLoadMore}
            disabled={loadingMore}
          >
            {loadingMore
              ? 'Cargando...'
              : remainingQuestions > 0
                ? `Cargar más preguntas (${remainingQuestions} restantes)`
                : 'Cargar más'}
          </button>
        </div>
      )}

      <section className='v2-card v2-tips-section v2-mt-40 v2-bg-primary-container'>
        <h3 className='v2-title-large v2-flex-align-center v2-gap-8 v2-mb-16'>
          <i className='material-icons' aria-hidden='true'>tips_and_updates</i>
          Consejos de Estudio
        </h3>
        <ul className='v2-tips-list'>
          <li>
            <i className='material-icons v2-text-primary' aria-hidden='true' style={{ fontSize: '20px' }}>check_circle</i>
            <span className='v2-body-large'>
              <strong>Revisa las explicaciones</strong> — Cada error es una oportunidad de aprendizaje. Lee la explicación completa antes de continuar.
            </span>
          </li>
          <li>
            <i className='material-icons v2-text-primary' aria-hidden='true' style={{ fontSize: '20px' }}>check_circle</i>
            <span className='v2-body-large'>
              <strong>Practica por especialidad</strong> — Enfócate en las áreas donde cometes más errores para mejorar más rápido.
            </span>
          </li>
          <li>
            <i className='material-icons v2-text-primary' aria-hidden='true' style={{ fontSize: '20px' }}>check_circle</i>
            <span className='v2-body-large'>
              <strong>Repite los casos difíciles</strong> — Volver a practicar casos similares te ayudará a consolidar el conocimiento.
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
};

export default V2ErrorReview;
