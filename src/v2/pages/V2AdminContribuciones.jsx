import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import CaseModerationService from '../../services/CaseModerationService';
import { confirmDialog } from '../../services/AlertService';
import V2RowActions from '../components/V2RowActions';
import V2AdminDialog from '../components/V2AdminDialog';
import V2AlertBanner from '../components/V2AlertBanner';
import { parsePaginationEnvelope } from '../utils/pagination';
import '../styles/v2-theme.css';

const OPTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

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

const V2AdminContribuciones = () => {
    const history = useHistory();
    const [activeTab, setActiveTab] = useState('cases');
    const [cases, setCases] = useState([]);
    const [pendingQuestions, setPendingQuestions] = useState([]);
    const [categories, setCategories] = useState([]);
    const [categoriesError, setCategoriesError] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [questionsError, setQuestionsError] = useState(null);
    const [processingId, setProcessingId] = useState(null);
    const [processingQuestionId, setProcessingQuestionId] = useState(null);
    const [notesById, setNotesById] = useState({});
    const [questionFilters, setQuestionFilters] = useState({ categoryId: '', text: '' });
    const [expandedQuestionId, setExpandedQuestionId] = useState(null);
    const [selectedAnswerByQuestion, setSelectedAnswerByQuestion] = useState({});
    const [questionActionError, setQuestionActionError] = useState(null);
    const [rejectTarget, setRejectTarget] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [rejectError, setRejectError] = useState(null);
    const [previewTarget, setPreviewTarget] = useState(null);
    const [previewData, setPreviewData] = useState(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState(null);
    const previewRequestRef = useRef(0);

    useEffect(() => {
        let active = true;
        ExamService.loadCategories()
            .then((res) => {
                if (active) setCategories(Array.isArray(res.data) ? res.data : []);
            })
            .catch((err) => {
                if (!active) return;
                console.error('Error loading categories:', err?.response?.status || err?.message);
                setCategoriesError('No se pudieron cargar las especialidades.');
            });
        return () => { active = false; };
    }, []);

    const loadPendingCases = useCallback(async () => {
        const params = { status: 'pending' };
        const first = await ExamService.getClinicalCases(1, params);
        const firstData = first.data || {};
        const firstList = Array.isArray(firstData.clinical_cases) ? firstData.clinical_cases : [];
        const { totalPages } = parsePaginationEnvelope(firstData, {
            fallbackPage: 1,
            fallbackPerPage: firstList.length || 10,
            fallbackTotal: firstList.length,
        });

        let allCases = [...firstList];
        if (totalPages > 1) {
            const pages = await Promise.all(
                Array.from({ length: totalPages - 1 }, (_, index) =>
                    ExamService.getClinicalCases(index + 2, params)
                        .then((res) => (Array.isArray(res.data?.clinical_cases) ? res.data.clinical_cases : []))
                )
            );
            pages.forEach((list) => { allCases = allCases.concat(list); });
        }
        return allCases.filter((item) => item.status === 'pending');
    }, []);

    const loadPending = useCallback(async () => {
        setLoading(true);
        setError(null);
        setQuestionsError(null);

        const [casesResult, questionsResult] = await Promise.allSettled([
            loadPendingCases(),
            CaseModerationService.getPendingQuestionContributions(),
        ]);

        if (casesResult.status === 'fulfilled') {
            setCases(casesResult.value);
        } else {
            const err = casesResult.reason;
            console.error('Error loading pending contributions:', err?.response?.status || err?.message);
            setCases([]);
            setError('No se pudieron cargar las contribuciones pendientes.');
        }

        if (questionsResult.status === 'fulfilled') {
            const list = Array.isArray(questionsResult.value?.data) ? questionsResult.value.data : [];
            setPendingQuestions(list.filter((item) => !item.status || item.status === 'pending'));
        } else {
            const err = questionsResult.reason;
            console.error('Error loading pending question contributions:', { status: err?.response?.status ?? 'network_error' });
            setPendingQuestions([]);
            setQuestionsError('No se pudieron cargar las preguntas pendientes.');
        }

        setLoading(false);
    }, [loadPendingCases]);

    useEffect(() => { loadPending(); }, [loadPending]);

    const categoryMap = useMemo(
        () => new Map(categories.map((cat) => [String(cat.id), cat.name])),
        [categories]
    );

    const questionCategoryOptions = useMemo(() => {
        const optionMap = new Map(categories.map((cat) => [String(cat.id), cat.name]));
        pendingQuestions.forEach((question) => {
            if (question.category_id != null && !optionMap.has(String(question.category_id))) {
                optionMap.set(String(question.category_id), question.category_name || `Especialidad #${question.category_id}`);
            }
        });
        return Array.from(optionMap.entries()).map(([id, name]) => ({ id, name }));
    }, [categories, pendingQuestions]);

    const filteredQuestions = useMemo(() => {
        const term = questionFilters.text.trim().toLowerCase();
        return pendingQuestions.filter((question) => {
            const matchesCategory = !questionFilters.categoryId
                || String(question.category_id ?? '') === String(questionFilters.categoryId);
            if (!matchesCategory) return false;
            if (!term) return true;
            const haystack = [
                question.text,
                question.clinical_case_name,
                question.category_name,
                authorLabel(question.author),
                question.author?.username,
                `#${question.id}`,
            ].filter(Boolean).join(' ').toLowerCase();
            return haystack.includes(term);
        });
    }, [pendingQuestions, questionFilters]);

    const effectiveExpandedQuestionId = useMemo(() => {
        if (filteredQuestions.length === 0) return null;
        if (expandedQuestionId != null && filteredQuestions.some((q) => q.id === expandedQuestionId)) {
            return expandedQuestionId;
        }
        return filteredQuestions[0].id;
    }, [expandedQuestionId, filteredQuestions]);

    const notesFor = (item) => notesById[item.id] ?? item.moderation_notes ?? '';

    const handleNotesChange = (id, value) => {
        setNotesById((prev) => ({ ...prev, [id]: value }));
    };

    const handleApproveCase = async (item) => {
        const confirmed = await confirmDialog(
            'Aprobar contribución',
            `¿Seguro que deseas aprobar el caso "${item.name}"?`
        );
        if (!confirmed) return;
        setError(null);
        setSuccessMessage(null);
        setProcessingId(item.id);
        try {
            await CaseModerationService.moderateCase(item.id, {
                status: 'published',
                moderation_notes: notesFor(item).trim(),
            });
            setCases((prev) => prev.filter((entry) => entry.id !== item.id));
            setSuccessMessage('Contribución aprobada y publicada correctamente.');
        } catch (err) {
            console.error('Error approving contribution:', err?.response?.status || err?.message);
            setError('No se pudo actualizar la contribución.');
        } finally {
            setProcessingId(null);
        }
    };

    const handleSelectQuestionAnswer = (questionId, answerId) => {
        setSelectedAnswerByQuestion((prev) => ({ ...prev, [questionId]: answerId }));
        setQuestionActionError(null);
    };

    const handleApproveQuestion = async (question) => {
        const selectedAnswerId = selectedAnswerByQuestion[question.id];
        if (!selectedAnswerId) {
            setQuestionActionError('Selecciona la clave correcta antes de aprobar la pregunta.');
            return;
        }
        setQuestionActionError(null);
        setSuccessMessage(null);
        setProcessingQuestionId(question.id);
        try {
            await CaseModerationService.approveQuestionContribution(question.id, Number(selectedAnswerId));
            setPendingQuestions((prev) => prev.filter((entry) => entry.id !== question.id));
            setSelectedAnswerByQuestion((prev) => {
                const next = { ...prev };
                delete next[question.id];
                return next;
            });
            setSuccessMessage('Pregunta aprobada y publicada correctamente.');
        } catch (err) {
            console.error('Error approving question contribution:', { status: err?.response?.status ?? 'network_error' });
            setQuestionActionError('No se pudo aprobar la pregunta. Intenta de nuevo.');
        } finally {
            setProcessingQuestionId(null);
        }
    };

    const openCaseReject = (item) => {
        setRejectTarget({ type: 'case', item });
        setRejectReason('');
        setRejectError(null);
    };

    const openQuestionReject = (item) => {
        setRejectTarget({ type: 'question', item });
        setRejectReason('');
        setRejectError(null);
    };

    const isRejecting = Boolean(
        rejectTarget && (
            (rejectTarget.type === 'case' && processingId === rejectTarget.item.id)
            || (rejectTarget.type === 'question' && processingQuestionId === rejectTarget.item.id)
        )
    );

    const closeReject = () => {
        if (isRejecting) return;
        setRejectTarget(null);
        setRejectReason('');
        setRejectError(null);
    };

    const handleConfirmReject = async () => {
        if (!rejectTarget) return;
        const trimmedReason = rejectReason.trim();
        if (!trimmedReason) {
            setRejectError('El motivo de rechazo es obligatorio.');
            return;
        }
        setRejectError(null);

        if (rejectTarget.type === 'case') {
            setError(null);
            setSuccessMessage(null);
            setProcessingId(rejectTarget.item.id);
            try {
                await CaseModerationService.moderateCase(rejectTarget.item.id, {
                    status: 'rejected',
                    moderation_notes: notesFor(rejectTarget.item).trim(),
                    rejection_reason: trimmedReason,
                });
                setCases((prev) => prev.filter((entry) => entry.id !== rejectTarget.item.id));
                setRejectTarget(null);
                setRejectReason('');
                setSuccessMessage('Contribución rechazada correctamente.');
            } catch (err) {
                console.error('Error rejecting contribution:', err?.response?.status || err?.message);
                setRejectError('No se pudo rechazar la contribución.');
            } finally {
                setProcessingId(null);
            }
            return;
        }

        setQuestionActionError(null);
        setSuccessMessage(null);
        setProcessingQuestionId(rejectTarget.item.id);
        try {
            await CaseModerationService.rejectQuestionContribution(rejectTarget.item.id, trimmedReason);
            setPendingQuestions((prev) => prev.filter((entry) => entry.id !== rejectTarget.item.id));
            setRejectTarget(null);
            setRejectReason('');
            setSuccessMessage('Pregunta rechazada correctamente.');
        } catch (err) {
            console.error('Error rejecting question contribution:', { status: err?.response?.status ?? 'network_error' });
            setRejectError('No se pudo rechazar la pregunta.');
        } finally {
            setProcessingQuestionId(null);
        }
    };

    const openPreview = async (item) => {
        previewRequestRef.current += 1;
        const requestId = previewRequestRef.current;
        setPreviewTarget(item);
        setPreviewData(null);
        setPreviewError(null);
        setPreviewLoading(true);
        try {
            const res = await ExamService.getCaso(item.id);
            if (previewRequestRef.current !== requestId) return;
            setPreviewData(res.data || item);
        } catch (err) {
            if (previewRequestRef.current !== requestId) return;
            console.error('Error loading contribution preview:', err?.response?.status || err?.message);
            setPreviewError('No se pudo cargar el caso completo.');
        } finally {
            if (previewRequestRef.current === requestId) setPreviewLoading(false);
        }
    };

    const closePreview = () => {
        previewRequestRef.current += 1;
        setPreviewTarget(null);
        setPreviewData(null);
        setPreviewLoading(false);
        setPreviewError(null);
    };

    if (loading) {
        return (
            <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando contribuciones pendientes">
                <p className="v2-body-medium v2-opacity-70">Cargando contribuciones pendientes…</p>
            </div>
        );
    }

    const rejectTargetLabel = rejectTarget?.type === 'question'
        ? `Pregunta #${rejectTarget.item.id}`
        : rejectTarget?.item?.name;

    return (
        <div className="v2-page-container" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label="Volver al panel">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <div>
                    <h1 className="v2-headline-small v2-m-0">Contribuciones</h1>
                    <p className="v2-body-medium v2-opacity-70 v2-m-0">
                        Revisa casos clínicos y preguntas enviadas por estudiantes
                    </p>
                </div>
            </header>

            <div className="v2-admin-tabs" role="tablist" aria-label="Tipo de contribución">
                <button
                    id="tab-casos"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'cases'}
                    aria-controls="panel-casos"
                    className={`v2-admin-tab ${activeTab === 'cases' ? 'v2-admin-tab--active' : ''}`}
                    onClick={() => setActiveTab('cases')}
                >
                    Casos clínicos ({cases.length})
                </button>
                <button
                    id="tab-preguntas"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'questions'}
                    aria-controls="panel-preguntas"
                    className={`v2-admin-tab ${activeTab === 'questions' ? 'v2-admin-tab--active' : ''}`}
                    onClick={() => setActiveTab('questions')}
                >
                    Preguntas ({pendingQuestions.length})
                </button>
            </div>

            {successMessage && (
                <V2AlertBanner
                    variant="success"
                    message={successMessage}
                    onDismiss={() => setSuccessMessage(null)}
                    className="v2-mb-24"
                />
            )}

            {categoriesError && (
                <V2AlertBanner
                    variant="error"
                    message={categoriesError}
                    className="v2-mb-24"
                />
            )}

            {activeTab === 'cases' ? (
                <section id="panel-casos" role="tabpanel" aria-labelledby="tab-casos">
                    {error && (
                        <V2AlertBanner
                            variant="error"
                            message={error}
                            onRetry={loadPending}
                            className="v2-mb-24"
                        />
                    )}

                    {cases.length === 0 ? (
                        <div className="v2-card">
                            <p className="v2-body-medium v2-opacity-70 v2-m-0">No hay contribuciones pendientes por revisar.</p>
                        </div>
                    ) : (
                        cases.map((item) => {
                            const author = item.author;
                            return (
                                <article key={item.id} className="v2-card v2-mb-16">
                                    <div className="v2-flex v2-flex-wrap v2-justify-between v2-align-start v2-gap-12 v2-mb-12">
                                        <div>
                                            <h2 className="v2-title-large v2-m-0">{item.name}</h2>
                                            <p className="v2-label-medium v2-opacity-70 v2-mt-4 v2-mb-0">
                                                {authorLabel(author)} · {formatDate(item.created_at)} · {categoryMap.get(String(item.category_id)) || 'Sin especialidad'}
                                            </p>
                                        </div>
                                        <span className="v2-badge v2-badge-pending">Pendiente</span>
                                    </div>

                                    <p className="v2-body-medium v2-mb-16" style={{ whiteSpace: 'pre-line' }}>
                                        {item.description || 'Sin descripción'}
                                    </p>

                                    <div className="v2-form-group v2-mb-16">
                                        <label htmlFor={`moderation-notes-${item.id}`}>Notas de moderación</label>
                                        <textarea
                                            id={`moderation-notes-${item.id}`}
                                            className="v2-input v2-textarea"
                                            value={notesFor(item)}
                                            onChange={(event) => handleNotesChange(item.id, event.target.value)}
                                            placeholder="Notas internas de revisión (opcional)"
                                        />
                                    </div>

                                    <div className="v2-flex v2-justify-end">
                                        <V2RowActions
                                            actions={[
                                                {
                                                    key: 'preview',
                                                    label: `Ver caso completo ${item.name}`,
                                                    icon: 'visibility',
                                                    onClick: () => openPreview(item),
                                                },
                                                {
                                                    key: 'approve',
                                                    label: `Aprobar contribución ${item.name}`,
                                                    icon: 'check',
                                                    disabled: processingId === item.id,
                                                    onClick: () => handleApproveCase(item),
                                                },
                                                {
                                                    key: 'reject',
                                                    label: `Rechazar contribución ${item.name}`,
                                                    icon: 'close',
                                                    danger: true,
                                                    disabled: processingId === item.id,
                                                    onClick: () => openCaseReject(item),
                                                },
                                            ]}
                                        />
                                    </div>
                                </article>
                            );
                        })
                    )}
                </section>
            ) : (
                <section id="panel-preguntas" role="tabpanel" aria-labelledby="tab-preguntas">
                    {questionsError && (
                        <V2AlertBanner
                            variant="error"
                            message={questionsError}
                            onRetry={loadPending}
                            className="v2-mb-24"
                        />
                    )}

                    {questionActionError && (
                        <V2AlertBanner
                            variant="error"
                            message={questionActionError}
                            className="v2-mb-24"
                        />
                    )}

                    <div className="v2-admin-contrib-filters">
                        <select
                            aria-label="Filtrar por especialidad"
                            className="v2-input v2-select"
                            value={questionFilters.categoryId}
                            onChange={(event) => setQuestionFilters((prev) => ({ ...prev, categoryId: event.target.value }))}
                        >
                            <option value="">Todas las especialidades</option>
                            {questionCategoryOptions.map((cat) => (
                                <option key={cat.id} value={cat.id}>{cat.name}</option>
                            ))}
                        </select>
                        <div className="v2-admin-contrib-search">
                            <i className="material-icons" aria-hidden="true">search</i>
                            <input
                                type="search"
                                aria-label="Buscar pregunta o autor"
                                className="v2-input"
                                placeholder="Buscar pregunta o autor…"
                                value={questionFilters.text}
                                onChange={(event) => setQuestionFilters((prev) => ({ ...prev, text: event.target.value }))}
                            />
                        </div>
                    </div>

                    {filteredQuestions.length === 0 ? (
                        <div className="v2-card">
                            <p className="v2-body-medium v2-opacity-70 v2-m-0">
                                {pendingQuestions.length === 0
                                    ? 'No hay preguntas pendientes por revisar.'
                                    : 'No se encontraron preguntas con los filtros actuales.'}
                            </p>
                        </div>
                    ) : (
                        filteredQuestions.map((question) => {
                            const specialtyName = question.category_name
                                || categoryMap.get(String(question.category_id))
                                || 'Sin especialidad';
                            const isExpanded = effectiveExpandedQuestionId === question.id;
                            const selectedAnswerId = selectedAnswerByQuestion[question.id] ?? '';
                            const isProcessing = processingQuestionId === question.id;

                            if (!isExpanded) {
                                return (
                                    <article key={question.id} className="v2-card v2-mb-16">
                                        <div className="v2-flex v2-flex-wrap v2-flex-align-center v2-gap-8 v2-mb-8">
                                            <span className="v2-label-medium v2-opacity-70">
                                                Pregunta #{question.id} · {authorLabel(question.author)} · {formatDate(question.created_at)} · {specialtyName}
                                            </span>
                                            <span className="v2-badge v2-badge-pending">Pendiente</span>
                                        </div>
                                        <p className="v2-body-medium v2-m-0 v2-mb-12">{question.text}</p>
                                        <div className="v2-flex" style={{ justifyContent: 'flex-end' }}>
                                            <button
                                                type="button"
                                                className="v2-btn-flat v2-text-primary"
                                                style={{ whiteSpace: 'nowrap' }}
                                                onClick={() => setExpandedQuestionId(question.id)}
                                            >
                                                Revisar pregunta
                                                <i className="material-icons" aria-hidden="true">arrow_forward</i>
                                            </button>
                                        </div>
                                    </article>
                                );
                            }

                            return (
                                <article key={question.id} className="v2-card v2-mb-16">
                                    <div className="v2-flex v2-flex-wrap v2-justify-between v2-align-start v2-gap-12 v2-mb-12">
                                        <div>
                                            <div className="v2-flex v2-flex-wrap v2-flex-align-center v2-gap-8">
                                                <h2 className="v2-title-large v2-m-0">Pregunta #{question.id}</h2>
                                                <span className="v2-badge v2-badge-pending">Pendiente</span>
                                            </div>
                                            <p className="v2-label-medium v2-opacity-70 v2-mt-4 v2-mb-0">
                                                {authorLabel(question.author)} · {formatDate(question.created_at)} · {specialtyName}
                                                {question.clinical_case_name ? ` · Caso: ${question.clinical_case_name}` : ''}
                                            </p>
                                        </div>
                                        <span className="v2-badge v2-badge-specialty" style={{ padding: '4px 12px' }}>{specialtyName}</span>
                                    </div>

                                    <div className="v2-question-stem">
                                        <p className="v2-body-large v2-m-0">{question.text}</p>
                                    </div>

                                    <fieldset className="v2-question-options">
                                        <legend className="v2-label-large v2-opacity-70">
                                            Selecciona la clave correcta antes de aprobar
                                        </legend>
                                        {(question.answers || []).map((answer, index) => {
                                            const letter = OPTION_LETTERS[index] || String(index + 1);
                                            const isSelected = String(selectedAnswerId) === String(answer.id);
                                            return (
                                                <label
                                                    key={answer.id}
                                                    className={`v2-question-option ${isSelected ? 'v2-question-option--selected' : ''}`}
                                                >
                                                    <input
                                                        type="radio"
                                                        name={`pregunta-${question.id}`}
                                                        value={String(answer.id)}
                                                        checked={isSelected}
                                                        onChange={() => handleSelectQuestionAnswer(question.id, answer.id)}
                                                    />
                                                    <span className="v2-body-medium">
                                                        <strong>{letter})</strong> {answer.text}
                                                    </span>
                                                </label>
                                            );
                                        })}
                                    </fieldset>

                                    <div className="v2-question-actions">
                                        <div>
                                            {question.clinical_case_id && (
                                                <button
                                                    type="button"
                                                    className="v2-btn-tonal v2-btn-sm"
                                                    onClick={() => openPreview({
                                                        id: question.clinical_case_id,
                                                        name: question.clinical_case_name || `Caso #${question.clinical_case_id}`,
                                                        category_id: question.category_id,
                                                    })}
                                                >
                                                    <i className="material-icons" aria-hidden="true">description</i>
                                                    Ver caso
                                                </button>
                                            )}
                                        </div>
                                        <div className="v2-flex v2-flex-wrap v2-gap-12">
                                            <button
                                                type="button"
                                                className="v2-btn-outlined-danger"
                                                onClick={() => openQuestionReject(question)}
                                                disabled={isProcessing}
                                            >
                                                Rechazar…
                                            </button>
                                            <button
                                                type="button"
                                                className="v2-btn-filled v2-btn-sm"
                                                onClick={() => handleApproveQuestion(question)}
                                                disabled={isProcessing || !selectedAnswerId}
                                            >
                                                <i className="material-icons" aria-hidden="true">check</i>
                                                {isProcessing ? 'Aprobando…' : 'Aprobar y publicar'}
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })
                    )}
                </section>
            )}

            {rejectTarget && (
                <V2AdminDialog labelledBy="reject-dialog-title" onClose={closeReject}>
                    <h2 id="reject-dialog-title" className="v2-title-large v2-mb-8">
                        {rejectTarget.type === 'question' ? 'Rechazar pregunta' : 'Rechazar contribución'}
                    </h2>
                    <p className="v2-body-medium v2-opacity-70 v2-mb-16">
                        Explica el motivo de rechazo para &quot;{rejectTargetLabel}&quot;.
                    </p>
                    {rejectError && (
                        <V2AlertBanner
                            variant="error"
                            message={rejectError}
                            className="v2-mb-16"
                        />
                    )}
                    <form noValidate onSubmit={(event) => { event.preventDefault(); handleConfirmReject(); }}>
                        <div className="v2-form-group">
                            <label htmlFor="rejection-reason">Motivo de rechazo *</label>
                            <textarea
                                id="rejection-reason"
                                data-autofocus
                                className="v2-input v2-textarea"
                                value={rejectReason}
                                onChange={(event) => setRejectReason(event.target.value)}
                                required
                            />
                        </div>
                        <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                            <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={closeReject} disabled={isRejecting}>
                                Cancelar
                            </button>
                            <button type="submit" className="v2-btn-filled v2-btn-sm" disabled={isRejecting}>
                                {isRejecting ? 'Rechazando…' : 'Rechazar'}
                            </button>
                        </div>
                    </form>
                </V2AdminDialog>
            )}

            {previewTarget && (
                <V2AdminDialog labelledBy="preview-dialog-title" onClose={closePreview}>
                    <div className="v2-flex v2-flex-align-center v2-justify-between v2-gap-12 v2-mb-12">
                        <h2 id="preview-dialog-title" className="v2-title-large v2-m-0">{previewTarget.name}</h2>
                        <button type="button" className="v2-btn-flat" onClick={closePreview} aria-label="Cerrar vista previa" title="Cerrar">
                            <i className="material-icons" aria-hidden="true">close</i>
                        </button>
                    </div>
                    {previewLoading ? (
                        <p className="v2-body-medium v2-opacity-70" role="status">Cargando caso completo…</p>
                    ) : previewError ? (
                        <V2AlertBanner
                            variant="error"
                            message={previewError}
                        />
                    ) : (
                        <>
                            <p className="v2-label-medium v2-opacity-70 v2-mb-12">
                                {authorLabel(previewData?.author || previewTarget.author)} · {formatDate(previewData?.created_at || previewTarget.created_at)} · {categoryMap.get(String(previewData?.category_id ?? previewTarget.category_id)) || 'Sin especialidad'}
                            </p>
                            <p className="v2-body-medium v2-mb-16" style={{ whiteSpace: 'pre-line' }}>
                                {previewData?.description || previewTarget.description || 'Sin descripción'}
                            </p>
                            {previewData?.image_url && (
                                <img
                                    src={previewData.image_url}
                                    alt={`Imagen del caso ${previewTarget.name}`}
                                    style={{ display: 'block', width: '100%', height: 'auto', borderRadius: '16px', marginBottom: '16px' }}
                                />
                            )}
                            {(previewData?.questions || []).length === 0 ? (
                                <p className="v2-body-medium v2-opacity-70">Este caso no tiene preguntas.</p>
                            ) : (
                                (previewData?.questions || []).map((question, index) => (
                                    <section key={question.id || index} className="v2-mb-16">
                                        <h3 className="v2-title-medium v2-mb-8">{index + 1}. {question.text}</h3>
                                        <ul className="v2-m-0" style={{ paddingLeft: '20px' }}>
                                            {(question.answers || []).map((answer) => (
                                                <li key={answer.id} className="v2-body-medium v2-mb-8">
                                                    <div>
                                                        {answer.text}
                                                        {answer.is_correct && <span className="v2-badge v2-ml-8">Correcta</span>}
                                                    </div>
                                                    {answer.description && (
                                                        <p className="v2-label-medium v2-opacity-70 v2-mt-4 v2-mb-0">
                                                            {answer.description}
                                                        </p>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                ))
                            )}
                        </>
                    )}
                </V2AdminDialog>
            )}
        </div>
    );
};

export default V2AdminContribuciones;
