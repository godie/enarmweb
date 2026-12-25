import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import ImageService from '../../services/ImageService';
import V2Spinner from '../components/V2Spinner';
import useModalFocusTrap from '../hooks/useModalFocusTrap';
import '../styles/v2-theme.css';

const SEARCH_DEBOUNCE_MS = 300;

const normalizeServerCategories = (serverCategories) => {
    if (!Array.isArray(serverCategories)) return null;
    const unique = [...new Set(
        serverCategories
            .map((cat) => (typeof cat === 'string' ? cat.trim() : ''))
            .filter((cat) => cat && cat !== 'All')
    )];
    return ['All', ...unique];
};

const buildQueryParams = (page, activeSearch, activeCategory) => {
    const params = { page };
    const trimmed = activeSearch.trim();
    if (trimmed) {
        params.search = trimmed;
    }
    if (activeCategory && activeCategory !== 'All') {
        params.category = activeCategory;
    }
    return params;
};

const ImageMedia = ({ image, style }) => {
    const [failedUrl, setFailedUrl] = useState(null);
    const [retryAttempt, setRetryAttempt] = useState(0);

    const url = image?.url || null;
    const failed = Boolean(url) && failedUrl === url;

    const handleRetry = (e) => {
        e.stopPropagation();
        setFailedUrl(null);
        setRetryAttempt((prev) => prev + 1);
    };

    if (url && !failed) {
        return (
            <img
                key={`${url}-${retryAttempt}`}
                src={url}
                alt={image.title}
                style={style}
                onError={() => setFailedUrl(url)}
            />
        );
    }

    return (
        <div
            className="v2-flex-col v2-flex-center v2-gap-8"
            style={{
                ...style,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--md-sys-color-surface-variant)',
                color: 'var(--md-sys-color-on-surface-variant)',
                padding: '16px',
                textAlign: 'center',
            }}
        >
            <i className="material-icons" aria-hidden="true" style={{ fontSize: '32px' }}>
                {url ? 'broken_image' : 'image_not_supported'}
            </i>
            <span className="v2-label-small">Imagen no disponible</span>
            {url && (
                <button
                    type="button"
                    className="v2-btn-ghost v2-text-primary"
                    onClick={handleRetry}
                    style={{ minHeight: '32px', padding: '4px 12px', fontSize: '13px' }}
                >
                    Reintentar
                </button>
            )}
        </div>
    );
};

