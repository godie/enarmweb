import { useState, useEffect, useCallback } from 'react';
import ImageService from '../../services/ImageService';
import CustomPreloader from '../../components/custom/CustomPreloader';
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
    const [search, setSearch] = useState('');
    const [category, setCategory] = useState('All');
    const [categories, setCategories] = useState(['All']);
    const [images, setImages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [selectedImage, setSelectedImage] = useState(null);

    const loadImages = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await ImageService.getImages();
            const list = Array.isArray(response.data?.images) ? response.data.images : [];
            setImages(list);
            const uniqueCategories = [...new Set(list.map((img) => img.category).filter(Boolean))];
            setCategories(['All', ...uniqueCategories]);
        } catch (err) {
            console.error('Error loading images:', err);
            setImages([]);
            setCategories(['All']);
            setError('No se pudieron cargar las imágenes.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadImages();
    }, [loadImages]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && selectedImage) {
                setSelectedImage(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedImage]);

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

    return (
        <div className="v2-image-bank-container">
            <header className='v2-mb-32'>
                <h1 className='v2-headline-medium'>Banco de Imágenes</h1>
                <p className='v2-body-large v2-opacity-70'>Recursos visuales para tu estudio clínico</p>
            </header>

            {loading ? (
                <div className='v2-center-state v2-p-40'>
                    <CustomPreloader />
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
                                        onClick={() => setSelectedImage(img)}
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
                    >
                        <div className="v2-flex-justify-between v2-flex-align-center v2-mb-16">
                            <span className="v2-badge v2-badge-primary">{selectedImage.category}</span>
                            <button
                                className="v2-btn-icon"
                                onClick={() => setSelectedImage(null)}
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
                        <div className="v2-flex-justify-between v2-flex-align-center">
                            <span className="v2-body-medium v2-opacity-70">Categoría: {selectedImage.category}</span>
                            <button
                                className="v2-btn-filled"
                                onClick={() => setSelectedImage(null)}
                            >
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default V2ImageBank;
