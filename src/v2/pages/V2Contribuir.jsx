import { useState, useEffect, useCallback } from 'react';
import ExamService from '../../services/ExamService';
import { getErrorMessage } from '../utils/errorMessages';
import V2Spinner from '../components/V2Spinner';
import '../styles/v2-theme.css';

const EMPTY_FORM = {
    caso: '',
    categoria: '',
    pregunta: '',
    opciones: ['', '', '', ''],
    correcta: 0,
    perla: ''
};

const V2Contribuir = () => {
    const [form, setForm] = useState(EMPTY_FORM);
    const [categories, setCategories] = useState([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);
    const [categoriesError, setCategoriesError] = useState(null);
    const [loading, setLoading] = useState(false);
    const [submitError, setSubmitError] = useState(null);
    const [submitSuccess, setSubmitSuccess] = useState(null);

    const loadCategories = useCallback(async () => {
        setCategoriesLoading(true);
        setCategoriesError(null);
        try {
            const res = await ExamService.loadCategories();
            const data = Array.isArray(res.data) ? res.data : [];
            setCategories(data);
            if (data.length > 0) {
                setForm(prev => ({ ...prev, categoria: prev.categoria || String(data[0].id) }));
            }
        } catch (err) {
            console.error('Error loading categories:', err);
            setCategories([]);
            setCategoriesError('No se pudieron cargar las especialidades.');
        } finally {
            setCategoriesLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCategories();
    }, [loadCategories]);

    const handleChange = (field, value) => setForm(prev => ({ ...prev, [field]: value }));
    const handleOptionChange = (idx, value) => {
        const newOps = [...form.opciones];
        newOps[idx] = value;
        setForm(prev => ({ ...prev, opciones: newOps }));
    };

    const submitContribution = async () => {
        if (loading || categoriesLoading || !form.categoria || categories.length === 0) return;
        setLoading(true);
        setSubmitError(null);
        setSubmitSuccess(null);
        try {
            const payload = {
                name: `Caso clínico: ${form.caso.trim().slice(0, 60)}`,
                description: form.caso.trim(),
                category_id: Number(form.categoria),
                questions_attributes: [
                    {
                        text: form.pregunta.trim(),
                        answers_attributes: form.opciones.map((opcion, idx) => ({
                            text: opcion.trim(),
                            is_correct: idx === form.correcta,
                            description: idx === form.correcta ? form.perla.trim() : '',
                        })),
                    },
                ],
            };
            await ExamService.saveCaso(payload);
            setSubmitSuccess('¡Aporte enviado! Tu caso clínico fue enviado a revisión con éxito.');
            setForm(prev => ({ ...EMPTY_FORM, categoria: prev.categoria }));
        } catch (err) {
            console.error('Error submitting clinical case', { status: err?.response?.status ?? 'network_error' });
            const msg = getErrorMessage(err, 'No se pudo enviar el caso clínico. Intenta de nuevo.');
            setSubmitError(msg);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        submitContribution();
    };

    const submitDisabled = loading || categoriesLoading || !form.categoria || categories.length === 0;

    return (
        <main className='v2-page-container'>
            <header className='v2-mb-32'>
                <h1 className='v2-headline-medium'>Contribuir Caso Clínico</h1>
                <p className='v2-body-large v2-opacity-70'>Tu aporte mejora la preparación de miles de colegas aspirantes.</p>
            </header>

            <form onSubmit={handleSubmit} className='v2-grid v2-gap-24' style={{ gridTemplateColumns: '1.5fr 1fr' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    <section className="v2-card">
                        <h2 className='v2-title-large v2-mb-20'>
                            <i className='material-icons' style={{ verticalAlign: 'middle', marginRight: '8px' }} aria-hidden="true">category</i>
                            Especialidad
                        </h2>
                        {categoriesError ? (
                            <div className='v2-card-tonal v2-flex-align-center v2-gap-12' role='alert'>
                                <span className='v2-body-medium v2-flex-1'>{categoriesError}</span>
                                <button type='button' className='v2-btn-tonal' onClick={loadCategories}>Reintentar</button>
                            </div>
                        ) : categoriesLoading ? (
                            <p className='v2-body-medium v2-opacity-70' role='status'>Cargando especialidades…</p>
                        ) : categories.length === 0 ? (
                            <p className='v2-body-medium v2-opacity-70'>No hay especialidades disponibles. Próximamente.</p>
                        ) : (
                            <div className="v2-input-outlined" style={{ marginTop: '0' }}>
                                <label htmlFor='categoria-select'>Especialidad / Categoría *</label>
                                <select
                                    id='categoria-select'
                                    className='v2-input v2-select'
                                    value={form.categoria}
                                    onChange={(e) => handleChange('categoria', e.target.value)}
                                    required
                                    aria-required="true"
                                >
                                    {categories.map((cat) => (
                                        <option key={cat.id} value={String(cat.id)}>{cat.name}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </section>

                    <section className="v2-card">
                        <h2 className='v2-title-large v2-mb-20'>
                            <i className='material-icons' style={{ verticalAlign: 'middle', marginRight: '8px' }} aria-hidden="true">description</i>
                            Escenario Clínico
                        </h2>
                        <div className="v2-input-outlined" style={{ marginTop: '0' }}>
                            <label htmlFor='caso-input'>
                                Descripción detallada <span style={{ color: 'var(--md-sys-color-error, #ba1a1a)' }}>*</span>
                            </label>
                            <textarea
                                id='caso-input'
                                style={{ minHeight: '180px' }}
                                placeholder="Paciente masculino de 45 años..."
                                value={form.caso}
                                onChange={(e) => handleChange('caso', e.target.value)}
                                required
                                aria-required="true"
                            />
                        </div>
                    </section>

                    <section className="v2-card">
                        <h2 className='v2-title-large v2-mb-20'>
                            <i className='material-icons' style={{ verticalAlign: 'middle', marginRight: '8px' }} aria-hidden="true">quiz</i>
                            La Pregunta
                        </h2>
                        <div className="v2-input-outlined" style={{ marginTop: '0' }}>
                            <label htmlFor='pregunta-input'>
                                Pregunta diagnóstica/terapéutica <span style={{ color: 'var(--md-sys-color-error, #ba1a1a)' }}>*</span>
                            </label>
                            <input
                                id='pregunta-input'
                                placeholder="¿Cuál es el siguiente paso?"
                                value={form.pregunta}
                                onChange={(e) => handleChange('pregunta', e.target.value)}
                                required
                                aria-required="true"
                            />
                        </div>
                    </section>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    <section className="v2-card">
                        <h2 className='v2-title-large v2-mb-20'>
                            <i className='material-icons' style={{ verticalAlign: 'middle', marginRight: '8px' }} aria-hidden="true">list</i>
                            Opciones de Respuesta
                        </h2>
                        <div className='v2-flex-col v2-gap-12'>
                            {form.opciones.map((op, idx) => {
                                const optionLetter = String.fromCharCode(65 + idx);
                                return (
                                    <div key={idx} className='v2-flex-align-center v2-gap-12'>
                                        <input
                                            id={`radio-correcta-${idx}`}
                                            type="radio"
                                            name="correcta"
                                            checked={form.correcta === idx}
                                            onChange={() => handleChange('correcta', idx)}
                                            style={{ width: '20px', height: '20px', accentColor: 'var(--md-sys-color-primary)' }}
                                            aria-label={`Marcar Opción ${optionLetter} como correcta`}
                                        />
                                        <div className="v2-input-outlined" style={{ flex: 1, marginTop: '0' }}>
                                            <label htmlFor={`opcion-input-${idx}`}>
                                                Opción {optionLetter} <span style={{ color: 'var(--md-sys-color-error, #ba1a1a)' }}>*</span>
                                            </label>
                                            <input
                                                id={`opcion-input-${idx}`}
                                                style={{ padding: '12px' }}
                                                placeholder={`Opción ${optionLetter}`}
                                                value={op}
                                                onChange={(e) => handleOptionChange(idx, e.target.value)}
                                                required
                                                aria-required="true"
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    <section className="v2-card">
                        <h2 className='v2-title-large v2-mb-20'>
                            <i className='material-icons' style={{ verticalAlign: 'middle', marginRight: '8px' }} aria-hidden="true">lightbulb</i>
                            Perla Médica
                        </h2>
                        <div className="v2-input-outlined" style={{ marginTop: '0' }}>
                            <label htmlFor='perla-input'>
                                Justificación académica <span style={{ color: 'var(--md-sys-color-error, #ba1a1a)' }}>*</span>
                            </label>
                            <textarea
                                id='perla-input'
                                style={{ minHeight: '100px' }}
                                placeholder="Explica por qué la respuesta es correcta..."
                                value={form.perla}
                                onChange={(e) => handleChange('perla', e.target.value)}
                                required
                                aria-required="true"
                            />
                        </div>
                    </section>

                    {submitSuccess && (
                        <div className='v2-inline-alert v2-inline-alert-success' role='status'>
                            <i className='material-icons' aria-hidden='true'>check_circle</i>
                            <span className='v2-inline-alert-content'>{submitSuccess}</span>
                        </div>
                    )}

                    {submitError && (
                        <div className='v2-card-tonal v2-bg-error-container' role='alert'>
                            <p className='v2-body-medium v2-mb-8'>{submitError}</p>
                            <button type='button' className='v2-btn-tonal' onClick={submitContribution}>Reintentar</button>
                        </div>
                    )}

                    <button
                        type="submit"
                        className='v2-btn-filled v2-btn-h-56 v2-btn-full v2-btn-justify-center'
                        disabled={submitDisabled}
                    >
                        {loading ? (
                            <span className='v2-flex-align-center v2-gap-12'>
                                <V2Spinner size='small' />
                                Enviando...
                            </span>
                        ) : (
                            <>
                                Enviar para Revisión
                                <i className="material-icons" aria-hidden="true">send</i>
                            </>
                        )}
                    </button>
                </div>
            </form>
        </main>
    );
};

export default V2Contribuir;
