import { useState, useEffect, useCallback } from 'react';
import { Link, useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';
import { showSnackbar } from '../../services/feedbackBus';
import V2RowActions from '../components/V2RowActions';
import V2AdminToolbar, { V2TableFooter } from '../components/V2AdminToolbar';
import V2AlertBanner from '../components/V2AlertBanner';
import { canNavigateToPage, getPageRange, getPageSizeOptions, getTotalPages, parsePaginationEnvelope } from '../utils/pagination';
import '../styles/v2-theme.css';

const STATUS_LABELS = {
    pending: 'Pendiente',
    published: 'Publicado',
    rejected: 'Rechazado',
};

const V2AdminCasos = () => {
    const history = useHistory();
    const { page: pageParam } = useParams();
    const currentPage = (() => {
        const parsed = parseInt(pageParam, 10);
        return !isNaN(parsed) && parsed > 0 ? parsed : 1;
    })();

    const [casos, setCasos] = useState([]);
    const [questionCounts, setQuestionCounts] = useState({});
    const [categories, setCategories] = useState([]);
    const [pagination, setPagination] = useState({ current: currentPage, perPage: 0, total: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [search, setSearch] = useState('');
    const [resetKey, setResetKey] = useState(0);
    const [pageSize, setPageSize] = useState(10);
    const [categoryFilter, setCategoryFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [deletingId, setDeletingId] = useState(null);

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

    const loadCasos = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const term = search.trim();
            const response = await ExamService.getClinicalCases(currentPage, {
                per_page: pageSize,
                ...(term ? { q: term } : {}),
                ...(categoryFilter ? { category_id: categoryFilter } : {}),
                ...(statusFilter ? { status: statusFilter } : {}),
            });
            const data = response.data || {};
            const list = Array.isArray(data.clinical_cases) ? data.clinical_cases : [];
            const nextPagination = parsePaginationEnvelope(data, { fallbackPage: currentPage, fallbackPerPage: list.length || 1, fallbackTotal: 0 });

            // El índice no incluye preguntas: se consulta el detalle para el conteo real.
            const counts = {};
            await Promise.all(list.map(async (caso) => {
                if (Array.isArray(caso.questions)) {
                    counts[caso.id] = caso.questions.length;
                    return;
                }
                if (typeof caso.questions_count === 'number') {
                    counts[caso.id] = caso.questions_count;
                    return;
                }
                try {
                    const detail = await ExamService.getCaso(caso.id);
                    counts[caso.id] = Array.isArray(detail.data?.questions) ? detail.data.questions.length : null;
                } catch {
                    counts[caso.id] = null;
                }
            }));

            setCasos(list);
            setQuestionCounts(counts);
            setPagination(nextPagination);
        } catch (err) {
            console.error('Error loading clinical cases:', err);
            setCasos([]);
            setQuestionCounts({});
            setError('No se pudieron cargar los casos clínicos.');
        } finally {
            setLoading(false);
        }
    }, [currentPage, search, pageSize, categoryFilter, statusFilter]);

    useEffect(() => {
        loadCasos();
    }, [loadCasos]);

    const categoryMap = new Map(categories.map((cat) => [String(cat.id), cat.name]));
    const totalPages = getTotalPages(pagination.total, pagination.perPage);
    const currentPageSize = pagination.perPage || pageSize;
    const currentPageSizeOptions = getPageSizeOptions(currentPageSize);
    const footerRange = getPageRange({ current: pagination.current, perPage: currentPageSize, total: pagination.total });

    const goToPage = (target) => {
        if (!canNavigateToPage(target, totalPages, pagination.current)) return;
        history.push(`/admin/casos/${target}`);
    };

    const handleSearchChange = (value) => {
        const targetPage = value.trim() ? 1 : pagination.current;
        if (targetPage !== pagination.current) history.push(`/admin/casos/${targetPage}`);
        setSearch(value);
    };

    const handlePageSizeChange = (value) => {
        if (pagination.current !== 1) history.push('/admin/casos/1');
        setPageSize(value);
    };

    const applyFilter = (setter, value) => {
        if (pagination.current !== 1) history.push('/admin/casos/1');
        setter(value);
    };

    const hasActiveFilters = Boolean(search.trim() || categoryFilter || statusFilter);

    const handleClearFilters = () => {
        if (pagination.current !== 1) history.push('/admin/casos/1');
        setSearch('');
        setCategoryFilter('');
        setStatusFilter('');
        setResetKey((prev) => prev + 1);
    };

    const handleDelete = async (caso) => {
        const confirmed = await confirmDialog(
            'Eliminar caso clínico',
            `¿Seguro que deseas eliminar ${caso.name}? Esta acción no se puede deshacer.`
        );
        if (!confirmed) return;
        setError(null);
        setSuccessMessage(null);
        setDeletingId(caso.id);
        try {
            await ExamService.deleteClinicalCase(caso.id);
            if (casos.length === 1 && pagination.current > 1) {
                history.push(`/admin/casos/${pagination.current - 1}`);
            } else {
                setCasos((prev) => prev.filter((item) => item.id !== caso.id));
                setPagination((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
            }
            setSuccessMessage('Caso clínico eliminado correctamente.');
        } catch (err) {
            console.error('Error deleting clinical case:', err);
            setError('No se pudo eliminar el caso clínico.');
        } finally {
            setDeletingId(null);
        }
    };

    if (loading) {
        return (
            <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando casos clínicos">
                <p className="v2-body-medium v2-opacity-70">Cargando casos clínicos…</p>
            </div>
        );
    }

    return (
        <div className="v2-page-container" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label="Volver al panel">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <h4 className="v2-headline-small v2-m-0">Casos Clínicos ({pagination.total})</h4>
                <Link to="/admin/new/caso" className="v2-btn-filled" style={{ marginLeft: 'auto' }}>
                    <i className="material-icons" aria-hidden="true">add</i>
                    Nuevo caso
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
                    onRetry={loadCasos}
                    className="v2-mb-24"
                />
            )}

            <V2AdminToolbar
                searchLabel="Buscar caso"
                searchPlaceholder="Nombre del caso"
                searchValue={search}
                onSearchChange={handleSearchChange}
                filters={[
                    {
                        id: 'caso-filter-category',
                        label: 'Especialidad',
                        value: categoryFilter,
                        onChange: (event) => applyFilter(setCategoryFilter, event.target.value),
                        options: [
                            { value: '', label: 'Todas' },
                            ...categories.map((category) => ({ value: String(category.id), label: category.name })),
                        ],
                    },
                    {
                        id: 'caso-filter-status',
                        label: 'Estado',
                        value: statusFilter,
                        onChange: (event) => applyFilter(setStatusFilter, event.target.value),
                        options: [
                            { value: '', label: 'Todos' },
                            { value: 'pending', label: 'Pendiente' },
                            { value: 'published', label: 'Publicado' },
                            { value: 'rejected', label: 'Rechazado' },
                        ],
                    },
                ]}
                pageSize={currentPageSize}
                onPageSizeChange={handlePageSizeChange}
                pageSizeOptions={currentPageSizeOptions}
                resetKey={resetKey}
                idPrefix="caso"
            />

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <div className="v2-table-wrap">
                    <table className="v2-table">
                        <thead className="v2-bg-surface-variant">
                            <tr>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Nombre</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Especialidad</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Estado</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Preguntas</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16 v2-text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {casos.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">No se encontraron casos clínicos.</p>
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
                                casos.map((caso) => {
                                    const count = questionCounts[caso.id];
                                    return (
                                        <tr key={caso.id}>
                                            <td className="v2-body-medium v2-px-24 v2-py-16">{caso.name}</td>
                                            <td className="v2-body-medium v2-px-24 v2-py-16">
                                                {categoryMap.get(String(caso.category_id)) || 'Sin especialidad'}
                                            </td>
                                            <td className="v2-body-medium v2-px-24 v2-py-16">
                                                <span className="v2-badge">{STATUS_LABELS[caso.status] || caso.status}</span>
                                            </td>
                                            <td className="v2-body-medium v2-px-24 v2-py-16">
                                                {typeof count === 'number' ? count : '—'}
                                            </td>
                                            <td className="v2-text-right v2-px-24 v2-py-16">
                                                <V2RowActions
                                                    actions={[
                                                        {
                                                            key: 'view',
                                                            label: `Ver caso ${caso.name}`,
                                                            icon: 'visibility',
                                                            to: `/admin/casos/ver/${caso.id}`,
                                                        },
                                                        {
                                                            key: 'edit',
                                                            label: `Editar caso ${caso.name}`,
                                                            icon: 'edit',
                                                            to: `/admin/edit/caso/${caso.id}`,
                                                        },
                                                        {
                                                            key: 'delete',
                                                            label: `Eliminar caso ${caso.name}`,
                                                            icon: 'delete',
                                                            danger: true,
                                                            onClick: () => handleDelete(caso),
                                                            disabled: deletingId === caso.id,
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
                start={footerRange.start}
                end={footerRange.end}
                total={pagination.total}
                itemLabel="casos"
                page={pagination.current}
                totalPages={totalPages}
                onPageChange={goToPage}
            />
        </div>
    );
};

export default V2AdminCasos;
