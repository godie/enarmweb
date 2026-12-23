import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import CaseModerationService from '../../services/CaseModerationService';
import { confirmDialog } from '../../services/AlertService';
import V2RowActions from '../components/V2RowActions';
import V2AdminDialog from '../components/V2AdminDialog';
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

const V2AdminContribuciones = () => {
    const history = useHistory();
    const [cases, setCases] = useState([]);
    const [categories, setCategories] = useState([]);
    const [categoriesError, setCategoriesError] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [processingId, setProcessingId] = useState(null);
    const [notesById, setNotesById] = useState({});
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

    const loadPending = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = { status: 'pending' };
            const first = await ExamService.getClinicalCases(1, params);
            const firstData = first.data || {};
            const firstList = Array.isArray(firstData.clinical_cases) ? firstData.clinical_cases : [];
            const perPage = Number(firstData.per_page) > 0 ? Number(firstData.per_page) : (firstList.length || 10);
            const total = Number(firstData.total_entries) || firstList.length;
            const totalPages = Math.max(1, Math.ceil(total / perPage));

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
            const pending = allCases.filter((item) => item.status === 'pending');
            setCases(pending);
        } catch (err) {
            console.error('Error loading pending contributions:', err?.response?.status || err?.message);
            setCases([]);
            setError('No se pudieron cargar las contribuciones pendientes.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadPending(); }, [loadPending]);

    const categoryMap = new Map(categories.map((cat) => [String(cat.id), cat.name]));
    const notesFor = (item) => notesById[item.id] ?? item.moderation_notes ?? '';

    const handleNotesChange = (id, value) => {
        setNotesById((prev) => ({ ...prev, [id]: value }));
    };

    const handleApprove = async (item) => {
        const confirmed = await confirmDialog(
            'Aprobar contribución',
            `¿Seguro que deseas aprobar el caso "${item.name}"?`
        );
        if (!confirmed) return;
        setError(null);
        setProcessingId(item.id);
        try {
            await CaseModerationService.moderateCase(item.id, {
                status: 'published',
                moderation_notes: notesFor(item).trim(),
            });
            setCases((prev) => prev.filter((entry) => entry.id !== item.id));
        } catch (err) {
            console.error('Error approving contribution:', err?.response?.status || err?.message);
            setError('No se pudo actualizar la contribución.');
        } finally {
            setProcessingId(null);
        }
    };

    const openReject = (item) => {
        setRejectTarget(item);
        setRejectReason('');
        setRejectError(null);
    };

    const closeReject = () => {
        if (processingId) return;
        setRejectTarget(null);
        setRejectReason('');
        setRejectError(null);
    };

    const handleConfirmReject = async () => {
        if (!rejectTarget) return;
        if (!rejectReason.trim()) {
            setRejectError('El motivo de rechazo es obligatorio.');
            return;
        }
        setError(null);
        setRejectError(null);
        setProcessingId(rejectTarget.id);
        try {
            await CaseModerationService.moderateCase(rejectTarget.id, {
                status: 'rejected',
                moderation_notes: notesFor(rejectTarget).trim(),
                rejection_reason: rejectReason.trim(),
            });
            setCases((prev) => prev.filter((entry) => entry.id !== rejectTarget.id));
            setRejectTarget(null);
            setRejectReason('');
        } catch (err) {
            console.error('Error rejecting contribution:', err?.response?.status || err?.message);
            setRejectError('No se pudo rechazar la contribución.');
        } finally {
            setProcessingId(null);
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

    return (
        <div className="v2-page-container" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label="Volver al panel">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <div>
                    <h1 className="v2-headline-small v2-m-0">Contribuciones</h1>
                    <p className="v2-body-medium v2-opacity-70 v2-m-0">
                        Casos clínicos pendientes de revisión ({cases.length})
                    </p>
                </div>
            </header>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                    <button type="button" className="v2-btn-tonal v2-btn-sm v2-mt-12" onClick={loadPending}>
                        Reintentar
                    </button>
                </div>
            )}

            {categoriesError && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium v2-m-0">{categoriesError}</p>
                </div>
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
                                <span className="v2-badge">Pendiente</span>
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
                                            onClick: () => handleApprove(item),
                                        },
                                        {
                                            key: 'reject',
                                            label: `Rechazar contribución ${item.name}`,
                                            icon: 'close',
                                            danger: true,
                                            disabled: processingId === item.id,
                                            onClick: () => openReject(item),
                                        },
                                    ]}
                                />
                            </div>
                        </article>
                    );
                })
            )}

            {rejectTarget && (
                <V2AdminDialog labelledBy="reject-dialog-title" onClose={closeReject}>
                    <h2 id="reject-dialog-title" className="v2-title-large v2-mb-8">Rechazar contribución</h2>
                    <p className="v2-body-medium v2-opacity-70 v2-mb-16">
                        Explica el motivo de rechazo para &quot;{rejectTarget.name}&quot;.
                    </p>
                    {rejectError && (
                        <div className="v2-card v2-bg-error-container v2-mb-16" role="alert">
                            <p className="v2-body-medium v2-m-0">{rejectError}</p>
                        </div>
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
                            <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={closeReject} disabled={processingId === rejectTarget.id}>
                                Cancelar
                            </button>
                            <button type="submit" className="v2-btn-filled v2-btn-sm" disabled={processingId === rejectTarget.id}>
                                {processingId === rejectTarget.id ? 'Rechazando…' : 'Rechazar'}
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
                        <div className="v2-card v2-bg-error-container" role="alert">
                            <p className="v2-body-medium v2-m-0">{previewError}</p>
                        </div>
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
