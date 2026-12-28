import { useState, useEffect, useCallback } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import AchievementService from '../../services/AchievementService';
import { alertSuccess } from '../../services/AlertService';
import { retryOnce } from '../utils/retryOnce';
import useAdminFormLifecycle from '../hooks/useAdminFormLifecycle';
import V2AdminFormShell from '../components/V2AdminFormShell';
import '../styles/v2-theme.css';

// Sin get-by-id en el service: se busca en el listado (igual que V1).
const V2AdminLogroForm = () => {
    const history = useHistory();
    const { id } = useParams();
    const isEdit = Boolean(id);
    const [form, setForm] = useState({ name: '', description: '', icon_url: '', points: 0 });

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
    } = useAdminFormLifecycle(history, { initialLoading: isEdit });

    const loadExisting = useCallback(() => {
        if (!isEdit) return;
        setLoading(true);
        setLoadError(null);
        setSaveError(null);
        retryOnce(() => AchievementService.getAchievements())
            .then((res) => {
                const data = Array.isArray(res.data) ? res.data : [];
                const current = data.find((a) => String(a.id) === String(id));
                if (!current) {
                    setLoadError('No se encontró el logro solicitado.');
                    return;
                }
                setForm({
                    name: current.name || '',
                    description: current.description || '',
                    icon_url: current.icon_url || '',
                    points: current.points || 0,
                });
                clearDirty();
            })
            .catch((err) => {
                console.error('Error fetching logro', err?.response?.status ?? 'sin estado');
                setLoadError('No se pudo cargar el logro.');
            })
            .finally(() => setLoading(false));
    }, [clearDirty, id, isEdit, setLoadError, setLoading, setSaveError]);

    useEffect(() => {
        loadExisting();
    }, [loadExisting]);

    const goBack = () => confirmLeave(
        '/admin/logros',
        '¿Deseas salir sin guardar los cambios de este logro?'
    );

    const onSubmit = async (event) => {
        event.preventDefault();
        if (saving || (isEdit && loadError)) return;
        try {
            setSaving(true);
            setSaveError(null);
            if (isEdit) {
                // PUT omite criteria para no pisar el criterio existente ni cambios concurrentes.
                await AchievementService.updateAchievement(id, form);
            } else {
                await AchievementService.createAchievement({ ...form, criteria: { type: 'manual' } });
            }
            clearDirty();
            await alertSuccess(
                'Logros',
                isEdit ? 'Logro actualizado correctamente.' : 'Logro creado correctamente.'
            );
            history.push('/admin/logros');
        } catch (err) {
            console.error('Error saving logro', err?.response?.status ?? 'sin estado');
            setSaveError('No se pudo guardar el logro.');
        } finally {
            setSaving(false);
        }
    };

    const field = (name) => ({
        name,
        value: form[name],
        onChange: (e) => {
            markDirty();
            setSaveError(null);
            setForm((prev) => ({ ...prev, [name]: name === 'points' ? Number(e.target.value) : e.target.value }));
        },
    });

    return (
        <V2AdminFormShell
            title={isEdit ? 'Editar logro' : 'Agregar un nuevo logro'}
            onBack={goBack}
            backAriaLabel="Volver a logros"
            backDisabled={saving}
            isDirty={isDirty}
            loading={loading}
            loadingLabel="Cargando…"
            loadError={loadError}
            onRetryLoad={isEdit ? loadExisting : undefined}
            loadErrorBackLabel="Volver a logros"
            saveError={saveError}
            onDismissSaveError={dismissSaveError}
        >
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
                    <button type="button" className="v2-btn-tonal" onClick={goBack} disabled={saving}>
                        Cancelar
                    </button>
                    <button type="submit" className="v2-btn-filled" disabled={saving}>
                        {saving ? 'Guardando…' : 'Guardar logro'}
                    </button>
                </div>
            </form>
        </V2AdminFormShell>
    );
};

export default V2AdminLogroForm;
