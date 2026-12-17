import { useState, useEffect, useCallback } from 'react';
import { Link, useHistory, useLocation } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';
import '../styles/v2-theme.css';

const V2AdminPreguntas = () => {
    const history = useHistory();
    const location = useLocation();
    const queryPage = (() => {
        const parsed = parseInt(new URLSearchParams(location.search).get('page'), 10);
        return !isNaN(parsed) && parsed > 0 ? parsed : 1;
    })();

    const [preguntas, setPreguntas] = useState([]);
    const [categories, setCategories] = useState([]);
    const [pagination, setPagination] = useState({ current: queryPage, perPage: 0, total: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [deletingId, setDeletingId] = useState(null);

    useEffect(() => {
        let active = true;
        ExamService.loadCategories()
            .then((res) => {
                if (active) setCategories(Array.isArray(res.data) ? res.data : []);
            })
            .catch(() => {});
        return () => { active = false; };
    }, []);

    const loadPreguntas = useCallback(async (showLoader = true) => {
        if (showLoader) setLoading(true);
        setError(null);
        try {
            const response = await ExamService.getAllQuestions({ page: queryPage });
            const data = response.data || {};
            const list = Array.isArray(data) ? data : (Array.isArray(data.questions) ? data.questions : []);
            const perPage = Number(data.per_page) > 0 ? Number(data.per_page) : (list.length || 1);
            const total = Number(data.total_entries) || list.length;
            const current = Number(data.current_page) || queryPage;
            setPreguntas(list);
            setPagination({ current, perPage, total });
        } catch (err) {
            console.error('Error loading questions:', err);
            setPreguntas([]);
            setError('No se pudieron cargar las preguntas.');
        } finally {
            if (showLoader) setLoading(false);
        }
    }, [queryPage]);

    useEffect(() => {
        loadPreguntas();
    }, [loadPreguntas]);

    const categoryMap = new Map(categories.map((cat) => [String(cat.id), cat.name]));
    const totalPages = pagination.perPage > 0
        ? Math.max(1, Math.ceil(pagination.total / pagination.perPage))
        : 1;

    const goToPage = (target) => {
        if (target < 1 || target > totalPages || target === pagination.current) return;
        history.push(`/admin/questions?page=${target}`);
    };

    const handleDelete = async (question) => {
        const confirmed = await confirmDialog(
            'Eliminar pregunta',
            '¿Seguro que deseas eliminar esta pregunta? Esta acción no se puede deshacer.'
        );
        if (!confirmed) return;
        setError(null);
        setDeletingId(question.id);
        try {
            await ExamService.deleteQuestion(question.id);
            await loadPreguntas(false);
        } catch (err) {
            console.error('Error deleting question:', err);
            setError('No se pudo eliminar la pregunta.');
        } finally {
            setDeletingId(null);
        }
    };

    if (loading) {
        return (
            <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando preguntas">
                <p className="v2-body-medium v2-opacity-70">Cargando preguntas…</p>
            </div>
        );
    }

    return (
        <div className="v2-page-container" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label="Volver al panel">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <h4 className="v2-headline-small v2-m-0">Gestión de Preguntas ({pagination.total})</h4>
                <Link to="/admin/questions/new" className="v2-btn-filled" style={{ marginLeft: 'auto' }}>
                    <i className="material-icons" aria-hidden="true">add</i>
                    Nueva pregunta
                </Link>
            </header>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                    <button className="v2-btn-tonal v2-mt-12" onClick={() => loadPreguntas()}>
                        Reintentar
                    </button>
                </div>
            )}

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <div className="v2-table-wrap">
                    <table className="v2-table">
                        <thead className="v2-bg-surface-variant">
                            <tr>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Pregunta</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Especialidad</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Caso clínico</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Tipo</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Respuestas</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16 v2-text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {preguntas.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">No se encontraron preguntas.</p>
                                    </td>
                                </tr>
                            ) : (
                                preguntas.map((question) => (
                                    <tr key={question.id}>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">{question.text}</td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            {question.category?.name || categoryMap.get(String(question.category_id)) || 'Sin especialidad'}
                                        </td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            {question.clinical_case?.name || (question.clinical_case_id ? `Caso #${question.clinical_case_id}` : 'Sin caso')}
                                        </td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            <span className="v2-badge">{question.clinical_case_id ? 'Caso clínico' : 'Suelta'}</span>
                                        </td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            {Array.isArray(question.answers) ? question.answers.length : 0}
                                        </td>
                                        <td className="v2-text-right v2-px-24 v2-py-16">
                                            <Link
                                                to={`/admin/questions/${question.id}`}
                                                className="v2-btn-icon-lg"
                                                aria-label={`Ver pregunta ${question.id}`}
                                                title="Ver pregunta"
                                            >
                                                <i className="material-icons" aria-hidden="true">visibility</i>
                                            </Link>
                                            <Link
                                                to={`/admin/questions/${question.id}/edit`}
                                                className="v2-btn-icon-lg"
                                                aria-label={`Editar pregunta ${question.id}`}
                                                title="Editar pregunta"
                                            >
                                                <i className="material-icons" aria-hidden="true">edit</i>
                                            </Link>
                                            <button
                                                type="button"
                                                className="v2-btn-icon-lg"
                                                aria-label={`Eliminar pregunta ${question.id}`}
                                                title="Eliminar pregunta"
                                                onClick={() => handleDelete(question)}
                                                disabled={deletingId === question.id}
                                            >
                                                <i className="material-icons" aria-hidden="true">delete</i>
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="v2-flex v2-flex-wrap v2-flex-align-center v2-justify-between v2-gap-8 v2-mt-16">
                <span className="v2-label-medium v2-opacity-70">
                    Página {pagination.current} de {totalPages} · {pagination.total} preguntas
                </span>
                <div className="v2-flex v2-flex-align-center v2-gap-8">
                    <button
                        type="button"
                        className="v2-btn-tonal"
                        onClick={() => goToPage(pagination.current - 1)}
                        disabled={pagination.current <= 1}
                        aria-label="Página anterior"
                    >
                        Anterior
                    </button>
                    <button
                        type="button"
                        className="v2-btn-tonal"
                        onClick={() => goToPage(pagination.current + 1)}
                        disabled={pagination.current >= totalPages}
                        aria-label="Página siguiente"
                    >
                        Siguiente
                    </button>
                </div>
            </div>
        </div>
    );
};

export default V2AdminPreguntas;
