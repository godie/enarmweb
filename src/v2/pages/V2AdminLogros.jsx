import { useState, useEffect, useCallback } from 'react';
import { useHistory } from 'react-router-dom';
import AchievementService from '../../services/AchievementService';
import '../styles/v2-theme.css';

// V2 reemplazo de components/admin/AchievementTable.jsx.
// Stitch: "Admin Achievements Management Desktop View" (generado 2026-12-15).
const V2AdminLogros = () => {
    const history = useHistory();
    const [logros, setLogros] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        try {
            const res = await AchievementService.getAchievements();
            setLogros(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            console.error("Error fetching logros:", err);
            setError("No se pudieron cargar los logros.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const onDelete = async (logro) => {
        if (!window.confirm(`¿Deseas eliminar el logro "${logro.name}"?`)) return;
        try {
            await AchievementService.deleteAchievement(logro.id);
            setLogros((prev) => prev.filter((l) => l.id !== logro.id));
        } catch (err) {
            console.error("Error deleting logro:", err);
            setError("No se pudo eliminar el logro.");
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

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                </div>
            )}

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <table className="highlight responsive-table v2-table">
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
                        ) : logros.length === 0 ? (
                            <tr><td colSpan="4" className="v2-text-center v2-p-40"><p className="v2-body-medium v2-opacity-70">No hay logros configurados.</p></td></tr>
                        ) : logros.map((logro) => (
                            <tr key={logro.id}>
                                <td className="v2-body-medium v2-px-24">{logro.name}</td>
                                <td className="v2-body-medium">{logro.description}</td>
                                <td className="v2-body-medium">{logro.points}</td>
                                <td className="v2-text-right v2-px-24">
                                    <button className="v2-btn-icon-lg" aria-label={`Editar logro ${logro.name}`} onClick={() => history.push(`/admin/logros/edit/${logro.id}`)}>
                                        <i className="material-icons">edit</i>
                                    </button>
                                    <button className="v2-btn-icon-lg" aria-label={`Eliminar logro ${logro.name}`} onClick={() => onDelete(logro)}>
                                        <i className="material-icons">delete</i>
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default V2AdminLogros;
