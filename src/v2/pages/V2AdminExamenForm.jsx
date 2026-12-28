import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import { alertError } from '../../services/AlertService';
import { getErrorMessage } from '../utils/errorMessages';
import useUnsavedChangesGuard from '../hooks/useUnsavedChangesGuard';
import V2Spinner from '../components/V2Spinner';
import V2AdminDialog from '../components/V2AdminDialog';
import V2AlertBanner from '../components/V2AlertBanner';
import '../styles/v2-theme.css';

const OPTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const QUESTION_PAGE_SIZE = 10;
const CASE_PAGE_SIZE = 10;

const ERROR_REQUIRED = 'Nombre y especialidad son obligatorios.';
const ERROR_ACTIVE_NO_QUESTIONS = 'Un examen activo necesita al menos una pregunta. Agrega preguntas o desactívalo antes de guardar.';
const ERROR_ACTIVE_PENDING_KEYS = 'Un examen activo necesita preguntas con clave confirmada. Confirma o corrige las claves antes de activarlo.';
const ERROR_SAVE = 'No se pudo guardar el examen. Intenta de nuevo.';

let clientKeyCounter = 0;
const createClientKey = (prefix) => {
  clientKeyCounter += 1;
  return `${prefix}-new-${clientKeyCounter}`;
};

const hasUnconfirmedKey = (question) => {
  if (!question) return false;
  if (question.needs_review) return true;
  if (Array.isArray(question.answers)) {
    return question.answers.filter((answer) => answer?.is_correct).length !== 1;
  }
  return false;
};

