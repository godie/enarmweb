import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import AIService from '../../services/AIService';
import { alertSuccess, confirmDialog } from '../../services/AlertService';
import { getErrorMessage } from '../utils/errorMessages';
import useAdminFormLifecycle from '../hooks/useAdminFormLifecycle';
import V2AdminFormShell from '../components/V2AdminFormShell';
import V2AdminAnswerListEditor from '../components/V2AdminAnswerListEditor';
import V2AlertBanner from '../components/V2AlertBanner';
import {
  QUESTION_MAX_LENGTH,
  ANSWER_MAX_LENGTH,
  ERROR_VALIDATION,
  createInitialAnswers,
  createEmptyAnswer,
  mapLoadedAnswers,
  getCorrectAnswerCount,
  addAnswerItem,
  removeAnswerItem,
  setCorrectAnswerItem,
  updateAnswerItemField,
  buildAnswersAttributes,
} from '../utils/adminAnswerHelpers';
import '../styles/v2-theme.css';

const ANSWER_DESCRIPTION_MAX_LENGTH = 500;

const createInitialForm = () => ({
  id: 0,
  text: '',
  category_id: '',
  clinical_case_id: null,
  clinical_case: null,
  answers: createInitialAnswers(),
  removedAnswerIds: [],
});

const mapLoadedQuestion = (data) => {
  const id = Number(data?.id) > 0 ? Number(data.id) : 0;
  return {
    id,
    text: data?.text || '',
    category_id: data?.category_id != null ? String(data.category_id) : '',
    clinical_case_id: data?.clinical_case_id != null ? Number(data.clinical_case_id) : null,
    clinical_case: data?.clinical_case || null,
    answers: mapLoadedAnswers(data?.answers),
    removedAnswerIds: [],
  };
};

const ERROR_INVALID_KEY = 'Elige una sola respuesta correcta antes de guardar.';
const ERROR_SAVE = 'No se pudo guardar la pregunta. Intenta de nuevo.';
const ERROR_AI_GENERATION = 'No se pudo generar la pregunta con IA. Intenta de nuevo.';
const ERROR_AI_UNAVAILABLE = 'El servicio de IA no está disponible o no está configurado. Revisa la configuración en Inteligencia artificial o escribe la pregunta manualmente.';
const NOTICE_AI_GENERATED = 'Pregunta generada con IA. Revisa el texto y elige una respuesta correcta antes de guardar.';
const NOTICE_AI_CANCELLED = 'Generación cancelada. Puedes intentarlo de nuevo.';
const CONFIRM_AI_REPLACE_TITLE = 'Reemplazar contenido de la pregunta';
const CONFIRM_AI_REPLACE_TEXT = 'La IA generó una nueva propuesta. ¿Deseas reemplazar el contenido actual? Se perderán los cambios de esta pregunta.';

const hasQuestionContent = (currentForm) => Boolean(
  currentForm?.text?.trim()
  || (currentForm?.answers || []).some((answer) => (
    answer?.id > 0
    || answer?.is_correct
    || (answer?.text || '').trim()
    || (answer?.description || '').trim()
  ))
);

const normalizeGeneratedQuestion = (data) => {
  const question = typeof data?.question === 'string' ? data.question.trim() : '';
  if (!question) return null;
  const answers = (Array.isArray(data?.answers) ? data.answers : [])
    .map((answer) => ({
      text: typeof answer?.text === 'string' ? answer.text.trim() : '',
      description: typeof answer?.description === 'string' ? answer.description.trim() : '',
    }))
    .filter((answer) => answer.text.length > 0)
    .slice(0, 8)
    .map((answer) => ({
      text: answer.text.slice(0, ANSWER_MAX_LENGTH),
      description: answer.description.slice(0, ANSWER_DESCRIPTION_MAX_LENGTH),
    }));
  if (answers.length < 2) return null;
  return {
    question: question.slice(0, QUESTION_MAX_LENGTH),
    answers,
  };
};

const mergeRemovedAnswerIds = (currentForm) => {
  const persistedIds = (currentForm.answers || [])
    .filter((answer) => answer.id > 0)
    .map((answer) => answer.id);
  return Array.from(new Set([...(currentForm.removedAnswerIds || []), ...persistedIds]));
};

