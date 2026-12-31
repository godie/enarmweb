import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import AchievementService from '../../services/AchievementService';
import ExamService from '../../services/ExamService';
import { alertSuccess } from '../../services/AlertService';
import { getErrorMessage } from '../utils/errorMessages';
import { retryOnce } from '../utils/retryOnce';
import useAdminFormLifecycle from '../hooks/useAdminFormLifecycle';
import V2AdminFormShell from '../components/V2AdminFormShell';
import '../styles/v2-theme.css';

const ALLOWED_ICON_TYPES = ['image/png', 'image/jpeg'];
const MAX_ICON_SIZE_BYTES = 1 * 1024 * 1024;
const ERROR_SAVE = 'No se pudo guardar el logro.';
const ERROR_ICON_UPLOAD = 'El logro se guardó, pero no se pudo subir el ícono. Intenta de nuevo.';

const createInitialForm = () => ({
    name: '',
    description: '',
    icon_url: '',
    points: 0,
    criteriaType: 'exams_completed',
    count: 1,
    category_id: '',
    accuracy_threshold: 80,
    min_exams_in_category: 1,
});

const parseLoadedCriteria = (criteria) => {
    if (criteria && criteria.type === 'category_accuracy') {
        return {
            criteriaType: 'category_accuracy',
            count: 1,
            category_id: criteria.category_id != null ? String(criteria.category_id) : '',
            accuracy_threshold: criteria.accuracy_threshold != null ? Number(criteria.accuracy_threshold) : 80,
            min_exams_in_category: criteria.min_exams_in_category != null ? Number(criteria.min_exams_in_category) : 1,
        };
    }

    if (criteria && criteria.type === 'exams_completed') {
        return {
            criteriaType: 'exams_completed',
            count: criteria.count != null ? Number(criteria.count) : 1,
            category_id: '',
            accuracy_threshold: 80,
            min_exams_in_category: 1,
        };
    }

    return {
        criteriaType: 'exams_completed',
        count: 1,
        category_id: '',
        accuracy_threshold: 80,
        min_exams_in_category: 1,
    };
};

