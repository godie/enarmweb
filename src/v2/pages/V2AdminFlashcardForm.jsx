import { useState, useEffect, useCallback } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';
import { alertSuccess } from '../../services/AlertService';
import useAdminFormLifecycle from '../hooks/useAdminFormLifecycle';
import V2AdminFormShell from '../components/V2AdminFormShell';
import '../styles/v2-theme.css';

const V2AdminFlashcardForm = () => {
    const history = useHistory();
    const { id } = useParams();
    const isEdit = Boolean(id);
    const [front, setFront] = useState('');
    const [back, setBack] = useState('');
    const [specialtyId, setSpecialtyId] = useState('');
    const [categories, setCategories] = useState([]);
    const [existingCard, setExistingCard] = useState(null);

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
                    setExistingCard(card);
                    setFront(card.front || '');
                    setBack(card.back || '');
                    setSpecialtyId(card.category_id != null ? String(card.category_id) : (list[0] ? String(list[0].id) : ''));
                    clearDirty();
                } catch (err) {
                    console.error('Error loading flashcard:', err);
                    const status = err.response?.status;
                    setLoadError(status === 404 || status === 405 ? 'No disponible aún.' : 'No se pudo cargar la flashcard.');
                }
            } else {
                if (list.length > 0) {
                    setSpecialtyId((prev) => prev || String(list[0].id));
                }
                clearDirty();
            }
        } catch (err) {
            console.error('Error loading categories:', err);
            setLoadError('No se pudieron cargar las especialidades.');
        } finally {
            setLoading(false);
        }
    }, [clearDirty, id, isEdit, setLoadError, setLoading, setSaveError]);

    useEffect(() => {
        loadData();
    }, [loadData]);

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

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (saving) return;
        if (!front.trim() || !back.trim() || !specialtyId) {
            setSaveError('Frente, reverso y especialidad son obligatorios.');
            return;
        }
        setSaving(true);
        setSaveError(null);
        try {
            if (isEdit) {
                await FlashcardService.updateFlashcard(id, {
                    front: front.trim(),
                    back: back.trim(),
                    category_id: Number(specialtyId),
                    status: existingCard?.status || 'published',
                    tags: existingCard?.tags ?? null,
                });
            } else {
                await FlashcardService.createFlashcard({
                    front: front.trim(),
                    back: back.trim(),
                    specialty_id: Number(specialtyId),
                });
            }
            clearDirty();
            await alertSuccess(
                'Flashcards',
                isEdit ? 'Flashcard actualizada correctamente.' : 'Flashcard creada correctamente.'
            );
            history.push('/admin/flashcards');
        } catch (err) {
            console.error('Error saving flashcard:', err);
            const status = err.response?.status;
            if (status === 404 || status === 405) {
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
