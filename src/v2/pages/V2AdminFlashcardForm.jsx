import { useState, useEffect, useCallback } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';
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
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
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
                } catch (err) {
                    console.error('Error loading flashcard:', err);
                    const status = err.response?.status;
                    setError(status === 404 || status === 405 ? 'No disponible aún.' : 'No se pudo cargar la flashcard.');
                }
            } else if (list.length > 0) {
                setSpecialtyId((prev) => prev || String(list[0].id));
            }
        } catch (err) {
            console.error('Error loading categories:', err);
            setError('No se pudieron cargar las especialidades.');
        } finally {
            setLoading(false);
        }
    }, [id, isEdit]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!front.trim() || !back.trim() || !specialtyId) {
            setError('Frente, reverso y especialidad son obligatorios.');
            return;
        }
        setSaving(true);
        setError(null);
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
            history.push('/admin/flashcards');
        } catch (err) {
            console.error('Error saving flashcard:', err);
            const status = err.response?.status;
            if (status === 404 || status === 405) {
                setError('No disponible aún.');
            } else {
                setError(isEdit
                    ? 'No se pudo actualizar la flashcard. Inténtalo de nuevo.'
                    : 'No se pudo crear la flashcard. Inténtalo de nuevo.');
            }
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando especialidades">
                <p className="v2-body-medium v2-opacity-70">Cargando especialidades…</p>
            </div>
        );
    }

    return (
        <div className="v2-page-container" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin/flashcards')} aria-label="Volver a flashcards">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <h1 className="v2-headline-small v2-m-0">{isEdit ? 'Editar flashcard' : 'Nueva flashcard'}</h1>
            </header>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                    <button className="v2-btn-tonal v2-mt-12" onClick={loadData}>
                        Reintentar
                    </button>
                </div>
            )}

            <form className="v2-card" onSubmit={handleSubmit}>
                <div className="v2-form-group">
                    <label htmlFor="flashcard-front">Frente *</label>
                    <textarea
                        id="flashcard-front"
                        className="v2-input v2-textarea"
                        value={front}
                        onChange={(event) => setFront(event.target.value)}
                        required
                    />
                </div>
                <div className="v2-form-group">
                    <label htmlFor="flashcard-back">Reverso *</label>
                    <textarea
                        id="flashcard-back"
                        className="v2-input v2-textarea"
                        value={back}
                        onChange={(event) => setBack(event.target.value)}
                        required
                    />
                </div>
                <div className="v2-form-group">
                    <label htmlFor="flashcard-specialty">Especialidad *</label>
                    <select
                        id="flashcard-specialty"
                        className="v2-input v2-select"
                        value={specialtyId}
                        onChange={(event) => setSpecialtyId(event.target.value)}
                        required
                    >
                        <option value="" disabled>Selecciona una especialidad</option>
                        {categories.map((category) => (
                            <option key={category.id} value={String(category.id)}>{category.name}</option>
                        ))}
                    </select>
                </div>
                <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="v2-btn-tonal" onClick={() => history.push('/admin/flashcards')} disabled={saving}>
                        Cancelar
                    </button>
                    <button type="submit" className="v2-btn-filled" disabled={saving || categories.length === 0}>
                        {saving ? 'Guardando…' : (isEdit ? 'Guardar cambios' : 'Guardar flashcard')}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default V2AdminFlashcardForm;
