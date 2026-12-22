import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import { alertSuccess, alertError, confirmDialog } from '../../services/AlertService';
import V2Spinner from '../components/V2Spinner';
import '../styles/v2-theme.css';

const QUESTION_MAX_LENGTH = 1000;
const ANSWER_MAX_LENGTH = 500;

let clientKeyCounter = 0;
const createClientKey = (prefix) => {
  clientKeyCounter += 1;
  return `${prefix}-new-${clientKeyCounter}`;
};

const createEmptyAnswer = () => ({
  id: 0,
  clientKey: createClientKey('answer'),
  text: '',
  is_correct: false,
  description: '',
});

const createInitialForm = () => ({
  id: 0,
  text: '',
  category_id: '',
  clinical_case_id: null,
  clinical_case: null,
  answers: [createEmptyAnswer(), createEmptyAnswer(), createEmptyAnswer(), createEmptyAnswer()],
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
    answers: (Array.isArray(data?.answers) ? data.answers : []).map((answer) => {
      const answerId = Number(answer?.id) > 0 ? Number(answer.id) : 0;
      return {
        id: answerId,
        clientKey: answerId > 0 ? `answer-${answerId}` : createClientKey('answer'),
        text: answer?.text || '',
        is_correct: Boolean(answer?.is_correct),
        description: answer?.description || '',
      };
    }),
    removedAnswerIds: [],
  };
};

const getApiErrorMessage = (err) => {
  const data = err?.response?.data;
  if (!data) return null;
  if (Array.isArray(data.errors)) {
    const joined = data.errors
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
      .join(' ');
    if (joined) return joined;
  }
  if (typeof data.errors === 'string' && data.errors.trim()) return data.errors.trim();
  if (typeof data.error === 'string' && data.error.trim()) return data.error.trim();
  if (typeof data === 'object') {
    const messages = Object.values(data)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((value) => typeof value === 'string' && value.trim())
      .map((value) => value.trim());
    if (messages.length) return messages.join(' ');
  }
  return null;
};

