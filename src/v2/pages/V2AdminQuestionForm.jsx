import { useState, useEffect, useCallback, useMemo } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import { alertSuccess } from '../../services/AlertService';
import { getErrorMessage } from '../utils/errorMessages';
import useAdminFormLifecycle from '../hooks/useAdminFormLifecycle';
import V2AdminFormShell from '../components/V2AdminFormShell';
import V2AdminAnswerListEditor from '../components/V2AdminAnswerListEditor';
import {
  QUESTION_MAX_LENGTH,
  ANSWER_MAX_LENGTH,
  ERROR_VALIDATION,
  createInitialAnswers,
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
              <button type='submit' className='v2-btn-filled' disabled={saving}>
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
