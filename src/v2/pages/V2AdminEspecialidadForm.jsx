import { useState, useEffect } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import CategoryAdminService from '../../services/CategoryAdminService';
import { getErrorMessage } from '../utils/errorMessages';
import V2AdminPasswordDialog from '../components/V2AdminPasswordDialog';
import V2AlertBanner from '../components/V2AlertBanner';
import '../styles/v2-theme.css';

// saveCategory: id > 0 -> PUT, si no POST (mismo contrato V1).
const V2AdminEspecialidadForm = () => {
    const history = useHistory();
    const { identificador } = useParams();
    const isEdit = Boolean(identificador && parseInt(identificador, 10) > 0);
    const [form, setForm] = useState({ id: 0, name: '', description: '' });
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [password, setPassword] = useState('');
    const [dialogError, setDialogError] = useState(null);

    useEffect(() => {
        if (!isEdit) return;
        setLoadFailed(false);
        ExamService.getCategory(identificador)
            .then((res) => setForm({ id: res.data.id, name: res.data.name || '', description: res.data.description || '' }))
            .catch((err) => {
                console.error("Error fetching especialidad:", err?.response?.status ?? err?.message);
                setLoadFailed(true);
                setError("Ocurrió un error al cargar la especialidad.");
            })
            .finally(() => setLoading(false));
    }, [identificador, isEdit]);

    const onSubmit = (event) => {
        event.preventDefault();
        if (isEdit && (loadFailed || !form.id)) return;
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
            if (isEdit) {
                await CategoryAdminService.updateCategory(identificador, form, password);
            } else {
                await CategoryAdminService.createCategory(form, password);
            }
            setConfirmOpen(false);
            history.push('/admin/especialidades');
        } catch (err) {
            console.error("Error saving especialidad:", err?.response?.status ?? err?.message);
            const status = err.response?.status;
            if (status === 401 || status === 403) {
                setDialogError('Contraseña de administrador incorrecta.');
            } else {
                setError(getErrorMessage(err, 'Ocurrió un error al guardar la especialidad.'));
                setConfirmOpen(false);
                setPassword('');
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="v2-page-container" aria-live="polite" aria-busy={loading}>
            <header className='v2-page-header-back'>
                <button className="v2-btn-icon" onClick={() => history.push('/admin/especialidades')} aria-label='Volver a especialidades'>
                    <i className="material-icons">arrow_back</i>
                </button>
                <h1 className="v2-headline-small">{isEdit ? 'Editar especialidad' : 'Nueva especialidad'}</h1>
            </header>

            {error && (
                <V2AlertBanner
                    variant="error"
                    message={error}
                    onDismiss={() => setError(null)}
                    className="v2-mb-24"
                />
            )}

            {loading ? (
                <p className="v2-body-medium v2-opacity-70" role="status">Cargando…</p>
            ) : isEdit && loadFailed ? (
                <div className="v2-card">
                    <p className="v2-body-medium v2-mb-16">No se puede editar porque no se cargó la especialidad.</p>
                    <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={() => history.push('/admin/especialidades')}>
                        Volver a especialidades
                    </button>
                </div>
            ) : (
                <form className="v2-card" onSubmit={onSubmit}>
                    <div className="v2-form-group">
                        <label htmlFor="especialidad-name">Especialidad</label>
                        <input id="especialidad-name" className="v2-input" name="name" value={form.name} required
                            onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    </div>
                    <div className="v2-form-group">
                        <label htmlFor="especialidad-description">Descripción</label>
                        <textarea id="especialidad-description" className="v2-input v2-textarea" name="description" value={form.description}
                            onChange={(e) => setForm({ ...form, description: e.target.value })} />
                    </div>
                    <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="v2-btn-tonal" onClick={() => history.push('/admin/especialidades')}>Cancelar</button>
                        <button type="submit" className="v2-btn-filled" disabled={saving}>{saving ? 'Guardando…' : 'Guardar especialidad'}</button>
                    </div>
                </form>
            )}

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
        </div>
    );
};

export default V2AdminEspecialidadForm;
