import { useState, useEffect, useCallback } from 'react';
import { useHistory } from 'react-router-dom';
import UserService from '../../services/UserService';
import { confirmDialog } from '../../services/AlertService';
import '../styles/v2-theme.css';

const EMPTY_FORM = {
    name: '',
    username: '',
    email: '',
    password: '',
    password_confirmation: '',
};

const ROLE_OPTIONS = [
    { value: 'player', label: 'Jugador' },
    { value: 'admin', label: 'Admin' },
    { value: 'specialist', label: 'Especialista' },
];

const V2AdminUsers = () => {
    const history = useHistory();
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [showCreate, setShowCreate] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [formError, setFormError] = useState(null);
    const [creating, setCreating] = useState(false);
    const [updatingId, setUpdatingId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);

    const loadUsers = useCallback(async (showLoader = true) => {
        if (showLoader) setLoading(true);
        setError(null);
        try {
            const response = await UserService.getUsers();
            setUsers(Array.isArray(response.data) ? response.data : (response.data?.users || []));
        } catch (err) {
            console.error('Error fetching users:', err);
            setError('No se pudo cargar la lista de usuarios.');
        } finally {
            if (showLoader) setLoading(false);
        }
    }, []);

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

        setCreating(true);
        try {
            await UserService.createUser(payload);
            setShowCreate(false);
            setForm(EMPTY_FORM);
            await loadUsers(false);
        } catch (err) {
            console.error('Error creating user:', err);
            const message = err.response?.status === 409
                ? 'Ese correo ya está registrado.'
                : err.response?.data?.error || 'No se pudo crear el usuario.';
            setFormError(message);
        } finally {
            setCreating(false);
        }
    };

    const handleRoleChange = async (user, role) => {
        if (role === user.role) return;
        setError(null);
        setUpdatingId(user.id);
        try {
            await UserService.updateUser(user.id, { role });
            setUsers((prev) => prev.map((item) => (item.id === user.id ? { ...item, role } : item)));
        } catch (err) {
            console.error('Error updating user role:', err);
            setError('No se pudo actualizar el rol del usuario.');
        } finally {
            setUpdatingId(null);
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
        } catch (err) {
            console.error('Error deleting user:', err);
            setError('No se pudo eliminar el usuario.');
        } finally {
            setDeletingId(null);
        }
    };

    if (loading) {
        return (
            <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando usuarios">
                <p className="v2-body-medium v2-opacity-70">Cargando usuarios…</p>
            </div>
        );
    }

    return (
        <div className="v2-page-container" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label="Volver al panel">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <h1 className="v2-headline-small">Gestión de Usuarios</h1>
            </header>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                    <button className="v2-btn-tonal v2-mt-12" onClick={() => loadUsers()}>
                        Reintentar
                    </button>
                </div>
            )}

            <div className="v2-flex v2-flex-wrap v2-align-center v2-gap-12 v2-mb-24">
                <div className="v2-form-group v2-flex-1 v2-m-0" style={{ minWidth: '220px' }}>
                    <label htmlFor="users-search">Buscar usuario (Próximamente)</label>
                    <input
                        id="users-search"
                        className="v2-input"
                        type="search"
                        placeholder="Buscar por nombre o correo (Próximamente)"
                        disabled
                    />
                </div>
                <button type="button" className="v2-btn-filled" onClick={openCreate}>
                    <i className="material-icons" aria-hidden="true">person_add</i>
                    Nuevo usuario
                </button>
            </div>

            {showCreate && (
                <form className="v2-card v2-mb-24" onSubmit={handleCreate}>
                    <h2 className="v2-title-large v2-mb-20">Crear usuario</h2>
                    {formError && (
                        <div className="v2-card v2-bg-error-container v2-mb-16" role="alert">
                            <p className="v2-body-medium v2-m-0">{formError}</p>
                        </div>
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
                        <label htmlFor="new-user-role">Rol (Próximamente)</label>
                        <select id="new-user-role" className="v2-input v2-select" value="player" disabled aria-describedby="new-user-role-note">
                            <option value="player">Jugador</option>
                        </select>
                        <p id="new-user-role-note" className="v2-label-small v2-opacity-70 v2-mt-4 v2-mb-0">
                            Asignar otro rol al crear estará disponible próximamente.
                        </p>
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
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">No hay usuarios registrados.</p>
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
                                            <select
                                                className="v2-input v2-select"
                                                aria-label={`Cambiar rol de ${user.email}`}
                                                value={user.role || 'player'}
                                                onChange={(event) => handleRoleChange(user, event.target.value)}
                                                disabled={updatingId === user.id}
                                            >
                                                {ROLE_OPTIONS.map((option) => (
                                                    <option key={option.value} value={option.value}>{option.label}</option>
                                                ))}
                                            </select>
                                        </td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            <span className="v2-opacity-60">—</span>
                                        </td>
                                        <td className="v2-text-right v2-px-24 v2-py-16">
                                            <button
                                                type="button"
                                                className="v2-btn-icon-lg"
                                                aria-label={`Eliminar usuario ${user.email}`}
                                                onClick={() => handleDelete(user)}
                                                disabled={deletingId === user.id}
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

            <div className="v2-flex v2-flex-wrap v2-align-center v2-justify-between v2-gap-8 v2-mt-16">
                <span className="v2-label-medium v2-opacity-70">{users.length} usuarios</span>
                <div className="v2-flex v2-align-center v2-gap-8">
                    <button type="button" className="v2-btn-tonal" disabled aria-label="Página anterior (Próximamente)">Anterior</button>
                    <span className="v2-label-small v2-opacity-70">Paginación: Próximamente</span>
                    <button type="button" className="v2-btn-tonal" disabled aria-label="Página siguiente (Próximamente)">Siguiente</button>
                </div>
            </div>
        </div>
    );
};

export default V2AdminUsers;
