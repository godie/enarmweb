import { useState, useEffect, useCallback } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import CategoryAdminService from '../../services/CategoryAdminService';
import { alertSuccess } from '../../services/AlertService';
import { getErrorMessage } from '../utils/errorMessages';
import useAdminFormLifecycle from '../hooks/useAdminFormLifecycle';
import V2AdminFormShell from '../components/V2AdminFormShell';
import V2AdminPasswordDialog from '../components/V2AdminPasswordDialog';
import '../styles/v2-theme.css';

// saveCategory: id > 0 -> PUT, si no POST (mismo contrato V1).
const V2AdminEspecialidadForm = () => {
    const history = useHistory();
    const { identificador } = useParams();
    const isEdit = Boolean(identificador && parseInt(identificador, 10) > 0);
    const [form, setForm] = useState({ id: 0, name: '', description: '' });
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [password, setPassword] = useState('');
    const [dialogError, setDialogError] = useState(null);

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

    const loadCategory = useCallback(() => {
        if (!isEdit) return;
        setLoading(true);
        setLoadError(null);
        setSaveError(null);
        ExamService.getCategory(identificador)
            .then((res) => {
                setForm({ id: res.data.id, name: res.data.name || '', description: res.data.description || '' });
                clearDirty();
            })
            .catch((err) => {
                console.error('Error fetching especialidad:', err?.response?.status ?? err?.message);
                setLoadError('Ocurrió un error al cargar la especialidad.');
            })
            .finally(() => setLoading(false));
    }, [clearDirty, identificador, isEdit, setLoadError, setLoading, setSaveError]);

    useEffect(() => {
        loadCategory();
    }, [loadCategory]);

    const goBack = () => confirmLeave(
        '/admin/especialidades',
        '¿Deseas salir sin guardar los cambios de esta especialidad?'
    );

    const handleFieldChange = (field, value) => {
        markDirty();
        setSaveError(null);
        setForm((prev) => ({ ...prev, [field]: value }));
    };

    const onSubmit = (event) => {
        event.preventDefault();
        if (isEdit && (loadError || !form.id)) return;
        setDialogError(null);
        setPassword('');
        setConfirmOpen(true);
    };

    const closeConfirm = () => {
        if (saving) return;
        setConfirmOpen(false);
        setPassword('');
        setDialogError(null);
    };

    const handleConfirmSave = async () => {
        if (!password) {
            setDialogError('Ingresa tu contraseña de administrador.');
            return;
        }
        try {
            setSaving(true);
            setDialogError(null);
            setSaveError(null);
            if (isEdit) {
                await CategoryAdminService.updateCategory(identificador, form, password);
            } else {
                await CategoryAdminService.createCategory(form, password);
            }
            setConfirmOpen(false);
            clearDirty();
            await alertSuccess(
                'Especialidades',
                isEdit ? 'Especialidad actualizada correctamente.' : 'Especialidad creada correctamente.'
            );
            history.push('/admin/especialidades');
        } catch (err) {
            console.error('Error saving especialidad:', err?.response?.status ?? err?.message);
            const status = err.response?.status;
            if (status === 401 || status === 403) {
                setDialogError('Contraseña de administrador incorrecta.');
            } else {
                setSaveError(getErrorMessage(err, 'Ocurrió un error al guardar la especialidad.'));
                setConfirmOpen(false);
                setPassword('');
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <V2AdminFormShell
            title={isEdit ? 'Editar especialidad' : 'Nueva especialidad'}
            onBack={goBack}
            backAriaLabel="Volver a especialidades"
            backDisabled={saving}
            isDirty={isDirty}
            loading={loading}
            loadingLabel="Cargando…"
            loadError={loadError}
            loadErrorDetail="No se puede editar porque no se cargó la especialidad."
            onRetryLoad={isEdit ? loadCategory : undefined}
            loadErrorBackLabel="Volver a especialidades"
            saveError={saveError}
            onDismissSaveError={dismissSaveError}
        >
            <form className="v2-card" onSubmit={onSubmit}>
                <div className="v2-form-group">
                    <label htmlFor="especialidad-name">Especialidad</label>
                    <input
                        id="especialidad-name"
                        className="v2-input"
                        name="name"
                        value={form.name}
                        required
                        onChange={(e) => handleFieldChange('name', e.target.value)}
                    />
                </div>
                <div className="v2-form-group">
                    <label htmlFor="especialidad-description">Descripción</label>
                    <textarea
                        id="especialidad-description"
                        className="v2-input v2-textarea"
                        name="description"
                        value={form.description}
                        onChange={(e) => handleFieldChange('description', e.target.value)}
                    />
                </div>
                <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="v2-btn-tonal" onClick={goBack} disabled={saving}>
                        Cancelar
                    </button>
                    <button type="submit" className="v2-btn-filled" disabled={saving}>
                        {saving ? 'Guardando…' : 'Guardar especialidad'}
                    </button>
                </div>
            </form>

            <V2AdminPasswordDialog
                open={confirmOpen}
                title={isEdit ? 'Confirmar edición de especialidad' : 'Confirmar nueva especialidad'}
                message="Para guardar cambios en especialidades confirma tu contraseña de administrador."
                confirmLabel="Guardar"
                password={password}
                onPasswordChange={setPassword}
                onConfirm={handleConfirmSave}
                onCancel={closeConfirm}
                error={dialogError}
                loading={saving}
            />
        </V2AdminFormShell>
    );
};

export default V2AdminEspecialidadForm;
