import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import CaseModerationService from '../../services/CaseModerationService';
import ClinicalReviewService from '../../services/ClinicalReviewService';
import FlashcardService from '../../services/FlashcardService';
import V2AdminDialog from '../components/V2AdminDialog';
import V2AlertBanner from '../components/V2AlertBanner';
import V2AdminRevisionClinica from './V2AdminRevisionClinica';
import V2AdminFlashcardModeration from './V2AdminFlashcardModeration';
import '../styles/v2-theme.css';

const OPTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const VALID_TABS = new Set(['casos', 'preguntas', 'flashcards']);

const parseTabParam = (search) => {
    const value = new URLSearchParams(search).get('tab');
    return VALID_TABS.has(value) ? value : 'casos';
};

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
    const location = useLocation();
    const activeTab = parseTabParam(location.search);

    const [pendingCasesCount, setPendingCasesCount] = useState(0);
    const [pendingQuestions, setPendingQuestions] = useState([]);
    const [pendingFlashcards, setPendingFlashcards] = useState([]);
    const [categories, setCategories] = useState([]);
    const [categoriesError, setCategoriesError] = useState(null);
    const [questionsLoading, setQuestionsLoading] = useState(true);
    const [flashcardsLoading, setFlashcardsLoading] = useState(true);
    const [questionsError, setQuestionsError] = useState(null);
    const [flashcardsError, setFlashcardsError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [processingQuestionId, setProcessingQuestionId] = useState(null);
    const [questionFilters, setQuestionFilters] = useState({ categoryId: '', text: '' });
    const [expandedQuestionId, setExpandedQuestionId] = useState(null);
    const [selectedAnswerByQuestion, setSelectedAnswerByQuestion] = useState({});
    const [questionActionError, setQuestionActionError] = useState(null);
    const [rejectQuestionTarget, setRejectQuestionTarget] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [rejectError, setRejectError] = useState(null);
    const [previewTarget, setPreviewTarget] = useState(null);
    const [previewData, setPreviewData] = useState(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState(null);
    const previewRequestRef = useRef(0);

    const handleTabChange = (nextTab) => {
        if (nextTab === activeTab) return;
        const params = new URLSearchParams(location.search);
        params.set('tab', nextTab);
        history.replace(`${location.pathname}?${params.toString()}`);
    };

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

    const loadPendingCaseCount = useCallback(async () => {
        try {
            const response = await ClinicalReviewService.getReviewSummary();
            setPendingCasesCount(Number(response?.data?.pending) || 0);
        } catch {
            try {
                const fallback = await ClinicalReviewService.getReviewCounts();
                setPendingCasesCount(Number(fallback?.pending) || 0);
            } catch {
                // Sin resumen ni fallback se conserva el contador conocido.
            }
        }
    }, []);

    const loadPendingQuestions = useCallback(async () => {
        setQuestionsLoading(true);
        setQuestionsError(null);
        try {
            const response = await CaseModerationService.getPendingQuestionContributions();
            const list = Array.isArray(response?.data) ? response.data : [];
            setPendingQuestions(list.filter((item) => !item.status || item.status === 'pending'));
        } catch (err) {
            console.error('Error loading pending question contributions:', { status: err?.response?.status ?? 'network_error' });
            setPendingQuestions([]);
            setQuestionsError('No se pudieron cargar las preguntas pendientes.');
        } finally {
            setQuestionsLoading(false);
        }
    }, []);

    const loadPendingFlashcards = useCallback(async () => {
        setFlashcardsLoading(true);
        setFlashcardsError(null);
        try {
            const response = await FlashcardService.getPendingFlashcards();
            setPendingFlashcards(Array.isArray(response?.data) ? response.data : []);
        } catch (err) {
            console.error('Error fetching pending flashcards:', { status: err?.response?.status ?? 'network_error' });
            setPendingFlashcards([]);
            setFlashcardsError('No se pudieron cargar las flashcards pendientes.');
        } finally {
            setFlashcardsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadPendingCaseCount();
        loadPendingQuestions();
        loadPendingFlashcards();
    }, [loadPendingCaseCount, loadPendingQuestions, loadPendingFlashcards]);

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

    const openQuestionReject = (item) => {
        setRejectQuestionTarget(item);
        setRejectReason('');
        setRejectError(null);
    };

    const isRejectingQuestion = Boolean(
        rejectQuestionTarget && processingQuestionId === rejectQuestionTarget.id
    );

    const closeQuestionReject = () => {
        if (isRejectingQuestion) return;
        setRejectQuestionTarget(null);
        setRejectReason('');
        setRejectError(null);
    };

    const handleConfirmQuestionReject = async () => {
        if (!rejectQuestionTarget) return;
        const trimmedReason = rejectReason.trim();
        if (!trimmedReason) {
            setRejectError('El motivo de rechazo es obligatorio.');
            return;
        }
        setRejectError(null);
        setQuestionActionError(null);
        setSuccessMessage(null);
        setProcessingQuestionId(rejectQuestionTarget.id);
        try {
            await CaseModerationService.rejectQuestionContribution(rejectQuestionTarget.id, trimmedReason);
            setPendingQuestions((prev) => prev.filter((entry) => entry.id !== rejectQuestionTarget.id));
            setRejectQuestionTarget(null);
            setRejectReason('');
            setSuccessMessage('Pregunta rechazada correctamente.');
        } catch (err) {
            console.error('Error rejecting question contribution:', { status: err?.response?.status ?? 'network_error' });
            setRejectError('No se pudo rechazar la pregunta.');
        } finally {
            setProcessingQuestionId(null);
        }
    };

    const handleFlashcardModerated = useCallback((cardId) => {
        setPendingFlashcards((prev) => prev.filter((card) => card.id !== cardId));
    }, []);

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

    return (
        <div className="v2-page-full v2-rc-page" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label="Volver al panel">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <div>
                    <h1 className="v2-headline-small v2-m-0">Contribuciones</h1>
                    <p className="v2-body-medium v2-opacity-70 v2-m-0">
                        Revisa casos clínicos, preguntas y flashcards pendientes
                    </p>
                </div>
            </header>

            <div className="v2-admin-tabs" role="tablist" aria-label="Tipo de contribución">
                <button
                    id="tab-casos"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'casos'}
                    aria-controls="panel-casos"
                    className={`v2-admin-tab ${activeTab === 'casos' ? 'v2-admin-tab--active' : ''}`}
                    onClick={() => handleTabChange('casos')}
                >
                    Casos clínicos ({pendingCasesCount})
                </button>
                <button
                    id="tab-preguntas"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'preguntas'}
                    aria-controls="panel-preguntas"
                    className={`v2-admin-tab ${activeTab === 'preguntas' ? 'v2-admin-tab--active' : ''}`}
                    onClick={() => handleTabChange('preguntas')}
                >
                    Preguntas ({pendingQuestions.length})
                </button>
                <button
                    id="tab-flashcards"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'flashcards'}
                    aria-controls="panel-flashcards"
                    className={`v2-admin-tab ${activeTab === 'flashcards' ? 'v2-admin-tab--active' : ''}`}
                    onClick={() => handleTabChange('flashcards')}
                >
                    Flashcards ({pendingFlashcards.length})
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

            {activeTab === 'casos' && (
                <section id="panel-casos" role="tabpanel" aria-labelledby="tab-casos">
                    <V2AdminRevisionClinica
                        embedded
                        onPendingCountChange={setPendingCasesCount}
                        onModerationSuccess={setSuccessMessage}
                    />
                </section>
            )}

            {activeTab === 'preguntas' && (
                <section id="panel-preguntas" role="tabpanel" aria-labelledby="tab-preguntas">
                    {questionsError && (
                        <V2AlertBanner
                            variant="error"
                            message={questionsError}
                            onRetry={loadPendingQuestions}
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

                    {questionsLoading ? (
                        <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando preguntas pendientes">
                            <p className="v2-body-medium v2-opacity-70">Cargando preguntas pendientes…</p>
                        </div>
                    ) : filteredQuestions.length === 0 ? (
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

            {activeTab === 'flashcards' && (
                <section id="panel-flashcards" role="tabpanel" aria-labelledby="tab-flashcards">
                    <V2AdminFlashcardModeration
                        embedded
                        externalCards={pendingFlashcards}
                        externalCategories={categories}
                        externalLoading={flashcardsLoading}
                        externalError={flashcardsError}
                        onRetryExternal={loadPendingFlashcards}
                        onCardModerated={handleFlashcardModerated}
                        onSuccessMessage={setSuccessMessage}
                    />
                </section>
            )}

            {rejectQuestionTarget && (
                <V2AdminDialog labelledBy="reject-dialog-title" onClose={closeQuestionReject}>
                    <h2 id="reject-dialog-title" className="v2-title-large v2-mb-8">
                        Rechazar pregunta
                    </h2>
                    <p className="v2-body-medium v2-opacity-70 v2-mb-16">
                        Explica el motivo de rechazo para &quot;Pregunta #{rejectQuestionTarget.id}&quot;.
                    </p>
                    {rejectError && (
                        <V2AlertBanner
                            variant="error"
                            message={rejectError}
                            className="v2-mb-16"
                        />
                    )}
                    <form noValidate onSubmit={(event) => { event.preventDefault(); handleConfirmQuestionReject(); }}>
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
                            <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={closeQuestionReject} disabled={isRejectingQuestion}>
                                Cancelar
                            </button>
                            <button type="submit" className="v2-btn-filled v2-btn-sm" disabled={isRejectingQuestion}>
                                {isRejectingQuestion ? 'Rechazando…' : 'Rechazar'}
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
