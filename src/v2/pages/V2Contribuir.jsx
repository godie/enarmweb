import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useHistory } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import Auth from '../../modules/Auth';
import { getErrorMessage } from '../utils/errorMessages';
import { useFeedback } from '../components/V2FeedbackProvider';
import useUnsavedChangesGuard from '../hooks/useUnsavedChangesGuard';
import V2AlertBanner from '../components/V2AlertBanner';
import V2Spinner from '../components/V2Spinner';
import '../styles/v2-theme.css';

const DRAFT_STORAGE_KEY_PREFIX = 'v2_contribuir_draft_v1';

const contributionDraftStorageKey = (userId) => `${DRAFT_STORAGE_KEY_PREFIX}:${userId ?? 'anonymous'}`;

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg'];
const QUESTION_TEXT_MAX_LENGTH = 1000;
const ANSWER_TEXT_MAX_LENGTH = 500;
const MIN_QUESTION_OPTIONS = 2;
const MAX_QUESTION_OPTIONS = 4;

let localKeyCounter = 0;
const createLocalKey = () => {
    localKeyCounter += 1;
    return `q-${Date.now()}-${localKeyCounter}`;
};

const createEmptyCaseQuestion = () => ({
    key: createLocalKey(),
    text: '',
    opciones: ['', '', '', ''],
    correcta: 0,
    perla: '',
});

const createEmptyCaseForm = (categoria = '') => ({
    name: '',
    categoria,
    caso: '',
    questions: [createEmptyCaseQuestion()],
    existingImageUrl: null,
});

const createEmptyQuestionForm = () => ({
    clinicalCaseId: '',
    clinicalCaseName: '',
    clinicalCaseDescription: '',
    text: '',
    opciones: ['', '', '', ''],
});

const normalizeCategoryName = (value) =>
    String(value || '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

const mapPrefillCaseQuestions = (rawQuestions) => {
    if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
        return [createEmptyCaseQuestion()];
    }

    return rawQuestions.map((question) => {
        const rawAnswers = Array.isArray(question?.answers) ? question.answers : [];
        const opciones = ['', '', '', ''];
        let correcta = 0;
        let perla = '';

        rawAnswers.slice(0, 4).forEach((answer, idx) => {
            opciones[idx] = typeof answer?.text === 'string' ? answer.text : '';
            if (answer?.is_correct === true) {
                correcta = idx;
                if (typeof answer?.description === 'string' && answer.description.trim()) {
                    perla = answer.description;
                }
            }
        });

        if (!perla) {
            const answerWithDesc = rawAnswers.find(
                (answer) => typeof answer?.description === 'string' && answer.description.trim()
            );
            if (answerWithDesc) {
                perla = answerWithDesc.description;
            }
        }

        return {
            key: createLocalKey(),
            text: typeof question?.text === 'string' ? question.text : '',
            opciones,
            correcta,
            perla,
        };
    });
};

const mapPrefillQuestionOptions = (rawAnswers) => {
    if (!Array.isArray(rawAnswers) || rawAnswers.length === 0) {
        return ['', '', '', ''];
    }
    const texts = rawAnswers
        .slice(0, MAX_QUESTION_OPTIONS)
        .map((item) => (typeof item === 'string' ? item : (typeof item?.text === 'string' ? item.text : '')));
    while (texts.length < MIN_QUESTION_OPTIONS) {
        texts.push('');
    }
    return texts;
};

