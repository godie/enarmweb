import { useState, useEffect, useRef } from 'react';
import KnowledgeBaseService from '../../services/KnowledgeBaseService';
import { getErrorMessage } from '../utils/errorMessages';
import { renderArticleContent } from '../utils/renderArticleContent';
import '../styles/v2-theme.css';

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
    const [search, setSearch] = useState('');
    const [expandedTopic, setExpandedTopic] = useState(null);
    const [topics, setTopics] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const [selectedArticleId, setSelectedArticleId] = useState(null);
    const [selectedArticle, setSelectedArticle] = useState(null);
    const [articleLoading, setArticleLoading] = useState(false);
    const [articleError, setArticleError] = useState(null);
    const requestCounterRef = useRef(0);

    useEffect(() => {
        loadTopics();
    }, []);

    const loadTopics = async () => {
        try {
            setLoading(true);
            setError(null);
            const response = await KnowledgeBaseService.getTopics();
            setTopics(response.data.topics || []);
        } catch (err) {
            console.error('Error loading knowledge base:', err);
            setError(getErrorMessage(err, 'Error al cargar la base de conocimientos'));
            setTopics([]);
        } finally {
            setLoading(false);
        }
    };

    const loadArticle = async (articleId) => {
        const requestId = ++requestCounterRef.current;
        setSelectedArticleId(articleId);
        setArticleLoading(true);
        setArticleError(null);

        try {
            const response = await KnowledgeBaseService.getArticle(articleId);
            if (requestCounterRef.current !== requestId) return;
            const data = response.data?.article || response.data;
            setSelectedArticle(data || null);
        } catch (err) {
            if (requestCounterRef.current !== requestId) return;
            console.error('Error loading article:', err);
            setSelectedArticle(null);
            setArticleError(getErrorMessage(err, 'No se pudo cargar el artículo.'));
        } finally {
            if (requestCounterRef.current === requestId) {
                setArticleLoading(false);
            }
        }
    };

    const handleBackToTopics = () => {
        requestCounterRef.current += 1;
        setSelectedArticleId(null);
        setSelectedArticle(null);
        setArticleError(null);
        setArticleLoading(false);
    };

    const filteredTopics = topics.filter(topic =>
        topic.title.toLowerCase().includes(search.toLowerCase()) ||
        topic.articles?.some(article =>
            article.title.toLowerCase().includes(search.toLowerCase())
        )
    );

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
                    className='v2-btn-primary v2-mt-16'
                    onClick={loadTopics}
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
                                id='kb-search'
                                type="text"
                                className='v2-kb-search-input'
                                placeholder="Ej. Diabetes, GPC, Vacunas..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className='v2-flex-col v2-gap-16'>
                        {filteredTopics.map(topic => {
                            const isExpanded = expandedTopic === topic.id;
                            const count = topic.articles?.length || 0;
                            return (
                                <section key={topic.id} className='v2-kb-topic-card'>
                                    <button
                                        type="button"
                                        className='v2-kb-topic-toggle'
                                        onClick={() => setExpandedTopic(isExpanded ? null : topic.id)}
                                        aria-expanded={isExpanded}
                                        aria-label={topic.title}
                                    >
                                        <div className='v2-flex-1'>
                                            <h2 className='v2-title-large v2-m-0' style={{ fontSize: '16px', lineHeight: '24px' }}>
                                                {topic.title}
                                            </h2>
                                            <p className='v2-body-medium v2-opacity-60 v2-m-0' style={{ fontSize: '12px', marginTop: '2px' }}>
                                                {count} artículo{count !== 1 ? 's' : ''} disponible{count !== 1 ? 's' : ''}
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
                                                    return (
                                                        <button
                                                            key={article.id}
                                                            type="button"
                                                            className={`v2-kb-article-row${isSelected ? ' is-active' : ''}`}
                                                            aria-current={isSelected ? 'true' : undefined}
                                                            onClick={() => loadArticle(article.id)}
                                                        >
                                                            <i className="material-icons" aria-hidden="true">description</i>
                                                            <span>{article.title}</span>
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

                    {filteredTopics.length === 0 && (
                        <div className='v2-text-center v2-opacity-50' style={{ marginTop: '32px' }}>
                            <i className="material-icons" aria-hidden="true" style={{ fontSize: '64px' }}>
                                {topics.length === 0 ? 'menu_book' : 'find_in_page'}
                            </i>
                            <p className="v2-body-large">
                                {topics.length === 0
                                    ? 'Aún no hay guías disponibles'
                                    : 'No se encontraron temas que coincidan con tu búsqueda'}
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
                                onClick={() => loadArticle(selectedArticleId)}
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
