import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useHistory, useLocation } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';
import V2AdminToolbar, { V2TableFooter } from '../components/V2AdminToolbar';
import V2RowActions from '../components/V2RowActions';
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
    const [search, setSearch] = useState('');
    const [pageSize, setPageSize] = useState(10);
    const [categoryFilter, setCategoryFilter] = useState('');
    const [caseFilter, setCaseFilter] = useState('');
    const allQuestionsRef = useRef(null);

    useEffect(() => {
        let active = true;
        ExamService.loadCategories()
            .then((res) => {
                if (active) setCategories(Array.isArray(res.data) ? res.data : []);
            })
            .catch(() => {});
        return () => { active = false; };
    }, []);

    const loadAllQuestions = useCallback(async () => {
        if (allQuestionsRef.current) return allQuestionsRef.current;
        const firstResponse = await ExamService.getAllQuestions({ page: 1, per_page: 100 });
        const firstData = firstResponse.data || {};
        let all = Array.isArray(firstData.questions) ? firstData.questions : [];
        const perPage = Number(firstData.per_page) > 0 ? Number(firstData.per_page) : 100;
        const total = Number(firstData.total_entries) || all.length;
        const totalPages = Math.max(1, Math.ceil(total / perPage));
        if (totalPages > 1) {
            const rest = await Promise.all(
                Array.from({ length: totalPages - 1 }, (_, index) =>
                    ExamService.getAllQuestions({ page: index + 2, per_page: perPage })
                        .then((res) => (Array.isArray(res.data?.questions) ? res.data.questions : []))
                )
            );
            rest.forEach((pageItems) => { all = all.concat(pageItems); });
        }
        allQuestionsRef.current = all;
        return all;
    }, []);

    const loadPreguntas = useCallback(async (showLoader = true) => {
        if (showLoader) setLoading(true);
        setError(null);
        try {
            const term = search.trim().toLowerCase();
            const hasFilters = Boolean(term || categoryFilter || caseFilter);

            if (hasFilters) {
                const all = await loadAllQuestions();
                const effectiveCategoryId = (question) => String(
                    question.clinical_case
                        ? (question.clinical_case.category_id ?? question.clinical_case.category?.id ?? '')
                        : (question.category_id ?? question.category?.id ?? '')
                );
                const filtered = all.filter((question) => {
                    const matchesText = !term || String(question.text || '').toLowerCase().includes(term);
                    const matchesCategory = !categoryFilter || effectiveCategoryId(question) === String(categoryFilter);
                    const hasCase = Boolean(question.clinical_case_id);
                    const matchesCase = !caseFilter
                        || (caseFilter === 'with' && hasCase)
                        || (caseFilter === 'without' && !hasCase);
                    return matchesText && matchesCategory && matchesCase;
                });
                const localTotalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
                const localPage = Math.min(Math.max(1, queryPage), localTotalPages);
                const startIndex = (localPage - 1) * pageSize;
                setPreguntas(filtered.slice(startIndex, startIndex + pageSize));
                setPagination({ current: localPage, perPage: pageSize, total: filtered.length });
                return;
            }

            const params = { page: queryPage, per_page: pageSize };
            const response = await ExamService.getAllQuestions(params);
            const data = response.data || {};
            const list = Array.isArray(data) ? data : (Array.isArray(data.questions) ? data.questions : []);
            const perPage = Number(data.per_page) > 0 ? Number(data.per_page) : pageSize;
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
    }, [queryPage, search, pageSize, categoryFilter, caseFilter, loadAllQuestions]);

    useEffect(() => {
        loadPreguntas();
    }, [loadPreguntas]);

    const categoryMap = new Map(categories.map((cat) => [String(cat.id), cat.name]));
    const totalPages = pagination.perPage > 0
        ? Math.max(1, Math.ceil(pagination.total / pagination.perPage))
        : 1;
    const currentPageSize = pagination.perPage || pageSize;
    const currentPageSizeOptions = Array.from(new Set([10, 20, 50, currentPageSize])).sort((a, b) => a - b);

    const goToPage = (target) => {
        if (target < 1 || target > totalPages || target === pagination.current) return;
        history.push(`/admin/questions?page=${target}`);
    };

    const handleSearchChange = (value) => {
        if (queryPage !== 1) history.push('/admin/questions?page=1');
        setSearch(value);
    };

    const handlePageSizeChange = (value) => {
        if (queryPage !== 1) history.push('/admin/questions?page=1');
        setPageSize(value);
    };

    const applyFilter = (setter, value) => {
        if (queryPage !== 1) history.push('/admin/questions?page=1');
        setter(value);
    };

    const effectiveCategory = (question) => {
        if (question.clinical_case) {
            return {
                id: question.clinical_case.category_id ?? question.clinical_case.category?.id,
                name: question.clinical_case.category?.name || categoryMap.get(String(question.clinical_case.category_id ?? question.clinical_case.category?.id ?? '')),
            };
        }
        return {
            id: question.category_id ?? question.category?.id,
            name: question.category?.name || categoryMap.get(String(question.category_id ?? question.category?.id ?? '')),
        };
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
            allQuestionsRef.current = null;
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

            <V2AdminToolbar
                searchLabel="Buscar pregunta"
                searchPlaceholder="Texto de la pregunta"
                searchValue={search}
                onSearchChange={handleSearchChange}
                filters={[
                    {
                        id: 'question-filter-category',
                        label: 'Especialidad',
                        value: categoryFilter,
                        onChange: (event) => applyFilter(setCategoryFilter, event.target.value),
                        options: [
                            { value: '', label: 'Todas' },
                            ...categories.map((category) => ({ value: String(category.id), label: category.name })),
                        ],
                    },
                    {
                        id: 'question-filter-case',
                        label: 'Caso clínico',
                        value: caseFilter,
                        onChange: (event) => applyFilter(setCaseFilter, event.target.value),
                        options: [
                            { value: '', label: 'Todas' },
                            { value: 'with', label: 'Con caso' },
                            { value: 'without', label: 'Sin caso' },
                        ],
                    },
                ]}
                pageSize={currentPageSize}
                onPageSizeChange={handlePageSizeChange}
                pageSizeOptions={currentPageSizeOptions}
                idPrefix="question"
            />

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
                                            <div>{effectiveCategory(question).name || 'Sin especialidad'}</div>
                                            {question.clinical_case_id && (
                                                <span className="v2-label-small v2-opacity-70">
                                                    Heredada del caso {question.clinical_case?.name || `#${question.clinical_case_id}`}
                                                </span>
                                            )}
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
                                            <V2RowActions
                                                actions={[
                                                    {
                                                        key: 'view',
                                                        label: `Ver pregunta ${question.id}`,
                                                        icon: 'visibility',
                                                        to: `/admin/questions/${question.id}`,
                                                    },
                                                    {
                                                        key: 'edit',
                                                        label: `Editar pregunta ${question.id}`,
                                                        icon: 'edit',
                                                        to: `/admin/questions/${question.id}/edit`,
                                                    },
                                                    {
                                                        key: 'delete',
                                                        label: `Eliminar pregunta ${question.id}`,
                                                        icon: 'delete',
                                                        danger: true,
                                                        onClick: () => handleDelete(question),
                                                        disabled: deletingId === question.id,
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

            <V2TableFooter
                start={pagination.total === 0 ? 0 : (pagination.current - 1) * currentPageSize + 1}
                end={Math.min(pagination.current * currentPageSize, pagination.total)}
                total={pagination.total}
                itemLabel="preguntas"
            />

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
