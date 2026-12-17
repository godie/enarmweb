import { useState, useEffect, useCallback } from 'react';
import { Link, useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import V2AdminToolbar, { V2TableFooter } from '../components/V2AdminToolbar';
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
    const [search, setSearch] = useState('');
    const [pageSize, setPageSize] = useState(10);

    useEffect(() => {
        let active = true;
        ExamService.loadCategories()
            .then((res) => {
                if (active) setCategories(Array.isArray(res.data) ? res.data : []);
            })
            .catch(() => {});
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
            });
            const data = response.data || {};
            const list = Array.isArray(data.clinical_cases) ? data.clinical_cases : [];
            const perPage = Number(data.per_page) > 0 ? Number(data.per_page) : (list.length || 1);
            const total = Number(data.total_entries) || 0;
            const current = Number(data.current_page) || currentPage;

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
            setPagination({ current, perPage, total });
        } catch (err) {
            console.error('Error loading clinical cases:', err);
            setCasos([]);
            setQuestionCounts({});
            setError('No se pudieron cargar los casos clínicos.');
        } finally {
            setLoading(false);
        }
    }, [currentPage, search, pageSize]);

    useEffect(() => {
        loadCasos();
    }, [loadCasos]);

    const categoryMap = new Map(categories.map((cat) => [String(cat.id), cat.name]));
    const totalPages = pagination.perPage > 0
        ? Math.max(1, Math.ceil(pagination.total / pagination.perPage))
        : 1;
    const currentPageSize = pagination.perPage || pageSize;
    const currentPageSizeOptions = Array.from(new Set([10, 20, 50, currentPageSize])).sort((a, b) => a - b);

    const goToPage = (target) => {
        if (target < 1 || target > totalPages || target === pagination.current) return;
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

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                    <button className="v2-btn-tonal v2-mt-12" onClick={loadCasos}>
                        Reintentar
                    </button>
                </div>
            )}

            <V2AdminToolbar
                searchLabel="Buscar caso"
                searchPlaceholder="Nombre del caso"
                searchValue={search}
                onSearchChange={handleSearchChange}
                pageSize={currentPageSize}
                onPageSizeChange={handlePageSizeChange}
                pageSizeOptions={currentPageSizeOptions}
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
                                                <Link
                                                    to={`/admin/edit/caso/${caso.id}`}
                                                    className="v2-btn-icon-lg"
                                                    aria-label={`Editar caso ${caso.name}`}
                                                    title="Editar Caso clínico"
                                                >
                                                    <i className="material-icons" aria-hidden="true">edit</i>
                                                </Link>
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
                start={pagination.total === 0 ? 0 : (pagination.current - 1) * currentPageSize + 1}
                end={Math.min(pagination.current * currentPageSize, pagination.total)}
                total={pagination.total}
                itemLabel="casos"
            />

            <div className="v2-flex v2-flex-wrap v2-flex-align-center v2-justify-between v2-gap-8 v2-mt-16">
                <span className="v2-label-medium v2-opacity-70">
                    Página {pagination.current} de {totalPages} · {pagination.total} casos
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

export default V2AdminCasos;
