import { useState, useEffect, useCallback } from 'react';
import { useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';
import '../styles/v2-theme.css';

const V2AdminContribuciones = () => {
    const history = useHistory();
    const [cases, setCases] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [processingId, setProcessingId] = useState(null);

    useEffect(() => {
        let active = true;
        ExamService.loadCategories()
            .then((res) => {
                if (active) setCategories(Array.isArray(res.data) ? res.data : []);
            })
            .catch(() => {});
        return () => { active = false; };
    }, []);

    const loadPending = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const first = await ExamService.getClinicalCases(1);
            const firstData = first.data || {};
            const firstList = Array.isArray(firstData.clinical_cases) ? firstData.clinical_cases : [];
            const perPage = Number(firstData.per_page) > 0 ? Number(firstData.per_page) : (firstList.length || 10);
            const total = Number(firstData.total_entries) || firstList.length;
            const totalPages = Math.max(1, Math.ceil(total / perPage));

            let allCases = [...firstList];
            if (totalPages > 1) {
                const pages = await Promise.all(
                    Array.from({ length: totalPages - 1 }, (_, index) =>
                        ExamService.getClinicalCases(index + 2)
                            .then((res) => (Array.isArray(res.data?.clinical_cases) ? res.data.clinical_cases : []))
                            .catch(() => [])
                    )
                );
                pages.forEach((list) => { allCases = allCases.concat(list); });
            }
            const pending = allCases.filter((item) => item.status === 'pending');
            setCases(pending);
        } catch (err) {
            console.error('Error loading pending contributions:', err);
            setCases([]);
            setError('No se pudieron cargar las contribuciones pendientes.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadPending(); }, [loadPending]);

    const categoryMap = new Map(categories.map((cat) => [String(cat.id), cat.name]));

    const handleModerate = async (item, status) => {
        const actionLabel = status === 'published' ? 'aprobar' : 'rechazar';
        const confirmed = await confirmDialog(
            status === 'published' ? 'Aprobar contribución' : 'Rechazar contribución',
            `¿Seguro que deseas ${actionLabel} el caso "${item.name}"?`
        );
        if (!confirmed) return;
        setError(null);
        setProcessingId(item.id);
        try {
            await ExamService.updateCaseStatus(item.id, status);
            setCases((prev) => prev.filter((entry) => entry.id !== item.id));
        } catch (err) {
            console.error('Error moderating contribution:', err);
            setError('No se pudo actualizar la contribución.');
        } finally {
            setProcessingId(null);
        }
    };

    if (loading) {
        return (
            <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando contribuciones pendientes">
                <p className="v2-body-medium v2-opacity-70">Cargando contribuciones pendientes…</p>
            </div>
        );
    }

    return (
        <div className="v2-page-container" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin')} aria-label="Volver al panel">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <div>
                    <h1 className="v2-headline-small v2-m-0">Contribuciones</h1>
                    <p className="v2-body-medium v2-opacity-70 v2-m-0">
                        Casos clínicos pendientes de revisión ({cases.length})
                    </p>
                </div>
            </header>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                    <button className="v2-btn-tonal v2-mt-12" onClick={loadPending}>
                        Reintentar
                    </button>
                </div>
            )}

            <div className="v2-card v2-p-0 v2-overflow-hidden">
                <div className="v2-table-wrap">
                    <table className="v2-table">
                        <thead className="v2-bg-surface-variant">
                            <tr>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Caso clínico</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Descripción</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Especialidad</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16">Estado</th>
                                <th className="v2-label-medium v2-px-24 v2-py-16 v2-text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {cases.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="v2-text-center v2-p-40">
                                        <p className="v2-body-medium v2-opacity-70 v2-m-0">No hay contribuciones pendientes por revisar.</p>
                                    </td>
                                </tr>
                            ) : (
                                cases.map((item) => (
                                    <tr key={item.id}>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">{item.name}</td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">{item.description || 'Sin descripción'}</td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            {categoryMap.get(String(item.category_id)) || 'Sin especialidad'}
                                        </td>
                                        <td className="v2-body-medium v2-px-24 v2-py-16">
                                            <span className="v2-badge">Pendiente</span>
                                        </td>
                                        <td className="v2-text-right v2-px-24 v2-py-16">
                                            <button
                                                type="button"
                                                className="v2-btn-filled"
                                                onClick={() => handleModerate(item, 'published')}
                                                disabled={processingId === item.id}
                                                aria-label={`Aprobar contribución ${item.name}`}
                                            >
                                                Aprobar
                                            </button>{' '}
                                            <button
                                                type="button"
                                                className="v2-btn-tonal"
                                                onClick={() => handleModerate(item, 'rejected')}
                                                disabled={processingId === item.id}
                                                aria-label={`Rechazar contribución ${item.name}`}
                                            >
                                                Rechazar
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default V2AdminContribuciones;
