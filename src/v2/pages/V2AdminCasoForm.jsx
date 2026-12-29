import { useState, useEffect, useCallback } from 'react';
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
  createClientKey,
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

const DESCRIPTION_MAX_LENGTH = 2000;

const createEmptyQuestion = () => ({
  id: 0,
  clientKey: createClientKey('question'),
  text: '',
  answers: createInitialAnswers(),
  removedAnswerIds: [],
});

const createInitialForm = () => ({
  name: '',
  category_id: '',
  status: 'pending',
  description: '',
  questions: [createEmptyQuestion()],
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
  } = useAdminFormLifecycle(history, { initialLoading: isEdit });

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
      clearDirty();
    } catch (err) {
      console.error('Error loading clinical case:', err?.response?.status ?? err?.message ?? 'sin estado');
      setLoadError('No se pudo cargar el caso clínico.');
    } finally {
      setLoading(false);
    }
  }, [caseId, clearDirty, isEdit, setLoadError, setLoading]);

  useEffect(() => {
    loadCategories();
    if (isEdit) loadCase();
  }, [loadCategories, loadCase, isEdit]);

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

  const addAnswer = (questionIndex) => updateQuestion(questionIndex, addAnswerItem);

  const removeAnswer = (questionIndex, answerIndex) => (
    updateQuestion(questionIndex, (question) => removeAnswerItem(question, answerIndex))
  );

  const setCorrectAnswer = (questionIndex, answerIndex) => (
    updateQuestion(questionIndex, (question) => setCorrectAnswerItem(question, answerIndex))
  );

  const updateAnswerField = (questionIndex, answerIndex, field, value) => (
    updateQuestion(questionIndex, (question) => updateAnswerItemField(question, answerIndex, field, value))
  );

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
      question.id > 0 && getCorrectAnswerCount(question.answers) !== 1
    ));
    if (hasLoadedInvalidKey) {
      return 'Elige una sola respuesta correcta en las preguntas marcadas antes de guardar.';
    }
    if (form.questions.some((question) => getCorrectAnswerCount(question.answers) !== 1)) return ERROR_VALIDATION;
    return null;
  };

  const buildPayload = () => {
    const questionsAttributes = form.questions.map((question) => ({
      ...(question.id > 0 ? { id: question.id } : {}),
      text: question.text.trim(),
      answers_attributes: buildAnswersAttributes(question.answers, question.removedAnswerIds),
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
      clearDirty();
      await alertSuccess('Caso Clínico', 'Se ha guardado correctamente');
      history.push('/admin/casos/1');
    } catch (err) {
      console.error('Error saving clinical case:', err?.response?.status ?? err?.message ?? 'sin estado');
      const apiError = getErrorMessage(err, ERROR_SAVE);
      setFormError(apiError);
    } finally {
      setSaving(false);
    }
  };

  const goBackToCases = () => confirmLeave(
    '/admin/casos/1',
    '¿Deseas salir sin guardar los cambios de este caso clínico?'
  );

  const title = isEdit ? 'Editar caso clínico' : 'Nuevo caso clínico';

  return (
    <V2AdminFormShell
      variant='wide'
      title={title}
      onBack={goBackToCases}
      backDisabled={saving}
      isDirty={isDirty}
      loading={loading}
      loadingLabel='Cargando caso clínico…'
      loadError={loadError}
      loadErrorDetail='Revisa tu conexión e intenta de nuevo.'
      onRetryLoad={loadCase}
      loadErrorBackLabel='Volver a casos'
      saveError={formError}
      onDismissSaveError={dismissSaveError}
    >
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
            const correctCount = getCorrectAnswerCount(question.answers);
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

              <V2AdminAnswerListEditor
                answers={question.answers}
                hasInvalidLoadedKey={hasInvalidLoadedKey}
                radioNamePrefix={`question-${questionIndex}-correct`}
                fieldNamePrefix={`questions[${questionIndex}][answers]`}
                getAnswerIdSuffix={(_answer, answerIndex) => `${questionIndex}-${answerIndex}`}
                textMaxLength={ANSWER_MAX_LENGTH}
                descriptionLabel='Justificación académica'
                addButtonLabel='Agregar opción'
                getDeleteAriaLabel={(answerIndex) => `Eliminar respuesta ${answerIndex + 1} de pregunta ${questionIndex + 1}`}
                onAdd={() => addAnswer(questionIndex)}
                onRemove={(answerIndex) => removeAnswer(questionIndex, answerIndex)}
                onSetCorrect={(answerIndex) => setCorrectAnswer(questionIndex, answerIndex)}
                onFieldChange={(answerIndex, field, value) => updateAnswerField(questionIndex, answerIndex, field, value)}
              />
            </section>
            );
          })}

          <button type='button' className='v2-btn-tonal v2-case-editor-add-question' onClick={addQuestion}>
            <i className='material-icons' aria-hidden='true'>add</i>
            Agregar pregunta
          </button>
        </section>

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
    </V2AdminFormShell>
  );
};

export default V2AdminCasoForm;
