import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useHistory, useLocation } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import { trackFlashcardReviewed } from '../../services/analyticsEvents';
import useMySpecialties from '../hooks/useMySpecialties';
import {
  enqueuePendingReview,
  flushPendingReviews,
  getErrorStatus,
  isDiscardableReviewError,
  loadPendingReviews,
  matchesPendingReviewEntry,
  removePendingReview,
} from '../../utils/flashcardReviewQueue';
import '../styles/v2-theme.css';

// Loading skeleton
const LoadingSkeleton = () => (
  <div className='v2-flashcard-study-container'>
    <div className='v2-mb-24'>
      <div className='skeleton-title' style={{ height: '28px', width: '40%' }} />
      <div className='skeleton-text' style={{ height: '16px', width: '20%' }} />
    </div>
    <div className='skeleton-bar v2-mb-32' style={{ height: '8px' }} />
    <div className='v2-card v2-card-elevated v2-flex-center' style={{ minHeight: '300px' }}>
      <div className='skeleton-text' style={{ width: '80%' }} />
    </div>
  </div>
);

// Inline pending review sync banner
const SyncQueueBanner = ({
  pendingCount,
  isSyncing,
  syncNotice,
  onSync,
  onDismissNotice,
  buttonLabel = 'Reintentar',
}) => {
  if (pendingCount === 0 && !syncNotice) return null;

  return (
    <div className='v2-flashcard-sync-stack'>
      {pendingCount > 0 && (
        <div className='v2-flashcard-sync-banner' role='alert'>
          <div className='v2-flashcard-sync-banner-text'>
            <i className='material-icons v2-text-error' aria-hidden='true'>
              sync_problem
            </i>
            <span className='v2-label-large'>
              {pendingCount === 1
                ? '1 repaso pendiente de sincronizar'
                : `${pendingCount} repasos pendientes de sincronizar`}
            </span>
          </div>
          <button
            type='button'
            className='v2-flashcard-sync-retry-btn'
            onClick={onSync}
            disabled={isSyncing}
          >
            {isSyncing ? 'Sincronizando...' : buttonLabel}
          </button>
        </div>
      )}

      {syncNotice && (
        <div className='v2-flashcard-sync-notice' role='status'>
          <div className='v2-flashcard-sync-banner-text'>
            <i className='material-icons v2-text-primary' aria-hidden='true'>
              info
            </i>
            <span className='v2-label-large'>{syncNotice}</span>
          </div>
          {onDismissNotice && (
            <button
              type='button'
              className='v2-btn-icon'
              onClick={onDismissNotice}
              aria-label='Cerrar aviso de sincronización'
            >
              <i className='material-icons' aria-hidden='true'>close</i>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// Empty state - no cards due
const EmptyState = ({
  onGoBack,
  specialtyName,
  isFilteredBySpecialty,
  pendingCount,
  isSyncing,
  syncNotice,
  onSyncPending,
  onDismissNotice,
}) => (
  <div className='v2-center-state v2-min-h-60vh'>
    <div className='v2-w-full' style={{ maxWidth: '520px' }}>
      <SyncQueueBanner
        pendingCount={pendingCount}
        isSyncing={isSyncing}
        syncNotice={syncNotice}
        onSync={onSyncPending}
        onDismissNotice={onDismissNotice}
        buttonLabel='Sincronizar pendientes'
      />
    </div>
    <div className='v2-icon-box-4xl v2-icon-box-primary'>
      <i className='material-icons' style={{ fontSize: '64px' }} aria-hidden='true'>
        check_circle
      </i>
    </div>
    <h2 className='v2-headline-medium'>¡Todo al día!</h2>
    <p className='v2-body-large v2-opacity-70' style={{ maxWidth: '400px' }}>
      {isFilteredBySpecialty
        ? `No tienes flashcards pendientes${specialtyName ? ` en ${specialtyName}` : ' en esta especialidad'} para hoy.`
        : 'No tienes flashcards pendientes para hoy. ¡Vuelve mañana para más repasos!'}
    </p>
    <div className='v2-flex v2-flex-wrap v2-flex-justify-center v2-gap-12 v2-mt-16'>
      {isFilteredBySpecialty && (
        <Link to='/flashcards/repaso' className='v2-btn-tonal v2-text-decoration-none'>
          <i className='material-icons' aria-hidden='true'>play_arrow</i>
          Repasar todas las pendientes
        </Link>
      )}
      <Link to='/flashcards' className='v2-btn-tonal v2-text-decoration-none'>
        <i className='material-icons' aria-hidden='true'>style</i>
        Ver Todas
      </Link>
      <Link to='/flashcards/crear' className='v2-btn-tonal v2-text-decoration-none'>
        <i className='material-icons' aria-hidden='true'>add</i>
        Crear flashcard
      </Link>
      <Link to='/flashcards/generar' className='v2-btn-tonal v2-text-decoration-none'>
        <i className='material-icons' aria-hidden='true'>auto_awesome</i>
        Generar con IA
      </Link>
      <button type='button' className='v2-btn-filled' onClick={onGoBack}>
        <i className='material-icons' aria-hidden='true'>home</i>
        Volver al Inicio
      </button>
    </div>
  </div>
);

// Session complete state
const SessionComplete = ({
  stats,
  pendingCount,
  isSyncing,
  syncNotice,
  onSyncPending,
  onDismissNotice,
  onStudyMore,
  onGoHome,
}) => (
  <div className='v2-center-state v2-min-h-60vh' style={{ gap: '24px' }}>
    <div className='v2-icon-box-3xl v2-icon-box-primary v2-pulse-animation'>
      <i className='material-icons' style={{ fontSize: '56px' }} aria-hidden='true'>
        emoji_events
      </i>
    </div>

    <div>
      <h2 className='v2-headline-medium'>¡Sesión Completada!</h2>
      <p className='v2-body-large v2-opacity-70 v2-mt-8'>
        Excelente trabajo en tu sesión de estudio
      </p>
    </div>

    <div className='v2-w-full' style={{ maxWidth: '520px' }}>
      <SyncQueueBanner
        pendingCount={pendingCount}
        isSyncing={isSyncing}
        syncNotice={syncNotice}
        onSync={onSyncPending}
        onDismissNotice={onDismissNotice}
        buttonLabel='Sincronizar pendientes'
      />
    </div>

    {/* Stats grid */}
    <div className='v2-grid-2 v2-gap-16 v2-mt-16'>
      <div className='v2-card v2-p-20 v2-text-center'>
        <div className='v2-headline-large v2-text-primary v2-text-bold'>
          {stats.total}
        </div>
        <div className='v2-label-large v2-opacity-70'>Total repasadas</div>
      </div>
      <div className='v2-card v2-p-20 v2-text-center'>
        <div className='v2-headline-large v2-text-primary v2-text-bold'>
          {stats.good}
        </div>
        <div className='v2-label-large v2-opacity-70'>Conocidas</div>
      </div>
      <div className='v2-card v2-p-20 v2-text-center'>
        <div className='v2-headline-large v2-text-error v2-text-bold'>
          {stats.again}
        </div>
        <div className='v2-label-large v2-opacity-70'>Para repasar</div>
      </div>
      <div className='v2-card v2-p-20 v2-text-center'>
        <div className='v2-headline-large v2-text-secondary v2-text-bold'>
          {Math.round((stats.good / Math.max(stats.total, 1)) * 100)}%
        </div>
        <div className='v2-label-large v2-opacity-70'>Tasa de acierto</div>
      </div>
    </div>

    <div className='v2-flex v2-flex-wrap v2-flex-justify-center v2-gap-12 v2-mt-16'>
      <Link to='/flashcards' className='v2-btn-tonal v2-text-decoration-none'>
        <i className='material-icons' aria-hidden='true'>style</i>
        Ver Todas
      </Link>
      <button type='button' className='v2-btn-tonal' onClick={onStudyMore}>
        <i className='material-icons' aria-hidden='true'>refresh</i>
        Repasar Más
      </button>
      <button type='button' className='v2-btn-filled' onClick={onGoHome}>
        <i className='material-icons' aria-hidden='true'>home</i>
        Volver al Inicio
      </button>
    </div>
  </div>
);

// Responsive, scrollable flashcard component without clipped absolute faces
const Flashcard = ({ card, isFlipped, onFlip }) => (
  <div
    className={`v2-card v2-card-elevated v2-flashcard-study-card ${isFlipped ? 'is-flipped' : ''}`}
    onClick={!isFlipped ? onFlip : undefined}
    role={isFlipped ? 'region' : 'button'}
    tabIndex={isFlipped ? undefined : 0}
    aria-label={isFlipped ? 'Tarjeta volteada, respuesta visible' : 'Toca para ver la respuesta'}
    onKeyDown={!isFlipped ? (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onFlip();
      }
    } : undefined}
  >
    <div className='v2-flashcard-study-scroll'>
      {!isFlipped ? (
        <div className='v2-flashcard-face v2-flashcard-face-front'>
          <span className='v2-label-small v2-text-primary v2-text-uppercase v2-flashcard-face-kicker'>
            Pregunta
          </span>
          <h2 className='v2-title-large v2-flashcard-question-text'>
            {card.front}
          </h2>
          <p className='v2-label-large v2-flex-align-center v2-gap-8 v2-mt-24 v2-opacity-60 v2-mb-0'>
            <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>touch_app</i>
            Toca para ver la respuesta
          </p>
        </div>
      ) : (
        <div className='v2-flashcard-face v2-flashcard-face-back'>
          <span className='v2-label-small v2-text-primary v2-text-uppercase v2-flashcard-face-kicker'>
            Respuesta clínica
          </span>
          <div className='v2-flashcard-answer-panel'>
            <p className='v2-body-large v2-whitespace-preline v2-line-height-relaxed v2-m-0'>
              {card.back}
            </p>
          </div>
        </div>
      )}
    </div>
  </div>
);

const LEGACY_INTERVAL_SUBLABELS = {
  1: '< 1 día',
  3: '2-3 días',
  4: '4-6 días',
  5: '7+ días',
};

const hasServerIntervalPreviews = (intervalPreviews) => {
  if (!intervalPreviews || typeof intervalPreviews !== 'object' || Array.isArray(intervalPreviews)) {
    return false;
  }
  return [1, 3, 4, 5].some((quality) => {
    const preview = intervalPreviews[quality] ?? intervalPreviews[String(quality)];
    return (
      (typeof preview === 'string' && preview.trim().length > 0)
      || (preview && typeof preview === 'object' && (
        (typeof preview.label === 'string' && preview.label.trim().length > 0)
        || typeof preview.days === 'number'
      ))
    );
  });
};

const supportsSameSessionRepeat = (intervalPreviews) => {
  if (!hasServerIntervalPreviews(intervalPreviews)) return false;
  const againPreview = intervalPreviews[1] ?? intervalPreviews['1'];
  if (!againPreview) return false;
  if (typeof againPreview === 'string') {
    return againPreview.trim().toLowerCase() === 'en esta sesión';
  }
  if (typeof againPreview === 'object') {
    if (typeof againPreview.days === 'number') return againPreview.days <= 0;
    if (typeof againPreview.label === 'string') {
      return againPreview.label.trim().toLowerCase() === 'en esta sesión';
    }
  }
  return false;
};

const getIntervalSublabel = (intervalPreviews, quality) => {
  if (!hasServerIntervalPreviews(intervalPreviews)) {
    return LEGACY_INTERVAL_SUBLABELS[quality] || '';
  }
  const preview = intervalPreviews[quality] ?? intervalPreviews[String(quality)];
  if (typeof preview === 'string' && preview.trim()) return preview;
  if (preview && typeof preview.label === 'string' && preview.label.trim()) return preview.label;
  if (preview && typeof preview.days === 'number') {
    if (preview.days <= 0) return 'En esta sesión';
    return preview.days === 1 ? '1 día' : `${preview.days} días`;
  }
  return LEGACY_INTERVAL_SUBLABELS[quality] || '';
};

// Quality rating buttons (SM-2 mapped to UI)
const QualityButtons = ({ onRate, disabled, intervalPreviews }) => {
  const buttons = [
    { quality: 1, label: 'Otra vez', shortcut: '1', variant: 'again', color: 'var(--v2-rating-again)', icon: 'replay' },
    { quality: 3, label: 'Difícil', shortcut: '2', variant: 'hard', color: 'var(--v2-rating-hard)', icon: 'schedule' },
    { quality: 4, label: 'Bien', shortcut: '3 / Espacio', variant: 'good', color: 'var(--v2-rating-good)', icon: 'check_circle' },
    { quality: 5, label: 'Fácil', shortcut: '4', variant: 'easy', color: 'var(--v2-rating-easy)', icon: 'bolt' },
  ];

  return (
    <section aria-label='Calificar repaso' className='v2-rating-grid v2-flashcard-quality-grid'>
      {buttons.map((btn) => (
        <button
          key={btn.quality}
          type='button'
          className={`v2-card v2-flashcard-quality-btn v2-flashcard-quality-btn--${btn.variant}`}
          onClick={() => onRate(btn.quality)}
          disabled={disabled}
          aria-label={`Calificar como ${btn.label} (atajo: tecla ${btn.shortcut})`}
          title={`Atajo: ${btn.shortcut}`}
        >
          <span className='v2-flashcard-quality-icon'>
            <i className='material-icons' style={{ color: btn.color }} aria-hidden='true'>
              {btn.icon}
            </i>
          </span>
          <span className='v2-flashcard-quality-meta'>
            <span className='v2-label-large v2-text-semibold v2-flashcard-quality-label'>
              {btn.label}
              <span className='v2-flashcard-quality-shortcut'> [{btn.shortcut}]</span>
            </span>
            <span className='v2-label-small v2-opacity-70'>
              {getIntervalSublabel(intervalPreviews, btn.quality)}
            </span>
          </span>
        </button>
      ))}
    </section>
  );
};

// Error state
const ErrorState = ({ message, onRetry }) => (
  <div className='v2-error-state'>
    <div className='v2-icon-box-md v2-icon-box-error'>
      <i className='material-icons' style={{ fontSize: '40px' }} aria-hidden='true'>
        error_outline
      </i>
    </div>
    <h2 className='v2-title-large'>No se pudieron cargar las flashcards</h2>
    <p className='v2-body-large v2-opacity-70'>{message}</p>
    <button type='button' className='v2-btn-filled' onClick={onRetry}>
      <i className='material-icons' aria-hidden='true'>refresh</i>
      Reintentar
    </button>
  </div>
);

const V2FlashcardStudy = () => {
  const history = useHistory();
  const location = useLocation();
  const specialtyId = useMemo(
    () => (new URLSearchParams(location.search).get('especialidad') || '').trim(),
    [location.search]
  );
  const { allSpecialties } = useMySpecialties({ loadCategories: Boolean(specialtyId) });

  // State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [flashcards, setFlashcards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isSessionComplete, setIsSessionComplete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Resilient review queue state
  const [pendingReviews, setPendingReviews] = useState(() => loadPendingReviews());
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
  const [syncNotice, setSyncNotice] = useState(null);

  const isFlushingRef = useRef(false);
  const isMountedRef = useRef(true);
  const fetchRequestIdRef = useRef(0);
  const reviewChainsRef = useRef(new Map());
  const latestReviewSeqRef = useRef(new Map());
  const cardInstanceIdRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      fetchRequestIdRef.current += 1;
    };
  }, []);

  // Session stats
  const [sessionStats, setSessionStats] = useState({
    total: 0,
    good: 0,
    again: 0,
  });

  // Current card
  const currentCard = useMemo(() => {
    return flashcards[currentIndex] || null;
  }, [flashcards, currentIndex]);

  const activeSpecialtyName = useMemo(() => {
    if (!specialtyId) return null;
    const match = allSpecialties.find((spec) => String(spec?.id) === String(specialtyId));
    if (match?.name) return match.name;
    if (typeof currentCard?.category === 'string' && currentCard.category && currentCard.category !== 'General') {
      return currentCard.category;
    }
    if (currentCard?.category?.name) return currentCard.category.name;
    return null;
  }, [allSpecialties, currentCard, specialtyId]);

  const currentCardCategoryLabel = useMemo(() => {
    if (typeof currentCard?.category === 'string' && currentCard.category && currentCard.category !== 'General') {
      return currentCard.category;
    }
    if (currentCard?.category?.name) return currentCard.category.name;
    if (currentCard?.category_id != null) {
      const match = allSpecialties.find((spec) => String(spec?.id) === String(currentCard.category_id));
      if (match?.name) return match.name;
    }
    return activeSpecialtyName || 'General';
  }, [activeSpecialtyName, allSpecialties, currentCard]);

  // Progress percentage
  const progress = useMemo(() => {
    if (flashcards.length === 0) return 0;
    return (currentIndex / flashcards.length) * 100;
  }, [currentIndex, flashcards.length]);

  // Serialize live and pending review submissions per card so older requests
  // cannot complete after or overwrite newer ratings for the same card.
  const enqueueCardReview = useCallback((flashcardId, task) => {
    const cardKey = String(flashcardId);
    const previousChain = reviewChainsRef.current.get(cardKey);
    const runTask = () => task();
    const requestPromise = previousChain
      ? previousChain.then(runTask, runTask)
      : runTask();

    const currentChain = Promise.resolve(requestPromise).finally(() => {
      if (reviewChainsRef.current.get(cardKey) === currentChain) {
        reviewChainsRef.current.delete(cardKey);
      }
    });

    reviewChainsRef.current.set(cardKey, currentChain);
    return currentChain;
  }, []);

  // Sync queued reviews against backend
  const syncPendingReviews = useCallback(async (options = {}) => {
    if (isFlushingRef.current) return;
    if (loadPendingReviews().length === 0) {
      if (isMountedRef.current) setPendingReviews([]);
      return;
    }

    isFlushingRef.current = true;
    if (isMountedRef.current) setIsSyncingQueue(true);

    try {
      const result = await flushPendingReviews(
        (flashcardId, quality, pendingEntry) => {
          const cardKey = String(flashcardId);
          const seqAtSchedule = latestReviewSeqRef.current.get(cardKey) || 0;
          return enqueueCardReview(flashcardId, () => {
            const hasNewerLiveRating = (latestReviewSeqRef.current.get(cardKey) || 0) !== seqAtSchedule;
            const stillQueued = loadPendingReviews().some(
              (entry) => matchesPendingReviewEntry(entry, pendingEntry)
            );
            if (hasNewerLiveRating || !stillQueued) {
              return { skipped: true };
            }
            return FlashcardService.reviewFlashcard(flashcardId, quality);
          });
        },
        options
      );

      if (!isMountedRef.current) return;
      setPendingReviews(result.remaining);

      if (result.discardedCount > 0) {
        setSyncNotice(
          result.discardedCount === 1
            ? 'Se descartó 1 repaso porque la flashcard ya no está disponible.'
            : `Se descartaron ${result.discardedCount} repasos porque esas flashcards ya no están disponibles.`
        );
      } else if (result.syncedCount > 0 && result.remaining.length === 0 && options.announceSuccess) {
        setSyncNotice(
          result.syncedCount === 1
            ? 'Se sincronizó 1 repaso pendiente.'
            : `Se sincronizaron ${result.syncedCount} repasos pendientes.`
        );
      }
    } finally {
      isFlushingRef.current = false;
      if (isMountedRef.current) setIsSyncingQueue(false);
    }
  }, [enqueueCardReview]);

  // Auto-flush queued reviews when browser reconnects
  useEffect(() => {
    const handleOnline = () => {
      if (loadPendingReviews().length > 0) {
        syncPendingReviews();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [syncPendingReviews]);

  // Fetch due flashcards
  const fetchDueFlashcards = useCallback(async () => {
    const requestId = ++fetchRequestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const res = await FlashcardService.getDueFlashcards(specialtyId || undefined);
      if (!isMountedRef.current || requestId !== fetchRequestIdRef.current) return;
      const data = Array.isArray(res.data) ? res.data : [];
      // GET /flashcards/due devuelve user_flashcards con la flashcard anidada.
      const cards = data.map((item) => {
        const card = item?.flashcard || item;
        const serverPreviews = item?.interval_previews || card?.interval_previews || null;
        return {
          ...card,
          id: item?.flashcard ? item.flashcard.id : (item?.flashcard_id ?? item?.id),
          category: card?.category || 'General',
          interval_previews: hasServerIntervalPreviews(serverPreviews) ? serverPreviews : null,
          isRepeat: false,
          _instanceId: ++cardInstanceIdRef.current,
        };
      });
      setFlashcards(cards);
    } catch (err) {
      if (!isMountedRef.current || requestId !== fetchRequestIdRef.current) return;
      console.error('Error fetching flashcards:', { status: getErrorStatus(err) });
      setFlashcards([]);
      setError('No se pudieron cargar las flashcards. Inténtalo de nuevo.');
    } finally {
      if (isMountedRef.current && requestId === fetchRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, [specialtyId]);

  // Initial fetch and reset when specialty filter changes
  useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setIsSessionComplete(false);
    setSessionStats({ total: 0, good: 0, again: 0 });
    fetchDueFlashcards();
  }, [fetchDueFlashcards]);

  // Handle card flip
  const handleFlip = useCallback(() => {
    setIsFlipped((prev) => (prev ? prev : true));
  }, []);

  // Handle quality rating
  const handleRate = useCallback((quality) => {
    if (isSubmitting || !currentCard) return;

    const ratedCardId = currentCard.id;
    const cardKey = String(ratedCardId);
    const reviewSeq = (latestReviewSeqRef.current.get(cardKey) || 0) + 1;
    latestReviewSeqRef.current.set(cardKey, reviewSeq);
    setIsSubmitting(true);

    try {
      const shouldRequeue = quality < 3 && supportsSameSessionRepeat(currentCard.interval_previews);
      const requeuedInstanceId = shouldRequeue ? ++cardInstanceIdRef.current : null;

      // Serialize review submissions per card so repeated ratings and pending resends preserve order
      enqueueCardReview(ratedCardId, () => (
        FlashcardService.reviewFlashcard(ratedCardId, quality)
          .then((res) => {
            const isLatestForCard = latestReviewSeqRef.current.get(cardKey) === reviewSeq;
            if (requeuedInstanceId !== null && isMountedRef.current) {
              const serverPreviews = res?.data?.interval_previews;
              if (hasServerIntervalPreviews(serverPreviews)) {
                setFlashcards((prev) => prev.map((card) => (
                  card._instanceId === requeuedInstanceId
                    ? { ...card, interval_previews: serverPreviews }
                    : card
                )));
              }
            }
            if (!isLatestForCard) return;

            if (loadPendingReviews().length > 0) {
              const updatedQueue = removePendingReview(ratedCardId);
              if (!isMountedRef.current) return;
              setPendingReviews(updatedQueue);
              if (updatedQueue.length > 0) {
                syncPendingReviews({ excludeFlashcardId: ratedCardId });
              }
            }
          })
          .catch((err) => {
            console.error('Error submitting flashcard review:', { status: getErrorStatus(err) });
            const isLatestForCard = latestReviewSeqRef.current.get(cardKey) === reviewSeq;
            if (!isLatestForCard) return;

            if (isDiscardableReviewError(err)) {
              const updatedQueue = removePendingReview(ratedCardId);
              if (!isMountedRef.current) return;
              setPendingReviews(updatedQueue);
              return;
            }
            const updatedQueue = enqueuePendingReview(ratedCardId, quality);
            if (!isMountedRef.current) return;
            setPendingReviews(updatedQueue);
          })
      ));

      trackFlashcardReviewed({
        quality,
        isLastCard: !shouldRequeue && currentIndex >= flashcards.length - 1,
      });

      // Update session stats
      setSessionStats((prev) => ({
        total: prev.total + 1,
        good: quality >= 4 ? prev.good + 1 : prev.good,
        again: quality < 3 ? prev.again + 1 : prev.again,
      }));

      // Re-queue cards rated "Otra vez" (quality < 3) at the end of the current session
      // only when the API explicitly supports same-session repetition.
      if (shouldRequeue) {
        const requeuedCard = {
          ...currentCard,
          _instanceId: requeuedInstanceId,
          isRepeat: true,
          repeatCount: (currentCard.repeatCount || 0) + 1,
        };
        setFlashcards((prev) => [...prev, requeuedCard]);
        setIsFlipped(false);
        setCurrentIndex((prev) => prev + 1);
      } else if (currentIndex < flashcards.length - 1) {
        setIsFlipped(false);
        setCurrentIndex((prev) => prev + 1);
      } else {
        setIsFlipped(false);
        setIsSessionComplete(true);
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [currentCard, currentIndex, enqueueCardReview, flashcards.length, isSubmitting, syncPendingReviews]);

  // Manual retry handler
  const handleManualSync = useCallback(() => {
    setSyncNotice(null);
    syncPendingReviews({ announceSuccess: true });
  }, [syncPendingReviews]);

  // Restart session
  const handleRestartSession = useCallback(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setIsSessionComplete(false);
    setSessionStats({ total: 0, good: 0, again: 0 });
    fetchDueFlashcards();
  }, [fetchDueFlashcards]);

  // Go home
  const handleGoHome = useCallback(() => {
    history.push('/dashboard');
  }, [history]);

  // Keyboard shortcuts: stable listener that reads the latest render via ref;
  // layout effect updates the ref synchronously in each commit before the next keydown.
  const keyHandlerRef = useRef(null);
  useLayoutEffect(() => {
    keyHandlerRef.current = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (loading || isSubmitting || isSessionComplete || !currentCard) return;

      const { key } = e;

      if (!isFlipped) {
        if (key === ' ' || key === 'Enter') {
          e.preventDefault();
          handleFlip();
        }
      } else {
        if (key === '1') {
          handleRate(1);
        } else if (key === '2') {
          handleRate(3);
        } else if (key === '3' || key === ' ' || key === 'Enter') {
          e.preventDefault();
          handleRate(4);
        } else if (key === '4') {
          handleRate(5);
        }
      }
    };
  });

  useLayoutEffect(() => {
    const handleKeyDown = (e) => keyHandlerRef.current?.(e);
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Loading state
  if (loading) {
    return (
      <div className='v2-flashcard-study-container'>
        <LoadingSkeleton />
      </div>
    );
  }

  // Error state
  if (error && flashcards.length === 0) {
    return (
      <div className='v2-flashcard-study-container'>
        <ErrorState message={error} onRetry={fetchDueFlashcards} />
      </div>
    );
  }

  // Empty state (no cards due)
  if (flashcards.length === 0) {
    return (
      <div className='v2-flashcard-study-container'>
        <EmptyState
          onGoBack={handleGoHome}
          specialtyName={activeSpecialtyName}
          isFilteredBySpecialty={Boolean(specialtyId)}
          pendingCount={pendingReviews.length}
          isSyncing={isSyncingQueue}
          syncNotice={syncNotice}
          onSyncPending={handleManualSync}
          onDismissNotice={() => setSyncNotice(null)}
        />
      </div>
    );
  }

  // Session complete state
  if (isSessionComplete) {
    return (
      <div className='v2-flashcard-study-container'>
        <SessionComplete
          stats={sessionStats}
          pendingCount={pendingReviews.length}
          isSyncing={isSyncingQueue}
          syncNotice={syncNotice}
          onSyncPending={handleManualSync}
          onDismissNotice={() => setSyncNotice(null)}
          onStudyMore={handleRestartSession}
          onGoHome={handleGoHome}
        />
      </div>
    );
  }

  return (
    <div className='v2-flashcard-study-container'>
      {/* Header */}
      <header className='v2-flashcard-study-header'>
        <div className='v2-flashcard-study-header-top'>
          <div>
            <h1 className='v2-headline-medium v2-m-0'>Repaso Flashcards</h1>
            <div className='v2-flex v2-flex-wrap v2-flex-align-center v2-gap-8 v2-mt-8'>
              <span className='v2-badge v2-badge-primary'>
                {currentCardCategoryLabel}
              </span>
              {currentCard?.isRepeat && (
                <span className='v2-badge v2-badge-tertiary v2-flashcard-repeat-badge'>
                  <i className='material-icons' aria-hidden='true'>replay</i>
                  Repaso en esta sesión
                </span>
              )}
              {specialtyId && (
                <>
                  <span className='v2-badge v2-badge-tertiary'>
                    Filtro: {activeSpecialtyName || `Especialidad #${specialtyId}`}
                  </span>
                  <Link
                    to='/flashcards/repaso'
                    className='v2-label-medium v2-text-primary v2-flashcard-study-clear-filter'
                  >
                    Repasar todas
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className='v2-flashcard-study-header-right'>
            <Link
              to='/flashcards'
              className='v2-flashcard-pill-link v2-text-decoration-none'
            >
              <i className='material-icons' aria-hidden='true'>style</i>
              <span>Ver Todas</span>
            </Link>
            <div className='v2-flashcard-counter-pill'>
              <span className='v2-label-large v2-text-semibold'>
                {currentIndex + 1} / {flashcards.length}
              </span>
            </div>
          </div>
        </div>

        <nav className='v2-flashcard-header-links' aria-label='Acciones de flashcards'>
          <Link
            to='/flashcards/crear'
            className='v2-flashcard-pill-link v2-text-decoration-none'
          >
            <i className='material-icons' aria-hidden='true'>add</i>
            <span>Crear flashcard</span>
          </Link>
          <Link
            to='/flashcards/generar'
            className='v2-flashcard-pill-link v2-flashcard-pill-link--secondary v2-text-decoration-none'
          >
            <i className='material-icons' aria-hidden='true'>auto_awesome</i>
            <span>Generar con IA</span>
          </Link>
        </nav>
      </header>

      {/* Progress bar */}
      <div className='v2-linear-progress v2-mb-16'>
        <div
          className='v2-linear-progress-bar'
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Inline sync queue banner */}
      <SyncQueueBanner
        pendingCount={pendingReviews.length}
        isSyncing={isSyncingQueue}
        syncNotice={syncNotice}
        onSync={handleManualSync}
        onDismissNotice={() => setSyncNotice(null)}
        buttonLabel='Reintentar'
      />

      {/* Flashcard */}
      {currentCard && (
        <>
          <Flashcard
            key={`${currentCard.id ?? 'card'}-${currentIndex}`}
            card={currentCard}
            isFlipped={isFlipped}
            onFlip={handleFlip}
          />

          {/* Quality rating buttons (shown after flip) */}
          {isFlipped && (
            <QualityButtons
              onRate={handleRate}
              disabled={isSubmitting}
              intervalPreviews={currentCard.interval_previews}
            />
          )}

          {/* Show flip hint when not flipped */}
          {!isFlipped && (
            <div className='v2-flex-justify-center v2-mt-24'>
              <button
                type='button'
                className='v2-btn-tonal'
                onClick={handleFlip}
                aria-label='Mostrar Respuesta (atajo: Espacio)'
                title='Atajo: Espacio'
              >
                <i className='material-icons' aria-hidden='true'>visibility</i>
                Mostrar Respuesta <span className='v2-opacity-50' style={{ fontSize: '0.8em', marginLeft: '4px' }}>[Espacio]</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Quick stats during session */}
      <div className='v2-flex-justify-center v2-gap-24 v2-mt-24'>
        <div className='v2-flex-align-center v2-gap-8'>
          <i className='material-icons v2-text-primary' style={{ fontSize: '16px' }} aria-hidden='true'>check_circle</i>
          <span className='v2-label-large v2-opacity-70'>
            Conocidas: {sessionStats.good}
          </span>
        </div>
        <div className='v2-flex-align-center v2-gap-8'>
          <i className='material-icons v2-text-error' style={{ fontSize: '16px' }} aria-hidden='true'>replay</i>
          <span className='v2-label-large v2-opacity-70'>
            Otra vez: {sessionStats.again}
          </span>
        </div>
      </div>
    </div>
  );
};

export default V2FlashcardStudy;
