import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useHistory, useLocation } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import Auth from '../../modules/Auth';
import useMySpecialties from '../hooks/useMySpecialties';
import { getErrorStatus, loadPendingReviews } from '../../utils/flashcardReviewQueue';
import {
  readStoredHubSpecialtyIds,
  saveStoredHubSpecialtyIds,
} from '../utils/flashcardHubSpecialties';
import V2AlertBanner from '../components/V2AlertBanner';
import '../styles/v2-theme.css';

const GENERAL_CATEGORY_ID = '__general__';

const getCardCategoryId = (card) => {
  if (card?.category_id != null) return String(card.category_id);
  if (card?.category?.id != null) return String(card.category.id);
  return null;
};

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
  const history = useHistory();
  const location = useLocation();
  const {
    allSpecialties,
    preferredIds,
    loading: specialtiesLoading,
  } = useMySpecialties();

  const currentUser = useMemo(() => {
    try {
      return Auth.getUserInfo() || null;
    } catch {
      return null;
    }
  }, []);
  const currentUserId = currentUser?.id;

  const querySpecialtyId = useMemo(
    () => (new URLSearchParams(location.search).get('especialidad') || '').trim(),
    [location.search]
  );

  const clearQuerySpecialtyParam = useCallback(() => {
    const params = new URLSearchParams(location.search);
    if (!params.has('especialidad')) return;
    params.delete('especialidad');
    const nextSearch = params.toString();
    history.replace({
      pathname: location.pathname,
      search: nextSearch ? `?${nextSearch}` : '',
      hash: location.hash,
    });
  }, [history, location.hash, location.pathname, location.search]);

  const [flashcards, setFlashcards] = useState([]);
  const [uncategorizedCount, setUncategorizedCount] = useState(0);
  const [totalDueCount, setTotalDueCount] = useState(0);
  const [totalDueLoaded, setTotalDueLoaded] = useState(false);
  const [scopedDueCount, setScopedDueCount] = useState(0);
  const [scopedDueLoaded, setScopedDueLoaded] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedSpecialtyIds, setSelectedSpecialtyIds] = useState(
    () => readStoredHubSpecialtyIds(currentUserId)
  );
  const [specialtySearch, setSpecialtySearch] = useState('');
  const [expandedCards, setExpandedCards] = useState({});
  const [enrollingCardIds, setEnrollingCardIds] = useState({});
  const [enrollingDeckCategoryIds, setEnrollingDeckCategoryIds] = useState({});
  const [enrollError, setEnrollError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pendingSyncCount] = useState(() => loadPendingReviews().length);

  const requestIdRef = useRef(0);
  const totalDueRequestIdRef = useRef(0);
  const scopedDueRequestIdRef = useRef(0);
  const isMountedRef = useRef(true);
  const appliedQuerySpecialtyRef = useRef('');
  const activeScopeRef = useRef({
    selectedCategoryId: '',
    effectiveCategoryId: '',
    isFilteredToSingleSpecialty: false,
    selectedSpecialtyIdSet: new Set(),
  });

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

  const selectedSpecialties = useMemo(() => {
    const byId = new Map(
      allSpecialties
        .filter((spec) => spec && spec.id !== undefined && spec.id !== null)
        .map((spec) => [String(spec.id), spec])
    );
    return (selectedSpecialtyIds || [])
      .map((id) => byId.get(String(id)))
      .filter(Boolean);
  }, [allSpecialties, selectedSpecialtyIds]);

  const selectedSpecialtyIdSet = useMemo(
    () => new Set(selectedSpecialties.map((spec) => String(spec.id))),
    [selectedSpecialties]
  );

  const profilePreferredIds = useMemo(
    () => (Array.isArray(preferredIds) ? preferredIds.map((id) => String(id)).filter(Boolean) : []),
    [preferredIds]
  );

  const hasDivergedFromProfile = useMemo(() => {
    if (specialtiesLoading || selectedSpecialtyIds === null) return false;
    const currentIds = selectedSpecialties.map((spec) => String(spec.id));
    if (currentIds.length !== profilePreferredIds.length) return true;
    const profileSet = new Set(profilePreferredIds);
    return currentIds.some((id) => !profileSet.has(id));
  }, [profilePreferredIds, selectedSpecialties, selectedSpecialtyIds, specialtiesLoading]);

  const effectiveCategoryId = selectedCategoryId && selectedCategoryId !== GENERAL_CATEGORY_ID
    ? selectedCategoryId
    : '';

  const getCategoryLabel = useCallback((card) => {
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
  }, [categoryNameById]);

  const isUncategorizedCard = useCallback((card) => {
    if (getCardCategoryId(card) !== null) return false;
    const label = getCategoryLabel(card);
    return !label || label === 'General';
  }, [getCategoryLabel]);

  const fetchFlashcards = useCallback(async (categoryId) => {
    const currentRequestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const res = await FlashcardService.getFlashcards(categoryId || undefined);
      if (!isMountedRef.current || currentRequestId !== requestIdRef.current) return;
      const list = Array.isArray(res?.data) ? res.data : [];
      setFlashcards(list);
      if (!categoryId) {
        setUncategorizedCount(list.filter(isUncategorizedCard).length);
      }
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
  }, [isUncategorizedCard]);

  const fetchTotalDueCount = useCallback(async () => {
    const currentRequestId = ++totalDueRequestIdRef.current;
    try {
      const res = await FlashcardService.getDueFlashcards();
      if (!isMountedRef.current || currentRequestId !== totalDueRequestIdRef.current) return;
      const list = Array.isArray(res?.data) ? res.data : [];
      setTotalDueCount(list.length);
      setTotalDueLoaded(true);
    } catch (err) {
      if (!isMountedRef.current || currentRequestId !== totalDueRequestIdRef.current) return;
      console.error('Error loading due flashcards summary:', { status: getErrorStatus(err) });
      setTotalDueCount(0);
      setTotalDueLoaded(true);
    }
  }, []);

  const fetchScopedDueCount = useCallback(async (categoryId) => {
    const currentRequestId = ++scopedDueRequestIdRef.current;
    setScopedDueLoaded(false);

    try {
      const res = await FlashcardService.getDueFlashcards(categoryId);
      if (!isMountedRef.current || currentRequestId !== scopedDueRequestIdRef.current) return;
      const list = Array.isArray(res?.data) ? res.data : [];
      setScopedDueCount(list.length);
      setScopedDueLoaded(true);
    } catch (err) {
      if (!isMountedRef.current || currentRequestId !== scopedDueRequestIdRef.current) return;
      console.error('Error loading scoped due flashcards summary:', { status: getErrorStatus(err) });
      setScopedDueCount(0);
      setScopedDueLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchTotalDueCount();
  }, [fetchTotalDueCount]);

  useEffect(() => {
    if (selectedSpecialtyIds !== null || specialtiesLoading) return;
    setSelectedSpecialtyIds(profilePreferredIds);
  }, [selectedSpecialtyIds, specialtiesLoading, profilePreferredIds]);

  useEffect(() => {
    if (selectedSpecialtyIds === null) return;
    saveStoredHubSpecialtyIds(currentUserId, selectedSpecialtyIds);
  }, [selectedSpecialtyIds, currentUserId]);

  useEffect(() => {
    if (!querySpecialtyId) {
      appliedQuerySpecialtyRef.current = '';
      return;
    }
    if (specialtiesLoading || selectedSpecialtyIds === null) return;
    if (appliedQuerySpecialtyRef.current === querySpecialtyId) return;
    if (!allSpecialties.some((spec) => String(spec.id) === querySpecialtyId)) return;

    appliedQuerySpecialtyRef.current = querySpecialtyId;
    setSelectedSpecialtyIds((prev) => {
      const current = Array.isArray(prev) ? prev : [];
      if (current.includes(querySpecialtyId)) return current;
      return [...current, querySpecialtyId];
    });
    setSelectedCategoryId(querySpecialtyId);
    setExpandedCards({});
  }, [allSpecialties, querySpecialtyId, selectedSpecialtyIds, specialtiesLoading]);

  useEffect(() => {
    if (selectedSpecialtyIds === null) return;
    if (selectedSpecialties.length === 0) {
      requestIdRef.current += 1;
      setFlashcards([]);
      setUncategorizedCount(0);
      setError(null);
      setLoading(false);
      return;
    }
    fetchFlashcards(effectiveCategoryId);
  }, [effectiveCategoryId, fetchFlashcards, selectedSpecialties.length, selectedSpecialtyIds]);

  const visibleFlashcards = useMemo(() => {
    if (!selectedSpecialtyIds || selectedSpecialtyIds.length === 0) return [];
    if (selectedCategoryId === GENERAL_CATEGORY_ID) {
      return flashcards.filter(isUncategorizedCard);
    }

    const activeId = selectedCategoryId;
    return flashcards.filter((card) => {
      if (!activeId && isUncategorizedCard(card)) {
        return true;
      }

      const cardCategoryId = getCardCategoryId(card);
      if (cardCategoryId !== null) {
        if (activeId) return cardCategoryId === activeId;
        return selectedSpecialtyIdSet.has(cardCategoryId);
      }
      const matchingSpecialty = selectedSpecialties.find(
        (spec) => String(spec.name) === getCategoryLabel(card)
      );
      if (!matchingSpecialty) return false;
      return activeId ? String(matchingSpecialty.id) === activeId : true;
    });
  }, [
    flashcards,
    getCategoryLabel,
    isUncategorizedCard,
    selectedCategoryId,
    selectedSpecialties,
    selectedSpecialtyIdSet,
    selectedSpecialtyIds,
  ]);

  const searchResults = useMemo(() => {
    const term = specialtySearch.trim().toLowerCase();
    if (!term) return [];
    return allSpecialties.filter((spec) => (
      !selectedSpecialtyIdSet.has(String(spec.id))
      && String(spec.name || '').toLowerCase().includes(term)
    ));
  }, [allSpecialties, selectedSpecialtyIdSet, specialtySearch]);

  const handleSelectCategory = (categoryId) => {
    setSelectedCategoryId(categoryId);
    setExpandedCards({});
    setEnrollError(null);
  };

  const handleAddSpecialty = (specialty) => {
    const specialtyId = String(specialty.id);
    setSelectedSpecialtyIds((prev) => {
      const current = Array.isArray(prev) ? prev : [];
      if (current.includes(specialtyId)) return current;
      return [...current, specialtyId];
    });
    setSelectedCategoryId('');
    setExpandedCards({});
    setEnrollError(null);
    setSpecialtySearch('');
  };

  const handleRemoveSpecialty = (specialtyId) => {
    const idToRemove = String(specialtyId);
    setSelectedSpecialtyIds((prev) => (
      Array.isArray(prev) ? prev.filter((id) => String(id) !== idToRemove) : []
    ));
    if (selectedCategoryId === idToRemove) {
      setSelectedCategoryId('');
      setExpandedCards({});
      setEnrollError(null);
    }
    if (querySpecialtyId && querySpecialtyId === idToRemove) {
      clearQuerySpecialtyParam();
    }
  };

  const handleResetSpecialtiesFromProfile = () => {
    setSelectedSpecialtyIds(profilePreferredIds);
    if (
      selectedCategoryId
      && selectedCategoryId !== GENERAL_CATEGORY_ID
      && !profilePreferredIds.includes(selectedCategoryId)
    ) {
      setSelectedCategoryId('');
      setExpandedCards({});
      setEnrollError(null);
    }
    if (querySpecialtyId && !profilePreferredIds.includes(querySpecialtyId)) {
      clearQuerySpecialtyParam();
    }
  };

  const toggleCardAnswer = (cardId) => {
    setExpandedCards((prev) => ({
      ...prev,
      [cardId]: !prev[cardId],
    }));
  };

  const hasSelectedSpecialties = selectedSpecialties.length > 0;
  const showAllChip = selectedSpecialties.length > 1
    || (selectedSpecialties.length === 1 && uncategorizedCount > 0);
  const isFilteredToSingleSpecialty = hasSelectedSpecialties
    && Boolean(selectedCategoryId)
    && selectedCategoryId !== GENERAL_CATEGORY_ID;
  const activeSpecialtyName = isFilteredToSingleSpecialty
    ? (categoryNameById.get(String(effectiveCategoryId)) || '')
    : '';
  const activeDeckCategoryId = isFilteredToSingleSpecialty
    ? effectiveCategoryId
    : (selectedSpecialties.length === 1 && selectedCategoryId === '' && uncategorizedCount === 0
      ? String(selectedSpecialties[0].id)
      : '');
  const activeDeckSpecialtyName = isFilteredToSingleSpecialty
    ? activeSpecialtyName
    : (activeDeckCategoryId ? (selectedSpecialties[0]?.name || '') : '');

  const unenrolledVisibleCards = useMemo(
    () => visibleFlashcards.filter((card) => card?.enrolled === false),
    [visibleFlashcards]
  );

  const isEnrollingActiveDeck = Boolean(
    activeDeckCategoryId && enrollingDeckCategoryIds[String(activeDeckCategoryId)]
  );

  activeScopeRef.current = {
    selectedCategoryId,
    effectiveCategoryId,
    isFilteredToSingleSpecialty,
    selectedSpecialtyIdSet,
  };

  const handleEnrollCard = useCallback(async (cardId, cardCategoryId = null) => {
    if (!cardId) return;
    const key = String(cardId);
    const targetCategoryId = cardCategoryId !== null && cardCategoryId !== undefined
      ? String(cardCategoryId)
      : null;
    const initialSelectedCategoryId = activeScopeRef.current.selectedCategoryId;
    setEnrollError(null);
    setEnrollingCardIds((prev) => ({ ...prev, [key]: true }));

    try {
      const res = await FlashcardService.enrollFlashcard(cardId);
      if (!isMountedRef.current) return;
      const nextReviewStatus = res?.data?.review_status || 'new';
      setFlashcards((prev) => {
        if (!prev.some((card) => String(card.id) === key)) return prev;
        return prev.map((card) => (
          String(card.id) === key
            ? { ...card, enrolled: true, review_status: card.review_status || nextReviewStatus }
            : card
        ));
      });

      fetchTotalDueCount();
      const currentScope = activeScopeRef.current;
      if (
        currentScope.isFilteredToSingleSpecialty
        && currentScope.effectiveCategoryId
        && (targetCategoryId
          ? currentScope.effectiveCategoryId === targetCategoryId
          : currentScope.selectedCategoryId === initialSelectedCategoryId)
      ) {
        fetchScopedDueCount(currentScope.effectiveCategoryId);
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      console.error('Error enrolling flashcard:', { status: getErrorStatus(err) });
      if (activeScopeRef.current.selectedCategoryId === initialSelectedCategoryId) {
        setEnrollError('No se pudo agregar la flashcard a tu repaso. Inténtalo de nuevo.');
      }
    } finally {
      if (isMountedRef.current) {
        setEnrollingCardIds((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    }
  }, [fetchScopedDueCount, fetchTotalDueCount]);

  const handleEnrollDeck = useCallback(async () => {
    if (!activeDeckCategoryId) return;
    const targetCategoryId = String(activeDeckCategoryId);
    if (enrollingDeckCategoryIds[targetCategoryId]) return;
    const initialSelectedCategoryId = activeScopeRef.current.selectedCategoryId;
    setEnrollError(null);
    setEnrollingDeckCategoryIds((prev) => ({ ...prev, [targetCategoryId]: true }));

    try {
      const res = await FlashcardService.enrollDeck(targetCategoryId);
      if (!isMountedRef.current) return;
      const currentScope = activeScopeRef.current;
      const isViewingTargetSpecialty = currentScope.effectiveCategoryId === targetCategoryId;
      const isViewingAllIncludingTarget = currentScope.selectedCategoryId === ''
        && currentScope.selectedSpecialtyIdSet.has(targetCategoryId);
      const remaining = Number(res?.data?.remaining_unenrolled_count || 0);

      if (isViewingTargetSpecialty || isViewingAllIncludingTarget) {
        if (remaining > 0) {
          fetchFlashcards(currentScope.effectiveCategoryId);
        } else {
          setFlashcards((prev) => prev.map((card) => (
            getCardCategoryId(card) === targetCategoryId
              ? { ...card, enrolled: true, review_status: card.review_status || 'new' }
              : card
          )));
        }
      }

      fetchTotalDueCount();
      if (currentScope.isFilteredToSingleSpecialty && currentScope.effectiveCategoryId === targetCategoryId) {
        fetchScopedDueCount(targetCategoryId);
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      console.error('Error enrolling flashcard deck:', { status: getErrorStatus(err) });
      if (activeScopeRef.current.selectedCategoryId === initialSelectedCategoryId) {
        setEnrollError('No se pudo agregar el mazo a tu repaso. Inténtalo de nuevo.');
      }
    } finally {
      if (isMountedRef.current) {
        setEnrollingDeckCategoryIds((prev) => {
          const next = { ...prev };
          delete next[targetCategoryId];
          return next;
        });
      }
    }
  }, [activeDeckCategoryId, enrollingDeckCategoryIds, fetchFlashcards, fetchScopedDueCount, fetchTotalDueCount]);

  useEffect(() => {
    if (!isFilteredToSingleSpecialty || !effectiveCategoryId) {
      scopedDueRequestIdRef.current += 1;
      setScopedDueLoaded(false);
      return;
    }
    fetchScopedDueCount(effectiveCategoryId);
  }, [effectiveCategoryId, fetchScopedDueCount, isFilteredToSingleSpecialty]);

  const activeDueLoaded = isFilteredToSingleSpecialty ? scopedDueLoaded : totalDueLoaded;
  const activeDueCount = isFilteredToSingleSpecialty ? scopedDueCount : totalDueCount;
  const reviewHref = isFilteredToSingleSpecialty
    ? `/flashcards/repaso?especialidad=${encodeURIComponent(effectiveCategoryId)}`
    : '/flashcards/repaso';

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
            <i className='material-icons' aria-hidden='true'>auto_awesome</i>
            Crear o generar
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
              {activeDueLoaded
                ? activeDueCount > 0
                  ? isFilteredToSingleSpecialty && activeSpecialtyName
                    ? `${activeDueCount} ${activeDueCount === 1 ? 'flashcard pendiente' : 'flashcards pendientes'} en ${activeSpecialtyName}`
                    : `${activeDueCount} ${activeDueCount === 1 ? 'flashcard pendiente' : 'flashcards pendientes'} para hoy`
                  : isFilteredToSingleSpecialty && activeSpecialtyName
                    ? `¡Todo al día en ${activeSpecialtyName}!`
                    : '¡Todo al día con tus repasos!'
                : 'Consultando repasos pendientes...'}
            </h2>
            <p className='v2-body-medium v2-opacity-70 v2-mt-4 v2-mb-0'>
              {isFilteredToSingleSpecialty && activeSpecialtyName
                ? activeDueCount > 0
                  ? 'Continúa tu sesión de repetición espaciada en esta especialidad.'
                  : `No tienes tarjetas vencidas en ${activeSpecialtyName}. Explora el mazo o repasa otras especialidades.`
                : activeDueCount > 0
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
        <div className='v2-flashcards-hub-summary-actions'>
          <Link to={reviewHref} className='v2-btn-filled v2-text-decoration-none'>
            <i className='material-icons' aria-hidden='true'>play_arrow</i>
            {isFilteredToSingleSpecialty && activeSpecialtyName
              ? `Repasar ${activeSpecialtyName}`
              : 'Repasar pendientes'}
          </Link>
          {isFilteredToSingleSpecialty && (
            <Link to='/flashcards/repaso' className='v2-flashcards-hub-summary-secondary'>
              {totalDueLoaded ? `Repasar todas (${totalDueCount})` : 'Repasar todas'}
            </Link>
          )}
        </div>
      </section>

      {/* Selected specialties + search to add */}
      <section className='v2-flashcards-hub-specialties' aria-label='Especialidades'>
        <div className='v2-flashcards-hub-specialties-row'>
          <label htmlFor='flashcard-specialty-search' className='v2-label-large'>
            Especialidades
          </label>
          <div className='v2-flashcards-hub-specialties-actions'>
            <div className='v2-flashcards-hub-search'>
              <i className='material-icons' aria-hidden='true'>search</i>
              <input
                id='flashcard-specialty-search'
                type='search'
                placeholder='Buscar y agregar especialidad'
                value={specialtySearch}
                onChange={(event) => setSpecialtySearch(event.target.value)}
                disabled={specialtiesLoading}
              />
            </div>
            {hasDivergedFromProfile && (
              <button
                type='button'
                className='v2-flashcards-hub-reset-btn'
                onClick={handleResetSpecialtiesFromProfile}
              >
                <i className='material-icons' aria-hidden='true'>sync</i>
                <span>Restablecer desde perfil</span>
              </button>
            )}
          </div>
        </div>

        {hasSelectedSpecialties ? (
          <div className='v2-flashcards-hub-filters' role='group' aria-label='Filtrar por especialidad'>
            {showAllChip && (
              <button
                type='button'
                className={`v2-flashcards-filter-chip ${selectedCategoryId === '' ? 'is-selected' : ''}`}
                onClick={() => handleSelectCategory('')}
                aria-pressed={selectedCategoryId === ''}
              >
                Todas
              </button>
            )}
            {selectedSpecialties.map((spec) => {
              const specId = String(spec.id);
              const isSelected = selectedCategoryId === specId
                || (!showAllChip && selectedCategoryId === '');
              return (
                <div
                  key={spec.id}
                  className={`v2-flashcards-filter-chip-group ${isSelected ? 'is-selected' : ''}`}
                >
                  <button
                    type='button'
                    className='v2-flashcards-filter-chip-label'
                    onClick={() => handleSelectCategory(specId)}
                    aria-pressed={isSelected}
                  >
                    {spec.name}
                  </button>
                  <button
                    type='button'
                    className='v2-flashcards-filter-chip-remove'
                    onClick={() => handleRemoveSpecialty(specId)}
                    aria-label={`Quitar ${spec.name}`}
                    title={`Quitar ${spec.name}`}
                  >
                    <i className='material-icons' aria-hidden='true'>close</i>
                  </button>
                </div>
              );
            })}
            {uncategorizedCount > 0 && (
              <button
                type='button'
                className={`v2-flashcards-filter-chip ${selectedCategoryId === GENERAL_CATEGORY_ID ? 'is-selected' : ''}`}
                onClick={() => handleSelectCategory(GENERAL_CATEGORY_ID)}
                aria-pressed={selectedCategoryId === GENERAL_CATEGORY_ID}
              >
                General ({uncategorizedCount})
              </button>
            )}
          </div>
        ) : (
          <p className='v2-body-medium v2-opacity-70 v2-m-0'>
            Aún no tienes especialidades seleccionadas. Busca y agrega una para ver tus flashcards.
          </p>
        )}

        {specialtySearch.trim() !== '' && (
          <div className='v2-flashcards-hub-search-results' role='list' aria-label='Resultados de especialidades'>
            {specialtiesLoading ? (
              <p className='v2-body-medium v2-opacity-70 v2-m-0' role='status'>Cargando especialidades…</p>
            ) : searchResults.length === 0 ? (
              <p className='v2-body-medium v2-opacity-70 v2-m-0' role='status'>
                No se encontraron especialidades para agregar.
              </p>
            ) : (
              searchResults.map((spec) => (
                <div key={spec.id} role='listitem'>
                  <button
                    type='button'
                    className='v2-flashcards-search-result-chip'
                    onClick={() => handleAddSpecialty(spec)}
                    aria-label={`Agregar ${spec.name}`}
                  >
                    <i className='material-icons' aria-hidden='true'>add</i>
                    {spec.name}
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </section>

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
              onClick={() => fetchFlashcards(effectiveCategoryId)}
            >
              <i className='material-icons' aria-hidden='true'>refresh</i>
              Reintentar
            </button>
          </div>
        ) : visibleFlashcards.length === 0 ? (
          <div className='v2-card v2-center-state v2-p-32'>
            <div className='v2-icon-box-md v2-icon-box-primary'>
              <i className='material-icons' aria-hidden='true'>style</i>
            </div>
            <h2 className='v2-title-large v2-mt-12'>
              {!hasSelectedSpecialties
                ? 'Elige tus especialidades para ver flashcards'
                : isFilteredToSingleSpecialty
                  ? 'No hay flashcards en esta especialidad'
                  : 'No hay flashcards en tus especialidades'}
            </h2>
            <p className='v2-body-medium v2-opacity-70' style={{ maxWidth: '420px' }}>
              {!hasSelectedSpecialties
                ? 'Busca y agrega una especialidad para consultar su mazo de flashcards.'
                : isFilteredToSingleSpecialty
                  ? 'Prueba seleccionando otra especialidad o agrega una nueva desde el buscador.'
                  : 'Prueba agregando otra especialidad o crea una nueva flashcard para este tema.'}
            </p>
            <div className='v2-flex v2-flex-wrap v2-flex-justify-center v2-gap-12 v2-mt-16'>
              {(isFilteredToSingleSpecialty || selectedCategoryId === GENERAL_CATEGORY_ID) && (
                <button
                  type='button'
                  className='v2-btn-tonal'
                  onClick={() => handleSelectCategory('')}
                >
                  Ver todas mis especialidades
                </button>
              )}
              <Link to='/flashcards/crear' className='v2-btn-filled v2-text-decoration-none'>
                <i className='material-icons' aria-hidden='true'>auto_awesome</i>
                Crear o generar
              </Link>
            </div>
          </div>
        ) : (
          <>
            {enrollError && (
              <V2AlertBanner
                variant='error'
                message={enrollError}
                onDismiss={() => setEnrollError(null)}
                className='v2-mb-16'
              />
            )}
            {activeDeckCategoryId && unenrolledVisibleCards.length > 0 && (
              <div
                className='v2-flashcards-hub-enroll-strip'
                role='region'
                aria-label='Agregar mazo al repaso'
              >
                <p className='v2-flashcards-hub-enroll-strip-text'>
                  {unenrolledVisibleCards.length === 1
                    ? `1 tarjeta publicada${activeDeckSpecialtyName ? ` de ${activeDeckSpecialtyName}` : ''} aún no está en tu repaso`
                    : `${unenrolledVisibleCards.length} tarjetas publicadas${activeDeckSpecialtyName ? ` de ${activeDeckSpecialtyName}` : ''} aún no están en tu repaso`}
                </p>
                <button
                  type='button'
                  className='v2-btn-tonal v2-flashcards-hub-enroll-strip-btn'
                  onClick={handleEnrollDeck}
                  disabled={isEnrollingActiveDeck}
                >
                  {isEnrollingActiveDeck
                    ? 'Agregando...'
                    : `+ Agregar ${unenrolledVisibleCards.length} al repaso`}
                </button>
              </div>
            )}
            <div className='v2-flashcards-hub-grid'>
              {visibleFlashcards.map((card, index) => {
                const cardKey = card.id ?? `card-${index}`;
                const isExpanded = Boolean(expandedCards[cardKey]);
                const isEnrolled = card.enrolled === true;
                const canEnroll = card.enrolled === false && card.id != null;
                const isEnrollingCard = Boolean(enrollingCardIds[String(card.id)]);
                return (
                  <article key={cardKey} className='v2-card v2-flashcards-hub-card'>
                    <div className='v2-flashcards-hub-badges v2-mb-12'>
                      <span className='v2-badge v2-badge-primary'>
                        {getCategoryLabel(card)}
                      </span>
                      {card.status === 'waiting_approval' && (
                        <span className='v2-badge v2-badge-tertiary'>En revisión</span>
                      )}
                    </div>
                    <h3 className='v2-title-medium v2-flashcards-hub-question v2-mb-12'>
                      {card.front}
                    </h3>
                    {isExpanded && (
                      <div className='v2-flashcard-answer-panel v2-mb-12'>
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
                      {isEnrolled && (
                        <span className='v2-flashcards-hub-enrolled-pill'>
                          <i className='material-icons' aria-hidden='true'>check</i>
                          En tu repaso
                        </span>
                      )}
                      {canEnroll && (
                        <button
                          type='button'
                          className='v2-flashcards-hub-enroll-btn'
                          onClick={() => handleEnrollCard(card.id, getCardCategoryId(card))}
                          disabled={isEnrollingCard || Boolean(enrollingDeckCategoryIds[getCardCategoryId(card)])}
                        >
                          {isEnrollingCard ? 'Agregando...' : '+ Agregar al repaso'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default V2FlashcardsHub;
