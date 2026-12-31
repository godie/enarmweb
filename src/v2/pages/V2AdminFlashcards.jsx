import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useHistory } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import { confirmDialog } from '../../services/AlertService';
import ExamService from '../../services/ExamService';
import V2AdminToolbar, { V2TableFooter } from '../components/V2AdminToolbar';
import V2AlertBanner from '../components/V2AlertBanner';
import { getPageRange, getTotalPages, parsePaginationEnvelope } from '../utils/pagination';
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
    const [pagination, setPagination] = useState({ current: 1, perPage: 10, total: 0, totalPages: 1 });
    const [categories, setCategories] = useState([]);
    const [filters, setFilters] = useState({ text: '', categoryId: '', status: '' });
    const [resetKey, setResetKey] = useState(0);
    const [pageSize, setPageSize] = useState(10);
    const [page, setPage] = useState(1);
    const [reloadToken, setReloadToken] = useState(0);
    const [loading, setLoading] = useState(true);
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [deletingId, setDeletingId] = useState(null);

    const requestIdRef = useRef(0);
    const isMountedRef = useRef(true);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        let active = true;
        ExamService.loadCategories()
            .then((res) => {
                if (active) {
                    setCategories(Array.isArray(res?.data) ? res.data : []);
                }
            })
            .catch((err) => {
                console.error('Error loading categories:', { status: err?.response?.status ?? 'network_error' });
            });
        return () => {
            active = false;
        };
    }, []);

    const loadFlashcards = useCallback(async () => {
        const currentRequestId = ++requestIdRef.current;
        setLoading(true);
        setError(null);
        try {
            const params = {
                page,
                per_page: pageSize,
            };
            if (filters.categoryId) params.category_id = filters.categoryId;
            if (filters.status) params.status = filters.status;
            const trimmedQuery = filters.text.trim();
            if (trimmedQuery) params.q = trimmedQuery;

            const flashcardsRes = await FlashcardService.getFlashcards(params);
            if (!isMountedRef.current || currentRequestId !== requestIdRef.current) return;

            const data = flashcardsRes?.data;
            if (data && !Array.isArray(data) && Array.isArray(data.flashcards)) {
                const list = data.flashcards;
                const parsedTotal = Number(data.total_entries);
                const fallbackTotal = Number.isFinite(parsedTotal) ? parsedTotal : list.length;
                setFlashcards(list);
                setPagination(parsePaginationEnvelope(data, {
                    fallbackPage: page,
                    fallbackPerPage: pageSize,
                    fallbackTotal,
                }));
            } else {
                const list = Array.isArray(data) ? data : [];
                setFlashcards(list);
                setPagination({
                    current: 1,
                    perPage: pageSize,
                    total: list.length,
                    totalPages: getTotalPages(list.length, pageSize),
                });
            }
        } catch (err) {
            if (!isMountedRef.current || currentRequestId !== requestIdRef.current) return;
            console.error('Error loading flashcards:', { status: err?.response?.status ?? 'network_error' });
            setFlashcards([]);
            setPagination({ current: page, perPage: pageSize, total: 0, totalPages: 1 });
            setError('No se pudieron cargar las flashcards.');
        } finally {
            if (isMountedRef.current && currentRequestId === requestIdRef.current) {
                setLoading(false);
                setHasLoadedOnce(true);
            }
        }
    }, [filters.categoryId, filters.status, filters.text, page, pageSize]);

    useEffect(() => {
        loadFlashcards();
    }, [loadFlashcards, reloadToken]);

    const handleDelete = async (card) => {
        const confirmed = await confirmDialog(
            '¿Eliminar flashcard?',
            `¿Seguro que deseas eliminar la flashcard "${card.front}"? Esta acción no se puede deshacer.`
        );
        if (!confirmed) return;
        setError(null);
        setSuccessMessage(null);
        setDeletingId(card.id);
        try {
            await FlashcardService.deleteFlashcard(card.id);
            const nextTotalEntries = Math.max(0, pagination.total - 1);
            const nextTotalPages = getTotalPages(nextTotalEntries, pageSize);
            setSuccessMessage('Flashcard eliminada correctamente.');
            if (page > nextTotalPages) {
                setPage(nextTotalPages);
            } else {
                setReloadToken((prev) => prev + 1);
            }
        } catch (err) {
            console.error('Error deleting flashcard:', { status: err?.response?.status ?? 'network_error' });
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

    const hasActiveFilters = Boolean(filters.text.trim() || filters.categoryId || filters.status);

    const handleClearFilters = () => {
        setFilters({ text: '', categoryId: '', status: '' });
        setPage(1);
        setResetKey((prev) => prev + 1);
    };

    const currentPageSize = pagination.perPage || pageSize;
    const totalPages = getTotalPages(pagination.total, currentPageSize);
    const safePage = Math.min(pagination.current || page, totalPages);
    const visibleFlashcards = flashcards;
    const { start: footerStart, end: rangeEnd } = visibleFlashcards.length === 0
        ? { start: 0, end: 0 }
        : getPageRange({
            current: safePage,
            perPage: currentPageSize,
            total: pagination.total,
        });
    const footerEnd = footerStart === 0
        ? 0
        : Math.min(rangeEnd, footerStart - 1 + visibleFlashcards.length);

    if (loading && !hasLoadedOnce) {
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
                <h4 className="v2-headline-small v2-m-0">Flashcards del Sistema ({pagination.total})</h4>
            </header>

            <div className="v2-flex v2-flex-wrap v2-gap-8 v2-mb-24">
                <Link to="/admin/contribuciones?tab=flashcards" className="v2-btn-tonal">
                    <i className="material-icons" aria-hidden="true">fact_check</i>
                    Moderar pendientes
                </Link>
                <Link to="/admin/flashcards/new" className="v2-btn-filled">
                    <i className="material-icons" aria-hidden="true">add</i>
                    Nueva flashcard
                </Link>
            </div>

            {successMessage && (
                <V2AlertBanner
                    variant="success"
                    message={successMessage}
                    onDismiss={() => setSuccessMessage(null)}
                    className="v2-mb-24"
                />
            )}

            {error && (
                <V2AlertBanner
                    variant="error"
                    message={error}
                    onRetry={loadFlashcards}
                    className="v2-mb-24"
                />
            )}

            <V2AdminToolbar
                searchLabel="Buscar en frente/reverso"
                searchPlaceholder="Frente o reverso"
                searchValue={filters.text}
                onSearchChange={(text) => {
                    setFilters((prev) => ({ ...prev, text }));
                    setPage(1);
                }}
                filters={[
                    {
                        id: 'flashcard-filter-category',
                        label: 'Especialidad',
                        value: filters.categoryId,
                        onChange: (event) => {
                            setFilters((prev) => ({ ...prev, categoryId: event.target.value }));
                            setPage(1);
                        },
                        options: [
                            { value: '', label: 'Todas' },
                            ...categories.map((category) => ({ value: String(category.id), label: category.name })),
                        ],
                    },
                    {
                        id: 'flashcard-filter-status',
                        label: 'Estado',
                        value: filters.status,
                        onChange: (event) => {
                            setFilters((prev) => ({ ...prev, status: event.target.value }));
                            setPage(1);
                        },
                        options: [
                            { value: '', label: 'Todos' },
                            ...Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })),
                        ],
                    },
                ]}
                pageSize={pageSize}
                onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                }}
                resetKey={resetKey}
                idPrefix="flashcard"
            />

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
                            {visibleFlashcards.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">No se encontraron flashcards con los filtros actuales.</p>
                                        {hasActiveFilters && (
                                            <button
                                                type="button"
                                                className="v2-btn-tonal v2-btn-sm v2-mt-12"
                                                onClick={handleClearFilters}
                                            >
                                                Limpiar filtros
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ) : (
                                visibleFlashcards.map((card) => (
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
            <V2TableFooter
                start={footerStart}
                end={footerEnd}
                total={pagination.total}
                itemLabel="flashcards"
                page={safePage}
                totalPages={totalPages}
                onPageChange={setPage}
            />
        </div>
    );
};

export default V2AdminFlashcards;
