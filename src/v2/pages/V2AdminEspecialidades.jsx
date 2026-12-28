import { useState, useEffect, useCallback, useMemo } from 'react';
import { useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import CategoryAdminService from '../../services/CategoryAdminService';
import { getErrorMessage } from '../utils/errorMessages';
import V2AdminToolbar, { V2TableFooter } from '../components/V2AdminToolbar';
import V2RowActions from '../components/V2RowActions';
import V2AdminPasswordDialog from '../components/V2AdminPasswordDialog';
import V2AlertBanner from '../components/V2AlertBanner';
import '../styles/v2-theme.css';

// Stitch: "Specialty Management Admin View".
const V2AdminEspecialidades = () => {
    const history = useHistory();
    const [especialidades, setEspecialidades] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const [successMessage, setSuccessMessage] = useState(null);
    const [search, setSearch] = useState('');
    const [resetKey, setResetKey] = useState(0);
    const [pageSize, setPageSize] = useState(10);
    const [page, setPage] = useState(1);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deletePassword, setDeletePassword] = useState('');
    const [deleteError, setDeleteError] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const loadCategories = useCallback(async ({ showLoader = true, notifySuccess = false } = {}) => {
        if (showLoader) {
            setLoading(true);
        } else {
            setRefreshing(true);
        }
        setError(null);
        if (notifySuccess) setSuccessMessage(null);
        try {
            const res = await ExamService.loadCategories();
            setEspecialidades(Array.isArray(res.data) ? res.data : []);
            if (notifySuccess) {
                setSuccessMessage('Especialidades actualizadas correctamente.');
            }
        } catch (err) {
            console.error("Error fetching especialidades:", err?.response?.status ?? err?.message);
            setError("No se pudieron cargar las especialidades.");
        } finally {
            if (showLoader) {
                setLoading(false);
            } else {
                setRefreshing(false);
            }
        }
    }, []);

    useEffect(() => {
        loadCategories({ showLoader: true, notifySuccess: false });
    }, [loadCategories]);

    const openDelete = (especialidad) => {
        setDeleteTarget(especialidad);
        setDeletePassword('');
        setDeleteError(null);
    };

    const closeDelete = () => {
        if (deleting) return;
        setDeleteTarget(null);
        setDeletePassword('');
        setDeleteError(null);
    };

    const handleDeleteConfirm = async () => {
        if (!deletePassword) {
            setDeleteError('Ingresa tu contraseña de administrador.');
            return;
        }
        setDeleteError(null);
        setSuccessMessage(null);
        setDeleting(true);
        try {
            await CategoryAdminService.deleteCategory(deleteTarget.id, deletePassword);
            setEspecialidades((prev) => prev.filter((item) => item.id !== deleteTarget.id));
            const nextTotalPages = Math.max(1, Math.ceil(Math.max(0, filtered.length - 1) / pageSize));
            setPage((prev) => Math.min(prev, nextTotalPages));
            setDeleteTarget(null);
            setDeletePassword('');
            setSuccessMessage('Especialidad eliminada correctamente.');
        } catch (err) {
            console.error("Error deleting especialidad:", err?.response?.status ?? err?.message);
            const status = err.response?.status;
            if (status === 401 || status === 403) {
                setDeleteError('Contraseña de administrador incorrecta.');
            } else {
                setError(getErrorMessage(err, 'No se pudo eliminar la especialidad.'));
                setDeleteTarget(null);
                setDeletePassword('');
            }
        } finally {
            setDeleting(false);
        }
    };

    const hasActiveFilters = Boolean(search.trim());

    const handleClearFilters = () => {
        setSearch('');
        setPage(1);
        setResetKey((prev) => prev + 1);
    };

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return especialidades;
        return especialidades.filter((item) =>
            String(item.name || '').toLowerCase().includes(term) ||
            String(item.description || '').toLowerCase().includes(term)
        );
    }, [especialidades, search]);
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const startIndex = (safePage - 1) * pageSize;
    const visible = filtered.slice(startIndex, startIndex + pageSize);
    const footerStart = filtered.length === 0 ? 0 : startIndex + 1;
    const footerEnd = startIndex + visible.length;

    return (
        <div className="v2-page-container" aria-live="polite" aria-busy={loading}>
            <header className='v2-page-header-back'>
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label='Volver al panel'>
                    <i className="material-icons">arrow_back</i>
                </button>
                <h1 className="v2-headline-small">Especialidades</h1>
            </header>

            <div className="v2-flex v2-gap-12 v2-mb-24">
                <button
                    type="button"
                    className="v2-btn-tonal"
                    onClick={() => loadCategories({ showLoader: false, notifySuccess: true })}
                    disabled={refreshing}
                >
                    <i className="material-icons" aria-hidden="true">refresh</i> {refreshing ? 'Actualizando…' : 'Actualizar'}
                </button>
                <button type="button" className="v2-btn-filled" onClick={() => history.push('/admin/new/especialidad')}>
                    <i className="material-icons" aria-hidden="true">add</i> Nueva especialidad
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
                    onDismiss={() => setError(null)}
                    className="v2-mb-24"
                />
            )}

            <V2AdminToolbar
                searchLabel="Buscar especialidad"
                searchPlaceholder="Nombre o descripción"
                searchValue={search}
                onSearchChange={(value) => {
                    setSearch(value);
                    setPage(1);
                }}
                pageSize={pageSize}
                onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                }}
                resetKey={resetKey}
                idPrefix="especialidad"
            />

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <div className="v2-table-wrap">
                    <table className="v2-table">
                        <thead className="v2-bg-surface-variant">
                            <tr>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Nombre</th>
                                <th className="v2-label-medium">Descripción</th>
                                <th className="v2-label-medium v2-text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan="3" className="v2-text-center v2-p-40" role="status" aria-label="Cargando especialidades">Cargando…</td></tr>
                            ) : visible.length === 0 ? (
                                <tr>
                                    <td colSpan="3" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">
                                            {especialidades.length === 0 ? 'No hay especialidades registradas.' : 'No se encontraron especialidades.'}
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
                            ) : visible.map((e) => (
                                <tr key={e.id}>
                                    <td className="v2-body-medium v2-px-24">{e.name}</td>
                                    <td className="v2-body-medium">{e.description}</td>
                                    <td className="v2-text-right v2-px-24">
                                        <V2RowActions
                                            actions={[
                                                {
                                                    key: 'edit',
                                                    label: `Editar especialidad ${e.name}`,
                                                    icon: 'edit',
                                                    to: `/admin/edit/especialidad/${e.id}`,
                                                },
                                                {
                                                    key: 'delete',
                                                    label: `Eliminar especialidad ${e.name}`,
                                                    icon: 'delete',
                                                    danger: true,
                                                    onClick: () => openDelete(e),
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
                itemLabel="especialidades"
                page={safePage}
                totalPages={totalPages}
                onPageChange={setPage}
            />

            <V2AdminPasswordDialog
                open={Boolean(deleteTarget)}
                title="Eliminar especialidad"
                message={deleteTarget ? `Para eliminar "${deleteTarget.name}" confirma tu contraseña de administrador.` : ''}
                confirmLabel="Eliminar"
                password={deletePassword}
                onPasswordChange={setDeletePassword}
                onConfirm={handleDeleteConfirm}
                onCancel={closeDelete}
                error={deleteError}
                loading={deleting}
            />
        </div>
    );
};

export default V2AdminEspecialidades;
