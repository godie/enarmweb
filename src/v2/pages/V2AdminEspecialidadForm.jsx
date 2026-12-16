import { useState, useEffect } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import '../styles/v2-theme.css';

// V2 reemplazo de components/admin/EspecialidadForm.jsx.
// saveCategory: id > 0 -> PUT, si no POST (mismo contrato V1).
const V2AdminEspecialidadForm = () => {
    const history = useHistory();
    const { identificador } = useParams();
    const isEdit = Boolean(identificador && parseInt(identificador, 10) > 0);
    const [form, setForm] = useState({ id: 0, name: '', description: '' });
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!isEdit) return;
        ExamService.getCategory(identificador)
            .then((res) => setForm({ id: res.data.id, name: res.data.name || '', description: res.data.description || '' }))
            .catch((err) => {
                console.error("Error fetching especialidad:", err);
                setError("Ocurrió un error al cargar la especialidad.");
            })
            .finally(() => setLoading(false));
    }, [identificador, isEdit]);

    const onSubmit = async (event) => {
        event.preventDefault();
        try {
            setSaving(true);
            await ExamService.saveCategory(form);
            history.push('/admin/especialidades');
        } catch (err) {
            console.error("Error saving especialidad:", err);
            setError("Ocurrió un error al guardar la especialidad.");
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
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                </div>
            )}

            {loading ? (
                <p className="v2-body-medium v2-opacity-70" role="status">Cargando…</p>
            ) : (
                <form className="v2-card" onSubmit={onSubmit}>
                    <div className="v2-form-group">
                        <label htmlFor="especialidad-name">Especialidad</label>
                        <input id="especialidad-name" className="v2-input" name="name" value={form.name} required
                            onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    </div>
                    <div className="v2-form-group">
                        <label htmlFor="especialidad-description">Descripción</label>
                        <textarea id="especialidad-description" className="v2-textarea" name="description" value={form.description}
                            onChange={(e) => setForm({ ...form, description: e.target.value })} />
                    </div>
                    <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="v2-btn-tonal" onClick={() => history.push('/admin/especialidades')}>Cancelar</button>
                        <button type="submit" className="v2-btn-filled" disabled={saving}>{saving ? 'Guardando…' : 'Guardar especialidad'}</button>
                    </div>
                </form>
            )}
        </div>
    );
};

export default V2AdminEspecialidadForm;
