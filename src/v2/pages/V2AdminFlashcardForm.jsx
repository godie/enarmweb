import { useState, useEffect, useCallback, useMemo } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';
import { alertSuccess } from '../../services/AlertService';
import useAdminFormLifecycle from '../hooks/useAdminFormLifecycle';
import V2AdminFormShell from '../components/V2AdminFormShell';
import '../styles/v2-theme.css';

const FLASHCARD_STATUS_OPTIONS = [
    { value: 'published', label: 'Publicada' },
    { value: 'pending', label: 'Pendiente' },
    { value: 'waiting_approval', label: 'En espera de aprobación' },
    { value: 'not_approved', label: 'No aprobada' },
];

const parseTags = (raw) => {
    if (!raw) return [];
    const list = Array.isArray(raw) ? raw : String(raw).split(',');
    const seen = new Set();
    return list
        .map((tag) => String(tag).trim())
        .filter((tag) => {
            if (!tag) return false;
            const key = tag.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
};

const formatLoadedTags = (raw) => {
    if (!raw) return '';
    return Array.isArray(raw) ? raw.map((tag) => String(tag).trim()).filter(Boolean).join(', ') : String(raw);
};

const V2AdminFlashcardForm = () => {
    const history = useHistory();
    const { id } = useParams();
    const isEdit = Boolean(id);
    const [front, setFront] = useState('');
    const [back, setBack] = useState('');
    const [specialtyId, setSpecialtyId] = useState('');
    const [tagsInput, setTagsInput] = useState('');
    const [status, setStatus] = useState('published');
    const [categories, setCategories] = useState([]);

    const {
        loading,
        setLoading,
        saving,
        setSaving,
        loadError,
        setLoadError,
        saveError,
        setSaveError,
        dismissSaveError,
        isDirty,
        markDirty,
        clearDirty,
        confirmLeave,
    } = useAdminFormLifecycle(history, { initialLoading: true });

    const loadData = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        setSaveError(null);
        try {
            const res = await ExamService.loadCategories();
            const list = Array.isArray(res.data) ? res.data : [];
            setCategories(list);
            if (isEdit) {
                try {
                    const cardRes = await FlashcardService.getFlashcard(id);
                    const card = cardRes.data || {};
                    setFront(card.front || '');
                    setBack(card.back || '');
                    setSpecialtyId(card.category_id != null ? String(card.category_id) : (list[0] ? String(list[0].id) : ''));
                    setTagsInput(formatLoadedTags(card.tags));
                    setStatus(card.status || 'published');
                    clearDirty();
                } catch (err) {
                    console.error('Error loading flashcard:', { status: err?.response?.status ?? 'network_error' });
                    const errStatus = err.response?.status;
                    setLoadError(errStatus === 404 || errStatus === 405 ? 'No disponible aún.' : 'No se pudo cargar la flashcard.');
                }
            } else {
                if (list.length > 0) {
                    setSpecialtyId((prev) => prev || String(list[0].id));
                }
                setTagsInput('');
                setStatus('published');
                clearDirty();
            }
        } catch (err) {
            console.error('Error loading categories:', { status: err?.response?.status ?? 'network_error' });
            setLoadError('No se pudieron cargar las especialidades.');
        } finally {
            setLoading(false);
        }
    }, [clearDirty, id, isEdit, setLoadError, setLoading, setSaveError]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const parsedTags = useMemo(() => parseTags(tagsInput), [tagsInput]);

    const goBack = () => confirmLeave(
        '/admin/flashcards',
        '¿Deseas salir sin guardar los cambios de esta flashcard?'
    );

    const handleFrontChange = (event) => {
        markDirty();
        setFront(event.target.value);
        setSaveError(null);
    };

    const handleBackChange = (event) => {
        markDirty();
        setBack(event.target.value);
        setSaveError(null);
    };

    const handleSpecialtyChange = (event) => {
        markDirty();
        setSpecialtyId(event.target.value);
        setSaveError(null);
    };

    const handleTagsChange = (event) => {
        markDirty();
        setTagsInput(event.target.value);
        setSaveError(null);
    };

    const handleStatusChange = (event) => {
        markDirty();
        setStatus(event.target.value);
        setSaveError(null);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (saving) return;
        if (!front.trim() || !back.trim() || !specialtyId) {
            setSaveError('Frente, reverso y especialidad son obligatorios.');
            return;
        }
        setSaving(true);
        setSaveError(null);
        const normalizedTags = parsedTags.join(', ');
        try {
            if (isEdit) {
                await FlashcardService.updateFlashcard(id, {
                    front: front.trim(),
                    back: back.trim(),
                    category_id: Number(specialtyId),
                    status,
                    tags: normalizedTags || null,
                });
            } else {
                const payload = {
                    front: front.trim(),
                    back: back.trim(),
                    specialty_id: Number(specialtyId),
                };
                if (normalizedTags) {
                    payload.tags = normalizedTags;
                }
                await FlashcardService.createFlashcard(payload);
            }
            clearDirty();
            await alertSuccess(
                'Flashcards',
                isEdit ? 'Flashcard actualizada correctamente.' : 'Flashcard creada correctamente.'
            );
            history.push('/admin/flashcards');
        } catch (err) {
            console.error('Error saving flashcard:', { status: err?.response?.status ?? 'network_error' });
            const errStatus = err.response?.status;
            if (errStatus === 404 || errStatus === 405) {
                setSaveError('No disponible aún.');
            } else {
                setSaveError(isEdit
                    ? 'No se pudo actualizar la flashcard. Inténtalo de nuevo.'
                    : 'No se pudo crear la flashcard. Inténtalo de nuevo.');
            }
        } finally {
            setSaving(false);
        }
    };

    const statusOptions = useMemo(() => {
        if (!status || FLASHCARD_STATUS_OPTIONS.some((option) => option.value === status)) {
            return FLASHCARD_STATUS_OPTIONS;
        }
        return [...FLASHCARD_STATUS_OPTIONS, { value: status, label: status }];
    }, [status]);

    return (
        <V2AdminFormShell
            title={isEdit ? 'Editar flashcard' : 'Nueva flashcard'}
            onBack={goBack}
            backAriaLabel="Volver a flashcards"
            backDisabled={saving}
            isDirty={isDirty}
            loading={loading}
            loadingLabel="Cargando especialidades…"
            loadError={loadError}
            onRetryLoad={loadData}
            loadErrorBackLabel="Volver a flashcards"
            saveError={saveError}
            onDismissSaveError={dismissSaveError}
        >
            <form className="v2-card" onSubmit={handleSubmit} noValidate>
                <div className="v2-form-group">
                    <label htmlFor="flashcard-front">Frente *</label>
                    <textarea
                        id="flashcard-front"
                        className="v2-input v2-textarea"
                        value={front}
                        onChange={handleFrontChange}
                        required
                    />
                </div>
                <div className="v2-form-group">
                    <label htmlFor="flashcard-back">Reverso *</label>
                    <textarea
                        id="flashcard-back"
                        className="v2-input v2-textarea"
                        value={back}
                        onChange={handleBackChange}
                        required
                    />
                </div>
                <div className="v2-form-group">
                    <label htmlFor="flashcard-specialty">Especialidad *</label>
                    <select
                        id="flashcard-specialty"
                        className="v2-input v2-select"
                        value={specialtyId}
                        onChange={handleSpecialtyChange}
                        required
                    >
                        <option value="" disabled>Selecciona una especialidad</option>
                        {categories.map((category) => (
                            <option key={category.id} value={String(category.id)}>{category.name}</option>
                        ))}
                    </select>
                </div>
                {isEdit && (
                    <div className="v2-form-group">
                        <label htmlFor="flashcard-status">Estado</label>
                        <select
                            id="flashcard-status"
                            className="v2-input v2-select"
                            value={status}
                            onChange={handleStatusChange}
                        >
                            {statusOptions.map((option) => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                        </select>
                    </div>
                )}
                <div className="v2-form-group">
                    <label htmlFor="flashcard-tags">Etiquetas (opcional)</label>
                    <input
                        id="flashcard-tags"
                        type="text"
                        className="v2-input"
                        value={tagsInput}
                        onChange={handleTagsChange}
                        placeholder="Ej. cardiología, urgencias, EKG"
                    />
                    <p className="v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0">
                        Separa las etiquetas con comas.
                    </p>
                    {parsedTags.length > 0 && (
                        <div className="v2-flashcard-tags v2-mt-8" aria-label="Vista previa de etiquetas">
                            {parsedTags.map((tag) => (
                                <span key={tag} className="v2-badge v2-badge-secondary">{tag}</span>
                            ))}
                        </div>
                    )}
                </div>
                <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="v2-btn-tonal" onClick={goBack} disabled={saving}>
                        Cancelar
                    </button>
                    <button type="submit" className="v2-btn-filled" disabled={saving || categories.length === 0}>
                        {saving ? 'Guardando…' : (isEdit ? 'Guardar cambios' : 'Guardar flashcard')}
                    </button>
                </div>
            </form>
        </V2AdminFormShell>
    );
};

export default V2AdminFlashcardForm;
