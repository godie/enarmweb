import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';
import V2RowActions from '../components/V2RowActions';
import '../styles/v2-theme.css';

const V2AdminExamenes = () => {
    const history = useHistory();
    const [exams, setExams] = useState([]);
    const [categories, setCategories] = useState([]);
    const [filters, setFilters] = useState({ text: '', categoryId: '' });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [deletingId, setDeletingId] = useState(null);

    const loadExams = useCallback(async (showLoader = true) => {
        if (showLoader) setLoading(true);
        setError(null);
        try {
            const response = await ExamService.getExams();
            setExams(Array.isArray(response.data) ? response.data : []);
        } catch (err) {
            console.error('Error loading exams:', err);
            setExams([]);
            setError('No se pudieron cargar los exámenes.');
        } finally {
            if (showLoader) setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadExams();
    }, [loadExams]);

    useEffect(() => {
        let active = true;
        ExamService.loadCategories()
            .then((res) => {
                if (active) setCategories(Array.isArray(res.data) ? res.data : []);
            })
            .catch(() => {});
        return () => { active = false; };
    }, []);

    const handleDelete = async (exam) => {
        const confirmed = await confirmDialog(
            '¿Eliminar Examen?',
            `¿Estás seguro de que deseas eliminar ${exam.name}?`
        );
        if (!confirmed) return;
        setError(null);
        setDeletingId(exam.id);
        try {
            await ExamService.deleteExam(exam.id);
            setExams((prev) => prev.filter((item) => item.id !== exam.id));
        } catch (err) {
            console.error('Error deleting exam:', err);
            setError('No se pudo eliminar el examen.');
        } finally {
            setDeletingId(null);
        }
    };

    const filteredExams = useMemo(() => {
        const term = filters.text.trim().toLowerCase();
        return exams.filter((exam) => {
            const matchesText = !term
                || String(exam.name || '').toLowerCase().includes(term)
                || String(exam.description || '').toLowerCase().includes(term);
            const matchesCategory = !filters.categoryId || String(exam.category_id) === String(filters.categoryId);
            return matchesText && matchesCategory;
        });
    }, [exams, filters]);

    if (loading) {
        return (
            <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando exámenes">
                <p className="v2-body-medium v2-opacity-70">Cargando exámenes…</p>
            </div>
        );
    }

    return (
        <div className="v2-page-container" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label="Volver al panel">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <h1 className="v2-headline-small v2-m-0">Gestión de Exámenes</h1>
                <Link to="/admin/new/exam" className="v2-btn-filled v2-btn-sm" style={{ marginLeft: 'auto' }}>
                    <i className="material-icons" aria-hidden="true">add</i>
                    Nuevo examen
                </Link>
            </header>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                    <button className="v2-btn-tonal v2-mt-12" onClick={() => loadExams()}>
                        Reintentar
                    </button>
                </div>
            )}

            <div className="v2-flex v2-flex-wrap v2-flex-align-center v2-gap-12 v2-mb-24">
                <div className="v2-form-group v2-flex-1 v2-m-0" style={{ minWidth: '220px' }}>
                    <label htmlFor="exam-search">Buscar examen</label>
                    <input
                        id="exam-search"
                        className="v2-input"
                        type="search"
                        placeholder="Nombre o descripción"
                        value={filters.text}
                        onChange={(event) => setFilters((prev) => ({ ...prev, text: event.target.value }))}
                    />
                </div>
                <div className="v2-form-group v2-m-0" style={{ minWidth: '190px' }}>
                    <label htmlFor="exam-filter-category">Especialidad</label>
                    <select
                        id="exam-filter-category"
                        className="v2-input v2-select"
                        value={filters.categoryId}
                        onChange={(event) => setFilters((prev) => ({ ...prev, categoryId: event.target.value }))}
                    >
                        <option value="">Todas</option>
                        {categories.map((category) => (
                            <option key={category.id} value={String(category.id)}>{category.name}</option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <div className="v2-table-wrap">
                    <table className="v2-table">
                        <thead className="v2-bg-surface-variant">
                            <tr>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Nombre</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Descripción</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Casos Clínicos</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16 v2-text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredExams.length === 0 ? (
                                <tr>
                                    <td colSpan="4" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">
                                            {exams.length === 0 ? 'No hay exámenes configurados' : 'No se encontraron exámenes con los filtros actuales.'}
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                filteredExams.map((exam) => (
                                    <tr key={exam.id}>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">{exam.name}</td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">{exam.description || 'Sin descripción'}</td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            {Array.isArray(exam.exam_questions) ? exam.exam_questions.length : 0}
                                        </td>
                                        <td className="v2-text-right v2-px-24 v2-py-16">
                                            <V2RowActions
                                                actions={[
                                                    {
                                                        key: 'edit',
                                                        label: `Editar examen ${exam.name}`,
                                                        icon: 'edit',
                                                        to: `/admin/edit/exam/${exam.id}`,
                                                    },
                                                    {
                                                        key: 'delete',
                                                        label: `Eliminar examen ${exam.name}`,
                                                        icon: 'delete',
                                                        danger: true,
                                                        onClick: () => handleDelete(exam),
                                                        disabled: deletingId === exam.id,
                                                    },
                                                ]}
                                            />
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default V2AdminExamenes;