const ERROR_VALIDATION = 'Completa los campos obligatorios marcados con * y selecciona una respuesta correcta antes de guardar.';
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
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const isDirtyRef = useRef(false);
  const markDirty = useCallback(() => {
    isDirtyRef.current = true;
  }, []);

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
      isDirtyRef.current = false;
    } catch (err) {
      console.error('Error loading question:', err?.response?.status ?? err?.message ?? 'sin estado');
      setLoadError('No se pudo cargar la pregunta.');
    }
  }, [idParam, isEdit]);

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
  }, [isEdit, loadCategoriesData, loadQuestionData]);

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

  useEffect(() => {
    const handleBeforeUnload = (event) => {
      if (!isDirtyRef.current) return undefined;
      event.preventDefault();
      event.returnValue = '';
      return '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  useEffect(() => {
    if (typeof history?.block !== 'function') return undefined;
    const unblock = history.block(() => {
      if (!isDirtyRef.current) return undefined;
      return 'Tienes cambios sin guardar. ¿Deseas salir de esta página?';
    });
    return () => {
      if (typeof unblock === 'function') unblock();
    };
  }, [history]);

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

  const getCorrectCount = (question) => question.answers.filter((answer) => answer.is_correct).length;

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
    setForm((prev) => ({
      ...prev,
      answers: prev.answers.map((answer, index) => (
        index === answerIndex ? { ...answer, [field]: value } : answer
      )),
    }));
    setFormError(null);
  };

  const addAnswer = () => {
    markDirty();
    setForm((prev) => ({ ...prev, answers: [...prev.answers, createEmptyAnswer()] }));
    setFormError(null);
  };

  const removeAnswer = (answerIndex) => {
    markDirty();
    setForm((prev) => {
      const target = prev.answers[answerIndex];
      const removedAnswerIds = prev.removedAnswerIds || [];
      return {
        ...prev,
        answers: prev.answers.filter((_, index) => index !== answerIndex),
        removedAnswerIds: target?.id > 0 && !removedAnswerIds.includes(target.id)
          ? [...removedAnswerIds, target.id]
          : removedAnswerIds,
      };
    });
    setFormError(null);
  };

  const setCorrectAnswer = (answerIndex) => {
    markDirty();
    setForm((prev) => ({
      ...prev,
      answers: prev.answers.map((answer, index) => ({
        ...answer,
        is_correct: index === answerIndex,
      })),
    }));
    setFormError(null);
  };

  const getValidationError = () => {
    const missingRequired = !form.text.trim()
      || form.answers.length === 0
      || form.answers.some((answer) => !answer.text.trim())
      || (!form.clinical_case_id && !form.category_id);
    if (missingRequired) return ERROR_VALIDATION;
    if (form.id > 0 && getCorrectCount(form) !== 1) return ERROR_INVALID_KEY;
    if (getCorrectCount(form) !== 1) return ERROR_VALIDATION;
    return null;
  };

  const buildPayload = () => ({
    id: isEdit ? questionId : 0,
    text: form.text.trim(),
    clinical_case_id: form.clinical_case_id || null,
    category_id: form.clinical_case_id
      ? null
      : (form.category_id ? Number(form.category_id) : null),
    answers_attributes: [
      ...form.answers.map((answer) => ({
        ...(answer.id > 0 ? { id: answer.id } : {}),
        text: answer.text.trim(),
        description: (answer.description || '').trim(),
        is_correct: Boolean(answer.is_correct),
      })),
      ...(form.removedAnswerIds || []).map((id) => ({ id, _destroy: true })),
    ],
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
      isDirtyRef.current = false;
      await alertSuccess(
        'Preguntas',
        isEdit ? 'Pregunta actualizada correctamente.' : 'Pregunta creada correctamente.'
      );
      history.push(isEdit ? `/admin/questions/${form.id}` : '/admin/questions');
    } catch (err) {
      console.error('Error saving question:', err?.response?.status ?? err?.message ?? 'sin estado');
      const apiError = getApiErrorMessage(err);
      alertError('Preguntas', apiError || 'No se pudo guardar la pregunta.');
      setFormError(apiError || ERROR_SAVE);
    } finally {
      setSaving(false);
    }
  };

  const goToList = async () => {
    if (isDirtyRef.current) {
      const confirmed = await confirmDialog(
        'Cambios sin guardar',
        '¿Deseas salir sin guardar los cambios de esta pregunta?'
      );
      if (!confirmed) return;
    }
    isDirtyRef.current = false;
    history.push('/admin/questions');
  };

  const handleRetryLoad = async () => {
    setLoading(true);
    setLoadError(null);
    await Promise.all([loadCategoriesData(), loadQuestionData()]);
    setLoading(false);
  };

  if (loading) {
    return (
      <div className='v2-page-container v2-page-wide'>
        <div className='v2-center-state v2-p-40' role='status' aria-label='Cargando pregunta'>
          <V2Spinner label='Cargando pregunta' />
          <p className='v2-body-medium v2-opacity-70 v2-m-0'>Cargando pregunta…</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className='v2-page-container v2-page-wide'>
        <section className='v2-card v2-text-center' role='alert'>
          <div className='v2-icon-box-xl v2-icon-box-error v2-mx-auto v2-mb-16'>
            <i className='material-icons' style={{ fontSize: '32px' }} aria-hidden='true'>error_outline</i>
          </div>
          <h1 className='v2-title-large v2-mb-8'>{loadError}</h1>
          <p className='v2-body-medium v2-opacity-70'>Revisa tu conexión e intenta de nuevo.</p>
          <div className='v2-flex v2-flex-wrap v2-gap-12 v2-flex-justify-center v2-mt-24'>
            <button type='button' className='v2-btn-tonal' onClick={goToList}>Volver a preguntas</button>
            <button type='button' className='v2-btn-filled' onClick={handleRetryLoad}>Reintentar</button>
          </div>
        </section>
      </div>
    );
  }

  const title = readOnly
    ? `Ver pregunta #${form.id}`
    : (isEdit ? 'Editar pregunta' : 'Nueva pregunta');
  const correctCount = getCorrectCount(form);
  const hasInvalidLoadedKey = form.id > 0 && correctCount !== 1;
  const hasCaseSearchTerm = !hasClinicalCase && caseSearch.trim().length >= 2;
  const showCaseEmptyState = hasCaseSearchTerm && !searchingCases && caseSearchCompleted && caseSuggestions.length === 0;

  return (
    <div className='v2-page-container v2-page-wide v2-case-editor'>
      <header className='v2-case-editor-header'>
        <button type='button' className='v2-btn-tonal v2-case-editor-back' onClick={goToList} disabled={saving}>
          <i className='material-icons' aria-hidden='true'>arrow_back</i>
          Volver
        </button>
        <h1 className='v2-headline-large v2-m-0'>{title}</h1>
      </header>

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

          <div className='v2-case-editor-answers'>
            {form.answers.map((answer, answerIndex) => (
              <div className='v2-case-editor-answer' key={answer.clientKey}>
                <div className='v2-case-editor-answer-header'>
                  <label htmlFor={`answer-text-${answer.clientKey}`} className='v2-case-editor-answer-title'>
                    Respuesta {answerIndex + 1} *
                  </label>
                  <label className='v2-case-editor-correct-toggle' htmlFor={`answer-correct-${answer.clientKey}`}>
                    <input
                      id={`answer-correct-${answer.clientKey}`}
                      type='radio'
                      name={hasInvalidLoadedKey ? `question-correct-${answerIndex}` : 'question-correct'}
                      checked={Boolean(answer.is_correct)}
                      onChange={() => setCorrectAnswer(answerIndex)}
                      onClick={hasInvalidLoadedKey && answer.is_correct ? () => setCorrectAnswer(answerIndex) : undefined}
                      disabled={readOnly}
                    />
                    <span>¿Es la respuesta correcta?</span>
                  </label>
                  {!readOnly && (
                    <button
                      type='button'
                      className='v2-case-editor-icon-btn v2-case-editor-answer-delete'
                      onClick={() => removeAnswer(answerIndex)}
                      aria-label={`Eliminar respuesta ${answerIndex + 1}`}
                      title='Eliminar respuesta'
                    >
                      <i className='material-icons' aria-hidden='true'>delete_outline</i>
                    </button>
                  )}
                </div>

                <input
                  id={`answer-text-${answer.clientKey}`}
                  type='text'
                  name={`answers[${answerIndex}][text]`}
                  className='v2-input'
                  value={answer.text}
                  onChange={(event) => updateAnswerField(answerIndex, 'text', event.target.value)}
                  placeholder={`Escribe el texto de la respuesta ${answerIndex + 1}`}
                  aria-required='true'
                  maxLength={ANSWER_MAX_LENGTH}
                  disabled={readOnly}
                />

                <div className='v2-form-group v2-m-0'>
                  <label htmlFor={`answer-description-${answer.clientKey}`} className='v2-label-medium'>
                    Explicación académica
                  </label>
                  <textarea
                    id={`answer-description-${answer.clientKey}`}
                    name={`answers[${answerIndex}][description]`}
                    className='v2-input v2-case-editor-justification'
                    value={answer.description || ''}
                    onChange={(event) => updateAnswerField(answerIndex, 'description', event.target.value)}
                    placeholder='Explica por qué esta opción es correcta o incorrecta según las GPC vigentes'
                    maxLength={ANSWER_MAX_LENGTH}
                    disabled={readOnly}
                  />
                </div>
              </div>
            ))}
          </div>

          {!readOnly && (
            <button type='button' className='v2-btn-tonal v2-case-editor-add-option' onClick={addAnswer}>
              <i className='material-icons' aria-hidden='true'>add</i>
              Agregar respuesta
            </button>
          )}
        </section>

        {formError && (
          <div className='v2-case-editor-error v2-mt-24' role='alert'>
            <i className='material-icons' aria-hidden='true'>error_outline</i>
            <span>{formError}</span>
          </div>
        )}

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
    </div>
  );
};

export default V2AdminQuestionForm;