const V2ImageBank = () => {
    const history = useHistory();
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [category, setCategory] = useState('All');
    const [categories, setCategories] = useState(['All']);
    const [images, setImages] = useState([]);
    const [pagination, setPagination] = useState({ current: 1, total: 1, totalCount: null });
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState(null);
    const [loadMoreError, setLoadMoreError] = useState(null);
    const [selectedImage, setSelectedImage] = useState(null);
    const lightboxRef = useRef(null);
    const lightboxCloseBtnRef = useRef(null);
    const lightboxTriggerRef = useRef(null);

    const closeLightbox = useCallback(() => {
        setSelectedImage(null);
    }, []);

    const requestIdRef = useRef(0);
    const isMountedRef = useRef(true);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        const trimmed = search.trim();
        if (trimmed === debouncedSearch) return undefined;
        const timer = setTimeout(() => {
            setDebouncedSearch(trimmed);
        }, SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [search, debouncedSearch]);

    const loadImages = useCallback(async () => {
        const currentRequestId = ++requestIdRef.current;
        setLoading(true);
        setLoadingMore(false);
        setError(null);
        setLoadMoreError(null);
        try {
            const params = buildQueryParams(1, debouncedSearch, category);
            const response = await ImageService.getImages(params);
            if (!isMountedRef.current || currentRequestId !== requestIdRef.current) return;
            const list = Array.isArray(response.data?.images) ? response.data.images : [];
            const nextPagination = response.data?.pagination || {};
            const nextCategories = normalizeServerCategories(response.data?.categories);
            setImages(list);
            if (nextCategories) {
                setCategories(nextCategories);
            }
            const parsedTotalCount = Number(nextPagination.total_count);
            setPagination({
                current: Number(nextPagination.current) || 1,
                total: Number(nextPagination.total) || 1,
                totalCount: Number.isFinite(parsedTotalCount) ? parsedTotalCount : null,
            });
        } catch (err) {
            if (!isMountedRef.current || currentRequestId !== requestIdRef.current) return;
            console.error('Error loading images:', err);
            setImages([]);
            setPagination({ current: 1, total: 1, totalCount: null });
            setError('No se pudieron cargar las imágenes.');
        } finally {
            if (isMountedRef.current && currentRequestId === requestIdRef.current) {
                setLoading(false);
            }
        }
    }, [debouncedSearch, category]);

    const handleLoadMore = useCallback(async () => {
        if (loadingMore || pagination.current >= pagination.total) return;
        const currentRequestId = ++requestIdRef.current;
        const nextPage = pagination.current + 1;
        setLoadingMore(true);
        setLoadMoreError(null);
        try {
            const params = buildQueryParams(nextPage, debouncedSearch, category);
            const response = await ImageService.getImages(params);
            if (!isMountedRef.current || currentRequestId !== requestIdRef.current) return;
            const nextList = Array.isArray(response.data?.images) ? response.data.images : [];
            const nextPagination = response.data?.pagination || {};
            const nextCategories = normalizeServerCategories(response.data?.categories);
            setImages((prev) => {
                const seen = new Set(prev.map((img) => img.id));
                return [...prev, ...nextList.filter((img) => !seen.has(img.id))];
            });
            if (nextCategories) {
                setCategories(nextCategories);
            }
            const parsedTotalCount = Number(nextPagination.total_count);
            setPagination((prev) => ({
                current: Number(nextPagination.current) || nextPage,
                total: Number(nextPagination.total) || prev.total,
                totalCount: Number.isFinite(parsedTotalCount) ? parsedTotalCount : prev.totalCount,
            }));
        } catch (err) {
            if (!isMountedRef.current || currentRequestId !== requestIdRef.current) return;
            console.error('Error loading more images:', err);
            setLoadMoreError('No se pudieron cargar más imágenes.');
        } finally {
            if (isMountedRef.current && currentRequestId === requestIdRef.current) {
                setLoadingMore(false);
            }
        }
    }, [loadingMore, pagination, debouncedSearch, category]);

    const handleClearSearch = useCallback(() => {
        setSearch('');
        setDebouncedSearch('');
    }, []);

    const handleClearFilters = useCallback(() => {
        setSearch('');
        setDebouncedSearch('');
        setCategory('All');
    }, []);

    const handlePracticeCase = useCallback(() => {
        const caseId = selectedImage?.clinical_case_id;
        if (caseId == null || caseId === '') return;
        setSelectedImage(null);
        if (history) {
            history.push(`/caso/${encodeURIComponent(caseId)}`);
        }
    }, [selectedImage, history]);

    useEffect(() => {
        loadImages();
    }, [loadImages]);

    useModalFocusTrap({
        isOpen: Boolean(selectedImage),
        containerRef: lightboxRef,
        initialFocusRef: lightboxCloseBtnRef,
        returnFocusRef: lightboxTriggerRef,
        onEscape: closeLightbox,
        lockScroll: true,
    });

    const hasActiveFilters = Boolean(search.trim()) || Boolean(debouncedSearch) || category !== 'All';
    const hasMorePages = pagination.current < pagination.total;
    const hasSourceCase = selectedImage?.clinical_case_id != null && selectedImage?.clinical_case_id !== '';
    const totalCount = pagination.totalCount ?? images.length;

    return (
        <div className="v2-image-bank-container">
            <header className='v2-mb-32'>
                <h1 className='v2-headline-medium'>Banco de Imágenes</h1>
                <p className='v2-body-large v2-opacity-70'>Recursos visuales para tu estudio clínico</p>
            </header>

            {error ? (
                <div className='v2-error-state v2-p-40' role='alert'>
                    <i className='material-icons v2-error-icon v2-mb-12' aria-hidden='true'>error_outline</i>
                    <p className='v2-body-large v2-text-error v2-m-0 v2-mb-8'>{error}</p>
                    <button type='button' className='v2-btn-tonal' onClick={loadImages}>
                        <i className='material-icons' aria-hidden='true'>refresh</i>
                        Reintentar
                    </button>
                </div>
            ) : (
                <>
                    {/* Search and Filter */}
                    <div className='v2-flex-col v2-gap-20 v2-mb-24'>
                        <div className="v2-input-outlined">
                            <label htmlFor='img-search'>Buscar imagen</label>
                            <input
                                id='img-search'
                                type="text"
                                placeholder="Ej. Neumonía, EKG..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={search ? { paddingRight: '48px' } : undefined}
                            />
                            {search && (
                                <button
                                    type="button"
                                    className="v2-btn-icon"
                                    onClick={handleClearSearch}
                                    aria-label="Limpiar búsqueda"
                                    style={{
                                        position: 'absolute',
                                        right: '8px',
                                        top: '50%',
                                        transform: 'translateY(-50%)',
                                    }}
                                >
                                    <i className="material-icons" aria-hidden="true">close</i>
                                </button>
                            )}
                        </div>
                        <div className='v2-flex v2-gap-8' style={{ overflowX: 'auto', paddingBottom: '8px' }}>
                            {categories.map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    className={category === cat ? "v2-btn-filled" : "v2-btn-tonal"}
                                    onClick={() => setCategory(cat)}
                                    style={{ whiteSpace: 'nowrap', padding: '8px 16px', fontSize: '14px' }}
                                >
                                    {cat === 'All' ? 'Todas' : cat}
                                </button>
                            ))}
                        </div>
                        {!loading && images.length > 0 && (
                            <div className='v2-flex v2-flex-wrap v2-flex-justify-between v2-flex-align-center v2-gap-12'>
                                <span className='v2-body-medium v2-text-secondary'>
                                    Mostrando {images.length} de {totalCount} {totalCount === 1 ? 'imagen' : 'imágenes'}
                                </span>
                                {hasActiveFilters && (
                                    <button
                                        type="button"
                                        className="v2-btn-ghost v2-text-primary"
                                        onClick={handleClearFilters}
                                        style={{ minHeight: '32px', padding: '4px 12px', fontSize: '14px' }}
                                    >
                                        Limpiar filtros
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {loading ? (
                        <div className='v2-center-state v2-p-40'>
                            <V2Spinner />
                        </div>
                    ) : (
                        <>
                            {/* Image Grid */}
                            <div className='v2-grid-auto-fill v2-gap-24'>
                                {images.map((img) => (
                                    <div key={img.id} className='v2-card v2-card-elevated v2-p-0 v2-overflow-hidden'>
                                        <ImageMedia
                                            image={img}
                                            style={{ width: '100%', height: '180px', objectFit: 'cover' }}
                                        />
                                        <div className='v2-p-16'>
                                            <span className='v2-label-large v2-text-primary' style={{ display: 'block', marginBottom: '4px' }}>
                                                {img.category}
                                            </span>
                                            <h3 className='v2-title-large v2-mb-12' style={{ fontSize: '18px', margin: 0 }}>{img.title}</h3>
                                            <button
                                                type="button"
                                                className='v2-btn-tonal v2-btn-full v2-btn-justify-center'
                                                style={{ fontSize: '14px' }}
                                                onClick={(e) => {
                                                    lightboxTriggerRef.current = e.currentTarget;
                                                    setSelectedImage(img);
                                                }}
                                                aria-label={`Ver detalle de ${img.title}`}
                                            >
                                                Ver Detalle
                                                <i className="material-icons" aria-hidden="true" style={{ fontSize: '18px' }}>open_in_new</i>
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {images.length === 0 && (
                                <div className='v2-flex-col v2-flex-align-center v2-text-center v2-gap-12' style={{ marginTop: '64px' }}>
                                    <i className="material-icons v2-opacity-50" aria-hidden="true" style={{ fontSize: '64px' }}>search_off</i>
                                    <p className="v2-body-large v2-opacity-70 v2-m-0">
                                        {hasActiveFilters
                                            ? 'No se encontraron imágenes que coincidan con tu búsqueda'
                                            : 'No hay imágenes disponibles por el momento'}
                                    </p>
                                    {hasActiveFilters && (
                                        <button
                                            type="button"
                                            className="v2-btn-tonal v2-mt-8"
                                            onClick={handleClearFilters}
                                        >
                                            Limpiar filtros
                                        </button>
                                    )}
                                </div>
                            )}

                            {hasMorePages && (
                                <div className='v2-flex-col v2-flex-align-center v2-gap-12 v2-mt-32'>
                                    {loadMoreError && (
                                        <p className='v2-body-medium v2-text-error v2-m-0' role='alert'>{loadMoreError}</p>
                                    )}
                                    <button
                                        type='button'
                                        className='v2-btn-tonal'
                                        onClick={handleLoadMore}
                                        disabled={loadingMore}
                                    >
                                        <i className='material-icons' aria-hidden='true'>expand_more</i>
                                        {loadingMore ? 'Cargando más…' : 'Cargar más'}
                                    </button>
                                    <span className='v2-label-medium v2-opacity-60'>
                                        Página {pagination.current} de {pagination.total}
                                    </span>
                                </div>
                            )}
                        </>
                    )}
                </>
            )}

            {/* Detail Modal Overlay */}
            {selectedImage && (
                <div
                    className="v2-nav-drawer-backdrop visible"
                    onClick={() => setSelectedImage(null)}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '16px',
                        zIndex: 1200
                    }}
                >
                    <div
                        ref={lightboxRef}
                        className="v2-card v2-p-24"
                        style={{
                            maxWidth: '600px',
                            width: '100%',
                            maxHeight: '90vh',
                            overflowY: 'auto',
                            position: 'relative'
                        }}
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="modal-image-title"
                        tabIndex={-1}
                    >
                        <div className="v2-flex-justify-between v2-flex-align-center v2-mb-16">
                            <span className="v2-badge v2-badge-primary">{selectedImage.category}</span>
                            <button
                                ref={lightboxCloseBtnRef}
                                type="button"
                                className="v2-btn-icon"
                                onClick={closeLightbox}
                                aria-label="Cerrar detalle de imagen"
                                title="Cerrar [Esc]"
                            >
                                <i className="material-icons" aria-hidden="true">close</i>
                            </button>
                        </div>
                        <h2 id="modal-image-title" className="v2-headline-medium v2-mb-16">{selectedImage.title}</h2>
                        <div className="v2-card v2-p-0 v2-overflow-hidden v2-mb-16" style={{ background: 'var(--md-sys-color-surface-variant)' }}>
                            <ImageMedia
                                image={selectedImage}
                                style={{ width: '100%', height: '240px', maxHeight: '400px', objectFit: 'contain', display: 'block' }}
                            />
                        </div>
                        <div className="v2-flex v2-flex-wrap v2-flex-justify-between v2-flex-align-center v2-gap-12">
                            <span className="v2-body-medium v2-opacity-70">Categoría: {selectedImage.category}</span>
                            <div className="v2-flex v2-gap-12 v2-flex-wrap">
                                {hasSourceCase && (
                                    <button
                                        type="button"
                                        className="v2-btn-filled"
                                        onClick={handlePracticeCase}
                                    >
                                        <i className="material-icons" aria-hidden="true">play_arrow</i>
                                        Practicar caso
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className={hasSourceCase ? "v2-btn-tonal" : "v2-btn-filled"}
                                    onClick={() => setSelectedImage(null)}
                                >
                                    Cerrar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default V2ImageBank;
