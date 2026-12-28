import { useState, useEffect, useCallback, useMemo } from 'react';
import { useHistory } from 'react-router-dom';
import AchievementService from '../../services/AchievementService';
import { confirmDialog } from '../../services/AlertService';
import { retryOnce } from '../utils/retryOnce';
import V2AdminToolbar, { V2TableFooter } from '../components/V2AdminToolbar';
import V2RowActions from '../components/V2RowActions';
import V2AlertBanner from '../components/V2AlertBanner';
import '../styles/v2-theme.css';

// Stitch: "Admin Achievements Management Desktop View" (generado 2026-12-15).
const V2AdminLogros = () => {
    const history = useHistory();
    const [logros, setLogros] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [search, setSearch] = useState('');
    const [resetKey, setResetKey] = useState(0);
    const [pageSize, setPageSize] = useState(10);
    const [page, setPage] = useState(1);
    const [iconFilter, setIconFilter] = useState('');
    const [deletingId, setDeletingId] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await retryOnce(() => AchievementService.getAchievements());
            setLogros(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            console.error('Error fetching logros', err?.response?.status ?? 'sin estado');
            setError("No se pudieron cargar los logros.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        return logros.filter((item) => {
            const matchesText = !term
                || String(item.name || '').toLowerCase().includes(term)
                || String(item.description || '').toLowerCase().includes(term);
            const hasIcon = Boolean(item.icon_url);
            const matchesIcon = !iconFilter
                || (iconFilter === 'with' && hasIcon)
                || (iconFilter === 'without' && !hasIcon);
            return matchesText && matchesIcon;
        });
    }, [logros, search, iconFilter]);
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const startIndex = (safePage - 1) * pageSize;
    const visible = filtered.slice(startIndex, startIndex + pageSize);
    const footerStart = filtered.length === 0 ? 0 : startIndex + 1;
    const footerEnd = startIndex + visible.length;

    const hasActiveFilters = Boolean(search.trim() || iconFilter);

    const handleClearFilters = () => {
        setSearch('');
        setIconFilter('');
        setPage(1);
        setResetKey((prev) => prev + 1);
    };

    const onDelete = async (logro) => {
        const confirmed = await confirmDialog(
            'Eliminar logro',
            `¿Deseas eliminar el logro "${logro.name}"? Esta acción no se puede deshacer.`
        );
        if (!confirmed) return;
        setError(null);
        setSuccessMessage(null);
        setDeletingId(logro.id);
        try {
            await AchievementService.deleteAchievement(logro.id);
            setLogros((prev) => prev.filter((l) => l.id !== logro.id));
            const nextTotalPages = Math.max(1, Math.ceil(Math.max(0, filtered.length - 1) / pageSize));
            setPage((prev) => Math.min(prev, nextTotalPages));
            setSuccessMessage('Logro eliminado correctamente.');
        } catch (err) {
            console.error('Error deleting logro', err?.response?.status ?? 'sin estado');
            setError("No se pudo eliminar el logro.");
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className="v2-page-container" aria-live="polite" aria-busy={loading}>
            <header className='v2-page-header-back'>
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label='Volver al panel'>
                    <i className="material-icons">arrow_back</i>
                </button>
                <h1 className="v2-headline-small">Gestión de Logros</h1>
            </header>

            <div className="v2-flex v2-gap-12 v2-mb-24">
                <button className="v2-btn-filled" onClick={() => history.push('/admin/logros/new')}>
                    <i className="material-icons">emoji_events</i> Agregar un nuevo logro
                </button>
            </div>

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
                    onRetry={load}
                    className="v2-mb-24"
                />
            )}

            <V2AdminToolbar
                searchLabel="Buscar logro"
                searchPlaceholder="Nombre o descripción"
                searchValue={search}
                onSearchChange={(value) => {
                    setSearch(value);
                    setPage(1);
                }}
                filters={[{
                    id: 'logro-filter-icon',
                    label: 'Icono',
                    value: iconFilter,
                    onChange: (event) => {
                        setIconFilter(event.target.value);
                        setPage(1);
                    },
                    options: [
                        { value: '', label: 'Todos' },
                        { value: 'with', label: 'Con icono' },
                        { value: 'without', label: 'Sin icono' },
                    ],
                }]}
                pageSize={pageSize}
                onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                }}
                resetKey={resetKey}
                idPrefix="logro"
            />

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <div className="v2-table-wrap">
                    <table className="v2-table">
                        <thead className="v2-bg-surface-variant">
                            <tr>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Nombre</th>
                                <th className="v2-label-medium">Descripción</th>
                                <th className="v2-label-medium">Puntos</th>
                                <th className="v2-label-medium v2-text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan="4" className="v2-text-center v2-p-40" role="status" aria-label="Cargando logros">Cargando…</td></tr>
                            ) : visible.length === 0 ? (
                                <tr>
                                    <td colSpan="4" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">
                                            {logros.length === 0 ? 'No hay logros configurados.' : 'No se encontraron logros.'}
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
                            ) : visible.map((logro) => (
                                <tr key={logro.id}>
                                    <td className="v2-body-medium v2-px-24">{logro.name}</td>
                                    <td className="v2-body-medium">{logro.description}</td>
                                    <td className="v2-body-medium">{logro.points}</td>
                                    <td className="v2-text-right v2-px-24">
                                        <V2RowActions
                                            actions={[
                                                {
                                                    key: 'edit',
                                                    label: `Editar logro ${logro.name}`,
                                                    icon: 'edit',
                                                    to: `/admin/logros/edit/${logro.id}`,
                                                },
                                                {
                                                    key: 'delete',
                                                    label: `Eliminar logro ${logro.name}`,
                                                    icon: 'delete',
                                                    danger: true,
                                                    onClick: () => onDelete(logro),
                                                    disabled: deletingId === logro.id,
                                                },
                                            ]}
                                        />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
            <V2TableFooter
                start={footerStart}
                end={footerEnd}
                total={filtered.length}
                itemLabel="logros"
                page={safePage}
                totalPages={totalPages}
                onPageChange={setPage}
            />
        </div>
    );
};

export default V2AdminLogros;
