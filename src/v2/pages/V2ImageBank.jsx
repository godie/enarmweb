import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import ImageService from '../../services/ImageService';
import V2Spinner from '../components/V2Spinner';
import useModalFocusTrap from '../hooks/useModalFocusTrap';
import '../styles/v2-theme.css';

const ImageMedia = ({ image, style }) => {
    if (image.url) {
        return <img src={image.url} alt={image.title} style={style} />;
    }
    return (
        <div
            className="v2-flex-col v2-flex-center v2-gap-8"
            style={{
                ...style,
                background: 'var(--md-sys-color-surface-variant)',
                color: 'var(--md-sys-color-on-surface-variant)',
            }}
        >
            <i className="material-icons" aria-hidden="true">image_not_supported</i>
            <span className="v2-label-small">Imagen no disponible</span>
        </div>
    );
};

const V2ImageBank = () => {
    const history = useHistory();
    const [search, setSearch] = useState('');
    const [category, setCategory] = useState('All');
    const [categories, setCategories] = useState(['All']);
    const [images, setImages] = useState([]);
    const [pagination, setPagination] = useState({ current: 1, total: 1 });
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

    const mergeCategories = (imageList) => {
        const uniqueCategories = [...new Set(imageList.map((img) => img.category).filter(Boolean))];
        return ['All', ...uniqueCategories];
    };

    const loadImages = useCallback(async () => {
        setLoading(true);
        setError(null);
        setLoadMoreError(null);
        try {
            const response = await ImageService.getImages({ page: 1 });
            const list = Array.isArray(response.data?.images) ? response.data.images : [];
            const nextPagination = response.data?.pagination || {};
            setImages(list);
            setCategories(mergeCategories(list));
            setPagination({
                current: Number(nextPagination.current) || 1,
                total: Number(nextPagination.total) || 1,
            });
        } catch (err) {
            console.error('Error loading images:', err);
            setImages([]);
            setCategories(['All']);
            setPagination({ current: 1, total: 1 });
            setError('No se pudieron cargar las imágenes.');
        } finally {
            setLoading(false);
        }
    }, []);

    const handleLoadMore = useCallback(async () => {
        if (loadingMore || pagination.current >= pagination.total) return;
        const nextPage = pagination.current + 1;
        setLoadingMore(true);
        setLoadMoreError(null);
        try {
            const response = await ImageService.getImages({ page: nextPage });
            const nextList = Array.isArray(response.data?.images) ? response.data.images : [];
            const nextPagination = response.data?.pagination || {};
            setImages((prev) => {
                const seen = new Set(prev.map((img) => img.id));
                const merged = [...prev, ...nextList.filter((img) => !seen.has(img.id))];
                setCategories(mergeCategories(merged));
                return merged;
            });
            setPagination({
                current: Number(nextPagination.current) || nextPage,
                total: Number(nextPagination.total) || pagination.total,
            });
        } catch (err) {
            console.error('Error loading more images:', err);
            setLoadMoreError('No se pudieron cargar más imágenes.');
        } finally {
            setLoadingMore(false);
        }
    }, [loadingMore, pagination]);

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

    const term = search.trim().toLowerCase();
    const filteredImages = images.filter((img) => {
        const matchesCategory = category === 'All' || img.category === category;
        const title = String(img.title || '').toLowerCase();
        const tags = Array.isArray(img.tags) ? img.tags : [];
        const matchesSearch = !term
            || title.includes(term)
            || tags.some((tag) => String(tag).toLowerCase().includes(term));
        return matchesCategory && matchesSearch;
    });
    const hasMorePages = pagination.current < pagination.total;
    const hasSourceCase = selectedImage?.clinical_case_id != null && selectedImage?.clinical_case_id !== '';

    return (
        <div className="v2-image-bank-container">
            <header className='v2-mb-32'>
                <h1 className='v2-headline-medium'>Banco de Imágenes</h1>
                <p className='v2-body-large v2-opacity-70'>Recursos visuales para tu estudio clínico</p>
            </header>

            {loading ? (
                <div className='v2-center-state v2-p-40'>
                    <V2Spinner />
                </div>
            ) : error ? (
                <div className='v2-error-state v2-p-40' role='alert'>
                    <i className='material-icons v2-error-icon v2-mb-12' aria-hidden='true'>error_outline</i>
                    <p className='v2-body-large v2-text-error v2-m-0 v2-mb-8'>{error}</p>
                    <button className='v2-btn-tonal' onClick={loadImages}>
                        <i className='material-icons' aria-hidden='true'>refresh</i>
                        Reintentar
                    </button>
                </div>
            ) : (
                <>
                    {/* Search and Filter */}
                    <div className='v2-flex-col v2-gap-20 v2-mb-32'>
                        <div className="v2-input-outlined">
                            <label htmlFor='img-search'>Buscar imagen</label>
                            <input
                                id='img-search'
                                type="text"
                                placeholder="Ej. Neumonía, EKG..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <div className='v2-flex v2-gap-8' style={{ overflowX: 'auto', paddingBottom: '8px' }}>
                            {categories.map((cat) => (
                                <button
                                    key={cat}
                                    className={category === cat ? "v2-btn-filled" : "v2-btn-tonal"}
                                    onClick={() => setCategory(cat)}
                                    style={{ whiteSpace: 'nowrap', padding: '8px 16px', fontSize: '14px' }}
                                >
                                    {cat === 'All' ? 'Todas' : cat}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Image Grid */}
                    <div className='v2-grid-auto-fill v2-gap-24'>
                        {filteredImages.map((img) => (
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

                    {filteredImages.length === 0 && (
                        <div className='v2-text-center v2-opacity-50' style={{ marginTop: '64px' }}>
                            <i className="material-icons" aria-hidden="true" style={{ fontSize: '64px' }}>search_off</i>
                            <p className="v2-body-large">
                                {images.length === 0
                                    ? 'No hay imágenes disponibles por el momento'
                                    : 'No se encontraron imágenes que coincidan con tu búsqueda'}
                            </p>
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