const readSessionDraft = (userId) => {
    try {
        const raw = window.sessionStorage.getItem(contributionDraftStorageKey(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
};

const writeSessionDraft = (draft, userId) => {
    try {
        window.sessionStorage.setItem(contributionDraftStorageKey(userId), JSON.stringify(draft));
    } catch {
        // Ignore storage quota or private mode errors
    }
};

const clearSessionDraft = (userId) => {
    try {
        window.sessionStorage.removeItem(contributionDraftStorageKey(userId));
    } catch {
        // Ignore storage errors
    }
};

const formatFileSize = (bytes) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes >= 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

const formatSavedTime = (timestamp) => {
    if (!timestamp) return null;
    const diffMs = Date.now() - timestamp;
    if (diffMs < 60_000) return 'hace un momento';
    const diffMins = Math.floor(diffMs / 60_000);
    if (diffMins < 60) return `hace ${diffMins} min`;
    const date = new Date(timestamp);
    return date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
};

const V2Contribuir = () => {
    const location = useLocation();
    const history = useHistory();
    const { showSnackbar } = useFeedback();
    const { markDirty: markGuardDirty, clearDirty: clearGuardDirty } = useUnsavedChangesGuard(history);

    const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
    const queryMode = searchParams.get('mode')?.trim() || '';
    const queryCaseId = searchParams.get('caseId')?.trim() || '';
    const hasDirectIdParam = Boolean(searchParams.get('id')?.trim());

    const prefill = location.state?.prefill || null;
    const hasIncomingContext = Boolean(prefill) || queryMode === 'question' || Boolean(queryCaseId);

    const currentUser = useMemo(() => Auth.getUserInfo() || null, []);
    const currentUserId = currentUser?.id ?? null;

    const initialBootstrap = useMemo(() => {
        const savedDraft = hasIncomingContext ? null : readSessionDraft(currentUserId);
        const initialMode = prefill?.mode === 'question' || queryMode === 'question' || Boolean(queryCaseId)
            ? 'question'
            : prefill?.mode === 'case' || Boolean(prefill?.description)
                ? 'case'
                : savedDraft?.mode === 'question'
                    ? 'question'
                    : 'case';

        let initialCaseForm = createEmptyCaseForm();
        if (prefill && (prefill.mode === 'case' || !prefill.mode)) {
            initialCaseForm = {
                name: typeof prefill.name === 'string' ? prefill.name : '',
                categoria: prefill.categoryId != null ? String(prefill.categoryId) : '',
                caso: typeof prefill.description === 'string' ? prefill.description : '',
                questions: mapPrefillCaseQuestions(prefill.questions),
                existingImageUrl: typeof prefill.imageUrl === 'string' ? prefill.imageUrl : null,
            };
        } else if (savedDraft?.caseForm) {
            const draftQuestions = Array.isArray(savedDraft.caseForm.questions) && savedDraft.caseForm.questions.length > 0
                ? savedDraft.caseForm.questions.map((q) => ({
                    key: createLocalKey(),
                    text: typeof q?.text === 'string' ? q.text : '',
                    opciones: Array.isArray(q?.opciones) && q.opciones.length === 4 ? q.opciones : ['', '', '', ''],
                    correcta: Number.isInteger(q?.correcta) ? q.correcta : 0,
                    perla: typeof q?.perla === 'string' ? q.perla : '',
                }))
                : [createEmptyCaseQuestion()];
            initialCaseForm = {
                name: typeof savedDraft.caseForm.name === 'string' ? savedDraft.caseForm.name : '',
                categoria: typeof savedDraft.caseForm.categoria === 'string' ? savedDraft.caseForm.categoria : '',
                caso: typeof savedDraft.caseForm.caso === 'string' ? savedDraft.caseForm.caso : '',
                questions: draftQuestions,
                existingImageUrl: typeof savedDraft.caseForm.existingImageUrl === 'string' ? savedDraft.caseForm.existingImageUrl : null,
            };
        }

        let initialQuestionForm = createEmptyQuestionForm();
        if (prefill?.mode === 'question' || Boolean(queryCaseId)) {
            initialQuestionForm = {
                clinicalCaseId: prefill?.clinicalCaseId != null ? String(prefill.clinicalCaseId) : queryCaseId,
                clinicalCaseName: typeof prefill?.clinicalCaseName === 'string' ? prefill.clinicalCaseName : '',
                clinicalCaseDescription: typeof prefill?.clinicalCaseDescription === 'string' ? prefill.clinicalCaseDescription : '',
                text: typeof prefill?.questionText === 'string' ? prefill.questionText : '',
                opciones: mapPrefillQuestionOptions(prefill?.answers),
            };
        } else if (savedDraft?.questionForm) {
            initialQuestionForm = {
                clinicalCaseId: typeof savedDraft.questionForm.clinicalCaseId === 'string' ? savedDraft.questionForm.clinicalCaseId : '',
                clinicalCaseName: typeof savedDraft.questionForm.clinicalCaseName === 'string' ? savedDraft.questionForm.clinicalCaseName : '',
                clinicalCaseDescription: typeof savedDraft.questionForm.clinicalCaseDescription === 'string' ? savedDraft.questionForm.clinicalCaseDescription : '',
                text: typeof savedDraft.questionForm.text === 'string' ? savedDraft.questionForm.text : '',
                opciones: mapPrefillQuestionOptions(savedDraft.questionForm.opciones),
            };
        }

        const initialRejectionReason = typeof prefill?.rejectionReason === 'string'
            ? prefill.rejectionReason
            : (typeof savedDraft?.rejectionReason === 'string' ? savedDraft.rejectionReason : '');

        return {
            mode: initialMode,
            caseForm: initialCaseForm,
            questionForm: initialQuestionForm,
            rejectionReason: initialRejectionReason,
            isCorrection: Boolean(initialRejectionReason || prefill?.sourceContributionId || savedDraft?.isCorrection),
            restoredFromDraft: Boolean(savedDraft),
            lastSavedAt: typeof savedDraft?.updatedAt === 'number' ? savedDraft.updatedAt : null,
        };
    }, [hasIncomingContext, prefill, queryCaseId, queryMode, currentUserId]);

    const prefillCategoryName = typeof prefill?.categoryName === 'string' ? prefill.categoryName : '';
    const prefillCategoryId = prefill?.categoryId != null ? String(prefill.categoryId) : '';

    const [mode, setMode] = useState(initialBootstrap.mode);
    const [caseForm, setCaseForm] = useState(initialBootstrap.caseForm);
    const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
    const [questionForm, setQuestionForm] = useState(initialBootstrap.questionForm);
    const [rejectionReason, setRejectionReason] = useState(initialBootstrap.rejectionReason);
    const [isCorrection, setIsCorrection] = useState(initialBootstrap.isCorrection);
    const [rejectionExpanded, setRejectionExpanded] = useState(true);
    const [dismissedDirectIdNotice, setDismissedDirectIdNotice] = useState(false);

    const [selectedImageFile, setSelectedImageFile] = useState(null);
    const [selectedImagePreviewUrl, setSelectedImagePreviewUrl] = useState(null);
    const [imageError, setImageError] = useState(null);
    const fileInputRef = useRef(null);

    const [categories, setCategories] = useState([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);
    const [categoriesError, setCategoriesError] = useState(null);

    const [caseSearchQuery, setCaseSearchQuery] = useState('');
    const [publishedCases, setPublishedCases] = useState([]);
    const [publishedCasesLoading, setPublishedCasesLoading] = useState(false);
    const [publishedCasesError, setPublishedCasesError] = useState(null);

    const [loading, setLoading] = useState(false);
    const [submitError, setSubmitError] = useState(null);
    const [isDirty, setIsDirty] = useState(initialBootstrap.restoredFromDraft);
    const [lastSavedAt, setLastSavedAt] = useState(initialBootstrap.lastSavedAt);

    useEffect(() => {
        if (initialBootstrap.restoredFromDraft) {
            markGuardDirty();
        }
    }, [initialBootstrap.restoredFromDraft, markGuardDirty]);

    useEffect(() => {
        return () => {
            if (selectedImagePreviewUrl) {
                URL.revokeObjectURL(selectedImagePreviewUrl);
            }
        };
    }, [selectedImagePreviewUrl]);

    const persistDraft = useCallback((nextMode, nextCaseForm, nextQuestionForm, nextRejection = rejectionReason, nextIsCorrection = isCorrection) => {
        const now = Date.now();
        writeSessionDraft(
            {
                mode: nextMode,
                caseForm: nextCaseForm,
                questionForm: nextQuestionForm,
                rejectionReason: nextRejection,
                isCorrection: nextIsCorrection,
                updatedAt: now,
            },
            currentUserId
        );
        setLastSavedAt(now);
        setIsDirty(true);
        markGuardDirty();
    }, [isCorrection, markGuardDirty, rejectionReason, currentUserId]);

    const resetDirtyAndDraft = useCallback(() => {
        clearGuardDirty();
        clearSessionDraft(currentUserId);
        setIsDirty(false);
        setLastSavedAt(null);
    }, [clearGuardDirty, currentUserId]);

    const loadCategories = useCallback(async () => {
        setCategoriesLoading(true);
        setCategoriesError(null);
        try {
            const res = await ExamService.loadCategories();
            const data = Array.isArray(res.data) ? res.data : [];
            setCategories(data);
            if (data.length > 0) {
                const matchedCategory = prefillCategoryId
                    ? data.find((cat) => String(cat.id) === prefillCategoryId)
                    : prefillCategoryName
                        ? data.find((cat) => normalizeCategoryName(cat.name) === normalizeCategoryName(prefillCategoryName))
                        : null;
                const defaultCategoryId = String(matchedCategory?.id ?? data[0].id);
                setCaseForm((prev) => ({ ...prev, categoria: prev.categoria || defaultCategoryId }));
            }
        } catch (err) {
            console.error('Error loading categories:', { status: err?.response?.status ?? 'network_error' });
            setCategories([]);
            setCategoriesError('No se pudieron cargar las especialidades.');
        } finally {
            setCategoriesLoading(false);
        }
    }, [prefillCategoryId, prefillCategoryName]);

    useEffect(() => {
        loadCategories();
    }, [loadCategories]);

    const loadPublishedCases = useCallback(async (search = '') => {
        setPublishedCasesLoading(true);
        setPublishedCasesError(null);
        try {
            const params = { per_page: 20, status: 'published' };
            if (search.trim()) {
                params.q = search.trim();
            }
            const res = await ExamService.getClinicalCases(1, params);
            const list = Array.isArray(res.data?.clinical_cases)
                ? res.data.clinical_cases
                : (Array.isArray(res.data) ? res.data : []);
            setPublishedCases(list);
        } catch (err) {
            console.error('Error loading published cases:', { status: err?.response?.status ?? 'network_error' });
            setPublishedCases([]);
            setPublishedCasesError('No se pudieron cargar los casos clínicos publicados.');
        } finally {
            setPublishedCasesLoading(false);
        }
    }, []);

    useEffect(() => {
        if (mode !== 'question') return undefined;
        const timer = setTimeout(() => {
            loadPublishedCases(caseSearchQuery);
        }, 200);
        return () => clearTimeout(timer);
    }, [caseSearchQuery, loadPublishedCases, mode]);

    useEffect(() => {
        if (mode !== 'question') return;
        const targetId = questionForm.clinicalCaseId;
        if (!targetId || questionForm.clinicalCaseName) return;

        let cancelled = false;
        ExamService.getCaso(targetId)
            .then((res) => {
                if (cancelled || !res?.data) return;
                setQuestionForm((prev) => (
                    prev.clinicalCaseId === targetId
                        ? {
                            ...prev,
                            clinicalCaseName: res.data.name || `Caso clínico #${targetId}`,
                            clinicalCaseDescription: res.data.description || '',
                        }
                        : prev
                ));
            })
            .catch((err) => {
                console.error('Error loading preselected case:', { status: err?.response?.status ?? 'network_error' });
            });
        return () => {
            cancelled = true;
        };
    }, [mode, questionForm.clinicalCaseId, questionForm.clinicalCaseName]);

    const handleModeSwitch = (nextMode) => {
        if (nextMode === mode) return;
        setMode(nextMode);
        setSubmitError(null);
        if (isDirty) {
            persistDraft(nextMode, caseForm, questionForm);
        }
    };

    // --- Case mode handlers ---
    const updateCaseForm = (updater) => {
        setCaseForm((prev) => {
            const next = typeof updater === 'function' ? updater(prev) : updater;
            persistDraft(mode, next, questionForm);
            return next;
        });
    };

    const handleCaseFieldChange = (field, value) => {
        updateCaseForm((prev) => ({ ...prev, [field]: value }));
    };

    const safeQuestionIdx = Math.min(activeQuestionIdx, Math.max(0, caseForm.questions.length - 1));
    const activeQuestion = caseForm.questions[safeQuestionIdx] || createEmptyCaseQuestion();

    const updateActiveQuestion = (updater) => {
        updateCaseForm((prev) => {
            const idx = Math.min(activeQuestionIdx, prev.questions.length - 1);
            const nextQuestions = prev.questions.map((q, i) => (i === idx ? updater(q) : q));
            return { ...prev, questions: nextQuestions };
        });
    };

    const handleAddCaseQuestion = () => {
        const nextIdx = caseForm.questions.length;
        updateCaseForm((prev) => ({
            ...prev,
            questions: [...prev.questions, createEmptyCaseQuestion()],
        }));
        setActiveQuestionIdx(nextIdx);
    };

    const handleRemoveCaseQuestion = (idxToRemove) => {
        if (caseForm.questions.length <= 1) return;
        updateCaseForm((prev) => ({
            ...prev,
            questions: prev.questions.filter((_, idx) => idx !== idxToRemove),
        }));
        setActiveQuestionIdx((prev) => Math.max(0, prev >= idxToRemove ? prev - 1 : prev));
    };

    const handleImageFileChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        setImageError(null);

        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            setImageError('La imagen debe ser PNG o JPG.');
            event.target.value = '';
            return;
        }
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
            setImageError('La imagen no debe superar 5 MB.');
            event.target.value = '';
            return;
        }

        if (selectedImagePreviewUrl) {
            URL.revokeObjectURL(selectedImagePreviewUrl);
        }
        setSelectedImageFile(file);
        setSelectedImagePreviewUrl(URL.createObjectURL(file));
        setIsDirty(true);
        markGuardDirty();
    };

    const handleRemoveImage = () => {
        if (selectedImagePreviewUrl) {
            URL.revokeObjectURL(selectedImagePreviewUrl);
        }
        setSelectedImageFile(null);
        setSelectedImagePreviewUrl(null);
        setImageError(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        if (caseForm.existingImageUrl) {
            updateCaseForm((prev) => ({ ...prev, existingImageUrl: null }));
        }
    };

    // --- Question mode handlers ---
    const updateQuestionForm = (updater) => {
        setQuestionForm((prev) => {
            const next = typeof updater === 'function' ? updater(prev) : updater;
            persistDraft(mode, caseForm, next);
            return next;
        });
    };

    const handleSelectPublishedCase = (caseItem) => {
        updateQuestionForm((prev) => ({
            ...prev,
            clinicalCaseId: String(caseItem.id),
            clinicalCaseName: caseItem.name || `Caso clínico #${caseItem.id}`,
            clinicalCaseDescription: caseItem.description || '',
        }));
    };

    const handleQuestionOptionChange = (idx, value) => {
        updateQuestionForm((prev) => {
            const nextOps = [...prev.opciones];
            nextOps[idx] = value;
            return { ...prev, opciones: nextOps };
        });
    };

    const handleAddQuestionOption = () => {
        if (questionForm.opciones.length >= MAX_QUESTION_OPTIONS) return;
        updateQuestionForm((prev) => ({
            ...prev,
            opciones: [...prev.opciones, ''],
        }));
    };

    const handleRemoveQuestionOption = (idxToRemove) => {
        if (questionForm.opciones.length <= MIN_QUESTION_OPTIONS) return;
        updateQuestionForm((prev) => ({
            ...prev,
            opciones: prev.opciones.filter((_, idx) => idx !== idxToRemove),
        }));
    };

    const handleDiscardDraft = () => {
        resetDirtyAndDraft();
        setRejectionReason('');
        setIsCorrection(false);
        setSubmitError(null);
        setImageError(null);
        if (selectedImagePreviewUrl) {
            URL.revokeObjectURL(selectedImagePreviewUrl);
        }
        setSelectedImageFile(null);
        setSelectedImagePreviewUrl(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        setCaseForm(createEmptyCaseForm(caseForm.categoria || (categories[0] ? String(categories[0].id) : '')));
        setActiveQuestionIdx(0);
        setQuestionForm(createEmptyQuestionForm());
    };

    const submitCaseContribution = async () => {
        if (loading || categoriesLoading || !caseForm.categoria || categories.length === 0) return;

        if (!caseForm.name.trim()) {
            setSubmitError('Ingresa un título para el caso clínico.');
            return;
        }
        if (!caseForm.caso.trim()) {
            setSubmitError('Describe el escenario clínico antes de enviar.');
            return;
        }

        for (let i = 0; i < caseForm.questions.length; i += 1) {
            const q = caseForm.questions[i];
            const hasEmptyOption = q.opciones.some((op) => !op.trim());
            if (!q.text.trim() || hasEmptyOption || !q.perla.trim()) {
                setActiveQuestionIdx(i);
                setSubmitError(`Completa el enunciado, las 4 opciones y la perla médica de la Pregunta ${i + 1}.`);
                return;
            }
        }

        setLoading(true);
        setSubmitError(null);
        try {
            const payload = {
                name: caseForm.name.trim(),
                description: caseForm.caso.trim(),
                category_id: Number(caseForm.categoria),
                questions_attributes: caseForm.questions.map((q) => ({
                    text: q.text.trim(),
                    answers_attributes: q.opciones.map((opcion, idx) => ({
                        text: opcion.trim(),
                        is_correct: idx === q.correcta,
                        description: idx === q.correcta ? q.perla.trim() : '',
                    })),
                })),
            };
            const res = await ExamService.saveCaso(payload);
            const createdCaseId = res?.data?.id;

            let imageUploadFailed = false;
            if (selectedImageFile && createdCaseId) {
                try {
                    await ExamService.uploadClinicalCaseImage(createdCaseId, selectedImageFile);
                } catch (imgErr) {
                    console.error('Error uploading clinical case image:', { status: imgErr?.response?.status ?? 'network_error' });
                    imageUploadFailed = true;
                }
            }

            if (imageUploadFailed) {
                showSnackbar('Tu caso fue enviado a revisión, pero la imagen no pudo subirse.', { variant: 'warning' });
            } else {
                showSnackbar('¡Aporte enviado! Tu caso clínico fue enviado a revisión con éxito.', { variant: 'success' });
            }
            resetDirtyAndDraft();
            setRejectionReason('');
            setIsCorrection(false);
            setCaseForm((prev) => createEmptyCaseForm(prev.categoria));
            setActiveQuestionIdx(0);
            if (selectedImagePreviewUrl) {
                URL.revokeObjectURL(selectedImagePreviewUrl);
            }
            setSelectedImageFile(null);
            setSelectedImagePreviewUrl(null);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        } catch (err) {
            console.error('Error submitting clinical case:', { status: err?.response?.status ?? 'network_error' });
            const msg = getErrorMessage(err, 'No se pudo enviar el caso clínico. Intenta de nuevo.');
            setSubmitError(msg);
        } finally {
            setLoading(false);
        }
    };

    const submitQuestionContribution = async () => {
        if (loading) return;

        const caseId = Number(questionForm.clinicalCaseId);
        if (!Number.isInteger(caseId) || caseId <= 0) {
            setSubmitError('Selecciona un caso clínico publicado para asociar tu pregunta.');
            return;
        }
        const trimmedText = questionForm.text.trim();
        if (!trimmedText || trimmedText.length > QUESTION_TEXT_MAX_LENGTH) {
            setSubmitError('Ingresa un enunciado válido (máximo 1000 caracteres).');
            return;
        }
        const cleanedOptions = questionForm.opciones.map((op) => op.trim()).filter(Boolean);
        if (cleanedOptions.length < MIN_QUESTION_OPTIONS || cleanedOptions.length > MAX_QUESTION_OPTIONS) {
            setSubmitError('Ingresa entre 2 y 4 opciones de respuesta no vacías.');
            return;
        }
        if (cleanedOptions.some((op) => op.length > ANSWER_TEXT_MAX_LENGTH)) {
            setSubmitError('Cada opción de respuesta debe tener como máximo 500 caracteres.');
            return;
        }

        setLoading(true);
        setSubmitError(null);
        try {
            await ExamService.createQuestionContribution(caseId, {
                text: trimmedText,
                answers_attributes: cleanedOptions.map((text) => ({ text })),
            });
            showSnackbar('¡Pregunta enviada! Tu aporte quedó en revisión para confirmación de clave.', { variant: 'success' });
            resetDirtyAndDraft();
            setRejectionReason('');
            setIsCorrection(false);
            setQuestionForm((prev) => ({
                ...prev,
                text: '',
                opciones: ['', '', '', ''],
            }));
        } catch (err) {
            console.error('Error submitting question contribution:', { status: err?.response?.status ?? 'network_error' });
            const msg = getErrorMessage(err, 'No se pudo enviar la pregunta. Intenta de nuevo.');
            setSubmitError(msg);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (mode === 'case') {
            submitCaseContribution();
        } else {
            submitQuestionContribution();
        }
    };

    const caseSubmitDisabled = loading || categoriesLoading || !caseForm.categoria || categories.length === 0;
    const questionSubmitDisabled = loading || !questionForm.clinicalCaseId;
    const showDirectIdNotice = hasDirectIdParam && !dismissedDirectIdNotice;
    const previewImageSrc = selectedImagePreviewUrl || caseForm.existingImageUrl;
    const savedTimeLabel = formatSavedTime(lastSavedAt);

    return (
        <main className='v2-page-wide'>
            {/* Page Header + Segmented Mode Switcher */}
            <header className='v2-studio-header'>
                <div>
                    <h1 className='v2-headline-medium v2-m-0'>Contribuir</h1>
                    <p className='v2-body-large v2-opacity-70 v2-m-0'>
                        Tu aporte mejora la preparación de miles de colegas aspirantes.
                    </p>
                </div>

                <div className='v2-studio-segmented' role='tablist' aria-label='Tipo de contribución'>
                    <button
                        id='tab-mode-case'
                        type='button'
                        role='tab'
                        aria-selected={mode === 'case'}
                        aria-controls='studio-panel-case'
                        className={`v2-studio-segment-btn ${mode === 'case' ? 'v2-studio-segment-btn--active' : ''}`}
                        onClick={() => handleModeSwitch('case')}
                    >
                        Caso clínico
                    </button>
                    <button
                        id='tab-mode-question'
                        type='button'
                        role='tab'
                        aria-selected={mode === 'question'}
                        aria-controls='studio-panel-question'
                        className={`v2-studio-segment-btn ${mode === 'question' ? 'v2-studio-segment-btn--active' : ''}`}
                        onClick={() => handleModeSwitch('question')}
                    >
                        Pregunta a caso existente
                    </button>
                </div>
            </header>

            {showDirectIdNotice && (
                <V2AlertBanner
                    variant="info"
                    title="Edición directa no disponible"
                    message="No es posible editar una contribución existente desde este enlace. Puedes consultar el estado y los comentarios de tus aportes en Mis Contribuciones o enviar un nuevo caso clínico."
                    onDismiss={() => setDismissedDirectIdNotice(true)}
                    className="v2-mb-24"
                />
            )}

            {/* Collapsible Rejection-Feedback Banner */}
            {rejectionReason && (
                <section aria-label='Motivo de rechazo' className='v2-studio-rejection-banner'>
                    <div className='v2-studio-rejection-header'>
                        <div className='v2-studio-rejection-lead'>
                            <i className='material-icons' style={{ fontSize: '22px', marginTop: '1px' }} aria-hidden='true'>error</i>
                            <div>
                                <h2 className='v2-studio-rejection-title'>Motivo de rechazo — Versión anterior</h2>
                                {rejectionExpanded && (
                                    <p id='studio-rejection-body' className='v2-studio-rejection-body'>
                                        {rejectionReason}
                                    </p>
                                )}
                            </div>
                        </div>
                        <button
                            type='button'
                            className='v2-studio-rejection-toggle'
                            aria-expanded={rejectionExpanded}
                            aria-controls='studio-rejection-body'
                            aria-label={rejectionExpanded ? 'Ocultar motivo de rechazo' : 'Mostrar motivo de rechazo'}
                            onClick={() => setRejectionExpanded((prev) => !prev)}
                        >
                            <i className='material-icons' aria-hidden='true'>
                                {rejectionExpanded ? 'expand_less' : 'expand_more'}
                            </i>
                        </button>
                    </div>
                </section>
            )}

            {mode === 'case' ? (
                <form
                    id='studio-panel-case'
                    role='tabpanel'
                    aria-labelledby='tab-mode-case'
                    onSubmit={handleSubmit}
                    className='v2-studio-grid'
                >
                    {/* Left Column (55%): Datos del caso, Escenario Clínico, Imagen clínica */}
                    <div className='v2-studio-col-primary'>
                        <section className='v2-studio-card'>
                            <h2 className='v2-studio-card-title'>Datos del caso</h2>

                            <div className='v2-studio-field'>
                                <label className='v2-studio-label' htmlFor='case-title-input'>
                                    Título del caso <span style={{ color: 'var(--md-sys-color-error, #ba1a1a)' }}>*</span>
                                </label>
                                <input
                                    id='case-title-input'
                                    type='text'
                                    className='v2-studio-input'
                                    placeholder='Ej. Cetoacidosis diabética en adolescente'
                                    value={caseForm.name}
                                    onChange={(e) => handleCaseFieldChange('name', e.target.value)}
                                    maxLength={200}
                                    required
                                    aria-required='true'
                                />
                            </div>

                            {categoriesError ? (
                                <div className='v2-card-tonal v2-flex-align-center v2-gap-12' role='alert'>
                                    <span className='v2-body-medium v2-flex-1'>{categoriesError}</span>
                                    <button type='button' className='v2-btn-tonal' onClick={loadCategories}>Reintentar</button>
                                </div>
                            ) : categoriesLoading ? (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0' role='status'>Cargando especialidades…</p>
                            ) : categories.length === 0 ? (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0'>No hay especialidades disponibles en este momento.</p>
                            ) : (
                                <div className='v2-studio-field'>
                                    <label className='v2-studio-label' htmlFor='categoria-select'>
                                        Especialidad / Categoría <span style={{ color: 'var(--md-sys-color-error, #ba1a1a)' }}>*</span>
                                    </label>
                                    <select
                                        id='categoria-select'
                                        className='v2-studio-select'
                                        value={caseForm.categoria}
                                        onChange={(e) => handleCaseFieldChange('categoria', e.target.value)}
                                        required
                                        aria-required='true'
                                    >
                                        {categories.map((cat) => (
                                            <option key={cat.id} value={String(cat.id)}>{cat.name}</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </section>

                        <section className='v2-studio-card'>
                            <div className='v2-studio-card-header'>
                                <h2 className='v2-studio-card-title'>Escenario Clínico</h2>
                                <span className='v2-studio-card-hint'>Viñeta clínica</span>
                            </div>

                            <div className='v2-studio-field'>
                                <label className='v2-studio-label' htmlFor='caso-input'>
                                    Descripción detallada <span style={{ color: 'var(--md-sys-color-error, #ba1a1a)' }}>*</span>
                                </label>
                                <textarea
                                    id='caso-input'
                                    className='v2-studio-textarea'
                                    rows={7}
                                    placeholder='Paciente masculino de 45 años...'
                                    value={caseForm.caso}
                                    onChange={(e) => handleCaseFieldChange('caso', e.target.value)}
                                    required
                                    aria-required='true'
                                />
                            </div>
                        </section>

                        <section className='v2-studio-card'>
                            <div className='v2-studio-card-header'>
                                <h2 className='v2-studio-card-title'>Imagen clínica (opcional)</h2>
                                <span className='v2-studio-card-hint'>PNG o JPG · máx. 5 MB</span>
                            </div>

                            <input
                                ref={fileInputRef}
                                id='case-image-input'
                                type='file'
                                accept='image/png,image/jpeg'
                                onChange={handleImageFileChange}
                                style={{ display: 'none' }}
                                aria-label='Seleccionar imagen clínica'
                            />

                            {previewImageSrc ? (
                                <div className='v2-studio-image-box v2-studio-image-box--row'>
                                    <div className='v2-studio-image-preview-wrap'>
                                        <img
                                            src={previewImageSrc}
                                            alt={selectedImageFile ? `Vista previa de ${selectedImageFile.name}` : 'Vista previa de la imagen clínica'}
                                            className='v2-studio-image-thumb'
                                        />
                                        <div className='v2-studio-image-meta'>
                                            <p className='v2-studio-image-name'>
                                                {selectedImageFile
                                                    ? `${selectedImageFile.name} · ${formatFileSize(selectedImageFile.size)}`
                                                    : 'Imagen de la versión anterior'}
                                            </p>
                                            <p className='v2-studio-image-sub'>
                                                {selectedImageFile
                                                    ? 'Imagen adjunta correctamente'
                                                    : 'Selecciona un archivo PNG/JPG si deseas subirla en esta nueva versión'}
                                            </p>
                                        </div>
                                    </div>
                                    <div className='v2-studio-image-actions'>
                                        <button
                                            type='button'
                                            className='v2-btn-tonal'
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            Cambiar imagen
                                        </button>
                                        <button
                                            type='button'
                                            className='v2-studio-text-btn v2-studio-text-btn--danger'
                                            onClick={handleRemoveImage}
                                            aria-label='Quitar imagen'
                                        >
                                            Quitar
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className='v2-studio-image-box v2-studio-image-box--row'>
                                    <div>
                                        <p className='v2-studio-image-name'>Agrega un ECG, radiografía o foto clínica</p>
                                        <p className='v2-studio-image-sub'>Formatos permitidos: PNG o JPG hasta 5 MB.</p>
                                    </div>
                                    <button
                                        type='button'
                                        className='v2-btn-tonal'
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>add_photo_alternate</i>
                                        Subir imagen
                                    </button>
                                </div>
                            )}

                            {imageError && (
                                <p className='v2-studio-error-inline' role='alert'>{imageError}</p>
                            )}
                        </section>
                    </div>

                    {/* Right Column (45%): Multi-question editor + sticky action bar */}
                    <div className='v2-studio-col-secondary'>
                        <section className='v2-studio-card'>
                            <div className='v2-studio-card-header'>
                                <h2 className='v2-studio-card-title'>
                                    Preguntas del caso ({caseForm.questions.length})
                                </h2>
                                {caseForm.questions.length > 1 && (
                                    <button
                                        type='button'
                                        className='v2-studio-text-btn v2-studio-text-btn--danger'
                                        onClick={() => handleRemoveCaseQuestion(safeQuestionIdx)}
                                        aria-label={`Eliminar Pregunta ${safeQuestionIdx + 1}`}
                                    >
                                        <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>delete_outline</i>
                                        Eliminar
                                    </button>
                                )}
                            </div>

                            {/* Question Pill Switcher */}
                            <div className='v2-studio-pills' role='group' aria-label='Selector de preguntas del caso'>
                                {caseForm.questions.map((q, idx) => (
                                    <button
                                        key={q.key}
                                        type='button'
                                        className={`v2-studio-pill ${idx === safeQuestionIdx ? 'v2-studio-pill--active' : ''}`}
                                        aria-pressed={idx === safeQuestionIdx}
                                        onClick={() => setActiveQuestionIdx(idx)}
                                    >
                                        Pregunta {idx + 1}
                                    </button>
                                ))}
                                <button
                                    type='button'
                                    className='v2-studio-pill v2-studio-pill--add'
                                    onClick={handleAddCaseQuestion}
                                >
                                    + Agregar pregunta
                                </button>
                            </div>

                            <div className='v2-studio-field'>
                                <label className='v2-studio-label' htmlFor='pregunta-input'>
                                    Enunciado de la pregunta <span style={{ color: 'var(--md-sys-color-error, #ba1a1a)' }}>*</span>
                                </label>
                                <input
                                    id='pregunta-input'
                                    type='text'
                                    className='v2-studio-input'
                                    placeholder='¿Cuál es el manejo inicial prioritario?'
                                    value={activeQuestion.text}
                                    onChange={(e) => updateActiveQuestion((q) => ({ ...q, text: e.target.value }))}
                                    required
                                    aria-required='true'
                                />
                            </div>

                            <div className='v2-studio-field'>
                                <span className='v2-studio-label'>Opciones de respuesta (selecciona la correcta)</span>
                                <div className='v2-studio-answer-list'>
                                    {activeQuestion.opciones.map((op, idx) => {
                                        const optionLetter = String.fromCharCode(65 + idx);
                                        const isCorrect = activeQuestion.correcta === idx;
                                        return (
                                            <div
                                                key={idx}
                                                className={`v2-studio-answer-row ${isCorrect ? 'v2-studio-answer-row--correct' : ''}`}
                                            >
                                                <input
                                                    id={`radio-correcta-${idx}`}
                                                    type='radio'
                                                    name={`correcta-${activeQuestion.key}`}
                                                    checked={isCorrect}
                                                    onChange={() => updateActiveQuestion((q) => ({ ...q, correcta: idx }))}
                                                    style={{ width: '18px', height: '18px', accentColor: 'var(--md-sys-color-primary)', flexShrink: 0 }}
                                                    aria-label={`Marcar Opción ${optionLetter} como correcta`}
                                                />
                                                <span className='v2-studio-answer-letter'>{optionLetter}.</span>
                                                <input
                                                    id={`opcion-input-${idx}`}
                                                    type='text'
                                                    className='v2-studio-answer-input'
                                                    placeholder={`Opción ${optionLetter}`}
                                                    aria-label={`Opción ${optionLetter}`}
                                                    value={op}
                                                    onChange={(e) => updateActiveQuestion((q) => {
                                                        const nextOps = [...q.opciones];
                                                        nextOps[idx] = e.target.value;
                                                        return { ...q, opciones: nextOps };
                                                    })}
                                                    required
                                                    aria-required='true'
                                                />
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className='v2-studio-field'>
                                <label className='v2-studio-label' htmlFor='perla-input'>
                                    Perla Médica <span style={{ color: 'var(--md-sys-color-error, #ba1a1a)' }}>*</span>
                                </label>
                                <textarea
                                    id='perla-input'
                                    className='v2-studio-textarea'
                                    rows={4}
                                    placeholder='Explica por qué la respuesta es correcta...'
                                    value={activeQuestion.perla}
                                    onChange={(e) => updateActiveQuestion((q) => ({ ...q, perla: e.target.value }))}
                                    required
                                    aria-required='true'
                                />
                            </div>
                        </section>

                        {submitError && (
                            <V2AlertBanner
                                variant='error'
                                message={submitError}
                                onRetry={submitCaseContribution}
                                onDismiss={() => setSubmitError(null)}
                            />
                        )}

                        <div className='v2-studio-action-bar'>
                            <div className='v2-studio-draft-row'>
                                <span className='v2-studio-draft-status'>
                                    <i className='material-icons' style={{ fontSize: '18px', color: 'var(--md-sys-color-primary)' }} aria-hidden='true'>
                                        {isDirty ? 'cloud_done' : 'edit_note'}
                                    </i>
                                    <span>{isDirty ? 'Borrador protegido' : 'Sin cambios pendientes'}</span>
                                </span>
                                <div className='v2-flex-align-center v2-gap-8'>
                                    {savedTimeLabel && <span>Último guardado: {savedTimeLabel}</span>}
                                    {isDirty && (
                                        <button
                                            type='button'
                                            className='v2-studio-text-btn'
                                            style={{ padding: '2px 8px', fontSize: '12px' }}
                                            onClick={handleDiscardDraft}
                                        >
                                            Descartar
                                        </button>
                                    )}
                                </div>
                            </div>

                            <button
                                type='submit'
                                className='v2-btn-filled v2-btn-h-56 v2-btn-full v2-btn-justify-center'
                                disabled={caseSubmitDisabled}
                            >
                                {loading ? (
                                    <span className='v2-flex-align-center v2-gap-12'>
                                        <V2Spinner size='small' />
                                        Enviando...
                                    </span>
                                ) : (
                                    <>
                                        <span>{isCorrection ? 'Enviar versión corregida' : 'Enviar para Revisión'}</span>
                                        <i className='material-icons' aria-hidden='true'>send</i>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            ) : (
                <form
                    id='studio-panel-question'
                    role='tabpanel'
                    aria-labelledby='tab-mode-question'
                    onSubmit={handleSubmit}
                    className='v2-studio-grid'
                >
                    {/* Left Column: Searchable Published Case Selector */}
                    <div className='v2-studio-col-primary'>
                        <section className='v2-studio-card'>
                            <div className='v2-studio-card-header'>
                                <h2 className='v2-studio-card-title'>Caso clínico publicado</h2>
                                <span className='v2-studio-card-hint'>Selecciona el caso padre</span>
                            </div>

                            <div className='v2-studio-field'>
                                <label className='v2-studio-label' htmlFor='published-case-search'>
                                    Buscar caso clínico publicado
                                </label>
                                <input
                                    id='published-case-search'
                                    type='search'
                                    className='v2-studio-input'
                                    placeholder='Buscar por título del caso...'
                                    value={caseSearchQuery}
                                    onChange={(e) => setCaseSearchQuery(e.target.value)}
                                />
                            </div>

                            {questionForm.clinicalCaseId && (
                                <div className='v2-contrib-scenario-box' aria-live='polite'>
                                    <div className='v2-contrib-section-label'>Caso seleccionado</div>
                                    <p className='v2-title-medium v2-m-0'>
                                        {questionForm.clinicalCaseName || `Caso clínico #${questionForm.clinicalCaseId}`}
                                    </p>
                                    {questionForm.clinicalCaseDescription && (
                                        <p className='v2-body-small v2-opacity-70' style={{ margin: '6px 0 0' }}>
                                            {questionForm.clinicalCaseDescription}
                                        </p>
                                    )}
                                </div>
                            )}

                            {publishedCasesError ? (
                                <div className='v2-card-tonal v2-flex-align-center v2-gap-12' role='alert'>
                                    <span className='v2-body-medium v2-flex-1'>{publishedCasesError}</span>
                                    <button type='button' className='v2-btn-tonal' onClick={() => loadPublishedCases(caseSearchQuery)}>
                                        Reintentar
                                    </button>
                                </div>
                            ) : publishedCasesLoading ? (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0' role='status'>Buscando casos publicados…</p>
                            ) : publishedCases.length === 0 ? (
                                <p className='v2-body-medium v2-opacity-70 v2-m-0'>
                                    No se encontraron casos clínicos publicados con ese criterio.
                                </p>
                            ) : (
                                <div className='v2-studio-case-results' role='listbox' aria-label='Casos clínicos publicados'>
                                    {publishedCases.map((item) => {
                                        const isSelected = String(item.id) === String(questionForm.clinicalCaseId);
                                        return (
                                            <button
                                                key={item.id}
                                                type='button'
                                                role='option'
                                                aria-selected={isSelected}
                                                className={`v2-studio-case-option ${isSelected ? 'v2-studio-case-option--selected' : ''}`}
                                                onClick={() => handleSelectPublishedCase(item)}
                                            >
                                                <div className='v2-label-large'>{item.name}</div>
                                                {item.description && (
                                                    <div className='v2-body-small v2-opacity-70' style={{ marginTop: '4px' }}>
                                                        {item.description.length > 120
                                                            ? `${item.description.slice(0, 120)}…`
                                                            : item.description}
                                                    </div>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </section>

                        <div className='v2-studio-moderation-note' role='note'>
                            <i className='material-icons' style={{ fontSize: '20px', flexShrink: 0 }} aria-hidden='true'>verified_user</i>
                            <span>
                                Los moderadores revisarán tu pregunta y confirmarán la respuesta correcta antes de publicarla. Por seguridad académica, no se selecciona la clave al enviar preguntas independientes.
                            </span>
                        </div>
                    </div>

                    {/* Right Column: Standalone Question Form */}
                    <div className='v2-studio-col-secondary'>
                        <section className='v2-studio-card'>
                            <h2 className='v2-studio-card-title'>Tu pregunta</h2>

                            <div className='v2-studio-field'>
                                <label className='v2-studio-label' htmlFor='standalone-question-input'>
                                    Enunciado de la pregunta <span style={{ color: 'var(--md-sys-color-error, #ba1a1a)' }}>*</span>
                                </label>
                                <textarea
                                    id='standalone-question-input'
                                    className='v2-studio-textarea'
                                    rows={3}
                                    maxLength={QUESTION_TEXT_MAX_LENGTH}
                                    placeholder='¿Cuál es el estudio diagnóstico de primera elección?'
                                    value={questionForm.text}
                                    onChange={(e) => updateQuestionForm((prev) => ({ ...prev, text: e.target.value }))}
                                    required
                                    aria-required='true'
                                />
                                <span className='v2-studio-card-hint'>
                                    {questionForm.text.length}/{QUESTION_TEXT_MAX_LENGTH} caracteres
                                </span>
                            </div>

                            <div className='v2-studio-field'>
                                <div className='v2-studio-card-header'>
                                    <span className='v2-studio-label'>Opciones de respuesta (2 a 4 opciones)</span>
                                    {questionForm.opciones.length < MAX_QUESTION_OPTIONS && (
                                        <button
                                            type='button'
                                            className='v2-studio-pill v2-studio-pill--add'
                                            onClick={handleAddQuestionOption}
                                        >
                                            + Agregar opción
                                        </button>
                                    )}
                                </div>

                                <div className='v2-studio-answer-list'>
                                    {questionForm.opciones.map((op, idx) => {
                                        const optionLetter = String.fromCharCode(65 + idx);
                                        return (
                                            <div key={idx} className='v2-studio-answer-row'>
                                                <span className='v2-studio-answer-letter'>{optionLetter}.</span>
                                                <input
                                                    id={`standalone-opcion-${idx}`}
                                                    type='text'
                                                    className='v2-studio-answer-input'
                                                    maxLength={ANSWER_TEXT_MAX_LENGTH}
                                                    placeholder={`Opción ${optionLetter}`}
                                                    aria-label={`Opción ${optionLetter}`}
                                                    value={op}
                                                    onChange={(e) => handleQuestionOptionChange(idx, e.target.value)}
                                                    required
                                                    aria-required='true'
                                                />
                                                {questionForm.opciones.length > MIN_QUESTION_OPTIONS && (
                                                    <button
                                                        type='button'
                                                        className='v2-contrib-detail-close'
                                                        onClick={() => handleRemoveQuestionOption(idx)}
                                                        aria-label={`Quitar Opción ${optionLetter}`}
                                                    >
                                                        <i className='material-icons' style={{ fontSize: '18px' }} aria-hidden='true'>close</i>
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </section>

                        {submitError && (
                            <V2AlertBanner
                                variant='error'
                                message={submitError}
                                onRetry={submitQuestionContribution}
                                onDismiss={() => setSubmitError(null)}
                            />
                        )}

                        <div className='v2-studio-action-bar'>
                            <div className='v2-studio-draft-row'>
                                <span className='v2-studio-draft-status'>
                                    <i className='material-icons' style={{ fontSize: '18px', color: 'var(--md-sys-color-primary)' }} aria-hidden='true'>
                                        {isDirty ? 'cloud_done' : 'edit_note'}
                                    </i>
                                    <span>{isDirty ? 'Borrador protegido' : 'Sin cambios pendientes'}</span>
                                </span>
                                <div className='v2-flex-align-center v2-gap-8'>
                                    {savedTimeLabel && <span>Último guardado: {savedTimeLabel}</span>}
                                    {isDirty && (
                                        <button
                                            type='button'
                                            className='v2-studio-text-btn'
                                            style={{ padding: '2px 8px', fontSize: '12px' }}
                                            onClick={handleDiscardDraft}
                                        >
                                            Descartar
                                        </button>
                                    )}
                                </div>
                            </div>

                            <button
                                type='submit'
                                className='v2-btn-filled v2-btn-h-56 v2-btn-full v2-btn-justify-center'
                                disabled={questionSubmitDisabled}
                            >
                                {loading ? (
                                    <span className='v2-flex-align-center v2-gap-12'>
                                        <V2Spinner size='small' />
                                        Enviando...
                                    </span>
                                ) : (
                                    <>
                                        <span>{isCorrection ? 'Enviar versión corregida' : 'Enviar pregunta a revisión'}</span>
                                        <i className='material-icons' aria-hidden='true'>send</i>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            )}
        </main>
    );
};

export default V2Contribuir;
