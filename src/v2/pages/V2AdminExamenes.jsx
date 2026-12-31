import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';
import { showSnackbar } from '../../services/feedbackBus';
import V2RowActions from '../components/V2RowActions';
import V2AdminToolbar, { V2TableFooter } from '../components/V2AdminToolbar';
import V2AlertBanner from '../components/V2AlertBanner';
import { getPageRange, getPageSizeOptions, getTotalPages, paginateLocalList, parsePaginationEnvelope } from '../utils/pagination';
import '../styles/v2-theme.css';

const getExamQuestionCount = (exam) => {
    const count = exam?.questions_count;
    if (typeof count === 'number' && Number.isInteger(count) && count >= 0) return count;
    if (Array.isArray(exam?.exam_questions)) return exam.exam_questions.length;
    return 0;
};

const V2AdminExamenes = () => {
    const history = useHistory();
    const [exams, setExams] = useState([]);
    const [categories, setCategories] = useState([]);
    const [filters, setFilters] = useState({ text: '', categoryId: '', status: '' });
    const [resetKey, setResetKey] = useState(0);
    const [pageSize, setPageSize] = useState(10);
    const [page, setPage] = useState(1);
    const [pagination, setPagination] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const hasLoadedRef = useRef(false);
    const requestIdRef = useRef(0);

    const hasTextSearch = filters.text.trim().length > 0;
    const hasLocalFilter = hasTextSearch || Boolean(filters.status);
    const hasActiveFilters = hasLocalFilter || Boolean(filters.categoryId);
    const fetchPage = hasLocalFilter ? null : page;

    const loadExams = useCallback(async (showLoader = true) => {
        const reqId = ++requestIdRef.current;
        if (showLoader) setLoading(true);
        setError(null);
        try {
            const categoryParam = filters.categoryId || undefined;
            const response = fetchPage !== null
                ? await ExamService.getExams(fetchPage, categoryParam, pageSize)
                : await ExamService.getExams(undefined, categoryParam);
            if (reqId !== requestIdRef.current) return;

            const data = response.data;
            if (fetchPage !== null && data && !Array.isArray(data) && Array.isArray(data.exams)) {
                const list = data.exams;
                const parsedTotal = Number(data.total_entries);
                const fallbackTotal = Number.isFinite(parsedTotal) ? parsedTotal : list.length;
                setExams(list);
                setPagination(parsePaginationEnvelope(data, {
                    fallbackPage: fetchPage,
                    fallbackPerPage: pageSize,
                    fallbackTotal,
                }));
            } else {
                const list = Array.isArray(data) ? data : (Array.isArray(data?.exams) ? data.exams : []);
                setExams(list);
                setPagination(null);
            }
            hasLoadedRef.current = true;
        } catch (err) {
            if (reqId !== requestIdRef.current) return;
            console.error('Error loading exams:', err);
            setExams([]);
            setPagination(null);
            setError('No se pudieron cargar los exámenes.');
        } finally {
            if (reqId === requestIdRef.current && showLoader) setLoading(false);
        }
    }, [fetchPage, pageSize, filters.categoryId]);

    useEffect(() => {
        loadExams(!hasLoadedRef.current);
    }, [loadExams]);

    useEffect(() => {
        let active = true;
        ExamService.loadCategories()
            .then((res) => {
                if (active) setCategories(Array.isArray(res.data) ? res.data : []);
            })
            .catch(() => {
                if (active) {
                    showSnackbar('No se pudieron cargar las especialidades. Inténtalo de nuevo.', { variant: 'error' });
                }
            });
        return () => { active = false; };
    }, []);

    const handleDelete = async (exam) => {
        const confirmed = await confirmDialog(
            '¿Eliminar Examen?',
            `¿Estás seguro de que deseas eliminar ${exam.name}?`
        );
        if (!confirmed) return;
        setError(null);
        setSuccessMessage(null);
        setDeletingId(exam.id);
        try {
            await ExamService.deleteExam(exam.id);
            if (pagination) {
                if (exams.length === 1 && page > 1) {
                    setPage((prev) => Math.max(1, prev - 1));
                } else if (pagination.total > safePage * currentPageSize) {
                    await loadExams(false);
                } else {
                    setExams((prev) => prev.filter((item) => item.id !== exam.id));
                    setPagination((prev) => (prev ? { ...prev, total: Math.max(0, prev.total - 1) } : prev));
                }
            } else {
                setExams((prev) => prev.filter((item) => item.id !== exam.id));
                const nextTotalPages = getTotalPages(Math.max(0, filteredExams.length - 1), pageSize);
                setPage((prev) => Math.min(prev, nextTotalPages));
            }
            setSuccessMessage('Examen eliminado correctamente.');
        } catch (err) {
            console.error('Error deleting exam:', err);
            setError('No se pudo eliminar el examen.');
        } finally {
            setDeletingId(null);
        }
    };

    const categoryMap = useMemo(
        () => new Map(categories.map((category) => [String(category.id), category.name])),
        [categories]
    );

    const handleClearFilters = () => {
        setFilters({ text: '', categoryId: '', status: '' });
        setPage(1);
        setResetKey((prev) => prev + 1);
    };

    const filteredExams = useMemo(() => {
        if (pagination && !hasLocalFilter) return exams;
        const term = filters.text.trim().toLowerCase();
        return exams.filter((exam) => {
            const matchesText = !term
                || String(exam.name || '').toLowerCase().includes(term)
                || String(exam.description || '').toLowerCase().includes(term);
            const matchesCategory = !filters.categoryId || String(exam.category_id) === String(filters.categoryId);
            const isActive = exam.active !== false;
            const matchesStatus = !filters.status
                || (filters.status === 'active' && isActive)
                || (filters.status === 'inactive' && !isActive);
            return matchesText && matchesCategory && matchesStatus;
        });
    }, [exams, filters, pagination, hasLocalFilter]);

    const localResult = pagination ? null : paginateLocalList(filteredExams, page, pageSize);
    const currentPageSize = pagination?.perPage || pageSize;
    const currentPageSizeOptions = getPageSizeOptions(currentPageSize);
    const totalPages = pagination
        ? getTotalPages(pagination.total, currentPageSize)
        : localResult.pagination.totalPages;
    const safePage = pagination
        ? Math.min(pagination.current, totalPages)
        : localResult.pagination.current;
    const visibleExams = pagination ? filteredExams : localResult.items;
    const footerTotal = pagination ? pagination.total : localResult.pagination.total;
    const { start: footerStart } = visibleExams.length === 0
        ? { start: 0 }
        : getPageRange({
            current: safePage,
            perPage: currentPageSize,
            total: footerTotal,
        });
    const footerEnd = footerStart === 0
        ? 0
        : Math.min(footerStart - 1 + visibleExams.length, footerTotal);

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

            {successMessage && (
                <V2AlertBanner
                    variant="success"
                    message={successMessage}
                    onDismiss={() => setSuccessMessage(null)}
                    className="v2-mb-24"
                />
            )}

            {error && (
                <V2AlertBanner
                    variant="error"
                    message={error}
                    onRetry={() => loadExams()}
                    className="v2-mb-24"
                />
            )}

            <V2AdminToolbar
                searchLabel="Buscar examen"
                searchPlaceholder="Nombre o descripción"
                searchValue={filters.text}
                onSearchChange={(text) => {
                    setFilters((prev) => ({ ...prev, text }));
                    setPage(1);
                }}
                filters={[
                    {
                        id: 'exam-filter-category',
                        label: 'Especialidad',
                        value: filters.categoryId,
                        onChange: (event) => {
                            setFilters((prev) => ({ ...prev, categoryId: event.target.value }));
                            setPage(1);
                        },
                        options: [
                            { value: '', label: 'Todas' },
                            ...categories.map((category) => ({ value: String(category.id), label: category.name })),
                        ],
                    },
                    {
                        id: 'exam-filter-status',
                        label: 'Estado',
                        value: filters.status,
                        onChange: (event) => {
                            setFilters((prev) => ({ ...prev, status: event.target.value }));
                            setPage(1);
                        },
                        options: [
                            { value: '', label: 'Todos' },
                            { value: 'active', label: 'Activo' },
                            { value: 'inactive', label: 'Inactivo' },
                        ],
                    },
                ]}
                pageSize={currentPageSize}
                onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                }}
                pageSizeOptions={currentPageSizeOptions}
                resetKey={resetKey}
                idPrefix="exam"
            />

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <div className="v2-table-wrap">
                    <table className="v2-table">
                        <thead className="v2-bg-surface-variant">
                            <tr>
                                <th className="v2-label-medium v2-px-16 v2-py-16">Nombre</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16">Descripción</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16 v2-text-nowrap">Preguntas</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16 v2-text-nowrap">Especialidad</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16 v2-text-nowrap">Estado</th>
                                <th className="v2-label-medium v2-px-16 v2-py-16 v2-text-right v2-text-nowrap">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {visibleExams.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">
                                            {exams.length === 0 && !hasActiveFilters
                                                ? 'No hay exámenes configurados'
                                                : 'No se encontraron exámenes con los filtros actuales.'}
                                        </p>
                                        {hasActiveFilters && (
                                            <button
                                                type="button"
                                                className="v2-btn-tonal v2-btn-sm v2-mt-12"
                                                onClick={handleClearFilters}
                                            >
                                                Limpiar filtros
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ) : (
                                visibleExams.map((exam) => {
                                    const isActive = exam.active !== false;
                                    return (
                                        <tr key={exam.id}>
                                            <td className="v2-body-medium v2-px-16 v2-py-16">{exam.name}</td>
                                            <td className="v2-body-medium v2-px-16 v2-py-16">{exam.description || 'Sin descripción'}</td>
                                            <td className="v2-body-medium v2-px-16 v2-py-16 v2-text-nowrap">
                                                {getExamQuestionCount(exam)}
                                            </td>
                                            <td className="v2-body-medium v2-px-16 v2-py-16 v2-text-nowrap">
                                                {categoryMap.get(String(exam.category_id)) || 'Sin especialidad'}
                                            </td>
                                            <td className="v2-body-medium v2-px-16 v2-py-16 v2-text-nowrap">
                                                <span className={`v2-badge ${isActive ? 'v2-badge-primary' : 'v2-badge-secondary'}`}>
                                                    {isActive ? 'Activo' : 'Inactivo'}
                                                </span>
                                            </td>
                                            <td className="v2-text-right v2-px-16 v2-py-16 v2-text-nowrap">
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
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
            <V2TableFooter
                start={footerStart}
                end={footerEnd}
                total={footerTotal}
                itemLabel="exámenes"
                page={safePage}
                totalPages={totalPages}
                onPageChange={setPage}
            />
        </div>
    );
};

export default V2AdminExamenes;