const V2AdminQuestionForm = ({ readOnly = false }) => {
  const history = useHistory();
  const { id: idParam } = useParams();
  const questionId = Number(idParam);
  const isEdit = Number.isInteger(questionId) && questionId > 0;

  const [form, setForm] = useState(createInitialForm);
  const [caseSearch, setCaseSearch] = useState('');
  const [caseSuggestions, setCaseSuggestions] = useState([]);
  const [searchingCases, setSearchingCases] = useState(false);
  const [caseSearchCompleted, setCaseSearchCompleted] = useState(false);
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(null);
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [aiNotice, setAiNotice] = useState(null);
  const aiAbortRef = useRef(null);
  const isMountedRef = useRef(true);
  const formRef = useRef(form);
  const questionTextRef = useRef(null);
  const shouldFocusQuestionRef = useRef(false);
  const {
    loading,
    setLoading,
    saving,
    setSaving,
    loadError,
    setLoadError,
    saveError: formError,
    setSaveError: setFormError,
    dismissSaveError,
    isDirty,
    markDirty,
    clearDirty,
    confirmLeave,
  } = useAdminFormLifecycle(history, { initialLoading: true, readOnly });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      aiAbortRef.current?.abort();
    };
  }, []);

  useLayoutEffect(() => {
    formRef.current = form;
  }, [form]);

  useEffect(() => {
    if (aiPanelOpen || !aiNotice || !shouldFocusQuestionRef.current) return;
    shouldFocusQuestionRef.current = false;
    questionTextRef.current?.focus();
  }, [aiPanelOpen, aiNotice]);

  const loadCategoriesData = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      const response = await ExamService.loadCategories();
      setCategories(Array.isArray(response?.data) ? response.data : []);
    } catch (err) {
      console.error('Error loading categories for question form:', err?.response?.status ?? err?.message ?? 'sin estado');
      setCategories([]);
      setCategoriesError('No se pudieron cargar las especialidades.');
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const loadQuestionData = useCallback(async () => {
    if (!isEdit) return;
    try {
      const response = await ExamService.getQuestion(idParam);
      setForm(mapLoadedQuestion(response?.data || {}));
      setLoadError(null);
      setFormError(null);
      setCaseSearch('');
      setCaseSuggestions([]);
      setSearchingCases(false);
      setCaseSearchCompleted(false);
      clearDirty();
    } catch (err) {
      console.error('Error loading question:', err?.response?.status ?? err?.message ?? 'sin estado');
      setLoadError('No se pudo cargar la pregunta.');
    }
  }, [clearDirty, idParam, isEdit, setFormError, setLoadError]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (isEdit) {
        await Promise.all([loadCategoriesData(), loadQuestionData()]);
      } else {
        await loadCategoriesData();
      }
      if (!cancelled) setLoading(false);
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [isEdit, loadCategoriesData, loadQuestionData, setLoading]);

  useEffect(() => {
    if (readOnly || form.clinical_case_id) return undefined;
    const term = caseSearch.trim();
    if (term.length < 2) return undefined;
    let cancelled = false;
    const timeoutId = setTimeout(async () => {
      if (cancelled) return;
      try {
        const response = await ExamService.getClinicalCases(1, { q: term });
        if (cancelled) return;
        const cases = Array.isArray(response?.data?.clinical_cases) ? response.data.clinical_cases : [];
        setCaseSuggestions(cases.slice(0, 8));
        setCaseSearchCompleted(true);
      } catch (err) {
        console.error('Error searching clinical cases:', err?.response?.status ?? err?.message ?? 'sin estado');
        if (!cancelled) {
          setCaseSuggestions([]);
          setCaseSearchCompleted(false);
        }
      } finally {
        if (!cancelled) setSearchingCases(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [caseSearch, form.clinical_case_id, readOnly]);

  const categoryMap = useMemo(
    () => new Map(categories.map((category) => [String(category.id), category.name])),
    [categories]
  );

  const hasClinicalCase = Boolean(form.clinical_case_id);
  const caseName = form.clinical_case?.name || (hasClinicalCase ? `Caso #${form.clinical_case_id}` : '');
  const inheritedCategoryId = hasClinicalCase
    ? String(
      form.clinical_case?.category_id
      ?? form.clinical_case?.category?.id
      ?? form.category_id
      ?? ''
    )
    : '';
  const inheritedCategoryName = categoryMap.get(inheritedCategoryId)
    || form.clinical_case?.category?.name
    || '';
  const effectiveCategoryValue = hasClinicalCase ? inheritedCategoryId : form.category_id;

  const handleTextChange = (event) => {
    const value = event.target.value;
    markDirty();
    setForm((prev) => ({ ...prev, text: value }));
    setFormError(null);
  };

  const handleCategoryChange = (event) => {
    const value = event.target.value;
    markDirty();
    setForm((prev) => ({ ...prev, category_id: value }));
    setFormError(null);
  };

  const handleCaseSearchChange = (event) => {
    const value = event.target.value;
    setCaseSearch(value);
    setCaseSuggestions([]);
    setCaseSearchCompleted(false);
    setSearchingCases(value.trim().length >= 2);
    setFormError(null);
  };

  const selectClinicalCase = (clinicalCase) => {
    const parsedCaseId = Number(clinicalCase?.id);
    const caseId = Number.isFinite(parsedCaseId) ? parsedCaseId : clinicalCase?.id;
    markDirty();
    setForm((prev) => ({
      ...prev,
      clinical_case_id: caseId,
      clinical_case: clinicalCase,
      category_id: '',
    }));
    setCaseSearch('');
    setCaseSuggestions([]);
    setSearchingCases(false);
    setCaseSearchCompleted(false);
    setFormError(null);
  };

  const clearClinicalCaseAssociation = () => {
    markDirty();
    setForm((prev) => ({
      ...prev,
      clinical_case_id: null,
      clinical_case: null,
      category_id: '',
    }));
    setCaseSearch('');
    setCaseSuggestions([]);
    setSearchingCases(false);
    setCaseSearchCompleted(false);
    setFormError(null);
  };

  const updateAnswerField = (answerIndex, field, value) => {
    markDirty();
    setForm((prev) => updateAnswerItemField(prev, answerIndex, field, value));
    setFormError(null);
  };

  const addAnswer = () => {
    markDirty();
    setForm(addAnswerItem);
    setFormError(null);
  };

  const removeAnswer = (answerIndex) => {
    markDirty();
    setForm((prev) => removeAnswerItem(prev, answerIndex));
    setFormError(null);
  };

  const setCorrectAnswer = (answerIndex) => {
    markDirty();
    setForm((prev) => setCorrectAnswerItem(prev, answerIndex));
    setFormError(null);
  };

  const toggleAiPanel = () => {
    if (readOnly || aiLoading) return;
    setAiPanelOpen((prev) => !prev);
    setAiError(null);
    setAiNotice(null);
  };

  const handleCancelAi = () => {
    if (!aiLoading) return;
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setAiLoading(false);
    setAiError(null);
    setAiNotice(NOTICE_AI_CANCELLED);
  };

  const handleGenerateQuestion = async () => {
    if (readOnly || aiLoading) return;
    const prompt = aiPrompt.trim();
    if (!prompt) {
      setAiError('Describe un tema o concepto clínico para generar la pregunta.');
      return;
    }

    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiLoading(true);
    setAiError(null);
    setAiNotice(null);

    try {
      const response = await AIService.generateQuestion(prompt, { signal: controller.signal });
      if (!isMountedRef.current || controller.signal.aborted) return;
      const generated = normalizeGeneratedQuestion(response?.data);
      if (!generated) {
        setAiError('La IA no devolvió una pregunta válida. Intenta de nuevo.');
        return;
      }

      const currentForm = formRef.current;
      if (hasQuestionContent(currentForm)) {
        const confirmed = await confirmDialog(CONFIRM_AI_REPLACE_TITLE, CONFIRM_AI_REPLACE_TEXT);
        if (!isMountedRef.current || controller.signal.aborted || !confirmed) return;
      }

      markDirty();
      setForm((prev) => ({
        ...prev,
        text: generated.question,
        answers: generated.answers.map((answer) => ({
          ...createEmptyAnswer(),
          text: answer.text,
          description: answer.description,
          is_correct: false,
        })),
        removedAnswerIds: mergeRemovedAnswerIds(prev),
      }));
      shouldFocusQuestionRef.current = true;
      setFormError(null);
      setAiPanelOpen(false);
      setAiNotice(NOTICE_AI_GENERATED);
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted || !isMountedRef.current) return;
      console.error('Error generating question with AI:', err?.response?.status ?? err?.message ?? 'sin estado');
      if (err?.response?.status === 503) {
        setAiError(ERROR_AI_UNAVAILABLE);
      } else {
        setAiError(getErrorMessage(err, ERROR_AI_GENERATION));
      }
    } finally {
      if (isMountedRef.current && aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setAiLoading(false);
      }
    }
  };

  const getValidationError = () => {
    const missingRequired = !form.text.trim()
      || form.answers.length === 0
      || form.answers.some((answer) => !answer.text.trim())
      || (!form.clinical_case_id && !form.category_id);
    if (missingRequired) return ERROR_VALIDATION;
    const correctAnswerCount = getCorrectAnswerCount(form.answers);
    if (form.id > 0 && correctAnswerCount !== 1) return ERROR_INVALID_KEY;
    if (correctAnswerCount !== 1) return ERROR_VALIDATION;
    return null;
  };

  const buildPayload = () => ({
    id: isEdit ? questionId : 0,
    text: form.text.trim(),
    clinical_case_id: form.clinical_case_id || null,
    category_id: form.clinical_case_id
      ? null
      : (form.category_id ? Number(form.category_id) : null),
    answers_attributes: buildAnswersAttributes(form.answers, form.removedAnswerIds),
  });

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (readOnly || saving) return;
    setFormError(null);
    const validationError = getValidationError();
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setSaving(true);
    try {
      await ExamService.saveQuestion(buildPayload());
      clearDirty();
      await alertSuccess(
        'Preguntas',
        isEdit ? 'Pregunta actualizada correctamente.' : 'Pregunta creada correctamente.'
      );
      history.push(isEdit ? `/admin/questions/${form.id}` : '/admin/questions');
    } catch (err) {
      console.error('Error saving question:', err?.response?.status ?? err?.message ?? 'sin estado');
      const apiError = getErrorMessage(err, ERROR_SAVE);
      setFormError(apiError);
    } finally {
      setSaving(false);
    }
  };

  const goToList = () => confirmLeave(
    '/admin/questions',
    '¿Deseas salir sin guardar los cambios de esta pregunta?'
  );

  const handleRetryLoad = async () => {
    setLoading(true);
    setLoadError(null);
    await Promise.all([loadCategoriesData(), loadQuestionData()]);
    setLoading(false);
  };

  const title = readOnly
    ? `Ver pregunta #${form.id}`
    : (isEdit ? 'Editar pregunta' : 'Nueva pregunta');
  const correctCount = getCorrectAnswerCount(form.answers);
  const hasInvalidLoadedKey = form.id > 0 && correctCount !== 1;
  const hasCaseSearchTerm = !hasClinicalCase && caseSearch.trim().length >= 2;
  const showCaseEmptyState = hasCaseSearchTerm && !searchingCases && caseSearchCompleted && caseSuggestions.length === 0;

  return (
    <V2AdminFormShell
      variant='wide'
      title={title}
      onBack={goToList}
      backDisabled={saving}
      isDirty={isDirty}
      readOnly={readOnly}
      loading={loading}
      loadingLabel='Cargando pregunta…'
      loadError={loadError}
      loadErrorDetail='Revisa tu conexión e intenta de nuevo.'
      onRetryLoad={handleRetryLoad}
      loadErrorBackLabel='Volver a preguntas'
      saveError={formError}
      onDismissSaveError={dismissSaveError}
    >
      <form className='v2-case-editor-form' onSubmit={handleSubmit} noValidate>
        {!readOnly && (
          <>
            {!aiPanelOpen && aiNotice && (
              <V2AlertBanner
                variant='info'
                message={aiNotice}
                onDismiss={() => setAiNotice(null)}
                className='v2-mb-16'
              />
            )}
            {!aiPanelOpen ? (
              <button
                type='button'
                className='v2-btn-tonal v2-ai-toggle'
                onClick={toggleAiPanel}
              >
                <i className='material-icons' aria-hidden='true'>auto_awesome</i>
                Generar pregunta con IA
              </button>
            ) : (
              <section className='v2-card v2-bg-primary-container v2-ai-panel' aria-labelledby='question-ai-panel-title'>
                <div className='v2-ai-panel-header'>
                  <i className='material-icons' aria-hidden='true'>auto_awesome</i>
                  <h3 id='question-ai-panel-title' className='v2-title-medium'>Generar pregunta con IA</h3>
                  <button
                    type='button'
                    className='v2-btn-icon'
                    onClick={toggleAiPanel}
                    disabled={aiLoading}
                    aria-label='Cerrar generador de IA'
                  >
                    <i className='material-icons' aria-hidden='true'>close</i>
                  </button>
                </div>
                <p className='v2-body-medium v2-mb-12'>
                  Describe un tema o concepto clínico y la IA propondrá una pregunta con opciones. Ninguna opción se marcará como correcta.
                </p>
                <label htmlFor='question-ai-prompt' className='v2-label-medium'>Tema o concepto clínico</label>
                <div className='v2-ai-input-group'>
                  <input
                    id='question-ai-prompt'
                    type='text'
                    className='v2-input'
                    placeholder='Ej. manejo inicial de IAMCEST, criterios de sepsis...'
                    value={aiPrompt}
                    onChange={(event) => setAiPrompt(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        handleGenerateQuestion();
                      }
                    }}
                    disabled={aiLoading}
                    autoComplete='off'
                  />
                  {aiLoading ? (
                    <>
                      <button type='button' className='v2-btn-filled' disabled>
                        <span className='v2-spinner v2-spinner-sm' aria-hidden='true'></span>
                        Generando…
                      </button>
                      <button type='button' className='v2-btn-tonal' onClick={handleCancelAi}>
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <button
                      type='button'
                      className='v2-btn-filled'
                      onClick={handleGenerateQuestion}
                      disabled={!aiPrompt.trim()}
                    >
                      <i className='material-icons' aria-hidden='true'>auto_awesome</i>
                      Generar pregunta
                    </button>
                  )}
                </div>
                {aiError && (
                  <V2AlertBanner
                    variant='error'
                    message={aiError}
                    onDismiss={() => setAiError(null)}
                    className='v2-mt-12'
                  />
                )}
                {aiNotice && (
                  <p className='v2-body-small v2-mt-12 v2-mb-0' role='status' aria-live='polite'>
                    {aiNotice}
                  </p>
                )}
              </section>
            )}
          </>
        )}

        <section className='v2-card v2-mb-24'>
          <div className='v2-case-editor-section-header'>
            <span className='v2-icon-box-md v2-icon-box-primary'>
              <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>help_outline</i>
            </span>
            <h2 className='v2-title-large v2-m-0'>Contenido de la pregunta</h2>
          </div>

          {categoriesError && (
            <div className='v2-case-editor-error v2-mb-16' role='alert'>
              <i className='material-icons' aria-hidden='true'>error_outline</i>
              <span className='v2-flex-1'>{categoriesError}</span>
              <button type='button' className='v2-btn-tonal v2-btn-sm' onClick={loadCategoriesData}>Reintentar</button>
            </div>
          )}

          <div className='v2-form-group'>
            <div className='v2-case-editor-label-row'>
              <label htmlFor='question-text'>Texto de la pregunta *</label>
              <span className='v2-label-medium v2-opacity-70'>{form.text.length} / {QUESTION_MAX_LENGTH} caracteres</span>
            </div>
            <textarea
              ref={questionTextRef}
              id='question-text'
              name='text'
              className='v2-input v2-textarea v2-case-editor-question-text'
              value={form.text}
              onChange={handleTextChange}
              disabled={readOnly}
              maxLength={QUESTION_MAX_LENGTH}
              aria-required='true'
              placeholder='Ej. ¿Cuál es el estudio diagnóstico inicial de elección para confirmar la sospecha clínica?'
            />
            <p className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'>
              Redacta un enunciado clínico claro y directo, con un solo concepto evaluado.
            </p>
          </div>

          <div className='v2-case-editor-grid-2'>
            <div className='v2-form-group'>
              <label htmlFor='question-category'>Especialidad *</label>
              <select
                id='question-category'
                name='category_id'
                className='v2-input v2-select'
                value={effectiveCategoryValue}
                onChange={handleCategoryChange}
                aria-required='true'
                disabled={readOnly || hasClinicalCase || categoriesLoading}
              >
                <option value='' disabled>
                  {categoriesLoading ? 'Cargando especialidades…' : 'Selecciona una especialidad'}
                </option>
                {categories.map((category) => (
                  <option key={category.id} value={String(category.id)}>{category.name}</option>
                ))}
              </select>
              {hasClinicalCase ? (
                <p className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'>
                  {inheritedCategoryName
                    ? `Especialidad heredada: ${inheritedCategoryName}`
                    : 'Especialidad heredada del caso clínico'}
                </p>
              ) : (
                <p className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'>
                  Selecciona la especialidad a la que pertenece la pregunta.
                </p>
              )}
            </div>

            <div className='v2-form-group'>
              {hasClinicalCase ? (
                <>
                  <span className='v2-label-medium'>Caso clínico asociado</span>
                  <div className='v2-case-editor-case-chip'>
                    <span className='v2-case-editor-case-selected'>
                      <i className='material-icons' aria-hidden='true'>folder_shared</i>
                      <span className='v2-case-editor-case-name'>{caseName}</span>
                    </span>
                    {!readOnly && (
                      <button
                        type='button'
                        className='v2-btn-tonal v2-btn-sm'
                        onClick={clearClinicalCaseAssociation}
                      >
                        Quitar asociación
                      </button>
                    )}
                  </div>
                  <p className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'>
                    La especialidad se hereda del caso clínico asociado.
                  </p>
                </>
              ) : (
                <>
                  <label htmlFor='question-case-search'>Caso clínico asociado</label>
                  <input
                    id='question-case-search'
                    name='caseSearch'
                    type='search'
                    className='v2-input'
                    value={caseSearch}
                    onChange={handleCaseSearchChange}
                    disabled={readOnly}
                    placeholder='Buscar caso por nombre'
                    autoComplete='off'
                    aria-autocomplete='list'
                    aria-controls='question-case-suggestions'
                    aria-expanded={Boolean(!readOnly && (searchingCases || caseSuggestions.length > 0 || showCaseEmptyState))}
                  />
                  <p className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'>
                    Escribe 2 o más letras para buscar un caso clínico.
                  </p>
                  {!readOnly && hasCaseSearchTerm && (searchingCases || showCaseEmptyState) && (
                    <p
                      id='question-case-status'
                      className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'
                      role='status'
                      aria-live='polite'
                    >
                      {searchingCases ? 'Buscando casos…' : 'No se encontraron casos clínicos.'}
                    </p>
                  )}
                  {!readOnly && !searchingCases && caseSuggestions.length > 0 && (
                    <ul
                      id='question-case-suggestions'
                      className='v2-case-editor-case-suggestions'
                      role='listbox'
                      aria-label='Casos clínicos encontrados'
                    >
                      {caseSuggestions.map((clinicalCase) => (
                        <li key={clinicalCase.id} role='none'>
                          <button
                            type='button'
                            role='option'
                            className='v2-case-editor-case-option'
                            onClick={() => selectClinicalCase(clinicalCase)}
                          >
                            {clinicalCase.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        <section className='v2-card'>
          <div className='v2-case-editor-section-header'>
            <span className='v2-icon-box-md v2-icon-box-primary'>
              <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>fact_check</i>
            </span>
            <div>
              <h2 className='v2-title-large v2-m-0'>Respuestas</h2>
              <p className='v2-body-medium v2-opacity-70 v2-m-0 v2-mt-4'>Marca una sola respuesta correcta.</p>
            </div>
          </div>

          {hasInvalidLoadedKey && (
            <div className='v2-case-editor-question-warning' role='alert'>
              <i className='material-icons' aria-hidden='true'>warning_amber</i>
              <span>Esta pregunta tiene {correctCount} respuestas correctas; elige una antes de guardar</span>
            </div>
          )}

          {form.answers.length === 0 && (
            <p className='v2-body-medium v2-opacity-70'>No hay respuestas. Agrega una opción para continuar.</p>
          )}

          <V2AdminAnswerListEditor
            answers={form.answers}
            hasInvalidLoadedKey={hasInvalidLoadedKey}
            readOnly={readOnly}
            radioNamePrefix='question-correct'
            fieldNamePrefix='answers'
            getAnswerIdSuffix={(answer) => answer.clientKey}
            textMaxLength={ANSWER_MAX_LENGTH}
            descriptionMaxLength={ANSWER_DESCRIPTION_MAX_LENGTH}
            descriptionLabel='Explicación académica'
            addButtonLabel='Agregar respuesta'
            getDeleteAriaLabel={(answerIndex) => `Eliminar respuesta ${answerIndex + 1}`}
            onAdd={addAnswer}
            onRemove={removeAnswer}
            onSetCorrect={setCorrectAnswer}
            onFieldChange={updateAnswerField}
          />
        </section>

        <div className='v2-case-editor-actions'>
          {readOnly ? (
            <button
              type='button'
              className='v2-btn-filled'
              onClick={() => history.push(`/admin/questions/${form.id}/edit`)}
            >
              <i className='material-icons' aria-hidden='true'>edit</i>
              Editar pregunta
            </button>
          ) : (
            <>
              <button type='button' className='v2-btn-tonal' onClick={goToList} disabled={saving}>
                Cancelar
              </button>
              <button type='submit' className='v2-btn-filled' disabled={saving || aiLoading}>
                <i className='material-icons' aria-hidden='true'>save</i>
                {saving ? 'Guardando…' : 'Guardar pregunta'}
              </button>
            </>
          )}
        </div>
      </form>
    </V2AdminFormShell>
  );
};

export default V2AdminQuestionForm;
