import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useHistory } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import { confirmDialog } from '../../services/AlertService';
import ExamService from '../../services/ExamService';
import '../styles/v2-theme.css';

const STATUS_LABELS = {
    published: 'Publicada',
    pending: 'Pendiente',
    waiting_approval: 'En aprobación',
    not_approved: 'Rechazada',
};

const V2AdminFlashcards = () => {
    const history = useHistory();
    const [flashcards, setFlashcards] = useState([]);
    const [categories, setCategories] = useState([]);
    const [filters, setFilters] = useState({ text: '', categoryId: '' });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [deletingId, setDeletingId] = useState(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [flashcardsRes, categoriesRes] = await Promise.all([
                FlashcardService.getFlashcards(),
                ExamService.loadCategories(),
            ]);
            setFlashcards(Array.isArray(flashcardsRes.data) ? flashcardsRes.data : []);
            setCategories(Array.isArray(categoriesRes.data) ? categoriesRes.data : []);
        } catch (err) {
            console.error('Error loading flashcards:', err);
            setFlashcards([]);
            setError('No se pudieron cargar las flashcards.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleDelete = async (card) => {
        const confirmed = await confirmDialog(
            '¿Eliminar flashcard?',
            `¿Seguro que deseas eliminar la flashcard "${card.front}"? Esta acción no se puede deshacer.`
        );
        if (!confirmed) return;
        setError(null);
        setDeletingId(card.id);
        try {
            await FlashcardService.deleteFlashcard(card.id);
            setFlashcards((prev) => prev.filter((item) => item.id !== card.id));
        } catch (err) {
            console.error('Error deleting flashcard:', err);
            const status = err.response?.status;
            setError(status === 404 || status === 405 ? 'No disponible aún.' : 'No se pudo eliminar la flashcard.');
        } finally {
            setDeletingId(null);
        }
    };

    const categoryMap = useMemo(
        () => new Map(categories.map((category) => [String(category.id), category.name])),
        [categories]
    );

    const filteredFlashcards = useMemo(() => {
        const term = filters.text.trim().toLowerCase();
        return flashcards.filter((card) => {
            const text = `${card.front || ''} ${card.back || ''}`.toLowerCase();
            const matchesText = !term || text.includes(term);
            const matchesCategory = !filters.categoryId || String(card.category_id) === String(filters.categoryId);
            return matchesText && matchesCategory;
        });
    }, [flashcards, filters]);

    if (loading) {
        return (
            <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando flashcards">
                <p className="v2-body-medium v2-opacity-70">Cargando flashcards…</p>
            </div>
        );
    }

    return (
        <div className="v2-page-container" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label="Volver al panel">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <h4 className="v2-headline-small v2-m-0">Flashcards del Sistema ({filteredFlashcards.length})</h4>
            </header>

            <div className="v2-flex v2-flex-wrap v2-gap-8 v2-mb-24">
                <Link to="/admin/flashcards/moderacion" className="v2-btn-tonal">
                    <i className="material-icons" aria-hidden="true">fact_check</i>
                    Moderar pendientes
                </Link>
                <Link to="/admin/flashcards/new" className="v2-btn-filled">
                    <i className="material-icons" aria-hidden="true">add</i>
                    Nueva flashcard
                </Link>
            </div>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                    <button className="v2-btn-tonal v2-mt-12" onClick={loadData}>
                        Reintentar
                    </button>
                </div>
            )}

            <div className="v2-flex v2-flex-wrap v2-flex-align-center v2-gap-12 v2-mb-24">
                <div className="v2-form-group v2-flex-1 v2-m-0" style={{ minWidth: '220px' }}>
                    <label htmlFor="flashcard-search">Buscar en frente/reverso</label>
                    <input
                        id="flashcard-search"
                        className="v2-input"
                        type="search"
                        value={filters.text}
                        onChange={(event) => setFilters((prev) => ({ ...prev, text: event.target.value }))}
                    />
                </div>
                <div className="v2-form-group v2-m-0" style={{ minWidth: '200px' }}>
                    <label htmlFor="flashcard-filter-category">Especialidad</label>
                    <select
                        id="flashcard-filter-category"
                        className="v2-input v2-select"
                        value={filters.categoryId}
                        onChange={(event) => setFilters((prev) => ({ ...prev, categoryId: event.target.value }))}
                    >
                        <option value="">Todas</option>
                        {categories.map((category) => (
                            <option key={category.id} value={String(category.id)}>{category.name}</option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <div className="v2-table-wrap">
                    <table className="v2-table">
                        <thead className="v2-bg-surface-variant">
                            <tr>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Frente</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Reverso</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Especialidad</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Estado</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16 v2-text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredFlashcards.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">No se encontraron flashcards con los filtros actuales.</p>
                                    </td>
                                </tr>
                            ) : (
                                filteredFlashcards.map((card) => (
                                    <tr key={card.id}>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">{card.front}</td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">{card.back}</td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            {categoryMap.get(String(card.category_id)) || 'Sin especialidad'}
                                        </td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            <span className="v2-badge">{STATUS_LABELS[card.status] || card.status || '—'}</span>
                                        </td>
                                        <td className="v2-text-right v2-px-24 v2-py-16">
                                            <Link
                                                to={`/admin/flashcards/${card.id}/edit`}
                                                className="v2-btn-flat"
                                                title="Editar flashcard"
                                                aria-label={`Editar flashcard ${card.front}`}
                                            >
                                                <i className="material-icons" aria-hidden="true">edit</i>
                                            </Link>
                                            <button
                                                type="button"
                                                className="v2-btn-flat v2-btn-flat-danger"
                                                title="Eliminar flashcard"
                                                aria-label={`Eliminar flashcard ${card.front}`}
                                                onClick={() => handleDelete(card)}
                                                disabled={deletingId === card.id}
                                            >
                                                <i className="material-icons" aria-hidden="true">delete</i>
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default V2AdminFlashcards;