const V2AdminExamenForm = () => {
  const history = useHistory();
  const { identificador } = useParams();
  const isEdit = Boolean(identificador);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    category_id: '',
    active: false,
    passing_score: '',
    time_limit: '',
  });
  const [selected, setSelected] = useState([]);
  const selectedRef = useRef([]);
  const [removedIds, setRemovedIds] = useState([]);
  const questionsRequestSeqRef = useRef(0);
  const casesRequestSeqRef = useRef(0);

  const [questionSearch, setQuestionSearch] = useState('');
  const [questionCategory, setQuestionCategory] = useState('');
  const [questions, setQuestions] = useState([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsError, setQuestionsError] = useState(null);
  const [questionPagination, setQuestionPagination] = useState({
    current: 1,
    perPage: QUESTION_PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const allQuestionsCacheRef = useRef({});

  const [caseSearch, setCaseSearch] = useState('');
  const [cases, setCases] = useState([]);
  const [casesLoading, setCasesLoading] = useState(false);
  const [casesError, setCasesError] = useState(null);
  const [casePagination, setCasePagination] = useState({
    current: 1,
    perPage: CASE_PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [addingCaseId, setAddingCaseId] = useState(null);
  const [caseNotice, setCaseNotice] = useState(null);

  const [keyReviewOpen, setKeyReviewOpen] = useState(false);
  const [keyReviewLoading, setKeyReviewLoading] = useState(false);
  const [keyReviewError, setKeyReviewError] = useState(null);
  const [keyReviewQuestions, setKeyReviewQuestions] = useState([]);
  const [keyReviewSelections, setKeyReviewSelections] = useState({});
  const [keyReviewSubmitting, setKeyReviewSubmitting] = useState(false);
  const [keyReviewNotice, setKeyReviewNotice] = useState(null);
  const keyReviewRequestRef = useRef(0);

  const { markDirty, clearDirty, confirmLeave } = useUnsavedChangesGuard(history);
  const isMountedRef = useRef(true);
  const updateSelected = useCallback((updater) => {
    const next = updater(selectedRef.current);
    selectedRef.current = next;
    setSelected(next);
    return next;
  }, []);

  const categoryMap = useMemo(
    () => new Map(categories.map((category) => [String(category.id), category.name])),
    [categories]
  );

  const getCategoryLabel = (item) => {
    if (!item) return '—';
    if (item.categoryName) return item.categoryName;
    if (item.categoryId != null) return categoryMap.get(String(item.categoryId)) || '—';
    return '—';
  };

  const loadCategoriesData = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      const response = await ExamService.loadCategories();
      setCategories(Array.isArray(response?.data) ? response.data : []);
    } catch (err) {
      console.error('Error loading categories for exam form:', err?.response?.status ?? err?.message ?? 'sin estado');
      setCategories([]);
      setCategoriesError('No se pudieron cargar las especialidades.');
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const loadExamData = useCallback(async () => {
    if (!isEdit) return;
    try {
      const response = await ExamService.getExam(identificador);
      const exam = response?.data || {};
      setForm({
        name: exam.name || '',
        description: exam.description || '',
        category_id: exam.category_id != null ? String(exam.category_id) : '',
        active: exam.active === true,
        passing_score: exam.passing_score != null ? String(exam.passing_score) : '',
        time_limit: exam.time_limit != null ? String(exam.time_limit) : '',
      });
      const examQuestions = Array.isArray(exam.exam_questions)
        ? [...exam.exam_questions].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        : [];
      const loadedSelected = examQuestions.map((eq) => ({
        key: `exam-${eq.id}`,
        examQuestionId: eq.id,
        questionId: eq.question_id,
        text: eq.question?.text || `Pregunta #${eq.question_id}`,
        categoryName: eq.question?.category?.name || '',
        categoryId: eq.question?.category_id ?? eq.question?.category?.id ?? null,
        points: eq.points != null ? eq.points : 1,
        needsReview: hasUnconfirmedKey(eq.question),
      }));
      selectedRef.current = loadedSelected;
      setSelected(loadedSelected);
      setRemovedIds([]);
      setFormError(null);
      setLoadError(null);
      clearDirty();
    } catch (err) {
      console.error('Error loading exam form:', err?.response?.status ?? err?.message ?? 'sin estado');
      setLoadError('No se pudo cargar el examen.');
    }
  }, [clearDirty, identificador, isEdit]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      questionsRequestSeqRef.current += 1;
      casesRequestSeqRef.current += 1;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (isEdit) {
        await Promise.all([loadCategoriesData(), loadExamData()]);
      } else {
        await loadCategoriesData();
      }
      if (!cancelled) setLoading(false);
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [isEdit, loadCategoriesData, loadExamData]);

  const loadAllCategoryQuestions = useCallback(async (categoryId) => {
    const key = categoryId || 'all';
    if (allQuestionsCacheRef.current[key]) return allQuestionsCacheRef.current[key];
    const baseParams = categoryId ? { category_id: categoryId } : {};
    const first = await ExamService.getAllQuestions({ page: 1, ...baseParams });
    const data = first.data || {};
    const list = Array.isArray(data.questions) ? data.questions : [];
    const perPage = Number(data.per_page) > 0 ? Number(data.per_page) : 30;
    const total = Number(data.total_entries) || list.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    let all = [...list];
    if (totalPages > 1) {
      const rest = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, index) =>
          ExamService.getAllQuestions({ page: index + 2, ...baseParams })
            .then((res) => (Array.isArray(res.data?.questions) ? res.data.questions : []))
        )
      );
      rest.forEach((page) => { all = all.concat(page); });
    }
    allQuestionsCacheRef.current[key] = all;
    return all;
  }, []);

  const loadQuestions = useCallback(async (page, search, categoryId) => {
    questionsRequestSeqRef.current += 1;
    const requestId = questionsRequestSeqRef.current;
    const isCurrent = () => questionsRequestSeqRef.current === requestId;
    setQuestionsLoading(true);
    setQuestionsError(null);
    try {
      const params = { page, per_page: QUESTION_PAGE_SIZE };
      const term = search.trim().toLowerCase();
      if (term) params.q = search.trim();
      if (categoryId) params.category_id = categoryId;
      const response = await ExamService.getAllQuestions(params);
      if (!isCurrent()) return;
      const data = response.data || {};
      const list = Array.isArray(data.questions) ? data.questions : [];
      const total = Number(data.total_entries) || list.length;
      const perPage = Number(data.per_page) > 0 ? Number(data.per_page) : QUESTION_PAGE_SIZE;
      const current = Number(data.current_page) || page;
      const matches = (question) => String(question.text || '').toLowerCase().includes(term);
      // Mientras la API no aplique ?q, si el servidor devuelve resultados mezclados
      // se cargan todas las páginas de la especialidad y se filtra/pagina local.
      if (term && list.length > 0 && !list.every(matches)) {
        const all = await loadAllCategoryQuestions(categoryId);
        if (!isCurrent()) return;
        const filtered = all.filter(matches);
        const totalPages = Math.max(1, Math.ceil(filtered.length / QUESTION_PAGE_SIZE));
        const localPage = Math.min(Math.max(1, page), totalPages);
        const start = (localPage - 1) * QUESTION_PAGE_SIZE;
        setQuestions(filtered.slice(start, start + QUESTION_PAGE_SIZE));
        setQuestionPagination({ current: localPage, perPage: QUESTION_PAGE_SIZE, total: filtered.length, totalPages });
      } else {
        setQuestions(list);
        setQuestionPagination({
          current,
          perPage,
          total,
          totalPages: Math.max(1, Math.ceil(total / (perPage || 1))),
        });
      }
    } catch (err) {
      if (!isCurrent()) return;
      console.error('Error loading questions for exam:', err?.response?.status ?? err?.message ?? 'sin estado');
      setQuestions([]);
      setQuestionsError('No se pudieron cargar las preguntas.');
    } finally {
      if (isCurrent()) setQuestionsLoading(false);
    }
  }, [loadAllCategoryQuestions]);

  const loadCases = useCallback(async (page, search) => {
    casesRequestSeqRef.current += 1;
    const requestId = casesRequestSeqRef.current;
    const isCurrent = () => casesRequestSeqRef.current === requestId;
    setCasesLoading(true);
    setCasesError(null);
    try {
      const q = search.trim();
      const response = await ExamService.getClinicalCases(page, q ? { q } : {});
      if (!isCurrent()) return;
      const data = response.data || {};
      const list = Array.isArray(data.clinical_cases) ? data.clinical_cases : [];
      const total = Number(data.total_entries) || list.length;
      const perPage = Number(data.per_page) > 0 ? Number(data.per_page) : CASE_PAGE_SIZE;
      const current = Number(data.current_page) || page;
      setCases(list);
      setCasePagination({ current, perPage, total, totalPages: Math.max(1, Math.ceil(total / (perPage || 1))) });
    } catch (err) {
      if (!isCurrent()) return;
      console.error('Error loading cases for exam:', err?.response?.status ?? err?.message ?? 'sin estado');
      setCases([]);
      setCasesError('No se pudieron cargar los casos clínicos.');
    } finally {
      if (isCurrent()) setCasesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuestions(1, '', '');
    loadCases(1, '');
  }, [loadQuestions, loadCases]);

  const handleFieldChange = (event) => {
    const { name, value, type, checked } = event.target;
    markDirty();
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    setFormError(null);
  };

  const handleQuestionSearch = (event) => {
    if (event?.preventDefault) event.preventDefault();
    loadQuestions(1, questionSearch, questionCategory);
  };

  const handleQuestionCategoryChange = (event) => {
    const value = event.target.value;
    setQuestionCategory(value);
    loadQuestions(1, questionSearch, value);
  };

  const handleQuestionPage = (target) => {
    if (target < 1 || target > questionPagination.totalPages) return;
    loadQuestions(target, questionSearch, questionCategory);
  };

  const addQuestion = (question) => {
    markDirty();
    updateSelected((prev) => {
      if (prev.some((item) => item.questionId === question.id)) return prev;
      return [...prev, {
        key: createClientKey('question'),
        examQuestionId: null,
        questionId: question.id,
        text: question.text || `Pregunta #${question.id}`,
        categoryName: question.category?.name || categoryMap.get(String(question.category_id)) || '',
        categoryId: question.category?.id ?? question.category_id ?? null,
        points: 1,
        needsReview: hasUnconfirmedKey(question),
      }];
    });
    setFormError(null);
  };

  const removeSelected = (index) => {
    const item = selected[index];
    if (item?.examQuestionId) {
      setRemovedIds((prev) => (prev.includes(item.examQuestionId) ? prev : [...prev, item.examQuestionId]));
    }
    markDirty();
    updateSelected((prev) => prev.filter((_, idx) => idx !== index));
    setFormError(null);
  };

  const moveSelected = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= selected.length) return;
    markDirty();
    updateSelected((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setFormError(null);
  };

  const changePoints = (index, value) => {
    markDirty();
    updateSelected((prev) => prev.map((item, idx) => (idx === index ? { ...item, points: value } : item)));
    setFormError(null);
  };

  const handleCaseSearch = (event) => {
    if (event?.preventDefault) event.preventDefault();
    loadCases(1, caseSearch);
  };

  const handleCasePage = (target) => {
    if (target < 1 || target > casePagination.totalPages) return;
    loadCases(target, caseSearch);
  };

  const addCaseQuestions = async (caso) => {
    setAddingCaseId(caso.id);
    setCaseNotice(null);
    try {
      const res = await ExamService.getCaso(caso.id);
      if (!isMountedRef.current) return;
      const caseQuestions = Array.isArray(res.data?.questions) ? res.data.questions : [];
      if (caseQuestions.length === 0) {
        setCaseNotice('El caso no tiene preguntas.');
        return;
      }
      const candidates = caseQuestions.map((question) => ({
        key: createClientKey('case-question'),
        examQuestionId: null,
        questionId: question.id,
        text: question.text || `Pregunta #${question.id}`,
        categoryName: question.category?.name || categoryMap.get(String(question.category_id ?? caso.category_id)) || '',
        categoryId: question.category_id ?? caso.category_id ?? null,
        points: 1,
        needsReview: hasUnconfirmedKey(question),
      }));
      const existingAfterAwait = new Set(selectedRef.current.map((item) => item.questionId));
      const additions = candidates.filter((item) => !existingAfterAwait.has(item.questionId));
      if (additions.length === 0) {
        setCaseNotice('Las preguntas de este caso ya estaban agregadas.');
        return;
      }
      markDirty();
      updateSelected((prev) => {
        const existingInPrev = new Set(prev.map((item) => item.questionId));
        const fresh = candidates.filter((item) => !existingInPrev.has(item.questionId));
        return fresh.length ? [...prev, ...fresh] : prev;
      });
      setFormError(null);
      setCaseNotice(`Se agregaron ${additions.length} pregunta(s) del caso.`);
    } catch (err) {
      console.error('Error adding case questions:', err?.response?.status ?? err?.message ?? 'sin estado');
      if (isMountedRef.current) {
        setCaseNotice('No se pudieron agregar las preguntas del caso.');
      }
    } finally {
      if (isMountedRef.current) setAddingCaseId(null);
    }
  };

  const getValidationError = () => {
    if (!form.name.trim() || !form.category_id) return ERROR_REQUIRED;
    if (form.active && selected.length === 0) return ERROR_ACTIVE_NO_QUESTIONS;
    if (form.active && selected.some((item) => item.needsReview)) return ERROR_ACTIVE_PENDING_KEYS;
    return null;
  };

  const buildPayload = () => ({
    ...(isEdit ? { id: Number(identificador) } : {}),
    name: form.name.trim(),
    description: (form.description || '').trim(),
    category_id: Number(form.category_id),
    active: Boolean(form.active),
    passing_score: form.passing_score === '' ? null : Number(form.passing_score),
    time_limit: form.time_limit === '' ? null : Number(form.time_limit),
    exam_questions_attributes: [
      ...selected.map((item, index) => ({
        ...(item.examQuestionId ? { id: item.examQuestionId } : {}),
        question_id: item.questionId,
        points: item.points === '' ? 1 : Number(item.points),
        position: index + 1,
      })),
      ...removedIds.map((id) => ({ id, _destroy: true })),
    ],
  });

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
      await ExamService.saveExam(buildPayload());
      clearDirty();
      history.push('/admin/examenes');
    } catch (err) {
      console.error('Error saving exam:', err?.response?.status ?? err?.message ?? 'sin estado');
      const apiError = getErrorMessage(err, ERROR_SAVE);
      alertError('Exámenes', apiError);
      setFormError(apiError);
    } finally {
      setSaving(false);
    }
  };

  const goBackToExams = () => confirmLeave(
    '/admin/examenes',
    '¿Deseas salir sin guardar los cambios de este examen?'
  );

  const handleRetryLoad = async () => {
    setLoading(true);
    setLoadError(null);
    await Promise.all([loadCategoriesData(), loadExamData()]);
    setLoading(false);
  };

  const loadKeyReview = useCallback(async () => {
    if (!isEdit) return;
    keyReviewRequestRef.current += 1;
    const requestId = keyReviewRequestRef.current;
    setKeyReviewLoading(true);
    setKeyReviewError(null);
    try {
      const response = await ExamService.reviewExamAnswerKeys(identificador);
      if (keyReviewRequestRef.current !== requestId) return;
      const list = Array.isArray(response?.data?.questions) ? response.data.questions : [];
      setKeyReviewQuestions(list);
      setKeyReviewSelections({});
    } catch (err) {
      if (keyReviewRequestRef.current !== requestId) return;
      console.error('Error loading exam answer keys review:', { status: err?.response?.status ?? 'network_error' });
      setKeyReviewQuestions([]);
      setKeyReviewError(getErrorMessage(err, 'No se pudieron cargar las claves pendientes del examen.'));
    } finally {
      if (keyReviewRequestRef.current === requestId) setKeyReviewLoading(false);
    }
  }, [identificador, isEdit]);

  const openKeyReview = () => {
    setKeyReviewOpen(true);
    setKeyReviewNotice(null);
    loadKeyReview();
  };

  const closeKeyReview = () => {
    if (keyReviewSubmitting) return;
    keyReviewRequestRef.current += 1;
    setKeyReviewOpen(false);
    setKeyReviewError(null);
  };

  const handleSelectReviewAnswer = (questionId, answerId) => {
    setKeyReviewSelections((prev) => ({ ...prev, [questionId]: answerId }));
    setKeyReviewError(null);
  };

  const handleConfirmAnswerKeys = async (event) => {
    event.preventDefault();
    if (keyReviewSubmitting || keyReviewQuestions.length === 0) return;
    const allSelected = keyReviewQuestions.every((q) => Boolean(keyReviewSelections[q.id]));
    if (!allSelected) {
      setKeyReviewError('Selecciona una respuesta correcta para cada pregunta pendiente.');
      return;
    }

    setKeyReviewSubmitting(true);
    setKeyReviewError(null);
    try {
      const confirmations = keyReviewQuestions.map((question) => ({
        question_id: question.id,
        answer_id: Number(keyReviewSelections[question.id]),
      }));
      await ExamService.confirmExamAnswerKeys(identificador, confirmations);

      const confirmedIds = new Set(keyReviewQuestions.map((question) => question.id));
      let refreshedByQuestionId = null;
      try {
        const refreshed = await ExamService.getExam(identificador);
        const refreshedQuestions = Array.isArray(refreshed?.data?.exam_questions)
          ? refreshed.data.exam_questions
          : [];
        refreshedByQuestionId = new Map(
          refreshedQuestions.map((eq) => [eq.question_id, hasUnconfirmedKey(eq.question)])
        );
      } catch (refreshErr) {
        console.error('Error refreshing exam after key confirmation:', { status: refreshErr?.response?.status ?? 'network_error' });
      }

      updateSelected((prev) => prev.map((item) => {
        if (refreshedByQuestionId && refreshedByQuestionId.has(item.questionId)) {
          return { ...item, needsReview: refreshedByQuestionId.get(item.questionId) };
        }
        if (confirmedIds.has(item.questionId)) {
          return { ...item, needsReview: false };
        }
        return item;
      }));

      setFormError(null);
      setKeyReviewOpen(false);
      setKeyReviewQuestions([]);
      setKeyReviewSelections({});
      setKeyReviewNotice('Claves confirmadas correctamente. Ya puedes activar y guardar el examen.');
    } catch (err) {
      console.error('Error confirming exam answer keys:', { status: err?.response?.status ?? 'network_error' });
      setKeyReviewError(getErrorMessage(err, 'No se pudieron confirmar las claves. Revisa las opciones e intenta de nuevo.'));
    } finally {
      setKeyReviewSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className='v2-page-container v2-page-wide'>
        <div className='v2-center-state v2-p-40' role='status' aria-label='Cargando examen'>
          <V2Spinner label='Cargando examen' />
          <p className='v2-body-medium v2-opacity-70 v2-m-0'>Cargando examen…</p>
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
            <button type='button' className='v2-btn-tonal' onClick={goBackToExams}>Volver a exámenes</button>
            <button type='button' className='v2-btn-filled' onClick={handleRetryLoad}>Reintentar</button>
          </div>
        </section>
      </div>
    );
  }

  const title = isEdit ? 'Editar examen' : 'Nuevo examen';
  const pendingKeyCount = selected.filter((item) => item.needsReview).length;
  let activeWarning = null;
  if (form.active && selected.length === 0) {
    activeWarning = 'Un examen activo necesita al menos una pregunta. Agrega preguntas o desactívalo.';
  } else if (form.active && pendingKeyCount > 0) {
    activeWarning = 'Hay preguntas seleccionadas sin clave confirmada. Desactiva el examen o confirma las claves.';
  }

  return (
    <div className='v2-page-container v2-page-wide v2-case-editor v2-exam-editor'>
      <header className='v2-case-editor-header'>
        <button type='button' className='v2-btn-tonal v2-case-editor-back' onClick={goBackToExams} disabled={saving}>
          <i className='material-icons' aria-hidden='true'>arrow_back</i>
          Volver
        </button>
        <h1 className='v2-headline-large v2-m-0'>{title}</h1>
      </header>

      <form className='v2-case-editor-form' onSubmit={handleSubmit} noValidate>
        <section className='v2-card v2-mb-24'>
          <div className='v2-case-editor-section-header'>
            <span className='v2-icon-box-md v2-icon-box-primary'>
              <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>assignment</i>
            </span>
            <h2 className='v2-title-large v2-m-0'>Datos del examen</h2>
          </div>

          {categoriesError && (
            <div className='v2-case-editor-error v2-mb-16' role='alert'>
              <i className='material-icons' aria-hidden='true'>error_outline</i>
              <span className='v2-flex-1'>{categoriesError}</span>
              <button type='button' className='v2-btn-tonal v2-btn-sm' onClick={loadCategoriesData}>Reintentar</button>
            </div>
          )}

          <div className='v2-case-editor-grid-2'>
            <div className='v2-form-group'>
              <label htmlFor='exam-name'>Nombre del examen *</label>
              <input
                id='exam-name'
                name='name'
                className='v2-input'
                value={form.name}
                onChange={handleFieldChange}
                placeholder='Ej. Simulacro ENARM 2026'
                aria-required='true'
                maxLength={150}
              />
            </div>
            <div className='v2-form-group'>
              <label htmlFor='exam-category'>Especialidad *</label>
              <select
                id='exam-category'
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
          </div>

          <div className='v2-form-group'>
            <label htmlFor='exam-description'>Descripción</label>
            <input
              id='exam-description'
              name='description'
              className='v2-input'
              value={form.description}
              onChange={handleFieldChange}
              placeholder='Descripción breve del alcance o enfoque del simulacro (opcional)'
              maxLength={500}
            />
          </div>

          <div className='v2-exam-editor-settings'>
            <div className='v2-form-group'>
              <label htmlFor='exam-passing-score'>Puntuación mínima</label>
              <input
                id='exam-passing-score'
                name='passing_score'
                type='number'
                min='0'
                className='v2-input'
                value={form.passing_score}
                onChange={handleFieldChange}
                placeholder='60'
              />
            </div>
            <div className='v2-form-group'>
              <label htmlFor='exam-time-limit'>Tiempo límite (min)</label>
              <input
                id='exam-time-limit'
                name='time_limit'
                type='number'
                min='0'
                className='v2-input'
                value={form.time_limit}
                onChange={handleFieldChange}
                placeholder='120'
              />
            </div>
            <div className='v2-form-group v2-exam-editor-active-field'>
              <div className='v2-exam-editor-active-row'>
                <label htmlFor='exam-active' className='v2-label-large'>Activo</label>
                <span className={`v2-exam-editor-status-badge ${form.active ? 'is-active' : 'is-inactive'}`}>
                  {form.active ? 'Activo' : 'Inactivo'}
                </span>
                <span className='v2-exam-editor-switch'>
                  <input
                    id='exam-active'
                    type='checkbox'
                    role='switch'
                    name='active'
                    checked={form.active}
                    onChange={handleFieldChange}
                    aria-describedby='exam-active-help'
                  />
                  <label htmlFor='exam-active' className='v2-exam-editor-switch-track' aria-hidden='true'>
                    <span className='v2-exam-editor-switch-thumb' />
                  </label>
                </span>
              </div>
              <p id='exam-active-help' className='v2-body-small v2-opacity-70 v2-mt-8 v2-mb-0'>
                Un examen activo requiere al menos una pregunta con clave confirmada.
              </p>
              {activeWarning && (
                <div className='v2-exam-editor-active-warning' role='status'>
                  <i className='material-icons' aria-hidden='true'>warning_amber</i>
                  <div className='v2-flex-1'>
                    <span>{activeWarning}</span>
                    {isEdit && pendingKeyCount > 0 && (
                      <div className='v2-mt-8'>
                        <button
                          type='button'
                          className='v2-btn-filled v2-btn-sm'
                          onClick={openKeyReview}
                        >
                          Revisar y confirmar claves ({pendingKeyCount})
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
              {keyReviewNotice && (
                <V2AlertBanner
                  variant='success'
                  message={keyReviewNotice}
                  className='v2-mt-8'
                />
              )}
            </div>
          </div>
        </section>

        <section className='v2-card v2-mb-24'>
          <div className='v2-exam-editor-card-header'>
            <div className='v2-case-editor-section-header'>
              <span className='v2-icon-box-md v2-icon-box-primary'>
                <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>fact_check</i>
              </span>
              <h2 className='v2-title-large v2-m-0'>Preguntas del examen</h2>
            </div>
            <span className='v2-exam-editor-count'>Preguntas seleccionadas ({selected.length})</span>
          </div>

          {isEdit && pendingKeyCount > 0 && (
            <div className='v2-exam-key-review-bar v2-mb-16' role='status'>
              <div className='v2-flex v2-flex-align-center v2-gap-8'>
                <i className='material-icons' aria-hidden='true'>warning_amber</i>
                <span className='v2-body-medium'>
                  {pendingKeyCount === 1
                    ? 'Hay 1 pregunta pendiente de confirmar clave.'
                    : `Hay ${pendingKeyCount} preguntas pendientes de confirmar clave.`}
                </span>
              </div>
              <button
                type='button'
                className='v2-btn-filled v2-btn-sm'
                onClick={openKeyReview}
              >
                Confirmar claves pendientes
              </button>
            </div>
          )}

          {selected.length === 0 ? (
            <div className='v2-exam-editor-empty'>
              <i className='material-icons' aria-hidden='true'>playlist_add</i>
              <p className='v2-body-medium v2-m-0'>Aún no hay preguntas seleccionadas.</p>
              <p className='v2-body-small v2-opacity-70 v2-m-0'>
                Busca y agrega preguntas o agrega las de un caso clínico.
              </p>
            </div>
          ) : (
            <div className='v2-exam-editor-selected-list' role='list' aria-label='Preguntas seleccionadas'>
              {selected.map((item, index) => (
                <div className='v2-exam-editor-selected-item' role='listitem' key={item.key}>
                  <span className='v2-exam-editor-order' aria-hidden='true'>{index + 1}</span>
                  <div className='v2-exam-editor-selected-body'>
                    <p className='v2-exam-editor-selected-text'>{item.text}</p>
                    <div className='v2-exam-editor-tags'>
                      <span className='v2-exam-editor-tag'>{getCategoryLabel(item)}</span>
                      {item.needsReview && (
                        <span className='v2-exam-editor-key-warning'>
                          <i className='material-icons' aria-hidden='true'>warning_amber</i>
                          Sin clave confirmada
                        </span>
                      )}
                    </div>
                  </div>
                  <div className='v2-exam-editor-points'>
                    <label htmlFor={`exam-points-${item.key}`} className='v2-label-medium'>Puntos</label>
                    <input
                      id={`exam-points-${item.key}`}
                      type='number'
                      min='0'
                      step='0.5'
                      className='v2-input'
                      aria-label={`Puntos de pregunta ${index + 1}`}
                      value={item.points}
                      onChange={(event) => changePoints(index, event.target.value)}
                    />
                  </div>
                  <div className='v2-exam-editor-item-actions'>
                    <button
                      type='button'
                      className='v2-btn-icon'
                      aria-label={`Subir pregunta ${index + 1}`}
                      title='Subir pregunta'
                      disabled={index === 0}
                      onClick={() => moveSelected(index, -1)}
                    >
                      <i className='material-icons' aria-hidden='true'>arrow_upward</i>
                    </button>
                    <button
                      type='button'
                      className='v2-btn-icon'
                      aria-label={`Bajar pregunta ${index + 1}`}
                      title='Bajar pregunta'
                      disabled={index === selected.length - 1}
                      onClick={() => moveSelected(index, 1)}
                    >
                      <i className='material-icons' aria-hidden='true'>arrow_downward</i>
                    </button>
                    <button
                      type='button'
                      className='v2-btn-icon v2-exam-editor-remove'
                      aria-label={`Quitar pregunta ${index + 1}`}
                      title='Quitar pregunta'
                      onClick={() => removeSelected(index)}
                    >
                      <i className='material-icons' aria-hidden='true'>delete_outline</i>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className='v2-card v2-mb-24'>
          <div className='v2-case-editor-section-header'>
            <span className='v2-icon-box-md v2-icon-box-primary'>
              <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>search</i>
            </span>
            <div>
              <h2 className='v2-title-large v2-m-0'>Agregar preguntas</h2>
              <p className='v2-body-medium v2-opacity-70 v2-m-0 v2-mt-4'>
                Busca por texto o especialidad y agrega preguntas al examen.
              </p>
            </div>
          </div>

          <div className='v2-exam-editor-search-row' role='search' aria-label='Buscar preguntas'>
            <div className='v2-form-group v2-m-0'>
              <label htmlFor='exam-question-search'>Buscar pregunta</label>
              <input
                id='exam-question-search'
                className='v2-input'
                type='search'
                placeholder='Texto de la pregunta'
                value={questionSearch}
                onChange={(event) => setQuestionSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') handleQuestionSearch(event);
                }}
              />
            </div>
            <div className='v2-form-group v2-m-0'>
              <label htmlFor='exam-question-category'>Especialidad</label>
              <select
                id='exam-question-category'
                className='v2-input v2-select'
                value={questionCategory}
                onChange={handleQuestionCategoryChange}
              >
                <option value=''>Todas</option>
                {categories.map((category) => (
                  <option key={category.id} value={String(category.id)}>{category.name}</option>
                ))}
              </select>
            </div>
            <button type='button' className='v2-btn-tonal v2-exam-editor-search-btn' onClick={handleQuestionSearch}>
              <i className='material-icons' aria-hidden='true'>search</i>
              Buscar preguntas
            </button>
          </div>

          {questionsError && (
            <div className='v2-case-editor-error v2-mb-16' role='alert'>
              <i className='material-icons' aria-hidden='true'>error_outline</i>
              <span className='v2-flex-1'>{questionsError}</span>
              <button
                type='button'
                className='v2-btn-tonal v2-btn-sm'
                onClick={() => loadQuestions(1, questionSearch, questionCategory)}
              >
                Reintentar
              </button>
            </div>
          )}

          {questionsLoading ? (
            <p className='v2-body-medium v2-opacity-70' role='status'>Cargando preguntas…</p>
          ) : (
            <div className='v2-table-wrap'>
              <table className='v2-table'>
                <thead className='v2-bg-surface-variant'>
                  <tr>
                    <th className='v2-label-medium v2-px-24 v2-py-16'>Pregunta</th>
                    <th className='v2-label-medium v2-px-24 v2-py-16'>Especialidad</th>
                    <th className='v2-label-medium v2-px-24 v2-py-16'>Caso clínico asociado</th>
                    <th className='v2-label-medium v2-px-24 v2-py-16 v2-text-right'>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {questions.length === 0 ? (
                    <tr>
                      <td colSpan='4' className='v2-text-center v2-p-24'>
                        <p className='v2-body-medium v2-opacity-70 v2-m-0'>No se encontraron preguntas.</p>
                      </td>
                    </tr>
                  ) : questions.map((question) => {
                    const already = selected.some((item) => item.questionId === question.id);
                    const categoryLabel = question.category?.name
                      || categoryMap.get(String(question.category_id))
                      || '—';
                    const caseLabel = question.clinical_case?.name
                      || (question.clinical_case_id ? `Caso #${question.clinical_case_id}` : 'Sin caso');
                    return (
                      <tr key={question.id}>
                        <td className='v2-body-medium v2-px-24 v2-py-16'>{question.text}</td>
                        <td className='v2-body-medium v2-px-24 v2-py-16'>{categoryLabel}</td>
                        <td className='v2-body-medium v2-px-24 v2-py-16'>{caseLabel}</td>
                        <td className='v2-text-right v2-px-24 v2-py-16'>
                          <button
                            type='button'
                            className='v2-btn-tonal v2-btn-sm'
                            onClick={() => addQuestion(question)}
                            disabled={already}
                          >
                            {already ? 'Agregada' : 'Agregar'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className='v2-exam-editor-pagination'>
            <span className='v2-label-medium v2-opacity-70'>
              Página {questionPagination.current} de {questionPagination.totalPages} · {questionPagination.total} preguntas
            </span>
            <div className='v2-flex v2-flex-align-center v2-gap-8'>
              <button
                type='button'
                className='v2-btn-tonal v2-btn-sm'
                onClick={() => handleQuestionPage(questionPagination.current - 1)}
                disabled={questionPagination.current <= 1}
                aria-label='Página anterior de preguntas'
              >
                Anterior
              </button>
              <button
                type='button'
                className='v2-btn-tonal v2-btn-sm'
                onClick={() => handleQuestionPage(questionPagination.current + 1)}
                disabled={questionPagination.current >= questionPagination.totalPages}
                aria-label='Página siguiente de preguntas'
              >
                Siguiente
              </button>
            </div>
          </div>
        </section>

        <section className='v2-card v2-mb-24'>
          <div className='v2-case-editor-section-header'>
            <span className='v2-icon-box-md v2-icon-box-primary'>
              <i className='material-icons' style={{ fontSize: '24px' }} aria-hidden='true'>folder_shared</i>
            </span>
            <div>
              <h2 className='v2-title-large v2-m-0'>Agregar por caso clínico</h2>
              <p className='v2-body-medium v2-opacity-70 v2-m-0 v2-mt-4'>
                Al elegir un caso se agregan todas sus preguntas.
              </p>
            </div>
          </div>

          <div className='v2-exam-editor-search-row' role='search' aria-label='Buscar casos clínicos'>
            <div className='v2-form-group v2-m-0'>
              <label htmlFor='exam-case-search'>Buscar caso clínico</label>
              <input
                id='exam-case-search'
                className='v2-input'
                type='search'
                placeholder='Buscar caso clínico por título o folio...'
                value={caseSearch}
                onChange={(event) => setCaseSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') handleCaseSearch(event);
                }}
              />
            </div>
            <button type='button' className='v2-btn-tonal v2-exam-editor-search-btn' onClick={handleCaseSearch}>
              <i className='material-icons' aria-hidden='true'>search</i>
              Buscar casos
            </button>
          </div>

          {casesError && (
            <div className='v2-case-editor-error v2-mb-16' role='alert'>
              <i className='material-icons' aria-hidden='true'>error_outline</i>
              <span className='v2-flex-1'>{casesError}</span>
              <button type='button' className='v2-btn-tonal v2-btn-sm' onClick={() => loadCases(1, caseSearch)}>
                Reintentar
              </button>
            </div>
          )}
          {caseNotice && (
            <p className='v2-body-medium v2-text-primary v2-mb-12' role='status'>{caseNotice}</p>
          )}

          {casesLoading ? (
            <p className='v2-body-medium v2-opacity-70' role='status'>Cargando casos…</p>
          ) : (
            <div className='v2-table-wrap'>
              <table className='v2-table'>
                <thead className='v2-bg-surface-variant'>
                  <tr>
                    <th className='v2-label-medium v2-px-24 v2-py-16'>Caso clínico</th>
                    <th className='v2-label-medium v2-px-24 v2-py-16'>Especialidad</th>
                    <th className='v2-label-medium v2-px-24 v2-py-16 v2-text-right'>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {cases.length === 0 ? (
                    <tr>
                      <td colSpan='3' className='v2-text-center v2-p-24'>
                        <p className='v2-body-medium v2-opacity-70 v2-m-0'>No se encontraron casos.</p>
                      </td>
                    </tr>
                  ) : cases.map((caso) => (
                    <tr key={caso.id}>
                      <td className='v2-body-medium v2-px-24 v2-py-16'>{caso.name}</td>
                      <td className='v2-body-medium v2-px-24 v2-py-16'>
                        {categoryMap.get(String(caso.category_id)) || '—'}
                      </td>
                      <td className='v2-text-right v2-px-24 v2-py-16'>
                        <button
                          type='button'
                          className='v2-btn-tonal v2-btn-sm'
                          onClick={() => addCaseQuestions(caso)}
                          disabled={addingCaseId === caso.id}
                        >
                          {addingCaseId === caso.id ? 'Agregando…' : 'Agregar sus preguntas'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className='v2-exam-editor-pagination'>
            <span className='v2-label-medium v2-opacity-70'>
              Página {casePagination.current} de {casePagination.totalPages} · {casePagination.total} casos
            </span>
            <div className='v2-flex v2-flex-align-center v2-gap-8'>
              <button
                type='button'
                className='v2-btn-tonal v2-btn-sm'
                onClick={() => handleCasePage(casePagination.current - 1)}
                disabled={casePagination.current <= 1}
                aria-label='Página anterior de casos'
              >
                Anterior
              </button>
              <button
                type='button'
                className='v2-btn-tonal v2-btn-sm'
                onClick={() => handleCasePage(casePagination.current + 1)}
                disabled={casePagination.current >= casePagination.totalPages}
                aria-label='Página siguiente de casos'
              >
                Siguiente
              </button>
            </div>
          </div>
        </section>

        {formError && (
          <div className='v2-case-editor-error v2-mt-24' role='alert'>
            <i className='material-icons' aria-hidden='true'>error_outline</i>
            <span>{formError}</span>
          </div>
        )}

        <div className='v2-case-editor-actions'>
          <button type='button' className='v2-btn-tonal' onClick={goBackToExams} disabled={saving}>
            Cancelar
          </button>
          <button type='submit' className='v2-btn-filled' disabled={saving}>
            <i className='material-icons' aria-hidden='true'>save</i>
            {saving ? 'Guardando…' : (isEdit ? 'Actualizar examen' : 'Crear examen')}
          </button>
        </div>
      </form>

      {keyReviewOpen && (
        <V2AdminDialog labelledBy='key-review-dialog-title' onClose={closeKeyReview} maxWidth='680px'>
          <div className='v2-flex v2-flex-align-center v2-justify-between v2-gap-12 v2-mb-12'>
            <h2 id='key-review-dialog-title' className='v2-title-large v2-m-0'>
              Revisar y confirmar claves
            </h2>
            <button
              type='button'
              className='v2-btn-flat'
              onClick={closeKeyReview}
              disabled={keyReviewSubmitting}
              aria-label='Cerrar revisión de claves'
              title='Cerrar'
            >
              <i className='material-icons' aria-hidden='true'>close</i>
            </button>
          </div>

          <p className='v2-body-medium v2-opacity-70 v2-mb-16'>
            Revisa la sugerencia y justificación de la IA, y selecciona una opción correcta para cada pregunta pendiente.
          </p>

          {keyReviewError && (
            <V2AlertBanner
              variant='error'
              message={keyReviewError}
              onRetry={keyReviewQuestions.length === 0 ? loadKeyReview : undefined}
              className='v2-mb-16'
            />
          )}

          {keyReviewLoading ? (
            <div className='v2-center-state v2-p-40' role='status' aria-label='Cargando claves pendientes'>
              <V2Spinner label='Cargando claves pendientes' />
              <p className='v2-body-medium v2-opacity-70 v2-m-0'>Cargando preguntas pendientes…</p>
            </div>
          ) : keyReviewQuestions.length === 0 ? (
            <div>
              <p className='v2-body-medium v2-opacity-70 v2-mb-16'>
                No hay preguntas guardadas pendientes de confirmar clave en este examen. Si agregaste preguntas nuevas, guarda primero el examen.
              </p>
              <div className='v2-flex v2-justify-end'>
                <button type='button' className='v2-btn-tonal v2-btn-sm' onClick={closeKeyReview}>
                  Cerrar
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConfirmAnswerKeys} noValidate>
              {keyReviewQuestions.map((question, qIndex) => {
                const chosenAnswerId = keyReviewSelections[question.id] ?? '';
                return (
                  <div key={question.id} className='v2-key-review-item'>
                    <h3 className='v2-title-medium v2-m-0 v2-mb-8'>
                      {qIndex + 1}. {question.text}
                    </h3>

                    {question.key_suggestion_justification && (
                      <div className='v2-key-review-justification'>
                        <p className='v2-label-medium v2-m-0 v2-mb-4'>Justificación sugerida por IA</p>
                        <p className='v2-body-small v2-m-0'>{question.key_suggestion_justification}</p>
                      </div>
                    )}

                    <fieldset className='v2-question-options v2-m-0'>
                      <legend className='v2-label-medium v2-opacity-70'>
                        Selecciona la respuesta correcta
                      </legend>
                      {(question.answers || []).map((answer, aIndex) => {
                        const letter = OPTION_LETTERS[aIndex] || String(aIndex + 1);
                        const isSelected = String(chosenAnswerId) === String(answer.id);
                        return (
                          <label
                            key={answer.id}
                            className={`v2-question-option ${isSelected ? 'v2-question-option--selected' : ''}`}
                          >
                            <input
                              type='radio'
                              name={`review-question-${question.id}`}
                              value={String(answer.id)}
                              checked={isSelected}
                              onChange={() => handleSelectReviewAnswer(question.id, answer.id)}
                            />
                            <span className='v2-body-medium v2-flex-1'>
                              <strong>{letter})</strong> {answer.text}
                            </span>
                            {answer.suggested_correct && (
                              <span className='v2-badge v2-badge-specialty'>Sugerida por IA</span>
                            )}
                          </label>
                        );
                      })}
                    </fieldset>
                  </div>
                );
              })}

              <div className='v2-flex v2-flex-wrap v2-flex-align-center v2-justify-between v2-gap-12 v2-mt-16'>
                <span className='v2-label-medium v2-opacity-70'>
                  Seleccionadas {Object.keys(keyReviewSelections).length} de {keyReviewQuestions.length}
                </span>
                <div className='v2-flex v2-gap-12'>
                  <button
                    type='button'
                    className='v2-btn-tonal v2-btn-sm'
                    onClick={closeKeyReview}
                    disabled={keyReviewSubmitting}
                  >
                    Cancelar
                  </button>
                  <button
                    type='submit'
                    className='v2-btn-filled v2-btn-sm'
                    disabled={
                      keyReviewSubmitting
                      || keyReviewQuestions.some((q) => !keyReviewSelections[q.id])
                    }
                  >
                    {keyReviewSubmitting ? 'Confirmando…' : 'Confirmar claves'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </V2AdminDialog>
      )}
    </div>
  );
};

export default V2AdminExamenForm;
