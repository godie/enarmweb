import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import { alertSuccess, alertError, confirmDialog } from '../../services/AlertService';
import V2Spinner from '../components/V2Spinner';
import '../styles/v2-theme.css';

const DESCRIPTION_MAX_LENGTH = 2000;
const QUESTION_MAX_LENGTH = 1000;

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

const createEmptyQuestion = () => ({
  id: 0,
  clientKey: createClientKey('question'),
  text: '',
  answers: [createEmptyAnswer(), createEmptyAnswer(), createEmptyAnswer(), createEmptyAnswer()],
  removedAnswerIds: [],
});

const createInitialForm = () => ({
  name: '',
  category_id: '',
  status: 'pending',
  description: '',
  questions: [createEmptyQuestion()],
});

const mapLoadedAnswers = (answers) => (Array.isArray(answers) ? answers : []).map((answer) => {
  const id = Number(answer?.id) > 0 ? Number(answer.id) : 0;
  return {
    id,
    clientKey: id > 0 ? `answer-${id}` : createClientKey('answer'),
    text: answer?.text || '',
    is_correct: Boolean(answer?.is_correct),
    description: answer?.description || '',
  };
});

const mapLoadedCase = (data) => ({
  name: data?.name || '',
  category_id: data?.category_id != null ? String(data.category_id) : '',
  status: data?.status || 'pending',
  description: data?.description || '',
  questions: (Array.isArray(data?.questions) ? data.questions : []).map((question) => {
    const id = Number(question?.id) > 0 ? Number(question.id) : 0;
    return {
      id,
      clientKey: id > 0 ? `question-${id}` : createClientKey('question'),
      text: question?.text || '',
      answers: mapLoadedAnswers(question?.answers),
      removedAnswerIds: [],
    };
  }),
});

const getApiErrorMessage = (err) => {
  const data = err?.response?.data;
  if (Array.isArray(data?.errors)) {
    const joined = data.errors
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
      .join(' ');
    if (joined) return joined;
  }
  if (typeof data?.errors === 'string' && data.errors.trim()) return data.errors.trim();
  if (typeof data?.error === 'string' && data.error.trim()) return data.error.trim();
  return null;
};

const ERROR_VALIDATION = 'Completa los campos obligatorios marcados con * y selecciona una respuesta correcta antes de guardar.';
const ERROR_SAVE = 'No se pudo guardar el caso clínico. Intenta de nuevo.';

