import { useState, useEffect, useCallback } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import AchievementService from '../../services/AchievementService';
import { retryOnce } from '../utils/retryOnce';
import '../styles/v2-theme.css';

// V2 reemplazo de components/admin/AchievementForm.jsx.
// Sin get-by-id en el service: se busca en el listado (igual que V1).
const V2AdminLogroForm = () => {
    const history = useHistory();
    const { id } = useParams();
    const isEdit = Boolean(id);
    const [form, setForm] = useState({ name: '', description: '', icon_url: '', points: 0 });
    const [loading, setLoading] = useState(isEdit);
    const [loadFailed, setLoadFailed] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    const loadExisting = useCallback(() => {
        if (!isEdit) return;
        setLoading(true);
        setError(null);
        setLoadFailed(false);
        retryOnce(() => AchievementService.getAchievements())
            .then((res) => {
                const data = Array.isArray(res.data) ? res.data : [];
                const current = data.find((a) => String(a.id) === String(id));
                if (!current) {
                    setLoadFailed(true);
                    setError("No se encontró el logro solicitado.");
                    return;
                }
                setForm({
                    name: current.name || '',
                    description: current.description || '',
                    icon_url: current.icon_url || '',
                    points: current.points || 0,
                });
            })
            .catch((err) => {
                console.error('Error fetching logro', err?.response?.status ?? 'sin estado');
                setLoadFailed(true);
                setError("No se pudo cargar el logro.");
            })
            .finally(() => setLoading(false));
    }, [id, isEdit]);

    useEffect(() => {
        loadExisting();
    }, [loadExisting]);

    const onSubmit = async (event) => {
        event.preventDefault();
        if (isEdit && loadFailed) return;
        try {
            setSaving(true);
            if (isEdit) {
                // PUT omite criteria para no pisar el criterio existente ni cambios concurrentes.
                await AchievementService.updateAchievement(id, form);
            } else {
                await AchievementService.createAchievement({ ...form, criteria: { type: 'manual' } });
            }
            history.push('/admin/logros');
        } catch (err) {
            console.error('Error saving logro', err?.response?.status ?? 'sin estado');
            setError("No se pudo guardar el logro.");
        } finally {
            setSaving(false);
        }
    };

    const field = (name) => ({
        name,
        value: form[name],
        onChange: (e) => setForm((prev) => ({ ...prev, [name]: name === 'points' ? Number(e.target.value) : e.target.value })),
    });

    return (
        <div className="v2-page-container" aria-live="polite" aria-busy={loading}>
            <header className='v2-page-header-back'>
                <button className="v2-btn-icon" onClick={() => history.push('/admin/logros')} aria-label='Volver a logros'>
                    <i className="material-icons">arrow_back</i>
                </button>
                <h1 className="v2-headline-small">{isEdit ? 'Editar logro' : 'Agregar un nuevo logro'}</h1>
            </header>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                    {isEdit && loadFailed && (
                        <button type="button" className="v2-btn-tonal v2-btn-sm v2-mt-12" onClick={loadExisting}>
                            Reintentar
                        </button>
                    )}
                </div>
            )}

            {loading ? (
                <p className="v2-body-medium v2-opacity-70" role="status">Cargando…</p>
            ) : isEdit && loadFailed ? null : (
                <form className="v2-card" onSubmit={onSubmit}>
                    <div className="v2-form-group">
                        <label htmlFor="logro-name">Nombre</label>
                        <input id="logro-name" className="v2-input" required {...field('name')} />
                    </div>
                    <div className="v2-form-group">
                        <label htmlFor="logro-description">Descripción</label>
                        <textarea id="logro-description" className="v2-input v2-textarea" required {...field('description')} />
                    </div>
                    <div className="v2-form-group">
                        <label htmlFor="logro-icon-url">Icon URL</label>
                        <input id="logro-icon-url" className="v2-input" {...field('icon_url')} />
                    </div>
                    <div className="v2-form-group">
                        <label htmlFor="logro-points">Puntos</label>
                        <input id="logro-points" className="v2-input" type="number" min="0" required {...field('points')} />
                    </div>
                    <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="v2-btn-tonal" onClick={() => history.push('/admin/logros')}>Cancelar</button>
                        <button type="submit" className="v2-btn-filled" disabled={saving}>{saving ? 'Guardando…' : 'Guardar logro'}</button>
                    </div>
                </form>
            )}
        </div>
    );
};

export default V2AdminLogroForm;
