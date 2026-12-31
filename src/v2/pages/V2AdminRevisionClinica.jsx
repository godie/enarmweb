import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ClinicalReviewService from '../../services/ClinicalReviewService';
import Auth from '../../modules/Auth';
import { showSnackbar } from '../../services/feedbackBus';
import V2AdminDialog from '../components/V2AdminDialog';
import '../styles/v2-theme.css';
import '../styles/v2-admin-revision-clinica.css';

const DRAFT_KEY_PREFIX = 'enarm_revision_clinica_draft_v1';
const EMPTY_COUNTS = { pending: 0, published: 0, rejected: 0 };
const STATUS_OPTIONS = [
    { status: 'pending', label: 'Pendientes' },
    { status: 'rejected', label: 'Rechazados' },
    { status: 'published', label: 'Publicados' },
];
const STATUS_LABELS = {
    pending: 'Pendiente',
    published: 'Publicado',
    rejected: 'Rechazado',
};

const draftStorageKey = () => {
    const user = Auth.getUserInfo();
    const scope = user?.id ?? user?.username ?? 'anon';
    return `${DRAFT_KEY_PREFIX}:${scope}`;
};

const loadDrafts = () => {
    try {
        const parsed = JSON.parse(window.localStorage.getItem(draftStorageKey()) || '{}');
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
};

const savedLabel = (iso) => {
    if (!iso) return 'Sin cambios locales';
    const elapsedMinutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (!Number.isFinite(elapsedMinutes) || elapsedMinutes < 1) return 'Borrador local · hace un momento';
    if (elapsedMinutes === 1) return 'Borrador local · hace 1 min';
    return `Borrador local · hace ${elapsedMinutes} min`;
};

const formatModerationNotes = (questions, notes) => {
    if (!notes || typeof notes !== 'object') return '';
    return (Array.isArray(questions) ? questions : [])
        .map((question, index) => {
            const text = String(notes[String(question.id)] || '').trim();
            return text ? `Pregunta ${index + 1}: ${text}` : '';
        })
        .filter(Boolean)
        .join('\n');
};

const appendModerationNotes = (previousNotes, nextNotes) => {
    const previous = String(previousNotes || '').trim();
    const next = String(nextNotes || '').trim();
    if (!previous) return next;
    if (!next) return previous;
    return `${previous}\n${next}`;
};

const is422 = (error) => error?.response?.status === 422;

const normalizeCounts = (value) => ({
    pending: Number(value?.pending) || 0,
    published: Number(value?.published) || 0,
    rejected: Number(value?.rejected) || 0,
});

const V2AdminRevisionClinica = ({ embedded = false, onPendingCountChange, onModerationSuccess } = {}) => {
    const [statusFilter, setStatusFilter] = useState('pending');
    const [search, setSearch] = useState('');
    const [queueCases, setQueueCases] = useState([]);
    const [counts, setCounts] = useState(EMPTY_COUNTS);
    const [countsLoaded, setCountsLoaded] = useState(false);
    const [categories, setCategories] = useState([]);
    const [queueLoading, setQueueLoading] = useState(true);
    const [queueError, setQueueError] = useState(null);
    const [selectedCaseId, setSelectedCaseId] = useState(null);
    const [selectedCase, setSelectedCase] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState(null);
    const [detailReloadNonce, setDetailReloadNonce] = useState(0);
    const [openQuestionId, setOpenQuestionId] = useState(null);
    const [draftsByCase, setDraftsByCase] = useState(loadDrafts);
    const [actionBusy, setActionBusy] = useState(null);
    const [feedback, setFeedback] = useState(null);
    const [rejectOpen, setRejectOpen] = useState(false);
    const [rejectReason, setRejectReason] = useState('');
    const [rejectError, setRejectError] = useState(null);
    const queueRequestRef = useRef(0);
    const detailRequestRef = useRef(0);

    useEffect(() => {
        try {
            window.localStorage.setItem(draftStorageKey(), JSON.stringify(draftsByCase));
        } catch {
            // El borrador local es una ayuda; si el navegador lo bloquea, la revisión sigue funcionando.
        }
    }, [draftsByCase]);

    useEffect(() => {
        let active = true;
        ClinicalReviewService.getCategories()
            .then((response) => {
                if (!active) return;
                setCategories(Array.isArray(response.data) ? response.data : []);
            })
            .catch(() => {
                if (active) {
                    showSnackbar('No se pudieron cargar las especialidades. Inténtalo de nuevo.', { variant: 'error' });
                }
            });
        return () => { active = false; };
    }, []);

    const refreshCounts = useCallback(async () => {
        try {
            const response = await ClinicalReviewService.getReviewSummary();
            const next = normalizeCounts(response?.data);
            setCounts(next);
            onPendingCountChange?.(next.pending);
        } catch {
            try {
                const fallback = await ClinicalReviewService.getReviewCounts();
                const next = normalizeCounts(fallback);
                setCounts(next);
                onPendingCountChange?.(next.pending);
            } catch {
                // Sin resumen ni fallback se conservan los contadores conocidos.
            }
        } finally {
            setCountsLoaded(true);
        }
    }, [onPendingCountChange]);

    useEffect(() => {
        refreshCounts();
    }, [refreshCounts]);

    const loadQueue = useCallback(async (status) => {
        const requestId = queueRequestRef.current + 1;
        queueRequestRef.current = requestId;
        setQueueLoading(true);
        setQueueError(null);
        try {
            const items = await ClinicalReviewService.listAllCases(status);
            if (queueRequestRef.current !== requestId) return;
            setQueueCases(Array.isArray(items) ? items : []);
        } catch {
            if (queueRequestRef.current !== requestId) return;
            setQueueCases([]);
            setQueueError('No se pudieron cargar los casos clínicos.');
        } finally {
            if (queueRequestRef.current === requestId) setQueueLoading(false);
        }
    }, []);

    useEffect(() => {
        loadQueue(statusFilter);
    }, [statusFilter, loadQueue]);

    const categoryMap = useMemo(() => new Map(
        categories.map((category) => [String(category.id), category.name])
    ), [categories]);

    const filteredCases = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return queueCases;
        return queueCases.filter((item) => {
            const title = String(item.name || '').toLowerCase();
            const specialty = String(categoryMap.get(String(item.category_id)) || '').toLowerCase();
            return title.includes(term) || specialty.includes(term);
        });
    }, [queueCases, search, categoryMap]);

    useEffect(() => {
        if (selectedCaseId != null && filteredCases.some((item) => item.id === selectedCaseId)) return;
        setSelectedCaseId(filteredCases[0]?.id ?? null);
    }, [filteredCases, selectedCaseId]);

    useEffect(() => {
        const requestId = detailRequestRef.current + 1;
        detailRequestRef.current = requestId;

        if (selectedCaseId == null) {
            setSelectedCase(null);
            setDetailLoading(false);
            setDetailError(null);
            setOpenQuestionId(null);
            return;
        }

        setSelectedCase(null);
        setDetailError(null);
        setDetailLoading(true);
        ClinicalReviewService.getCase(selectedCaseId)
            .then((response) => {
                if (detailRequestRef.current !== requestId) return;
                const data = response.data || null;
                setSelectedCase(data);
                setOpenQuestionId(data?.questions?.[0]?.id ?? null);
            })
            .catch(() => {
                if (detailRequestRef.current !== requestId) return;
                setSelectedCase(null);
                setDetailError('No se pudo cargar el caso clínico.');
            })
            .finally(() => {
                if (detailRequestRef.current === requestId) setDetailLoading(false);
            });
    }, [selectedCaseId, detailReloadNonce]);

    const selectedDraft = selectedCase ? draftsByCase[String(selectedCase.id)] : null;
    const selections = selectedDraft?.selections || {};
    const notes = selectedDraft?.notes || {};
    const questions = Array.isArray(selectedCase?.questions) ? selectedCase.questions : [];
    const answeredCount = questions.filter((question) => {
        const selected = selections[String(question.id)];
        return selected != null
            && (question.answers || []).some((answer) => String(answer.id) === String(selected));
    }).length;
    const pendingQuestions = questions.length - answeredCount;
    const canPublish = selectedCase?.status === 'pending'
        && questions.length > 0
        && pendingQuestions === 0
        && !actionBusy;

    const totalCases = counts.pending + counts.published + counts.rejected;
    const reviewedCases = counts.published + counts.rejected;
    const progressPercent = totalCases > 0 ? Math.round((reviewedCases / totalCases) * 100) : 0;

    const selectedIndex = filteredCases.findIndex((item) => item.id === selectedCaseId);
    const hasPrevious = selectedIndex > 0;
    const hasNext = selectedIndex >= 0 && selectedIndex < filteredCases.length - 1;

    const handleStatusChange = (nextStatus) => {
        if (nextStatus === statusFilter) return;
        setFeedback(null);
        setStatusFilter(nextStatus);
    };

    const goToCase = useCallback((offset) => {
        const target = filteredCases[selectedIndex + offset];
        if (!target) return;
        setFeedback(null);
        setSelectedCaseId(target.id);
    }, [filteredCases, selectedIndex]);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (!event.altKey || event.metaKey || event.ctrlKey) return;
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            const target = event.target;
            const tagName = target?.tagName;
            if (target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(tagName)) return;
            if (rejectOpen || actionBusy) return;
            const targetIndex = selectedIndex + (event.key === 'ArrowRight' ? 1 : -1);
            if (selectedIndex < 0 || targetIndex < 0 || targetIndex >= filteredCases.length) return;
            event.preventDefault();
            setFeedback(null);
            setSelectedCaseId(filteredCases[targetIndex].id);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [filteredCases, selectedIndex, rejectOpen, actionBusy]);

    const updateDraft = (caseId, updater) => {
        setDraftsByCase((previous) => {
            const key = String(caseId);
            const current = previous[key] || { selections: {}, notes: {} };
            return {
                ...previous,
                [key]: {
                    ...updater(current),
                    savedAt: new Date().toISOString(),
                },
            };
        });
    };

    const handleSelectAnswer = (questionId, answerId) => {
        if (!selectedCase || selectedCase.status !== 'pending' || actionBusy) return;
        setFeedback(null);
        updateDraft(selectedCase.id, (current) => ({
            ...current,
            selections: {
                ...(current.selections || {}),
                [String(questionId)]: String(answerId),
            },
        }));
    };

    const handleNoteChange = (questionId, value) => {
        if (!selectedCase || selectedCase.status !== 'pending' || actionBusy) return;
        updateDraft(selectedCase.id, (current) => ({
            ...current,
            notes: {
                ...(current.notes || {}),
                [String(questionId)]: value,
            },
        }));
    };

    const clearDraft = (caseId) => {
        setDraftsByCase((previous) => {
            const key = String(caseId);
            if (!(key in previous)) return previous;
            const next = { ...previous };
            delete next[key];
            return next;
        });
    };

    const finishModeration = (caseItem, nextStatus) => {
        clearDraft(caseItem.id);
        const nextPending = Math.max(0, counts.pending - 1);
        setCounts((previous) => ({
            ...previous,
            pending: Math.max(0, previous.pending - 1),
            [nextStatus]: previous[nextStatus] + 1,
        }));
        onPendingCountChange?.(nextPending);
        onModerationSuccess?.(
            nextStatus === 'published'
                ? 'Contribución aprobada y publicada correctamente.'
                : 'Contribución rechazada correctamente.'
        );
        setQueueCases((previous) => previous.filter((item) => item.id !== caseItem.id));
        setSelectedCase(null);
        setOpenQuestionId(null);
        setFeedback(null);
        setRejectOpen(false);
        setRejectReason('');
        setRejectError(null);
        refreshCounts();
    };

    const refreshAfterAlreadyModerated = (caseItem) => {
        clearDraft(caseItem.id);
        setQueueCases((previous) => previous.filter((item) => item.id !== caseItem.id));
        setSelectedCase(null);
        setOpenQuestionId(null);
        setRejectOpen(false);
        setRejectReason('');
        setRejectError(null);
        setFeedback({
            tone: 'neutral',
            message: 'Este caso ya fue revisado por otra persona. Actualizamos la cola.',
        });
        refreshCounts();
        loadQueue(statusFilter);
    };

    const handlePublish = async () => {
        if (!selectedCase || !canPublish) return;
        setActionBusy('publish');
        setFeedback(null);
        const newNotes = formatModerationNotes(questions, notes);
        const moderationNotes = appendModerationNotes(selectedCase.moderation_notes, newNotes);
        let answersSaved = false;
        try {
            if (newNotes) {
                await ClinicalReviewService.saveCorrectAnswers(selectedCase.id, questions, selections, moderationNotes);
            } else {
                await ClinicalReviewService.saveCorrectAnswers(selectedCase.id, questions, selections);
            }
            answersSaved = true;
            await ClinicalReviewService.approveCase(selectedCase.id);
            finishModeration(selectedCase, 'published');
        } catch (error) {
            if (error?.response?.status === 404) {
                refreshAfterAlreadyModerated(selectedCase);
            } else if (is422(error)) {
                setFeedback({
                    tone: 'neutral',
                    message: 'Aún no se puede publicar este caso. Revisa que cada pregunta tenga exactamente una respuesta correcta.',
                });
            } else {
                setFeedback({
                    tone: 'error',
                    message: answersSaved
                        ? 'Las respuestas correctas se guardaron, pero no se pudo publicar el caso. Inténtalo de nuevo.'
                        : 'No se pudo guardar la selección de respuestas. Inténtalo de nuevo.',
                });
            }
        } finally {
            setActionBusy(null);
        }
    };

    const openReject = () => {
        if (!selectedCase || selectedCase.status !== 'pending' || actionBusy) return;
        setRejectReason('');
        setRejectError(null);
        setRejectOpen(true);
    };

    const closeReject = () => {
        if (actionBusy === 'reject') return;
        setRejectOpen(false);
        setRejectReason('');
        setRejectError(null);
    };

    const handleConfirmReject = async (event) => {
        event?.preventDefault();
        if (!selectedCase || actionBusy) return;
        const reason = rejectReason.trim();
        if (!reason) {
            setRejectError('El motivo del rechazo es obligatorio.');
            return;
        }
        setActionBusy('reject');
        setRejectError(null);
        const newNotes = formatModerationNotes(questions, notes);
        const moderationNotes = appendModerationNotes(selectedCase.moderation_notes, newNotes);
        let notesSaved = false;
        try {
            if (newNotes) {
                await ClinicalReviewService.saveModerationNotes(selectedCase.id, moderationNotes);
                notesSaved = true;
            }
            await ClinicalReviewService.rejectCase(selectedCase.id, reason);
            finishModeration(selectedCase, 'rejected');
        } catch (error) {
            if (error?.response?.status === 404) {
                refreshAfterAlreadyModerated(selectedCase);
            } else if (is422(error)) {
                setRejectError('No se pudo rechazar el caso. Revisa el motivo e inténtalo de nuevo.');
            } else {
                setRejectError(
                    notesSaved
                        ? 'Las notas de revisión se guardaron, pero no se pudo rechazar el caso. Inténtalo de nuevo.'
                        : newNotes
                            ? 'No se pudieron guardar las notas de revisión. Inténtalo de nuevo.'
                            : 'No se pudo rechazar el caso. Inténtalo de nuevo.'
                );
            }
        } finally {
            setActionBusy(null);
        }
    };

    const handleReopen = async () => {
        if (!selectedCase || selectedCase.status !== 'rejected' || actionBusy) return;
        setActionBusy('reopen');
        setFeedback(null);
        try {
            await ClinicalReviewService.reopenCase(selectedCase.id);
            const nextPending = counts.pending + 1;
            setCounts((previous) => ({
                ...previous,
                rejected: Math.max(0, previous.rejected - 1),
                pending: previous.pending + 1,
            }));
            onPendingCountChange?.(nextPending);
            setQueueCases((previous) => previous.filter((item) => item.id !== selectedCase.id));
            setSelectedCase(null);
            setOpenQuestionId(null);
            setFeedback({
                tone: 'neutral',
                message: 'Caso reabierto. Ahora está disponible en Pendientes.',
            });
            refreshCounts();
        } catch (error) {
            if (error?.response?.status === 404) {
                refreshAfterAlreadyModerated(selectedCase);
            } else {
                setFeedback({
                    tone: 'error',
                    message: 'No se pudo reabrir el caso. Inténtalo de nuevo.',
                });
            }
        } finally {
            setActionBusy(null);
        }
    };

    const selectedSpecialty = selectedCase
        ? (categoryMap.get(String(selectedCase.category_id)) || 'Sin especialidad')
        : '';
    const draftSavedText = savedLabel(selectedDraft?.savedAt);
    const actionMessage = questions.length === 0
        ? 'Este caso no tiene preguntas'
        : pendingQuestions > 0
            ? `Faltan ${pendingQuestions} ${pendingQuestions === 1 ? 'respuesta' : 'respuestas'} para publicar`
            : 'Todo listo para publicar';

    const renderQueueContent = () => {
        if (queueLoading) {
            return <p className="v2-body-medium v2-opacity-70" role="status">Cargando casos clínicos…</p>;
        }
        if (queueError) {
            return (
                <div className="v2-rc-queue-message" role="alert">
                    <p className="v2-body-medium v2-m-0">{queueError}</p>
                    <button type="button" className="v2-btn-tonal v2-btn-sm v2-mt-8" onClick={() => loadQueue(statusFilter)}>
                        Reintentar
                    </button>
                </div>
            );
        }
        if (filteredCases.length === 0) {
            return (
                <div className="v2-rc-queue-message">
                    <i className="material-icons v2-outline-icon-lg" aria-hidden="true">inbox</i>
                    <p className="v2-body-medium v2-m-0">
                        {search.trim()
                            ? 'Sin resultados para tu búsqueda.'
                            : (statusFilter === 'pending' && countsLoaded && counts.pending === 0
                                ? 'No hay casos pendientes'
                                : 'No hay casos en esta vista.')}
                    </p>
                </div>
            );
        }
        return (
            <div className="v2-rc-case-list">
                {filteredCases.map((item) => {
                    const selected = item.id === selectedCaseId;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            className={`v2-rc-case-item ${selected ? 'v2-selected' : ''}`}
                            onClick={() => {
                                setFeedback(null);
                                setSelectedCaseId(item.id);
                            }}
                            aria-current={selected ? 'true' : undefined}
                        >
                            <span className="v2-rc-case-title">{item.name}</span>
                            <span className="v2-rc-case-meta">
                                <span className="v2-badge v2-badge-tertiary">
                                    {categoryMap.get(String(item.category_id)) || 'Sin especialidad'}
                                </span>
                                {selected && <span className="v2-badge v2-badge-primary">En revisión</span>}
                            </span>
                        </button>
                    );
                })}
            </div>
        );
    };

    const renderEmptyDetail = () => {
        if (!countsLoaded || queueLoading) {
            return (
                <div className="v2-card v2-rc-state-card" role="status">
                    <p className="v2-body-medium v2-opacity-70 v2-m-0">Cargando revisión clínica…</p>
                </div>
            );
        }
        if (search.trim()) {
            return (
                <div className="v2-card v2-rc-state-card">
                    <div className="v2-icon-box v2-icon-box-2xl v2-bg-surface-variant">
                        <i className="material-icons v2-outline-icon-lg" aria-hidden="true">search_off</i>
                    </div>
                    <h2 className="v2-headline-small v2-m-0">No encontramos casos</h2>
                    <p className="v2-body-medium v2-opacity-70 v2-m-0">Prueba con otro título o especialidad.</p>
                    <button type="button" className="v2-btn-tonal" onClick={() => setSearch('')}>
                        Limpiar búsqueda
                    </button>
                </div>
            );
        }
        if (statusFilter === 'pending' && counts.pending === 0) {
            return (
                <div className="v2-card v2-rc-state-card">
                    <div className="v2-icon-box v2-icon-box-2xl v2-bg-primary-container">
                        <i className="material-icons v2-text-primary v2-outline-icon-lg" aria-hidden="true">task_alt</i>
                    </div>
                    <h2 className="v2-headline-small v2-m-0">Revisión completada</h2>
                    <p className="v2-body-medium v2-opacity-70 v2-m-0">
                        {totalCases > 0
                            ? `Terminaste los ${totalCases} casos de la cola de revisión clínica.`
                            : 'No hay casos pendientes por revisar.'}
                    </p>
                    <p className="v2-body-small v2-opacity-70 v2-m-0">
                        Los casos rechazados se pueden volver a abrir cambiando el filtro.
                    </p>
                    {totalCases > 0 && (
                        <div className="v2-rc-completed-progress">
                            <div className="v2-flex v2-justify-between v2-align-center">
                                <span className="v2-label-large">{reviewedCases} de {totalCases} revisados</span>
                                <span className="v2-label-large v2-text-primary">{progressPercent}%</span>
                            </div>
                            <div className="v2-linear-progress" aria-hidden="true">
                                <div className="v2-linear-progress-bar" style={{ transform: `scaleX(${progressPercent / 100})` }} />
                            </div>
                        </div>
                    )}
                    <div className="v2-rc-summary-tiles">
                        <div className="v2-rc-summary-tile">
                            <i className="material-icons v2-text-primary" aria-hidden="true">check_circle</i>
                            <div>
                                <div className="v2-title-medium">{counts.published} publicados</div>
                            </div>
                        </div>
                        <div className="v2-rc-summary-tile">
                            <i className="material-icons v2-text-error" aria-hidden="true">flag</i>
                            <div>
                                <div className="v2-title-medium">{counts.rejected} rechazados</div>
                            </div>
                        </div>
                    </div>
                    <div className="v2-flex v2-gap-12 v2-flex-wrap v2-justify-center">
                        <button type="button" className="v2-btn-filled" onClick={() => handleStatusChange('published')}>
                            Ver publicados
                        </button>
                        <button type="button" className="v2-btn-tonal" onClick={() => handleStatusChange('rejected')}>
                            Ver rechazados
                        </button>
                    </div>
                </div>
            );
        }
        return (
            <div className="v2-rc-detail-stack">
                {feedback && (
                    <div
                        className={`v2-rc-feedback ${feedback.tone === 'neutral' ? 'neutral' : 'error'}`}
                        role={feedback.tone === 'neutral' ? 'status' : 'alert'}
                    >
                        <i className="material-icons" aria-hidden="true">
                            {feedback.tone === 'neutral' ? 'info' : 'error_outline'}
                        </i>
                        <span>{feedback.message}</span>
                    </div>
                )}
                <div className="v2-card v2-rc-state-card">
                    <div className="v2-icon-box v2-icon-box-2xl v2-bg-surface-variant">
                        <i className="material-icons v2-outline-icon-lg" aria-hidden="true">assignment</i>
                    </div>
                    <h2 className="v2-title-large v2-m-0">No hay casos en esta vista</h2>
                    <p className="v2-body-medium v2-opacity-70 v2-m-0">
                        {statusFilter === 'pending' ? 'No hay casos pendientes por revisar.' : 'Selecciona otro filtro para ver más casos.'}
                    </p>
                    {statusFilter !== 'pending' && (
                        <button type="button" className="v2-btn-tonal" onClick={() => handleStatusChange('pending')}>
                            Ver pendientes
                        </button>
                    )}
                </div>
            </div>
        );
    };

    const renderDetail = () => {
        if (detailLoading) {
            return (
                <div className="v2-card v2-rc-state-card" role="status">
                    <p className="v2-body-medium v2-opacity-70 v2-m-0">Cargando caso clínico…</p>
                </div>
            );
        }
        if (detailError) {
            return (
                <div className="v2-card v2-rc-state-card" role="alert">
                    <i className="material-icons v2-error-icon" aria-hidden="true">error_outline</i>
                    <p className="v2-body-medium v2-m-0">{detailError}</p>
                    <button
                        type="button"
                        className="v2-btn-tonal"
                        onClick={() => {
                            setDetailError(null);
                            setDetailLoading(true);
                            setDetailReloadNonce((value) => value + 1);
                        }}
                    >
                        Reintentar
                    </button>
                </div>
            );
        }
        if (!selectedCase) return renderEmptyDetail();

        const isPending = selectedCase.status === 'pending';
        const currentSpecialty = categoryMap.get(String(selectedCase.category_id)) || selectedSpecialty || 'Sin especialidad';

        return (
            <div className="v2-rc-detail-stack">
                <header className="v2-card v2-rc-case-header">
                    <div className="v2-rc-case-heading">
                        <h2 className="v2-headline-small v2-m-0">{selectedCase.name}</h2>
                        <div className="v2-rc-case-chips">
                            <span className="v2-badge v2-badge-tertiary">{currentSpecialty}</span>
                            <span className="v2-badge">{STATUS_LABELS[selectedCase.status] || selectedCase.status}</span>
                            <span className="v2-rc-autosave">
                                <i className="material-icons" aria-hidden="true">edit_note</i>
                                {draftSavedText}
                            </span>
                        </div>
                    </div>
                    <div className="v2-rc-case-nav">
                        <span className="v2-label-medium v2-opacity-70">
                            Caso {selectedIndex >= 0 ? selectedIndex + 1 : 1} de {filteredCases.length}
                        </span>
                        <button
                            type="button"
                            className="v2-btn-icon"
                            aria-label="Caso anterior"
                            title="Caso anterior (Alt+←)"
                            onClick={() => goToCase(-1)}
                            disabled={!hasPrevious || Boolean(actionBusy)}
                        >
                            <i className="material-icons" aria-hidden="true">chevron_left</i>
                        </button>
                        <button
                            type="button"
                            className="v2-btn-icon"
                            aria-label="Siguiente caso"
                            title="Siguiente caso (Alt+→)"
                            onClick={() => goToCase(1)}
                            disabled={!hasNext || Boolean(actionBusy)}
                        >
                            <i className="material-icons" aria-hidden="true">chevron_right</i>
                        </button>
                    </div>
                </header>

                <section className="v2-card v2-rc-vignette" aria-labelledby="rc-vignette-title">
                    <h3 id="rc-vignette-title" className="v2-rc-card-label">
                        <i className="material-icons" aria-hidden="true">menu_book</i>
                        Viñeta clínica
                    </h3>
                    <p className="v2-body-large v2-m-0 v2-rc-vignette-text">
                        {selectedCase.description || 'Sin descripción'}
                    </p>
                    {selectedCase.image_url && (
                        <img
                            src={selectedCase.image_url}
                            alt={`Imagen del caso ${selectedCase.name}`}
                            className="v2-rc-case-image"
                        />
                    )}
                </section>

                {isPending ? (
                    <>
                        {selectedCase.moderation_notes?.trim() && (
                            <section className="v2-card v2-rc-readonly-notes" aria-labelledby="rc-previous-notes-title">
                                <h3 id="rc-previous-notes-title" className="v2-rc-card-label v2-rc-notes-label">
                                    <i className="material-icons" aria-hidden="true">sticky_note_2</i>
                                    Notas de revisión anteriores
                                </h3>
                                <p className="v2-body-medium v2-m-0 v2-rc-readonly-notes-text">
                                    {selectedCase.moderation_notes}
                                </p>
                            </section>
                        )}
                        <div className="v2-rc-questions-header">
                            <div>
                                <h3 className="v2-title-large v2-m-0">Preguntas y respuesta correcta</h3>
                                <p className="v2-body-medium v2-opacity-70 v2-m-0">
                                    Selecciona exactamente una respuesta correcta por pregunta.
                                </p>
                            </div>
                            <span className="v2-rc-question-progress">
                                {answeredCount} de {questions.length} preguntas respondidas
                                <span className="v2-rc-question-dots" aria-hidden="true">
                                    {questions.map((question) => {
                                        const answered = Boolean(selections[String(question.id)]);
                                        return <span key={question.id} className={`v2-rc-question-dot ${answered ? 'answered' : ''}`} />;
                                    })}
                                </span>
                            </span>
                        </div>

                        {questions.length === 0 ? (
                            <div className="v2-card">
                                <p className="v2-body-medium v2-opacity-70 v2-m-0">Este caso no tiene preguntas.</p>
                            </div>
                        ) : questions.map((question, index) => {
                            const questionKey = String(question.id);
                            const selectedId = selections[questionKey];
                            const answers = Array.isArray(question.answers) ? question.answers : [];
                            const selectedAnswerIndex = answers.findIndex((answer) => String(answer.id) === String(selectedId));
                            const selectedAnswer = selectedAnswerIndex >= 0 ? answers[selectedAnswerIndex] : null;
                            const isOpen = openQuestionId === question.id;
                            const bodyId = `rc-question-${question.id}`;
                            return (
                                <article key={question.id} className={`v2-card v2-rc-question-card ${isOpen ? 'open' : ''}`}>
                                    <button
                                        type="button"
                                        className="v2-rc-question-toggle"
                                        aria-expanded={isOpen}
                                        aria-controls={bodyId}
                                        onClick={() => setOpenQuestionId(isOpen ? null : question.id)}
                                    >
                                        <span className="v2-rc-question-title">{index + 1}. {question.text}</span>
                                        <span className={`v2-badge ${selectedAnswer ? 'v2-badge-primary' : ''}`}>
                                            {selectedAnswer
                                                ? `Respondida · ${String.fromCharCode(65 + selectedAnswerIndex)}`
                                                : 'Sin responder'}
                                        </span>
                                        <i className="material-icons" aria-hidden="true">
                                            {isOpen ? 'expand_less' : 'expand_more'}
                                        </i>
                                    </button>

                                    {isOpen && (
                                        <div id={bodyId} className="v2-rc-question-body">
                                            <fieldset className="v2-rc-fieldset">
                                                <legend className="v2-rc-sr-only">
                                                    Respuesta correcta para la pregunta {index + 1}
                                                </legend>
                                                {answers.map((answer, answerIndex) => {
                                                    const checked = String(selectedId) === String(answer.id);
                                                    return (
                                                        <label
                                                            key={answer.id}
                                                            className={`v2-rc-radio-row ${checked ? 'selected' : ''}`}
                                                        >
                                                            <input
                                                                type="radio"
                                                                className="v2-rc-radio-input"
                                                                name={`rc-question-${question.id}`}
                                                                value={answer.id}
                                                                checked={checked}
                                                                onChange={() => handleSelectAnswer(question.id, answer.id)}
                                                                disabled={Boolean(actionBusy)}
                                                            />
                                                            <span className="v2-rc-radio-letter" aria-hidden="true">
                                                                {String.fromCharCode(65 + answerIndex)}
                                                            </span>
                                                            <span className="v2-rc-radio-text">{answer.text}</span>
                                                            {checked && (
                                                                <span className="v2-rc-radio-badge">
                                                                    Respuesta correcta seleccionada
                                                                </span>
                                                            )}
                                                        </label>
                                                    );
                                                })}
                                            </fieldset>

                                            <div className="v2-form-group v2-rc-note">
                                                <label htmlFor={`rc-note-${question.id}`}>
                                                    <i className="material-icons" aria-hidden="true">edit_note</i>
                                                    Nota opcional para esta pregunta
                                                </label>
                                                <textarea
                                                    id={`rc-note-${question.id}`}
                                                    className="v2-input v2-textarea v2-rc-note-input"
                                                    rows={2}
                                                    value={notes[questionKey] || ''}
                                                    placeholder="Agrega una nota clínica si lo necesitas (opcional)"
                                                    onChange={(event) => handleNoteChange(question.id, event.target.value)}
                                                    disabled={Boolean(actionBusy)}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </article>
                            );
                        })}

                        <div className="v2-card v2-rc-action-bar">
                            {feedback && (
                                <div
                                    className={`v2-rc-feedback ${feedback.tone === 'neutral' ? 'neutral' : 'error'}`}
                                    role={feedback.tone === 'neutral' ? 'status' : 'alert'}
                                >
                                    <i className="material-icons" aria-hidden="true">
                                        {feedback.tone === 'neutral' ? 'info' : 'error_outline'}
                                    </i>
                                    <span>{feedback.message}</span>
                                </div>
                            )}
                            <div className="v2-rc-action-row">
                                <div className="v2-rc-action-status">
                                    <span className={`v2-rc-status-pill ${pendingQuestions === 0 && questions.length > 0 ? 'ready' : ''}`}>
                                        <i className="material-icons" aria-hidden="true">
                                            {pendingQuestions === 0 && questions.length > 0 ? 'check_circle' : 'warning'}
                                        </i>
                                        {actionMessage}
                                    </span>
                                    <span className="v2-rc-keyboard-hint">Alt + ← Anterior · Alt + → Siguiente</span>
                                </div>
                                <div className="v2-rc-action-buttons">
                                    <button
                                        type="button"
                                        className="v2-btn-outlined v2-rc-btn-danger"
                                        onClick={openReject}
                                        disabled={Boolean(actionBusy)}
                                    >
                                        <i className="material-icons" aria-hidden="true">flag</i>
                                        Rechazar
                                    </button>
                                    <button
                                        type="button"
                                        className="v2-btn-filled"
                                        onClick={handlePublish}
                                        disabled={!canPublish}
                                    >
                                        <i className="material-icons" aria-hidden="true">
                                            {canPublish ? 'publish' : 'lock'}
                                        </i>
                                        {actionBusy === 'publish' ? 'Publicando…' : 'Publicar caso'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </>
                ) : (
                    <>
                        {selectedCase.status === 'rejected' && selectedCase.rejection_reason && (
                            <section className="v2-card v2-rc-readonly-reason" aria-labelledby="rc-rejection-reason-title">
                                <h3 id="rc-rejection-reason-title" className="v2-rc-card-label">
                                    <i className="material-icons" aria-hidden="true">flag</i>
                                    Motivo del rechazo
                                </h3>
                                <p className="v2-body-medium v2-m-0">{selectedCase.rejection_reason}</p>
                            </section>
                        )}
                        {selectedCase.moderation_notes?.trim() && (
                            <section className="v2-card v2-rc-readonly-notes" aria-labelledby="rc-review-notes-title">
                                <h3 id="rc-review-notes-title" className="v2-rc-card-label v2-rc-notes-label">
                                    <i className="material-icons" aria-hidden="true">sticky_note_2</i>
                                    Notas de revisión
                                </h3>
                                <p className="v2-body-medium v2-m-0 v2-rc-readonly-notes-text">
                                    {selectedCase.moderation_notes}
                                </p>
                            </section>
                        )}
                        <div className="v2-card v2-rc-readonly-card">
                            <h3 className="v2-title-large v2-m-0">Preguntas y respuestas</h3>
                            <p className="v2-body-medium v2-opacity-70 v2-m-0">
                                Este caso ya fue {String(STATUS_LABELS[selectedCase.status] || selectedCase.status).toLowerCase()}.
                            </p>
                            {questions.map((question, index) => (
                                <section key={question.id} className="v2-rc-readonly-question">
                                    <h4 className="v2-title-medium v2-m-0">{index + 1}. {question.text}</h4>
                                    <ul className="v2-rc-readonly-answers">
                                        {(question.answers || []).map((answer) => (
                                            <li key={answer.id}>
                                                <span>{answer.text}</span>
                                                {answer.is_correct && <span className="v2-badge v2-badge-primary">Correcta</span>}
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                        {selectedCase.status === 'rejected' && (
                            <div className="v2-card v2-rc-action-bar">
                                {feedback && (
                                    <div
                                        className={`v2-rc-feedback ${feedback.tone === 'neutral' ? 'neutral' : 'error'}`}
                                        role={feedback.tone === 'neutral' ? 'status' : 'alert'}
                                    >
                                        <i className="material-icons" aria-hidden="true">
                                            {feedback.tone === 'neutral' ? 'info' : 'error_outline'}
                                        </i>
                                        <span>{feedback.message}</span>
                                    </div>
                                )}
                                <div className="v2-rc-action-row">
                                    <div className="v2-rc-action-status">
                                        <span className="v2-rc-status-pill">
                                            Este caso está rechazado · Puedes reabrirlo para revisión
                                        </span>
                                    </div>
                                    <div className="v2-rc-action-buttons">
                                        <button
                                            type="button"
                                            className="v2-btn-filled"
                                            onClick={handleReopen}
                                            disabled={Boolean(actionBusy)}
                                        >
                                            <i className="material-icons" aria-hidden="true">replay</i>
                                            {actionBusy === 'reopen' ? 'Reabriendo…' : 'Reabrir caso'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        );
    };

    return (
        <div className={embedded ? 'v2-rc-embedded' : 'v2-page-full v2-rc-page'}>
            {!embedded && (
                <header className="v2-rc-page-header">
                    <div>
                        <p className="v2-label-medium v2-opacity-70 v2-m-0">Contenido / Revisión clínica</p>
                        <h1 className="v2-headline-small v2-m-0">Revisión clínica</h1>
                        <p className="v2-body-medium v2-opacity-70 v2-m-0">
                            Valida la respuesta correcta de cada caso antes de publicarlo.
                        </p>
                    </div>
                    <span className="v2-badge v2-badge-primary v2-rc-pending-pill">
                        <i className="material-icons" aria-hidden="true">fact_check</i>
                        {counts.pending} pendientes
                    </span>
                </header>
            )}

            <div className="v2-rc-layout">
                <aside className="v2-card v2-rc-queue" aria-label="Cola de revisión clínica">
                    <div className="v2-rc-search">
                        <label htmlFor="rc-search" className="v2-rc-sr-only">Buscar por título o especialidad</label>
                        <i className="material-icons" aria-hidden="true">search</i>
                        <input
                            id="rc-search"
                            type="search"
                            className="v2-input v2-rc-search-input"
                            placeholder="Buscar por título o especialidad"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                    </div>

                    <div className="v2-rc-tabs" role="group" aria-label="Filtrar por estado">
                        {STATUS_OPTIONS.map((option) => (
                            <button
                                key={option.status}
                                type="button"
                                className={`v2-rc-tab ${statusFilter === option.status ? 'active' : ''}`}
                                aria-pressed={statusFilter === option.status ? 'true' : 'false'}
                                onClick={() => handleStatusChange(option.status)}
                            >
                                {option.label} {counts[option.status]}
                            </button>
                        ))}
                    </div>

                    <div className="v2-rc-progress-card">
                        <div className="v2-flex v2-justify-between v2-align-center">
                            <span className="v2-label-large">{reviewedCases} de {totalCases} revisados</span>
                            <span className="v2-label-large v2-text-primary">{progressPercent}%</span>
                        </div>
                        <div
                            className="v2-linear-progress"
                            role="progressbar"
                            aria-label="Progreso de revisión"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            aria-valuenow={progressPercent}
                        >
                            <div className="v2-linear-progress-bar" style={{ transform: `scaleX(${progressPercent / 100})` }} />
                        </div>
                        <p className="v2-body-small v2-opacity-70 v2-m-0">Cola de revisión médica</p>
                    </div>

                    {renderQueueContent()}
                </aside>

                <section className="v2-rc-detail" aria-label="Detalle del caso clínico">
                    {renderDetail()}
                </section>
            </div>

            {rejectOpen && selectedCase && (
                <V2AdminDialog labelledBy="rc-reject-title" onClose={closeReject}>
                    <div className="v2-rc-reject-header">
                        <div className="v2-icon-box v2-icon-box-md v2-bg-error-container">
                            <i className="material-icons v2-text-error" aria-hidden="true">flag</i>
                        </div>
                        <div>
                            <h2 id="rc-reject-title" className="v2-title-large v2-m-0">Rechazar caso</h2>
                            <p className="v2-body-medium v2-opacity-70 v2-m-0">{selectedCase.name}</p>
                        </div>
                    </div>
                    <p className="v2-body-medium">
                        Indica el motivo del rechazo. El caso volverá al autor para corrección.
                    </p>
                    {rejectError && (
                        <div className="v2-rc-feedback error" role="alert">
                            <i className="material-icons" aria-hidden="true">error_outline</i>
                            <span>{rejectError}</span>
                        </div>
                    )}
                    <form onSubmit={handleConfirmReject} noValidate>
                        <div className="v2-form-group">
                            <label htmlFor="rc-reject-reason">
                                Motivo del rechazo <span className="v2-text-error" aria-hidden="true">*</span>
                            </label>
                            <textarea
                                id="rc-reject-reason"
                                data-autofocus
                                className="v2-input v2-textarea"
                                rows={4}
                                maxLength={500}
                                value={rejectReason}
                                onChange={(event) => {
                                    setRejectReason(event.target.value);
                                    if (rejectError) setRejectError(null);
                                }}
                                placeholder="Describe qué debe corregirse antes de volver a revisión…"
                                required
                            />
                            <div className="v2-rc-reject-meta">
                                <span>Campo obligatorio para registrar el rechazo.</span>
                                <span>{rejectReason.length} / 500</span>
                            </div>
                        </div>
                        <div className="v2-rc-reject-actions">
                            <button
                                type="button"
                                className="v2-btn-tonal"
                                onClick={closeReject}
                                disabled={actionBusy === 'reject'}
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                className="v2-rc-btn-danger v2-rc-btn-danger-filled"
                                disabled={!rejectReason.trim() || actionBusy === 'reject'}
                            >
                                <i className="material-icons" aria-hidden="true">lock</i>
                                {actionBusy === 'reject' ? 'Rechazando…' : 'Confirmar rechazo'}
                            </button>
                        </div>
                    </form>
                </V2AdminDialog>
            )}
        </div>
    );
};

export default V2AdminRevisionClinica;