const V2AdminCasoForm = () => {
  const history = useHistory();
  const { identificador } = useParams();
  const caseId = Number(identificador);
  const isEdit = Number.isInteger(caseId) && caseId > 0;

  const [form, setForm] = useState(createInitialForm);
  const [removedQuestionIds, setRemovedQuestionIds] = useState([]);
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(null);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const isDirtyRef = useRef(false);
  const markDirty = useCallback(() => {
    isDirtyRef.current = true;
  }, []);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      const response = await ExamService.loadCategories();
      setCategories(Array.isArray(response?.data) ? response.data : []);
    } catch (err) {
      console.error('Error loading categories for case form:', err?.response?.status ?? err?.message ?? 'sin estado');
      setCategories([]);
      setCategoriesError('No se pudieron cargar las especialidades.');
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const loadCase = useCallback(async () => {
    if (!isEdit) return;
    setLoading(true);
    setLoadError(null);
    try {
      const response = await ExamService.getCaso(caseId);
      const data = response?.data || {};
      setForm(mapLoadedCase(data));
      setRemovedQuestionIds([]);
      isDirtyRef.current = false;
    } catch (err) {
      console.error('Error loading clinical case:', err?.response?.status ?? err?.message ?? 'sin estado');
      setLoadError('No se pudo cargar el caso clínico.');
    } finally {
      setLoading(false);
    }
  }, [caseId, isEdit]);

  useEffect(() => {
    loadCategories();
    if (isEdit) loadCase();
  }, [loadCategories, loadCase, isEdit]);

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

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    markDirty();
    setForm((prev) => ({ ...prev, [name]: value }));
    setFormError(null);
  };

  const updateQuestion = (questionIndex, updater) => {
    markDirty();
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.map((question, index) => (
        index === questionIndex ? updater(question) : question
      )),
    }));
    setFormError(null);
  };

  const addQuestion = () => {
    markDirty();
    setForm((prev) => ({ ...prev, questions: [...prev.questions, createEmptyQuestion()] }));
    setFormError(null);
  };

  const removeQuestion = (questionIndex) => {
    const target = form.questions[questionIndex];
    if (target?.id > 0) {
      setRemovedQuestionIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
    }
    markDirty();
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, index) => index !== questionIndex),
    }));
    setFormError(null);
  };

  const addAnswer = (questionIndex) => {
    updateQuestion(questionIndex, (question) => ({
      ...question,
      answers: [...question.answers, createEmptyAnswer()],
    }));
  };

  const removeAnswer = (questionIndex, answerIndex) => {
    updateQuestion(questionIndex, (question) => {
      const target = question.answers[answerIndex];
      return {
        ...question,
        answers: question.answers.filter((_, index) => index !== answerIndex),
        removedAnswerIds: target?.id > 0
          ? [...(question.removedAnswerIds || []), target.id]
          : (question.removedAnswerIds || []),
      };
    });
  };

  const setCorrectAnswer = (questionIndex, answerIndex) => {
    updateQuestion(questionIndex, (question) => ({
      ...question,
      answers: question.answers.map((answer, index) => ({
        ...answer,
        is_correct: index === answerIndex,
      })),
    }));
  };

  const updateAnswerField = (questionIndex, answerIndex, field, value) => {
    updateQuestion(questionIndex, (question) => ({
      ...question,
      answers: question.answers.map((answer, index) => (
        index === answerIndex ? { ...answer, [field]: value } : answer
      )),
    }));
  };

  const getCorrectCount = (question) => question.answers.filter((answer) => answer.is_correct).length;

  const getValidationError = () => {
    const hasMissingRequiredFields = !form.name.trim()
      || !form.category_id
      || !form.description.trim()
      || form.questions.length === 0
      || form.questions.some((question) => (
        !question.text.trim()
        || question.answers.length === 0
        || question.answers.some((answer) => !answer.text.trim())
      ));
    if (hasMissingRequiredFields) return ERROR_VALIDATION;
    const hasLoadedInvalidKey = form.questions.some((question) => (
      question.id > 0 && getCorrectCount(question) !== 1
    ));
    if (hasLoadedInvalidKey) {
      return 'Elige una sola respuesta correcta en las preguntas marcadas antes de guardar.';
    }
    if (form.questions.some((question) => getCorrectCount(question) !== 1)) return ERROR_VALIDATION;
    return null;
  };

  const buildPayload = () => {
    const questionsAttributes = form.questions.map((question) => ({
      ...(question.id > 0 ? { id: question.id } : {}),
      text: question.text.trim(),
      answers_attributes: [
        ...question.answers.map((answer) => ({
          ...(answer.id > 0 ? { id: answer.id } : {}),
          text: answer.text.trim(),
          is_correct: Boolean(answer.is_correct),
          description: (answer.description || '').trim(),
        })),
        ...(question.removedAnswerIds || []).map((id) => ({ id, _destroy: true })),
      ],
    }));
    removedQuestionIds.forEach((id) => {
      questionsAttributes.push({ id, _destroy: true });
    });
    return {
      ...(isEdit ? { id: caseId } : {}),
      name: form.name.trim(),
      description: form.description.trim(),
      status: form.status,
      category_id: Number(form.category_id),
      questions_attributes: questionsAttributes,
    };
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    const validationError = getValidationError();
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setSaving(true);
    try {
      await ExamService.saveCaso(buildPayload());
      isDirtyRef.current = false;
      await alertSuccess('Caso Clínico', 'Se ha guardado correctamente');
      history.push('/admin/casos/1');
    } catch (err) {
      console.error('Error saving clinical case:', err?.response?.status ?? err?.message ?? 'sin estado');
      const apiError = getApiErrorMessage(err);
      alertError('Caso Clínico', apiError || 'Ha ocurrido un error, no se pudo guardar');
      setFormError(apiError || ERROR_SAVE);
    } finally {
      setSaving(false);
    }
  };

  const goBackToCases = async () => {
    if (isDirtyRef.current) {
      const confirmed = await confirmDialog(
        'Cambios sin guardar',
        '¿Deseas salir sin guardar los cambios de este caso clínico?'
      );
      if (!confirmed) return;
    }
    isDirtyRef.current = false;
    history.push('/admin/casos/1');
  };

  if (loading) {
    return (
      <div className='v2-page-container v2-page-wide'>
        <div className='v2-center-state v2-p-40' role='status' aria-label='Cargando caso clínico'>
          <V2Spinner label='Cargando caso clínico' />
          <p className='v2-body-medium v2-opacity-70 v2-m-0'>Cargando caso clínico…</p>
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
            <button type='button' className='v2-btn-tonal' onClick={goBackToCases}>Volver a casos</button>
            <button type='button' className='v2-btn-filled' onClick={loadCase}>Reintentar</button>
          </div>
        </section>
      </div>
    );
  }

  const title = isEdit ? 'Editar caso clínico' : 'Nuevo caso clínico';

  return (
    <div className='v2-page-container v2-page-wide v2-case-editor'>
      <header className='v2-case-editor-header'>
        <button type='button' className='v2-btn-tonal v2-case-editor-back' onClick={goBackToCases}>
          <i className='material-icons' aria-hidden='true'>arrow_back</i>
          Volver
        </button>
        <h1 className='v2-headline-large v2-m-0'>{title}</h1>
      </header>

      <form className='v2-case-editor-form' onSubmit={handleSubmit} noValidate>
        <section className='v2-card v2-mb-24'>
          <div className='v2-case-editor-section-header'>
            <span className='v2-icon-box-md v2-icon-box-primary'>
              <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>description</i>
            </span>
            <h2 className='v2-title-large v2-m-0'>Datos del caso</h2>
          </div>

          {categoriesError && (
            <div className='v2-case-editor-error v2-mb-16' role='alert'>
              <i className='material-icons' aria-hidden='true'>error_outline</i>
              <span className='v2-flex-1'>{categoriesError}</span>
              <button type='button' className='v2-btn-tonal v2-btn-sm' onClick={loadCategories}>Reintentar</button>
            </div>
          )}

          <div className='v2-form-group'>
            <label htmlFor='name'>Nombre del caso *</label>
            <input
              id='name'
              name='name'
              type='text'
              className='v2-input'
              value={form.name}
              onChange={handleFieldChange}
              placeholder='Ej. Síndrome coronario agudo en paciente con diabetes mellitus tipo 2'
              aria-required='true'
              maxLength={100}
            />
            <p className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'>
              Incluye el diagnóstico principal o motivo de consulta para facilitar su búsqueda en el banco.
            </p>
          </div>

          <div className='v2-case-editor-grid-2'>
            <div className='v2-form-group'>
              <label htmlFor='category_id'>Especialidad *</label>
              <select
                id='category_id'
                name='category_id'
                className='v2-input v2-select'
                value={form.category_id}
                onChange={handleFieldChange}
                aria-required='true'
                disabled={categoriesLoading}
              >
                <option value='' disabled>
                  {categoriesLoading ? 'Cargando especialidades…' : 'Selecciona una especialidad'}
                </option>
                {categories.map((category) => (
                  <option key={category.id} value={String(category.id)}>{category.name}</option>
                ))}
              </select>
            </div>
            <div className='v2-form-group'>
              <label htmlFor='status'>Estado</label>
              <select
                id='status'
                name='status'
                className='v2-input v2-select'
                value={form.status}
                onChange={handleFieldChange}
              >
                <option value='pending'>Borrador</option>
                <option value='published'>Publicado</option>
                <option value='rejected' disabled>Rechazado (Próximamente)</option>
              </select>
            </div>
          </div>

          <div className='v2-form-group v2-mb-0'>
            <div className='v2-case-editor-label-row'>
              <label htmlFor='description'>Descripción del caso *</label>
              <span className='v2-label-medium v2-opacity-70'>{form.description.length} / {DESCRIPTION_MAX_LENGTH} caracteres</span>
            </div>
            <textarea
              id='description'
              name='description'
              className='v2-input v2-textarea'
              value={form.description}
              onChange={handleFieldChange}
              maxLength={DESCRIPTION_MAX_LENGTH}
              aria-required='true'
              placeholder='Describe la ficha de identificación, padecimiento actual, antecedentes relevantes, exploración física y resultados de laboratorio o gabinete...'
            />
            <p className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'>
              Redacta la viñeta clínica siguiendo el formato estándar del ENARM, sin revelar el diagnóstico definitivo en el texto.
            </p>
          </div>
        </section>

        <section className='v2-card'>
          <div className='v2-case-editor-section-header'>
            <span className='v2-icon-box-md v2-icon-box-primary'>
              <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>quiz</i>
            </span>
            <h2 className='v2-title-large v2-m-0'>Preguntas</h2>
          </div>

          {form.questions.length === 0 && (
            <p className='v2-body-medium v2-opacity-70'>No hay preguntas. Agrega una para continuar.</p>
          )}

          {form.questions.map((question, questionIndex) => {
            const correctCount = getCorrectCount(question);
            const hasInvalidLoadedKey = question.id > 0 && correctCount !== 1;
            return (
            <section className='v2-case-editor-question v2-bg-surface-variant v2-mb-16' key={question.clientKey}>
              <div className='v2-case-editor-question-header'>
                <h3 className='v2-label-large v2-text-bold v2-text-primary v2-m-0'>Pregunta {questionIndex + 1}</h3>
                <button
                  type='button'
                  className='v2-case-editor-icon-btn'
                  onClick={() => removeQuestion(questionIndex)}
                  aria-label={`Eliminar pregunta ${questionIndex + 1}`}
                  title='Eliminar pregunta'
                >
                  <i className='material-icons' aria-hidden='true'>delete_outline</i>
                </button>
              </div>

              {hasInvalidLoadedKey && (
                <div className='v2-case-editor-question-warning' role='alert'>
                  <i className='material-icons' aria-hidden='true'>warning_amber</i>
                  <span>Esta pregunta tiene {correctCount} respuestas correctas; elige una antes de guardar</span>
                </div>
              )}

              <div className='v2-form-group'>
                <label htmlFor={`question-text-${questionIndex}`}>Texto de la pregunta *</label>
                <textarea
                  id={`question-text-${questionIndex}`}
                  name={`questions[${questionIndex}][text]`}
                  className='v2-input v2-textarea v2-case-editor-question-text'
                  value={question.text}
                  onChange={(event) => updateQuestion(questionIndex, (prev) => ({ ...prev, text: event.target.value }))}
                  maxLength={QUESTION_MAX_LENGTH}
                  aria-required='true'
                  placeholder='Ej. ¿Cuál es el estudio diagnóstico inicial de elección para confirmar la sospecha clínica?'
                />
              </div>

              <div className='v2-case-editor-answers'>
                {question.answers.map((answer, answerIndex) => {
                  const answerKey = `${questionIndex}-${answerIndex}`;
                  return (
                    <div className='v2-case-editor-answer' key={answer.clientKey}>
                      <div className='v2-case-editor-answer-header'>
                        <label htmlFor={`answer-text-${answerKey}`} className='v2-case-editor-answer-title'>
                          Respuesta {answerIndex + 1} *
                        </label>
                        <label className='v2-case-editor-correct-toggle' htmlFor={`answer-correct-${answerKey}`}>
                          <input
                            id={`answer-correct-${answerKey}`}
                            type='radio'
                            name={hasInvalidLoadedKey
                              ? `question-${questionIndex}-correct-${answerIndex}`
                              : `question-${questionIndex}-correct`}
                            checked={Boolean(answer.is_correct)}
                            onChange={() => setCorrectAnswer(questionIndex, answerIndex)}
                            onClick={hasInvalidLoadedKey ? () => setCorrectAnswer(questionIndex, answerIndex) : undefined}
                          />
                          <span>¿Es la respuesta correcta?</span>
                        </label>
                        <button
                          type='button'
                          className='v2-case-editor-icon-btn v2-case-editor-answer-delete'
                          onClick={() => removeAnswer(questionIndex, answerIndex)}
                          aria-label={`Eliminar respuesta ${answerIndex + 1} de pregunta ${questionIndex + 1}`}
                          title='Eliminar respuesta'
                        >
                          <i className='material-icons' aria-hidden='true'>delete_outline</i>
                        </button>
                      </div>

                      <input
                        id={`answer-text-${answerKey}`}
                        type='text'
                        name={`questions[${questionIndex}][answers][${answerIndex}][text]`}
                        className='v2-input'
                        value={answer.text}
                        onChange={(event) => updateAnswerField(questionIndex, answerIndex, 'text', event.target.value)}
                        placeholder={`Escribe el texto de la respuesta ${answerIndex + 1}`}
                        aria-required='true'
                        maxLength={255}
                      />

                      <div className='v2-form-group v2-m-0'>
                        <label htmlFor={`answer-description-${answerKey}`} className='v2-label-medium'>
                          Justificación académica
                        </label>
                        <textarea
                          id={`answer-description-${answerKey}`}
                          name={`questions[${questionIndex}][answers][${answerIndex}][description]`}
                          className='v2-input v2-case-editor-justification'
                          value={answer.description || ''}
                          onChange={(event) => updateAnswerField(questionIndex, answerIndex, 'description', event.target.value)}
                          placeholder='Explica por qué esta opción es correcta o incorrecta según las GPC vigentes'
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type='button'
                className='v2-btn-tonal v2-case-editor-add-option'
                onClick={() => addAnswer(questionIndex)}
              >
                <i className='material-icons' aria-hidden='true'>add</i>
                Agregar opción
              </button>
            </section>
            );
          })}

          <button type='button' className='v2-btn-tonal v2-case-editor-add-question' onClick={addQuestion}>
            <i className='material-icons' aria-hidden='true'>add</i>
            Agregar pregunta
          </button>
        </section>

        {formError && (
          <div className='v2-case-editor-error v2-mt-24' role='alert'>
            <i className='material-icons' aria-hidden='true'>error_outline</i>
            <span>{formError}</span>
          </div>
        )}

        <div className='v2-case-editor-actions'>
          <button type='button' className='v2-btn-tonal' onClick={goBackToCases} disabled={saving}>
            Cancelar
          </button>
          <button type='submit' className='v2-btn-filled' disabled={saving}>
            <i className='material-icons' aria-hidden='true'>save</i>
            {saving ? 'Guardando…' : 'Guardar caso clínico'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default V2AdminCasoForm;