// Sin get-by-id en el service: se busca en el listado (igual que V1).
const V2AdminLogroForm = () => {
    const history = useHistory();
    const { id } = useParams();
    const isEdit = Boolean(id);
    const [form, setForm] = useState(createInitialForm);
    const [categories, setCategories] = useState([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);
    const [categoriesError, setCategoriesError] = useState(null);
    const [selectedIconFile, setSelectedIconFile] = useState(null);
    const [iconPreviewUrl, setIconPreviewUrl] = useState('');
    const [iconError, setIconError] = useState(null);
    const [createdAchievementId, setCreatedAchievementId] = useState(null);
    const iconInputRef = useRef(null);

    const {
        loading,
        setLoading,
        saving,
        setSaving,
        loadError,
        setLoadError,
        saveError,
        setSaveError,
        dismissSaveError,
        isDirty,
        markDirty,
        clearDirty,
        confirmLeave,
    } = useAdminFormLifecycle(history, { initialLoading: isEdit });

    useEffect(() => () => {
        if (iconPreviewUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
            URL.revokeObjectURL(iconPreviewUrl);
        }
    }, [iconPreviewUrl]);

    const loadCategories = useCallback(async () => {
        setCategoriesLoading(true);
        setCategoriesError(null);
        try {
            const response = await ExamService.loadCategories();
            const list = Array.isArray(response?.data) ? response.data : [];
            setCategories(list);
        } catch (err) {
            console.error('Error loading categories for logro form:', { status: err?.response?.status ?? 'network_error' });
            setCategories([]);
            setCategoriesError('No se pudieron cargar las especialidades.');
        } finally {
            setCategoriesLoading(false);
        }
    }, []);

    const loadExisting = useCallback(() => {
        if (!isEdit) return;
        setLoading(true);
        setLoadError(null);
        setSaveError(null);
        retryOnce(() => AchievementService.getAchievements())
            .then((res) => {
                const data = Array.isArray(res.data) ? res.data : [];
                const current = data.find((a) => String(a.id) === String(id));
                if (!current) {
                    setLoadError('No se encontró el logro solicitado.');
                    return;
                }
                const criteriaState = parseLoadedCriteria(current.criteria);
                setForm({
                    name: current.name || '',
                    description: current.description || '',
                    icon_url: current.icon_url || '',
                    points: current.points || 0,
                    ...criteriaState,
                });
                setSelectedIconFile(null);
                setIconPreviewUrl('');
                setIconError(null);
                clearDirty();
            })
            .catch((err) => {
                console.error('Error fetching logro', { status: err?.response?.status ?? 'network_error' });
                setLoadError('No se pudo cargar el logro.');
            })
            .finally(() => setLoading(false));
    }, [clearDirty, id, isEdit, setLoadError, setLoading, setSaveError]);

    useEffect(() => {
        loadCategories();
        loadExisting();
    }, [loadCategories, loadExisting]);

    const goBack = () => confirmLeave(
        '/admin/logros',
        '¿Deseas salir sin guardar los cambios de este logro?'
    );

    const handleIconChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!ALLOWED_ICON_TYPES.includes(file.type)) {
            setIconError('El ícono debe ser PNG o JPG.');
            event.target.value = '';
            return;
        }

        if (file.size > MAX_ICON_SIZE_BYTES) {
            setIconError('El ícono no debe superar 1 MB.');
            event.target.value = '';
            return;
        }

        setIconError(null);
        setSelectedIconFile(file);
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            setIconPreviewUrl(URL.createObjectURL(file));
        }
        markDirty();
        setSaveError(null);
    };

    const handleClearSelectedIcon = () => {
        setSelectedIconFile(null);
        setIconPreviewUrl('');
        setIconError(null);
        if (iconInputRef.current) {
            iconInputRef.current.value = '';
        }
    };

    const buildCriteriaPayload = () => {
        if (form.criteriaType === 'category_accuracy') {
            return {
                type: 'category_accuracy',
                category_id: Number(form.category_id),
                accuracy_threshold: Number(form.accuracy_threshold),
                min_exams_in_category: Number(form.min_exams_in_category),
            };
        }
        return {
            type: 'exams_completed',
            count: Number(form.count),
        };
    };

    const getValidationError = () => {
        if (!form.name.trim() || !form.description.trim()) {
            return 'Completa el nombre y la descripción del logro.';
        }
        const points = Number(form.points);
        if (!Number.isFinite(points) || points < 0) {
            return 'Los puntos deben ser un número mayor o igual a 0.';
        }
        if (form.criteriaType === 'exams_completed') {
            const count = Number(form.count);
            if (!Number.isInteger(count) || count < 1) {
                return 'La cantidad de exámenes completados debe ser al menos 1.';
            }
        } else if (form.criteriaType === 'category_accuracy') {
            if (!form.category_id) {
                return 'Selecciona una especialidad para la regla de precisión.';
            }
            const threshold = Number(form.accuracy_threshold);
            if (!Number.isFinite(threshold) || threshold < 1 || threshold > 100) {
                return 'La precisión mínima debe estar entre 1 y 100%.';
            }
            const minExams = Number(form.min_exams_in_category);
            if (!Number.isInteger(minExams) || minExams < 1) {
                return 'Los exámenes mínimos en la especialidad deben ser al menos 1.';
            }
        }
        return null;
    };

    const onSubmit = async (event) => {
        event.preventDefault();
        if (saving || (isEdit && loadError)) return;
        const validationError = getValidationError();
        if (validationError) {
            setSaveError(validationError);
            return;
        }
        const effectiveId = isEdit ? id : createdAchievementId;
        const isUpdating = Boolean(effectiveId);
        const payload = {
            name: form.name.trim(),
            description: form.description.trim(),
            icon_url: form.icon_url,
            points: Number(form.points),
            criteria: buildCriteriaPayload(),
        };
        try {
            setSaving(true);
            setSaveError(null);
            let targetId = effectiveId;
            if (isUpdating) {
                await AchievementService.updateAchievement(effectiveId, payload);
            } else {
                const res = await AchievementService.createAchievement(payload);
                targetId = res?.data?.id;
                if (targetId != null) {
                    setCreatedAchievementId(targetId);
                }
            }

            if (selectedIconFile && targetId != null) {
                try {
                    const iconRes = await AchievementService.uploadAchievementIcon(targetId, selectedIconFile);
                    if (iconRes?.data?.icon_url) {
                        setForm((prev) => ({ ...prev, icon_url: iconRes.data.icon_url }));
                    }
                    setSelectedIconFile(null);
                    setIconPreviewUrl('');
                } catch (uploadErr) {
                    console.error('Error uploading logro icon', { status: uploadErr?.response?.status ?? 'network_error' });
                    setSaveError(getErrorMessage(uploadErr, ERROR_ICON_UPLOAD));
                    return;
                }
            }

            clearDirty();
            await alertSuccess(
                'Logros',
                isEdit ? 'Logro actualizado correctamente.' : 'Logro creado correctamente.'
            );
            history.push('/admin/logros');
        } catch (err) {
            console.error('Error saving logro', { status: err?.response?.status ?? 'network_error' });
            setSaveError(err?.response ? getErrorMessage(err, ERROR_SAVE) : ERROR_SAVE);
        } finally {
            setSaving(false);
        }
    };

    const numericFields = new Set(['points', 'count', 'accuracy_threshold', 'min_exams_in_category']);

    const field = (name) => ({
        name,
        value: form[name],
        onChange: (e) => {
            markDirty();
            setSaveError(null);
            const raw = e.target.value;
            setForm((prev) => ({
                ...prev,
                [name]: numericFields.has(name) ? (raw === '' ? '' : Number(raw)) : raw,
            }));
        },
    });

    const displayedIconUrl = iconPreviewUrl || form.icon_url;

    return (
        <V2AdminFormShell
            title={isEdit ? 'Editar logro' : 'Agregar un nuevo logro'}
            onBack={goBack}
            backAriaLabel="Volver a logros"
            backDisabled={saving}
            isDirty={isDirty}
            loading={loading}
            loadingLabel="Cargando…"
            loadError={loadError}
            onRetryLoad={isEdit ? loadExisting : undefined}
            loadErrorBackLabel="Volver a logros"
            saveError={saveError}
            onDismissSaveError={dismissSaveError}
        >
            <form className="v2-card" onSubmit={onSubmit} noValidate>
                <div className="v2-form-group">
                    <label htmlFor="logro-name">Nombre</label>
                    <input id="logro-name" className="v2-input" required {...field('name')} />
                </div>
                <div className="v2-form-group">
                    <label htmlFor="logro-description">Descripción</label>
                    <textarea id="logro-description" className="v2-input v2-textarea" required {...field('description')} />
                </div>
                <div className="v2-form-group">
                    <label htmlFor="logro-icon-input">Ícono del logro (opcional)</label>
                    <div className="v2-media-upload-box">
                        <div className="v2-media-upload-main">
                            {displayedIconUrl && (
                                <img
                                    src={displayedIconUrl}
                                    alt="Vista previa del ícono del logro"
                                    className="v2-media-upload-preview v2-media-upload-preview-square"
                                />
                            )}
                            <input
                                ref={iconInputRef}
                                id="logro-icon-input"
                                type="file"
                                accept="image/png,image/jpeg"
                                className="v2-sr-only"
                                onChange={handleIconChange}
                            />
                            <div className="v2-media-upload-actions">
                                <button
                                    type="button"
                                    className="v2-btn-tonal v2-btn-sm"
                                    onClick={() => iconInputRef.current?.click()}
                                    disabled={saving}
                                >
                                    {displayedIconUrl ? 'Cambiar ícono' : 'Seleccionar ícono'}
                                </button>
                                {selectedIconFile && (
                                    <button
                                        type="button"
                                        className="v2-btn-flat v2-btn-sm"
                                        onClick={handleClearSelectedIcon}
                                        disabled={saving}
                                    >
                                        Quitar
                                    </button>
                                )}
                            </div>
                        </div>
                        <p className="v2-body-small v2-opacity-70 v2-m-0">
                            PNG o JPG · Máximo 1 MB
                        </p>
                    </div>
                    {iconError && (
                        <p className="v2-media-upload-error" role="alert">
                            {iconError}
                        </p>
                    )}
                </div>
                <div className="v2-form-group">
                    <label htmlFor="logro-points">Puntos</label>
                    <input id="logro-points" className="v2-input" type="number" min="0" required {...field('points')} />
                </div>

                <div className="v2-admin-criteria-box">
                    <div className="v2-form-group">
                        <label htmlFor="logro-criteria-type">Regla de desbloqueo</label>
                        <select
                            id="logro-criteria-type"
                            className="v2-input v2-select"
                            {...field('criteriaType')}
                        >
                            <option value="exams_completed">Exámenes completados</option>
                            <option value="category_accuracy">Precisión por especialidad</option>
                        </select>
                    </div>

                    {form.criteriaType === 'exams_completed' ? (
                        <div className="v2-form-group v2-mb-0">
                            <label htmlFor="logro-criteria-count">Exámenes completados requeridos *</label>
                            <input
                                id="logro-criteria-count"
                                className="v2-input"
                                type="number"
                                min="1"
                                step="1"
                                required
                                {...field('count')}
                            />
                        </div>
                    ) : (
                        <>
                            {categoriesError && (
                                <div className="v2-case-editor-error v2-mb-16" role="alert">
                                    <i className="material-icons" aria-hidden="true">error_outline</i>
                                    <span className="v2-flex-1">{categoriesError}</span>
                                    <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={loadCategories}>
                                        Reintentar
                                    </button>
                                </div>
                            )}
                            <div className="v2-form-group">
                                <label htmlFor="logro-criteria-category">Especialidad *</label>
                                <select
                                    id="logro-criteria-category"
                                    className="v2-input v2-select"
                                    disabled={categoriesLoading}
                                    required
                                    {...field('category_id')}
                                >
                                    <option value="" disabled>
                                        {categoriesLoading ? 'Cargando especialidades…' : 'Selecciona una especialidad'}
                                    </option>
                                    {categories.map((category) => (
                                        <option key={category.id} value={String(category.id)}>
                                            {category.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="v2-case-editor-grid-2">
                                <div className="v2-form-group v2-mb-0">
                                    <label htmlFor="logro-criteria-accuracy">Precisión mínima (%) *</label>
                                    <input
                                        id="logro-criteria-accuracy"
                                        className="v2-input"
                                        type="number"
                                        min="1"
                                        max="100"
                                        step="1"
                                        required
                                        {...field('accuracy_threshold')}
                                    />
                                </div>
                                <div className="v2-form-group v2-mb-0">
                                    <label htmlFor="logro-criteria-min-exams">Exámenes mínimos en la especialidad *</label>
                                    <input
                                        id="logro-criteria-min-exams"
                                        className="v2-input"
                                        type="number"
                                        min="1"
                                        step="1"
                                        required
                                        {...field('min_exams_in_category')}
                                    />
                                </div>
                            </div>
                        </>
                    )}
                </div>

                <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="v2-btn-tonal" onClick={goBack} disabled={saving}>
                        Cancelar
                    </button>
                    <button type="submit" className="v2-btn-filled" disabled={saving}>
                        {saving ? 'Guardando…' : 'Guardar logro'}
                    </button>
                </div>
            </form>
        </V2AdminFormShell>
    );
};

export default V2AdminLogroForm;
