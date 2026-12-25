import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useHistory } from 'react-router-dom';
import Auth from '../../modules/Auth';
import UserService from '../../services/UserService';
import { confirmDialog } from '../../services/AlertService';
import { getErrorMessage } from '../utils/errorMessages';
import V2RowActions from '../components/V2RowActions';
import V2AdminToolbar, { V2TableFooter } from '../components/V2AdminToolbar';
import V2AlertBanner from '../components/V2AlertBanner';
import '../styles/v2-theme.css';

const EMPTY_FORM = {
    name: '',
    username: '',
    email: '',
    password: '',
    password_confirmation: '',
    role: 'player',
};

const ROLE_OPTIONS = [
    { value: 'player', label: 'Jugador' },
    { value: 'admin', label: 'Admin' },
    { value: 'specialist', label: 'Especialista' },
];

const getCurrentUser = () => {
    try {
        return Auth.getUserInfo();
    } catch {
        return null;
    }
};

const filterLocalUsers = (list, query) => {
    const term = query.trim().toLowerCase();
    if (!term) return list;
    return list.filter((user) => [user.name, user.email, user.username]
        .some((value) => String(value || '').toLowerCase().includes(term)));
};

const V2AdminUsers = () => {
    const history = useHistory();
    const modeRef = useRef('unknown');
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [legacy, setLegacy] = useState(false);
    const [pagination, setPagination] = useState(null);
    const [page, setPage] = useState(1);
    const [query, setQuery] = useState('');
    const [pageSize, setPageSize] = useState(20);
    const [legacyTotal, setLegacyTotal] = useState(0);
    const [showCreate, setShowCreate] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [formError, setFormError] = useState(null);
    const [creating, setCreating] = useState(false);
    const [deletingId, setDeletingId] = useState(null);
    const [editingUser, setEditingUser] = useState(null);
    const [editMode, setEditMode] = useState('edit');
    const [editForm, setEditForm] = useState({ name: '', email: '', role: 'player' });
    const [editError, setEditError] = useState(null);
    const [savingEdit, setSavingEdit] = useState(false);

    const loadUsers = useCallback(async (showLoader = true) => {
        if (showLoader) setLoading(true);
        setError(null);
        try {
            if (modeRef.current === 'legacy') {
                const response = await UserService.getUsers();
                const list = Array.isArray(response.data) ? response.data : (response.data?.users || []);
                const filtered = filterLocalUsers(list, query);
                setUsers(filtered.slice(0, pageSize));
                setLegacyTotal(filtered.length);
                setPagination(null);
                setLegacy(true);
                return;
            }

            const params = { page, per_page: pageSize };
            if (query.trim()) params.q = query.trim();
            const response = await UserService.getUsers(params);
            const data = response.data;

            if (Array.isArray(data)) {
                modeRef.current = 'legacy';
                setLegacy(true);
                setPagination(null);
                const filtered = filterLocalUsers(data, query);
                setUsers(filtered.slice(0, pageSize));
                setLegacyTotal(filtered.length);
                return;
            }

            modeRef.current = 'paged';
            setLegacy(false);
            const list = Array.isArray(data?.users) ? data.users : [];
            setUsers(list);
            setPagination({
                current: Number(data?.current_page) || page,
                perPage: Number(data?.per_page) || pageSize,
                total: Number(data?.total_entries) || list.length,
            });
        } catch (err) {
            console.error('Error fetching users:', err?.response?.status ?? 'sin estado');
            setUsers([]);
            setPagination(null);
            setError('No se pudo cargar la lista de usuarios.');
        } finally {
            if (showLoader) setLoading(false);
        }
    }, [page, query, pageSize]);

    useEffect(() => {
        loadUsers();
    }, [loadUsers]);

    const openCreate = () => {
        setForm(EMPTY_FORM);
        setFormError(null);
        setShowCreate(true);
    };

    const handleCreateChange = (event) => {
        const { name, value } = event.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleCreate = async (event) => {
        event.preventDefault();
        setFormError(null);
        if (form.password.length < 6) {
            setFormError('La contraseña debe tener al menos 6 caracteres.');
            return;
        }
        if (form.password !== form.password_confirmation) {
            setFormError('La confirmación de contraseña no coincide.');
            return;
        }
        const payload = {
            name: form.name.trim(),
            email: form.email.trim(),
            password: form.password,
            password_confirmation: form.password_confirmation,
        };
        if (form.username.trim()) payload.username = form.username.trim();
        if (!legacy) payload.role = form.role;

        setCreating(true);
        try {
            await UserService.createUser(payload);
            setShowCreate(false);
            setForm(EMPTY_FORM);
            await loadUsers(false);
        } catch (err) {
            console.error('Error creating user:', err?.response?.status ?? 'sin estado');
            const message = err.response?.status === 409
                ? 'Ese correo ya está registrado.'
                : getErrorMessage(err, 'No se pudo crear el usuario.');
            setFormError(message);
        } finally {
            setCreating(false);
        }
    };

    const openEdit = (user, mode = 'edit') => {
        setEditingUser(user);
        setEditMode(mode);
        setEditForm({
            name: user.name || '',
            email: user.email || '',
            role: user.role || 'player',
        });
        setEditError(null);
    };

    const currentUser = getCurrentUser();
    const isOwnAccount = Boolean(
        editingUser && currentUser && String(editingUser.id) === String(currentUser.id)
    );

    const handleEditChange = (event) => {
        const { name, value } = event.target;
        setEditForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleEditSave = async (event) => {
        event.preventDefault();
        setEditError(null);
        if (editMode === 'edit' && (!editForm.name.trim() || (!isOwnAccount && !editForm.email.trim()))) {
            setEditError(isOwnAccount ? 'El nombre es obligatorio.' : 'Nombre y email son obligatorios.');
            return;
        }
        let payload;
        if (editMode === 'role') {
            payload = { role: editForm.role };
        } else {
            payload = { name: editForm.name.trim(), role: editForm.role };
            const nextEmail = editForm.email.trim();
            const previousEmail = (editingUser.email || '').trim();
            if (!isOwnAccount && nextEmail !== previousEmail) {
                payload.email = nextEmail;
            }
        }
        setSavingEdit(true);
        try {
            await UserService.updateUser(editingUser.id, payload);
            setUsers((prev) => prev.map((item) => (
                item.id === editingUser.id
                    ? { ...item, name: payload.name ?? item.name, email: payload.email ?? item.email, role: payload.role ?? item.role }
                    : item
            )));
            setEditingUser(null);
        } catch (err) {
            console.error('Error updating user:', err?.response?.status ?? 'sin estado');
            setEditError('No se pudo actualizar el usuario.');
        } finally {
            setSavingEdit(false);
        }
    };

    const handleDelete = async (user) => {
        const confirmed = await confirmDialog(
            '¿Eliminar usuario?',
            `¿Seguro que deseas eliminar a ${user.name || user.email}? Esta acción no se puede deshacer.`
        );
        if (!confirmed) return;
        setError(null);
        setDeletingId(user.id);
        try {
            await UserService.deleteUser(user.id);
            setUsers((prev) => prev.filter((item) => item.id !== user.id));
            if (pagination) {
                setPagination((prev) => (prev ? { ...prev, total: Math.max(0, prev.total - 1) } : prev));
            }
        } catch (err) {
            console.error('Error deleting user:', err?.response?.status ?? 'sin estado');
            setError('No se pudo eliminar el usuario.');
        } finally {
            setDeletingId(null);
        }
    };

    const handleSearchChange = (value) => {
        const term = value.trim();
        if (term === query) return;
        setPage(1);
        setQuery(term);
    };

    const handlePageSizeChange = (value) => {
        setPage(1);
        setPageSize(value);
    };

    const totalPages = pagination && pagination.perPage > 0
        ? Math.max(1, Math.ceil(pagination.total / pagination.perPage))
        : 1;
    const goToPage = (target) => {
        if (!pagination || target < 1 || target > totalPages || target === page) return;
        setPage(target);
    };

    const currentPageSize = pagination?.perPage || pageSize;
    const currentPageSizeOptions = Array.from(new Set([10, 20, 50, currentPageSize])).sort((a, b) => a - b);
    const footerTotal = pagination ? pagination.total : legacyTotal;
    const footerStart = footerTotal === 0 ? 0 : (pagination ? (pagination.current - 1) * currentPageSize + 1 : 1);
    const footerEnd = pagination ? Math.min(pagination.current * currentPageSize, footerTotal) : users.length;

    if (loading) {
        return (
            <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando usuarios">
                <p className="v2-body-medium v2-opacity-70">Cargando usuarios…</p>
            </div>
        );
    }

    return (
        <div className="v2-page-container v2-page-full" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label="Volver al panel">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <h1 className="v2-headline-small">Gestión de Usuarios</h1>
            </header>

            {error && (
                <V2AlertBanner
                    variant="error"
                    message={error}
                    onRetry={() => loadUsers()}
                    className="v2-mb-24"
                />
            )}

            <V2AdminToolbar
                searchLabel="Buscar usuario"
                searchPlaceholder="Nombre, email o usuario"
                searchValue={query}
                onSearchChange={handleSearchChange}
                pageSize={currentPageSize}
                onPageSizeChange={handlePageSizeChange}
                pageSizeOptions={currentPageSizeOptions}
                idPrefix="users"
            />

            <div className="v2-flex v2-flex-wrap v2-gap-12 v2-mb-24">
                <button type="button" className="v2-btn-filled v2-btn-sm" onClick={openCreate}>
                    <i className="material-icons" aria-hidden="true">person_add</i>
                    Nuevo usuario
                </button>
            </div>

            {editingUser && (
                <form className="v2-card v2-mb-24" onSubmit={handleEditSave}>
                    <h2 className="v2-title-large v2-mb-20">
                        {editMode === 'role' ? 'Cambiar rol' : 'Editar usuario'}
                    </h2>
                    {editError && (
                        <V2AlertBanner
                            variant="error"
                            message={editError}
                            onDismiss={() => setEditError(null)}
                            className="v2-mb-16"
                        />
                    )}
                    {editMode === 'edit' && (
                        <div className="v2-grid-2 v2-gap-16">
                            <div className="v2-form-group">
                                <label htmlFor="edit-user-name">Nombre</label>
                                <input id="edit-user-name" className="v2-input" name="name" value={editForm.name} onChange={handleEditChange} />
                            </div>
                            <div className="v2-form-group">
                                <label htmlFor="edit-user-email">Email</label>
                                <input id="edit-user-email" className="v2-input" type="email" name="email" value={editForm.email} onChange={handleEditChange} disabled={isOwnAccount} />
                            </div>
                        </div>
                    )}
                    {isOwnAccount && editMode === 'edit' && (
                        <p className="v2-body-medium v2-opacity-70 v2-mt-8">
                            El usuario y la contraseña de tu propia cuenta se gestionan en <Link to="/perfil">tu perfil</Link>. El correo no se puede cambiar aquí.
                        </p>
                    )}
                    <div className="v2-form-group">
                        <label htmlFor="edit-user-role">Rol</label>
                        <select id="edit-user-role" className="v2-input v2-select" name="role" value={editForm.role} onChange={handleEditChange}>
                            {ROLE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                        </select>
                    </div>
                    <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={() => setEditingUser(null)} disabled={savingEdit}>
                            Cancelar
                        </button>
                        <button type="submit" className="v2-btn-filled v2-btn-sm" disabled={savingEdit}>
                            {savingEdit ? 'Guardando…' : 'Guardar cambios'}
                        </button>
                    </div>
                </form>
            )}

            {showCreate && (
                <form className="v2-card v2-mb-24" onSubmit={handleCreate}>
                    <h2 className="v2-title-large v2-mb-20">Crear usuario</h2>
                    {formError && (
                        <V2AlertBanner
                            variant="error"
                            message={formError}
                            onDismiss={() => setFormError(null)}
                            className="v2-mb-16"
                        />
                    )}
                    <div className="v2-grid-2 v2-gap-16">
                        <div className="v2-form-group">
                            <label htmlFor="new-user-name">Nombre</label>
                            <input id="new-user-name" className="v2-input" name="name" value={form.name} onChange={handleCreateChange} />
                        </div>
                        <div className="v2-form-group">
                            <label htmlFor="new-user-username">Usuario</label>
                            <input id="new-user-username" className="v2-input" name="username" value={form.username} onChange={handleCreateChange} />
                        </div>
                    </div>
                    <div className="v2-form-group">
                        <label htmlFor="new-user-email">Email *</label>
                        <input id="new-user-email" className="v2-input" type="email" name="email" value={form.email} onChange={handleCreateChange} required />
                    </div>
                    <div className="v2-grid-2 v2-gap-16">
                        <div className="v2-form-group">
                            <label htmlFor="new-user-password">Contraseña *</label>
                            <input id="new-user-password" className="v2-input" type="password" name="password" value={form.password} onChange={handleCreateChange} required minLength={6} />
                        </div>
                        <div className="v2-form-group">
                            <label htmlFor="new-user-password-confirmation">Confirmar contraseña *</label>
                            <input
                                id="new-user-password-confirmation"
                                className="v2-input"
                                type="password"
                                name="password_confirmation"
                                value={form.password_confirmation}
                                onChange={handleCreateChange}
                                required
                                minLength={6}
                            />
                        </div>
                    </div>
                    <div className="v2-form-group">
                        <label htmlFor="new-user-role">Rol{legacy ? ' (Próximamente)' : ''}</label>
                        <select
                            id="new-user-role"
                            className="v2-input v2-select"
                            name="role"
                            value={form.role}
                            onChange={handleCreateChange}
                            disabled={legacy}
                            aria-describedby={legacy ? 'new-user-role-note' : undefined}
                        >
                            {ROLE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                        </select>
                        {legacy && (
                            <p id="new-user-role-note" className="v2-label-small v2-opacity-70 v2-mt-4 v2-mb-0">
                                Asignar rol al crear estará disponible próximamente.
                            </p>
                        )}
                    </div>
                    <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="v2-btn-tonal" onClick={() => setShowCreate(false)} disabled={creating}>
                            Cancelar
                        </button>
                        <button type="submit" className="v2-btn-filled" disabled={creating}>
                            {creating ? 'Creando…' : 'Crear usuario'}
                        </button>
                    </div>
                </form>
            )}

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <div className="v2-table-wrap">
                    <table className="v2-table">
                        <thead className="v2-bg-surface-variant">
                            <tr>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Nombre</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Email</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Usuario</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Rol</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Estado</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16 v2-text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">
                                            {query ? 'No se encontraron usuarios con esa búsqueda.' : 'No hay usuarios registrados.'}
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                users.map((user) => (
                                    <tr key={user.id}>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            {user.name || (user.first_name ? `${user.first_name} ${user.last_name || ''}` : 'Sin nombre')}
                                        </td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">{user.email}</td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">{user.username || '—'}</td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            {ROLE_OPTIONS.find((option) => option.value === (user.role || 'player'))?.label || user.role}
                                        </td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            <span className="v2-opacity-60">—</span>
                                        </td>
                                        <td className="v2-text-right v2-px-24 v2-py-16">
                                            <V2RowActions
                                                variant="menu"
                                                menuLabel={`Más acciones para ${user.email}`}
                                                actions={[
                                                    {
                                                        key: 'edit',
                                                        label: `Editar usuario ${user.email}`,
                                                        icon: 'edit',
                                                        onClick: () => openEdit(user, 'edit'),
                                                    },
                                                    {
                                                        key: 'role',
                                                        label: `Cambiar rol de ${user.email}`,
                                                        icon: 'admin_panel_settings',
                                                        onClick: () => openEdit(user, 'role'),
                                                    },
                                                    {
                                                        key: 'delete',
                                                        label: `Eliminar usuario ${user.email}`,
                                                        icon: 'delete',
                                                        danger: true,
                                                        onClick: () => handleDelete(user),
                                                        disabled: deletingId === user.id,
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

            <V2TableFooter start={footerStart} end={footerEnd} total={footerTotal} itemLabel="usuarios" />

            <div className="v2-flex v2-flex-wrap v2-flex-align-center v2-justify-between v2-gap-8 v2-mt-16">
                <span className="v2-label-medium v2-opacity-70">
                    {pagination ? `${pagination.total} usuarios` : `${users.length} usuarios`}
                </span>
                {!legacy && pagination && (
                    <div className="v2-flex v2-flex-align-center v2-gap-8">
                        <span className="v2-label-small v2-opacity-70">
                            Página {pagination.current} de {totalPages}
                        </span>
                        <button
                            type="button"
                            className="v2-btn-tonal v2-btn-sm"
                            onClick={() => goToPage(page - 1)}
                            disabled={page <= 1}
                            aria-label="Página anterior"
                        >
                            Anterior
                        </button>
                        <button
                            type="button"
                            className="v2-btn-tonal v2-btn-sm"
                            onClick={() => goToPage(page + 1)}
                            disabled={page >= totalPages}
                            aria-label="Página siguiente"
                        >
                            Siguiente
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default V2AdminUsers;
