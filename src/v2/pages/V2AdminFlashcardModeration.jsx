import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useHistory } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';
import V2AdminToolbar, { V2TableFooter } from '../components/V2AdminToolbar';
import V2AdminDialog from '../components/V2AdminDialog';
import V2AlertBanner from '../components/V2AlertBanner';
import '../styles/v2-theme.css';

const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
};

const authorLabel = (author) => {
    if (!author) return 'Autor desconocido';
    return author.name || author.username || `Usuario #${author.id}`;
};

const parseTags = (tags) => {
    if (!tags) return [];
    if (Array.isArray(tags)) return tags.map((tag) => String(tag).trim()).filter(Boolean);
    return String(tags).split(',').map((tag) => tag.trim()).filter(Boolean);
};

// Moderación de flashcards generadas por IA (status "waiting_approval").
const V2AdminFlashcardModeration = ({
    embedded = false,
    externalCards,
    externalCategories,
    externalLoading,
    externalError,
    onRetryExternal,
    onCardModerated,
    onSuccessMessage,
} = {}) => {
    const history = useHistory();
    const isControlled = externalCards !== undefined;
    const [internalCards, setInternalCards] = useState([]);
    const [internalCategories, setInternalCategories] = useState([]);
    const [filters, setFilters] = useState({ text: '', categoryId: '' });
    const [pageSize, setPageSize] = useState(10);
    const [page, setPage] = useState(1);
    const [internalLoading, setInternalLoading] = useState(!isControlled);
    const [internalError, setInternalError] = useState(null);
    const [actionError, setActionError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [moderatingId, setModeratingId] = useState(null);
    const [rejectTarget, setRejectTarget] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [rejectError, setRejectError] = useState(null);

    const loadPending = useCallback(async (showLoader = true) => {
        if (isControlled) {
            onRetryExternal?.();
            return;
        }
        if (showLoader) setInternalLoading(true);
        setInternalError(null);
        try {
            const [cardsResult, categoriesResult] = await Promise.allSettled([
                FlashcardService.getPendingFlashcards(),
                ExamService.loadCategories(),
            ]);

            if (categoriesResult.status === 'fulfilled') {
                setInternalCategories(Array.isArray(categoriesResult.value?.data) ? categoriesResult.value.data : []);
            }

            if (cardsResult.status === 'fulfilled') {
                setInternalCards(Array.isArray(cardsResult.value?.data) ? cardsResult.value.data : []);
            } else {
                const err = cardsResult.reason;
                console.error('Error fetching pending flashcards:', { status: err?.response?.status ?? 'network_error' });
                setInternalCards([]);
                setInternalError('No se pudieron cargar las flashcards pendientes.');
            }
        } finally {
            if (showLoader) setInternalLoading(false);
        }
    }, [isControlled, onRetryExternal]);

    useEffect(() => {
        if (!isControlled) loadPending();
    }, [isControlled, loadPending]);

    const cards = useMemo(
        () => (isControlled ? (Array.isArray(externalCards) ? externalCards : []) : internalCards),
        [isControlled, externalCards, internalCards]
    );
    const categories = useMemo(
        () => (externalCategories !== undefined
            ? (Array.isArray(externalCategories) ? externalCategories : [])
            : internalCategories),
        [externalCategories, internalCategories]
    );
    const loading = isControlled ? Boolean(externalLoading) : internalLoading;
    const loadError = isControlled ? externalError : internalError;

    const categoryMap = useMemo(
        () => new Map(categories.map((category) => [String(category.id), category.name])),
        [categories]
    );

    const categoryOptions = useMemo(() => {
        const map = new Map(categories.map((category) => [String(category.id), category.name]));
        cards.forEach((card) => {
            if (card.category_id != null && !map.has(String(card.category_id))) {
                map.set(String(card.category_id), card.category_name || `Especialidad #${card.category_id}`);
            }
        });
        return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
    }, [categories, cards]);

    const filteredCards = useMemo(() => {
        const term = filters.text.trim().toLowerCase();
        return cards.filter((card) => {
            const matchesCategory = !filters.categoryId
                || String(card.category_id ?? '') === String(filters.categoryId);
            if (!matchesCategory) return false;
            if (!term) return true;
            const haystack = [
                card.front,
                card.back,
                card.category_name,
                categoryMap.get(String(card.category_id)),
                authorLabel(card.author),
                card.author?.username,
                Array.isArray(card.tags) ? card.tags.join(' ') : card.tags,
            ].filter(Boolean).join(' ').toLowerCase();
            return haystack.includes(term);
        });
    }, [cards, filters, categoryMap]);

    const totalPages = Math.max(1, Math.ceil(filteredCards.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const startIndex = (currentPage - 1) * pageSize;
    const visibleCards = filteredCards.slice(startIndex, startIndex + pageSize);
    const footerStart = filteredCards.length === 0 ? 0 : startIndex + 1;
    const footerEnd = Math.min(startIndex + visibleCards.length, filteredCards.length);

    const goToPage = (nextPage) => {
        setPage(Math.max(1, Math.min(nextPage, totalPages)));
    };

    const notifySuccess = (message) => {
        if (onSuccessMessage) {
            onSuccessMessage(message);
        } else {
            setSuccessMessage(message);
        }
    };

    const removeModeratedCard = (cardId) => {
        if (isControlled) {
            onCardModerated?.(cardId);
        } else {
            setInternalCards((prev) => prev.filter((c) => c.id !== cardId));
        }
    };

    const handleApprove = async (card) => {
        setActionError(null);
        if (!onSuccessMessage) setSuccessMessage(null);
        setModeratingId(card.id);
        try {
            await FlashcardService.approveFlashcard(card.id);
            removeModeratedCard(card.id);
            notifySuccess('Flashcard aprobada y publicada correctamente.');
        } catch (err) {
            console.error('Error moderating flashcard:', { status: err?.response?.status ?? 'network_error' });
            setActionError('No se pudo guardar la moderación. Reintenta.');
        } finally {
            setModeratingId(null);
        }
    };

    const openRejectDialog = (card) => {
        setRejectTarget(card);
        setRejectReason('');
        setRejectError(null);
    };

    const isRejecting = Boolean(rejectTarget && moderatingId === rejectTarget.id);

    const closeRejectDialog = () => {
        if (isRejecting) return;
        setRejectTarget(null);
        setRejectReason('');
        setRejectError(null);
    };

    const handleConfirmReject = async (event) => {
        event?.preventDefault();
        if (!rejectTarget) return;
        const trimmedReason = rejectReason.trim();
        if (!trimmedReason) {
            setRejectError('El motivo de rechazo es obligatorio.');
            return;
        }
        setRejectError(null);
        setActionError(null);
        if (!onSuccessMessage) setSuccessMessage(null);
        setModeratingId(rejectTarget.id);
        try {
            await FlashcardService.rejectFlashcard(rejectTarget.id, trimmedReason);
            removeModeratedCard(rejectTarget.id);
            setRejectTarget(null);
            setRejectReason('');
            notifySuccess('Flashcard rechazada correctamente.');
        } catch (err) {
            console.error('Error rejecting flashcard:', { status: err?.response?.status ?? 'network_error' });
            setRejectError('No se pudo rechazar la flashcard. Intenta de nuevo.');
        } finally {
            setModeratingId(null);
        }
    };

    const content = (
        <>
            {!embedded && (
                <>
                    <header className="v2-page-header-back">
                        <button className="v2-btn-icon" onClick={() => history.push('/admin/flashcards')} aria-label="Volver a flashcards">
                            <i className="material-icons" aria-hidden="true">arrow_back</i>
                        </button>
                        <h1 className="v2-headline-small">Moderación de Flashcards</h1>
                    </header>
                    <p className="v2-body-medium v2-opacity-70 v2-mb-24">Flashcards generadas por IA en espera de aprobación.</p>
                </>
            )}

            {!onSuccessMessage && successMessage && (
                <V2AlertBanner
                    variant="success"
                    message={successMessage}
                    onDismiss={() => setSuccessMessage(null)}
                    className="v2-mb-24"
                />
            )}

            {loadError && (
                <V2AlertBanner
                    variant="error"
                    message={loadError}
                    onRetry={() => loadPending()}
                    className="v2-mb-24"
                />
            )}

            {actionError && (
                <V2AlertBanner
                    variant="error"
                    message={actionError}
                    onDismiss={() => setActionError(null)}
                    className="v2-mb-24"
                />
            )}

            <V2AdminToolbar
                searchLabel="Buscar flashcard"
                searchPlaceholder="Frente, reverso, autor o etiqueta"
                searchValue={filters.text}
                onSearchChange={(text) => {
                    setFilters((prev) => ({ ...prev, text }));
                    setPage(1);
                }}
                filters={[{
                    id: 'moderation-filter-category',
                    label: 'Especialidad',
                    value: filters.categoryId,
                    onChange: (event) => {
                        setFilters((prev) => ({ ...prev, categoryId: event.target.value }));
                        setPage(1);
                    },
                    options: [
                        { value: '', label: 'Todas las especialidades' },
                        ...categoryOptions,
                    ],
                }]}
                pageSize={pageSize}
                onPageSizeChange={(nextSize) => {
                    setPageSize(nextSize);
                    setPage(1);
                }}
            />

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <div className="v2-table-wrap">
                    <table className="v2-table">
                        <thead className="v2-bg-surface-variant">
                            <tr>
                                <th className="v2-label-medium v2-px-16 v2-py-16">Frente</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16">Reverso</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16" style={{ whiteSpace: 'nowrap' }}>Especialidad</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16" style={{ whiteSpace: 'nowrap' }}>Autor</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16" style={{ whiteSpace: 'nowrap' }}>Etiquetas</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16" style={{ whiteSpace: 'nowrap' }}>Fecha</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16 v2-text-right" style={{ whiteSpace: 'nowrap' }}>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan="7" className="v2-text-center v2-p-40" role="status" aria-label="Cargando flashcards pendientes"><p className="v2-body-medium v2-opacity-70 v2-m-0">Cargando…</p></td></tr>
                            ) : visibleCards.length === 0 ? (
                                <tr>
                                    <td colSpan="7" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">
                                            {cards.length === 0
                                                ? 'No hay flashcards pendientes de aprobación.'
                                                : 'No se encontraron flashcards pendientes con los filtros actuales.'}
                                        </p>
                                    </td>
                                </tr>
                            ) : visibleCards.map((card) => {
                                const specialty = card.category_name
                                    || categoryMap.get(String(card.category_id))
                                    || 'Sin especialidad';
                                const tags = parseTags(card.tags);
                                return (
                                    <tr key={card.id}>
                                        <td className="v2-body-medium v2-px-16 v2-py-16">{card.front}</td>
                                        <td className="v2-body-medium v2-px-16 v2-py-16">{card.back}</td>
                                        <td className="v2-body-medium v2-px-16 v2-py-16" style={{ whiteSpace: 'nowrap' }}>{specialty}</td>
                                        <td className="v2-body-medium v2-px-16 v2-py-16" style={{ whiteSpace: 'nowrap' }}>{authorLabel(card.author)}</td>
                                        <td className="v2-body-medium v2-px-16 v2-py-16">
                                            {tags.length > 0 ? (
                                                <div className="v2-flashcard-tags">
                                                    {tags.map((tag) => (
                                                        <span key={tag} className="v2-badge" style={{ whiteSpace: 'nowrap' }}>{tag}</span>
                                                    ))}
                                                </div>
                                            ) : '—'}
                                        </td>
                                        <td className="v2-body-medium v2-px-16 v2-py-16" style={{ whiteSpace: 'nowrap' }}>{formatDate(card.created_at)}</td>
                                        <td className="v2-text-right v2-px-16 v2-py-16" style={{ whiteSpace: 'nowrap' }}>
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
                                                className="v2-btn-flat v2-text-primary"
                                                onClick={() => handleApprove(card)}
                                                title="Aprobar"
                                                aria-label={`Aprobar flashcard ${card.front}`}
                                                disabled={moderatingId === card.id}
                                            >
                                                <i className="material-icons" aria-hidden="true">check</i>
                                            </button>
                                            <button
                                                type="button"
                                                className="v2-btn-flat v2-btn-flat-danger"
                                                onClick={() => openRejectDialog(card)}
                                                title="Rechazar"
                                                aria-label={`Rechazar flashcard ${card.front}`}
                                                disabled={moderatingId === card.id}
                                            >
                                                <i className="material-icons" aria-hidden="true">close</i>
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
            <V2TableFooter
                start={footerStart}
                end={footerEnd}
                total={filteredCards.length}
                itemLabel="flashcards"
            />
            {totalPages > 1 && (
                <div className="v2-flex v2-flex-wrap v2-flex-align-center v2-justify-between v2-gap-8 v2-mt-16">
                    <span className="v2-label-medium v2-opacity-70">
                        Página {currentPage} de {totalPages} · {filteredCards.length} flashcards
                    </span>
                    <div className="v2-flex v2-flex-align-center v2-gap-8">
                        <button
                            type="button"
                            className="v2-btn-tonal"
                            onClick={() => goToPage(currentPage - 1)}
                            disabled={currentPage <= 1}
                            aria-label="Página anterior"
                        >
                            Anterior
                        </button>
                        <button
                            type="button"
                            className="v2-btn-tonal"
                            onClick={() => goToPage(currentPage + 1)}
                            disabled={currentPage >= totalPages}
                            aria-label="Página siguiente"
                        >
                            Siguiente
                        </button>
                    </div>
                </div>
            )}

            {rejectTarget && (
                <V2AdminDialog labelledBy="reject-flashcard-dialog-title" onClose={closeRejectDialog}>
                    <h2 id="reject-flashcard-dialog-title" className="v2-title-large v2-mb-8">
                        Rechazar flashcard
                    </h2>
                    <p className="v2-body-medium v2-opacity-70 v2-mb-16">
                        Explica el motivo de rechazo para &quot;{rejectTarget.front}&quot;.
                    </p>
                    {rejectError && (
                        <V2AlertBanner
                            variant="error"
                            message={rejectError}
                            className="v2-mb-16"
                        />
                    )}
                    <form noValidate onSubmit={handleConfirmReject}>
                        <div className="v2-form-group">
                            <label htmlFor="flashcard-rejection-reason">Motivo de rechazo *</label>
                            <textarea
                                id="flashcard-rejection-reason"
                                data-autofocus
                                className="v2-input v2-textarea"
                                value={rejectReason}
                                onChange={(event) => {
                                    setRejectReason(event.target.value);
                                    if (rejectError) setRejectError(null);
                                }}
                                required
                            />
                        </div>
                        <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                            <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={closeRejectDialog} disabled={isRejecting}>
                                Cancelar
                            </button>
                            <button type="submit" className="v2-btn-filled v2-btn-sm" disabled={isRejecting}>
                                {isRejecting ? 'Rechazando…' : 'Rechazar'}
                            </button>
                        </div>
                    </form>
                </V2AdminDialog>
            )}
        </>
    );

    if (embedded) {
        return <div aria-busy={loading}>{content}</div>;
    }

    return (
        <div className="v2-page-container v2-page-wide" aria-live="polite" aria-busy={loading}>
            {content}
        </div>
    );
};

export default V2AdminFlashcardModeration;
