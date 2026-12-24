import { useState, useEffect, useRef, useCallback } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import KnowledgeBaseService from '../../services/KnowledgeBaseService';
import { getErrorMessage } from '../utils/errorMessages';
import { renderArticleContent } from '../utils/renderArticleContent';
import '../styles/v2-theme.css';

const SEARCH_DEBOUNCE_MS = 300;

const buildQueryString = (qValue, articuloValue) => {
    const params = new URLSearchParams();
    const trimmed = (qValue || '').trim();
    if (trimmed) params.set('q', trimmed);
    if (articuloValue) params.set('articulo', articuloValue);
    const serialized = params.toString();
    return serialized ? `?${serialized}` : '';
};

const formatUpdatedDate = (dateValue) => {
    if (!dateValue) return null;
    const parsed = new Date(dateValue);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleDateString('es-MX', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
};

const V2KnowledgeBase = () => {
    const history = useHistory();
    const location = useLocation();

    const searchParams = new URLSearchParams(location.search);
    const urlQuery = (searchParams.get('q') || '').trim();
    const selectedArticleId = searchParams.get('articulo') || null;

    const [search, setSearch] = useState(urlQuery);
    const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery);
    const [activeSearch, setActiveSearch] = useState(urlQuery);
    const [expandedTopic, setExpandedTopic] = useState(null);
    const [collapsedDuringSearch, setCollapsedDuringSearch] = useState({});
    const [topics, setTopics] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searching, setSearching] = useState(false);
    const [error, setError] = useState(null);
    const [searchError, setSearchError] = useState(null);

    const [selectedArticle, setSelectedArticle] = useState(null);
    const [articleLoading, setArticleLoading] = useState(false);
    const [articleError, setArticleError] = useState(null);

    const hasLoadedRef = useRef(false);
    const topicsRequestCounterRef = useRef(0);
    const articleRequestCounterRef = useRef(0);
    const lastFetchedQueryRef = useRef(null);
    const selectedArticleIdRef = useRef(selectedArticleId);
    const topicsRef = useRef(topics);
    const searchInputRef = useRef(null);

    useEffect(() => {
        selectedArticleIdRef.current = selectedArticleId;
    }, [selectedArticleId]);

    useEffect(() => {
        topicsRef.current = topics;
    }, [topics]);

    if (urlQuery !== prevUrlQuery) {
        setPrevUrlQuery(urlQuery);
        if (search.trim() !== urlQuery) {
            setSearch(urlQuery);
        }
    }

    const fetchTopics = useCallback(async (queryValue, { isInitial = false } = {}) => {
        const trimmed = (queryValue || '').trim();
        const requestId = ++topicsRequestCounterRef.current;
        lastFetchedQueryRef.current = trimmed;

        if (isInitial || !hasLoadedRef.current) {
            setLoading(true);
            setError(null);
        } else {
            setSearching(true);
            setSearchError(null);
        }

        try {
            const response = trimmed
                ? await KnowledgeBaseService.searchTopics(trimmed)
                : await KnowledgeBaseService.getTopics();
            if (topicsRequestCounterRef.current !== requestId) return;

            const fetchedTopics = response.data?.topics || [];
            setTopics(fetchedTopics);
            setActiveSearch(trimmed);
            setCollapsedDuringSearch({});
            hasLoadedRef.current = true;

            const currentArticleId = selectedArticleIdRef.current;
            if (currentArticleId) {
                const parentTopic = fetchedTopics.find((topic) =>
                    topic.articles?.some((article) => article.id === currentArticleId)
                );
                if (parentTopic) {
                    setExpandedTopic(parentTopic.id);
                }
            }
        } catch (err) {
            if (topicsRequestCounterRef.current !== requestId) return;
            console.error('Error loading knowledge base:', { status: err?.response?.status ?? 'network_error' });
            const message = getErrorMessage(err, 'Error al cargar la base de conocimientos');
            if (!hasLoadedRef.current) {
                setError(message);
                setTopics([]);
            } else {
                setSearchError(message);
            }
        } finally {
            if (topicsRequestCounterRef.current === requestId) {
                setLoading(false);
                setSearching(false);
            }
        }
    }, []);

    const fetchArticle = useCallback(async (articleId) => {
        const requestId = ++articleRequestCounterRef.current;
        setArticleLoading(true);
        setArticleError(null);

        const parentTopic = topicsRef.current.find((topic) =>
            topic.articles?.some((article) => article.id === articleId)
        );
        if (parentTopic) {
            setExpandedTopic(parentTopic.id);
        }

        try {
            const response = await KnowledgeBaseService.getArticle(articleId);
            if (articleRequestCounterRef.current !== requestId) return;
            const data = response.data?.article || response.data;
            setSelectedArticle(data || null);
        } catch (err) {
            if (articleRequestCounterRef.current !== requestId) return;
            console.error('Error loading article:', { status: err?.response?.status ?? 'network_error' });
            setSelectedArticle(null);
            setArticleError(getErrorMessage(err, 'No se pudo cargar el artículo.'));
        } finally {
            if (articleRequestCounterRef.current === requestId) {
                setArticleLoading(false);
            }
        }
    }, []);

    const trimmedSearch = search.trim();

    useEffect(() => {
        if (trimmedSearch === urlQuery) {
            if (lastFetchedQueryRef.current !== urlQuery) {
                fetchTopics(urlQuery, { isInitial: !hasLoadedRef.current });
            }
            return undefined;
        }

        const timerId = setTimeout(() => {
            const nextSearch = buildQueryString(trimmedSearch, selectedArticleIdRef.current);
            if (location.search !== nextSearch) {
                history.replace({ pathname: location.pathname, search: nextSearch });
            } else {
                fetchTopics(trimmedSearch);
            }
        }, SEARCH_DEBOUNCE_MS);

        return () => clearTimeout(timerId);
    }, [trimmedSearch, urlQuery, location.pathname, location.search, history, fetchTopics]);

    useEffect(() => {
        if (!selectedArticleId) {
            articleRequestCounterRef.current += 1;
            return;
        }
        fetchArticle(selectedArticleId);
    }, [selectedArticleId, fetchArticle]);

    const handleSelectArticle = (articleId) => {
        const parentTopic = topics.find((topic) =>
            topic.articles?.some((article) => article.id === articleId)
        );
        if (parentTopic) {
            setExpandedTopic(parentTopic.id);
        }

        const nextSearch = buildQueryString(search, articleId);
        if (location.search !== nextSearch) {
            history.push({ pathname: location.pathname, search: nextSearch });
        } else if (articleError) {
            fetchArticle(articleId);
        }
    };

    const handleBackToTopics = () => {
        articleRequestCounterRef.current += 1;
        setSelectedArticle(null);
        setArticleError(null);
        setArticleLoading(false);

        const nextSearch = buildQueryString(search, null);
        if (location.search !== nextSearch) {
            history.push({ pathname: location.pathname, search: nextSearch });
        }
    };

    const handleClearSearch = () => {
        setSearch('');
        setSearchError(null);
        const nextSearch = buildQueryString('', selectedArticleId);
        if (location.search !== nextSearch) {
            history.replace({ pathname: location.pathname, search: nextSearch });
        }
        searchInputRef.current?.focus();
    };

    const isSearchActive = Boolean(activeSearch);

    const handleTopicToggle = (topicId, isExpanded) => {
        if (isSearchActive) {
            setCollapsedDuringSearch((prev) => ({
                ...prev,
                [topicId]: isExpanded
            }));
        } else {
            setExpandedTopic(isExpanded ? null : topicId);
        }
    };

    if (loading) {
        return (
            <div className='v2-page-medium v2-text-center'>
                <div className='v2-mb-24'>
                    <i className="material-icons v2-text-primary" style={{ fontSize: '48px', animation: 'v2-spin 1s linear infinite' }}>sync</i>
                </div>
                <p className='v2-body-large v2-opacity-60'>Cargando base de conocimientos...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className='v2-page-medium v2-text-center'>
                <div className='v2-mb-24'>
                    <i className="material-icons v2-text-error" style={{ fontSize: '48px' }}>error_outline</i>
                </div>
                <p className='v2-body-large v2-opacity-60'>{error}</p>
                <button
                    type="button"
                    className='v2-btn-filled v2-mt-16'
                    onClick={() => fetchTopics(urlQuery, { isInitial: true })}
                >
                    Reintentar
                </button>
            </div>
        );
    }

    const renderedBody = selectedArticle ? renderArticleContent(selectedArticle.content) : null;
    const formattedUpdatedAt = formatUpdatedDate(selectedArticle?.updated_at);

    return (
        <div className='v2-page-hero'>
            <header className='v2-mb-24'>
                <h1 className='v2-headline-medium v2-m-0'>Base de Conocimientos</h1>
                <p className='v2-body-large v2-opacity-70 v2-m-0' style={{ marginTop: '4px' }}>
                    Consulta guías, esquemas y algoritmos actualizados
                </p>
            </header>

            <div className={`v2-kb-workspace${selectedArticleId ? ' has-selection' : ''}`}>
                {/* Left Column: Search + Topics Accordion */}
                <section aria-label="Temas y guías clínicas" className='v2-kb-sidebar'>
                    <div>
                        <label htmlFor='kb-search' className='v2-label-large v2-opacity-70' style={{ display: 'block', marginBottom: '6px' }}>
                            Buscar tema o guía
                        </label>
                        <div className='v2-kb-search-wrapper'>
                            <i className="material-icons v2-kb-search-icon" aria-hidden="true">search</i>
                            <input
                                ref={searchInputRef}
                                id='kb-search'
                                type="text"
                                className='v2-kb-search-input'
                                placeholder="Ej. Diabetes, GPC, Vacunas..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                            {search && (
                                <button
                                    type="button"
                                    className='v2-kb-search-clear'
                                    aria-label="Limpiar búsqueda"
                                    onClick={handleClearSearch}
                                >
                                    <i className="material-icons" aria-hidden="true">close</i>
                                </button>
                            )}
                        </div>
                    </div>

                    {searching && (
                        <div className='v2-kb-search-status' role="status" aria-live="polite">
                            <i className="material-icons v2-kb-search-spinner" aria-hidden="true">sync</i>
                            <span>Buscando guías...</span>
                        </div>
                    )}

                    {searchError && (
                        <div className='v2-alert-banner v2-alert-error' role="alert">
                            <i className="material-icons" aria-hidden="true">error_outline</i>
                            <div className='v2-flex-1'>
                                <p className='v2-body-medium v2-m-0'>{searchError}</p>
                                <button
                                    type="button"
                                    className='v2-btn-text'
                                    style={{ paddingLeft: 0, marginTop: '4px' }}
                                    onClick={() => fetchTopics(trimmedSearch)}
                                >
                                    Reintentar
                                </button>
                            </div>
                        </div>
                    )}

                    <div className='v2-flex-col v2-gap-16'>
                        {topics.map(topic => {
                            const isExpanded = isSearchActive
                                ? !collapsedDuringSearch[topic.id]
                                : expandedTopic === topic.id;
                            const count = topic.articles?.length || 0;
                            const countLabel = isSearchActive
                                ? `${count} coincidencia${count !== 1 ? 's' : ''}`
                                : `${count} artículo${count !== 1 ? 's' : ''} disponible${count !== 1 ? 's' : ''}`;

                            return (
                                <section key={topic.id} className='v2-kb-topic-card'>
                                    <button
                                        type="button"
                                        className='v2-kb-topic-toggle'
                                        onClick={() => handleTopicToggle(topic.id, isExpanded)}
                                        aria-expanded={isExpanded}
                                        aria-label={topic.title}
                                    >
                                        <div className='v2-flex-1'>
                                            <h2 className='v2-title-large v2-m-0' style={{ fontSize: '16px', lineHeight: '24px' }}>
                                                {topic.title}
                                            </h2>
                                            <p className='v2-body-medium v2-opacity-60 v2-m-0' style={{ fontSize: '12px', marginTop: '2px' }}>
                                                {countLabel}
                                            </p>
                                        </div>
                                        <i
                                            className="material-icons v2-opacity-70"
                                            aria-hidden="true"
                                            style={{ transition: 'transform 0.2s', transform: isExpanded ? 'rotate(180deg)' : 'none' }}
                                        >
                                            expand_more
                                        </i>
                                    </button>

                                    {isExpanded && (
                                        <div className='v2-kb-article-list'>
                                            {count > 0 ? (
                                                topic.articles.map(article => {
                                                    const isSelected = selectedArticleId === article.id;
                                                    const isStub = article.has_content === false;
                                                    return (
                                                        <button
                                                            key={article.id}
                                                            type="button"
                                                            className={`v2-kb-article-row${isSelected ? ' is-active' : ''}${isStub ? ' is-stub' : ''}`}
                                                            aria-current={isSelected ? 'true' : undefined}
                                                            onClick={() => handleSelectArticle(article.id)}
                                                        >
                                                            <span className='v2-kb-article-row-main'>
                                                                <i className="material-icons" aria-hidden="true">description</i>
                                                                <span className='v2-kb-article-row-title'>{article.title}</span>
                                                            </span>
                                                            {isStub && (
                                                                <span className='v2-kb-stub-badge'>Sin contenido</span>
                                                            )}
                                                        </button>
                                                    );
                                                })
                                            ) : (
                                                <p className='v2-body-medium v2-opacity-60 v2-text-center v2-p-16 v2-m-0'>
                                                    No hay artículos disponibles en este tema
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </section>
                            );
                        })}
                    </div>

                    {topics.length === 0 && !searching && (
                        <div className='v2-text-center v2-opacity-50' style={{ marginTop: '32px' }}>
                            <i className="material-icons" aria-hidden="true" style={{ fontSize: '64px' }}>
                                {isSearchActive ? 'find_in_page' : 'menu_book'}
                            </i>
                            <p className="v2-body-large">
                                {isSearchActive
                                    ? 'No se encontraron temas que coincidan con tu búsqueda'
                                    : 'Aún no hay guías disponibles'}
                            </p>
                        </div>
                    )}
                </section>

                {/* Right Column: Article Reader Panel */}
                <article aria-label="Lector de guía clínica" className='v2-kb-reader'>
                    {selectedArticleId && (
                        <button
                            type="button"
                            className="v2-btn-ghost v2-kb-mobile-back"
                            onClick={handleBackToTopics}
                        >
                            <i className="material-icons" aria-hidden="true">arrow_back</i>
                            Volver a temas
                        </button>
                    )}

                    {!selectedArticleId && (
                        <div className='v2-kb-empty-state'>
                            <i className="material-icons v2-text-primary" aria-hidden="true" style={{ fontSize: '48px', opacity: 0.7 }}>
                                menu_book
                            </i>
                            <h2 className='v2-title-large v2-mt-16 v2-mb-8'>Selecciona una guía clínica</h2>
                            <p className='v2-body-medium v2-opacity-70 v2-m-0'>
                                Expande un tema en la lista y elige un artículo para consultarlo aquí.
                            </p>
                        </div>
                    )}

                    {selectedArticleId && articleLoading && (
                        <div className='v2-kb-empty-state'>
                            <i
                                className="material-icons v2-text-primary"
                                aria-hidden="true"
                                style={{ fontSize: '40px', animation: 'v2-spin 1s linear infinite' }}
                            >
                                sync
                            </i>
                            <p className='v2-body-large v2-opacity-70 v2-mt-16 v2-m-0'>Cargando artículo...</p>
                        </div>
                    )}

                    {selectedArticleId && !articleLoading && articleError && (
                        <div className='v2-kb-empty-state' role="alert">
                            <i className="material-icons v2-text-error" aria-hidden="true" style={{ fontSize: '44px' }}>
                                error_outline
                            </i>
                            <p className='v2-body-large v2-mt-16 v2-mb-16'>{articleError}</p>
                            <button
                                type="button"
                                className='v2-btn-primary'
                                onClick={() => fetchArticle(selectedArticleId)}
                            >
                                Reintentar
                            </button>
                        </div>
                    )}

                    {selectedArticleId && !articleLoading && !articleError && selectedArticle && (
                        <>
                            <div className='v2-kb-reader-meta'>
                                <span className='v2-text-primary'>{selectedArticle.topic_title || 'Base de Conocimientos'}</span>
                                {formattedUpdatedAt && (
                                    <span className='v2-opacity-70'>Actualizado: {formattedUpdatedAt}</span>
                                )}
                            </div>

                            <h2 className='v2-kb-reader-title'>{selectedArticle.title}</h2>

                            {renderedBody ? (
                                <div className='v2-kb-reader-body'>
                                    {renderedBody}
                                </div>
                            ) : (
                                <div className='v2-kb-empty-state' role="status">
                                    <i className="material-icons v2-opacity-60" aria-hidden="true" style={{ fontSize: '40px' }}>
                                        article
                                    </i>
                                    <p className='v2-body-large v2-mt-16 v2-m-0'>
                                        Este artículo aún no tiene contenido disponible.
                                    </p>
                                </div>
                            )}
                        </>
                    )}
                </article>
            </div>
        </div>
    );
};

export default V2KnowledgeBase;
