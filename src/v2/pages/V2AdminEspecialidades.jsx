import { useState, useEffect, useMemo } from 'react';
import { useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import EnarmUtil from '../../modules/EnarmUtil';
import V2AdminToolbar, { V2TableFooter } from '../components/V2AdminToolbar';
import '../styles/v2-theme.css';

// V2 reemplazo de components/admin/Especialidades.jsx (Materialize).
// Stitch: "Specialty Management Admin View".
const V2AdminEspecialidades = () => {
    const history = useHistory();
    const [especialidades, setEspecialidades] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');
    const [pageSize, setPageSize] = useState(10);

    useEffect(() => {
        ExamService.loadCategories()
            .then((res) => setEspecialidades(Array.isArray(res.data) ? res.data : []))
            .catch((err) => {
                console.error("Error fetching especialidades:", err);
                setError("No se pudieron cargar las especialidades.");
            })
            .finally(() => setLoading(false));
    }, []);

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return especialidades;
        return especialidades.filter((item) =>
            String(item.name || '').toLowerCase().includes(term) ||
            String(item.description || '').toLowerCase().includes(term)
        );
    }, [especialidades, search]);
    const visible = filtered.slice(0, pageSize);

    return (
        <div className="v2-page-container" aria-live="polite" aria-busy={loading}>
            <header className='v2-page-header-back'>
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label='Volver al panel'>
                    <i className="material-icons">arrow_back</i>
                </button>
                <h1 className="v2-headline-small">Especialidades</h1>
            </header>

            <div className="v2-flex v2-gap-12 v2-mb-24">
                <button className="v2-btn-tonal" onClick={() => EnarmUtil.clearCategories()}>
                    <i className="material-icons">refresh</i> Limpiar caché
                </button>
                <button className="v2-btn-filled" onClick={() => history.push('/admin/new/especialidad')}>
                    <i className="material-icons">add</i> Nueva especialidad
                </button>
            </div>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                </div>
            )}

            <V2AdminToolbar
                searchLabel="Buscar especialidad"
                searchPlaceholder="Nombre o descripción"
                searchValue={search}
                onSearchChange={setSearch}
                pageSize={pageSize}
                onPageSizeChange={setPageSize}
            />

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <table className="highlight responsive-table v2-table">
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
                            <tr><td colSpan="3" className="v2-text-center v2-p-40"><p className="v2-body-medium v2-opacity-70">{especialidades.length === 0 ? 'No hay especialidades registradas.' : 'No se encontraron especialidades.'}</p></td></tr>
                        ) : visible.map((e) => (
                            <tr key={e.id}>
                                <td className="v2-body-medium v2-px-24">{e.name}</td>
                                <td className="v2-body-medium">{e.description}</td>
                                <td className="v2-text-right v2-px-24">
                                    <button className="v2-btn-icon-lg" aria-label={`Editar especialidad ${e.name}`} onClick={() => history.push(`/admin/edit/especialidad/${e.id}`)}>
                                        <i className="material-icons">edit</i>
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <V2TableFooter start={visible.length ? 1 : 0} end={visible.length} total={filtered.length} itemLabel="especialidades" />
        </div>
    );
};

export default V2AdminEspecialidades;
