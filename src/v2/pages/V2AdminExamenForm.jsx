import { useState, useEffect, useCallback, useRef } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import ExamService from '../../services/ExamService';
import V2RowActions from '../components/V2RowActions';
import '../styles/v2-theme.css';

const QUESTION_PAGE_SIZE = 10;
const CASE_PAGE_SIZE = 10;

const V2AdminExamenForm = () => {
    const history = useHistory();
    const { identificador } = useParams();
    const isEdit = Boolean(identificador);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const [categories, setCategories] = useState([]);
    const [form, setForm] = useState({
        name: '',
        description: '',
        category_id: '',
        active: true,
        passing_score: '',
        time_limit: '',
    });
    const [selected, setSelected] = useState([]);
    const [removedIds, setRemovedIds] = useState([]);

    const [questionSearch, setQuestionSearch] = useState('');
    const [questionCategory, setQuestionCategory] = useState('');
    const [questions, setQuestions] = useState([]);
    const [questionsLoading, setQuestionsLoading] = useState(false);
    const [questionsError, setQuestionsError] = useState(null);
    const [questionPagination, setQuestionPagination] = useState({ current: 1, perPage: QUESTION_PAGE_SIZE, total: 0, totalPages: 1 });
    const allQuestionsCacheRef = useRef({});

    const [caseSearch, setCaseSearch] = useState('');
    const [cases, setCases] = useState([]);
    const [casesLoading, setCasesLoading] = useState(false);
    const [casesError, setCasesError] = useState(null);
    const [casePagination, setCasePagination] = useState({ current: 1, perPage: CASE_PAGE_SIZE, total: 0, totalPages: 1 });
    const [addingCaseId, setAddingCaseId] = useState(null);
    const [caseNotice, setCaseNotice] = useState(null);

    const categoryMap = new Map(categories.map((category) => [String(category.id), category.name]));

    const loadInitial = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const catRes = await ExamService.loadCategories();
            const cats = Array.isArray(catRes.data) ? catRes.data : [];
            setCategories(cats);
            if (isEdit) {
                const examRes = await ExamService.getExam(identificador);
                const exam = examRes.data || {};
                setForm({
                    name: exam.name || '',
                    description: exam.description || '',
                    category_id: exam.category_id != null ? String(exam.category_id) : '',
                    active: exam.active !== false,
                    passing_score: exam.passing_score != null ? String(exam.passing_score) : '',
                    time_limit: exam.time_limit != null ? String(exam.time_limit) : '',
                });
                const examQuestions = Array.isArray(exam.exam_questions)
                    ? [...exam.exam_questions].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
                    : [];
                setSelected(examQuestions.map((eq) => ({
                    key: `exam-${eq.id}`,
                    examQuestionId: eq.id,
                    questionId: eq.question_id,
                    text: eq.question?.text || `Pregunta #${eq.question_id}`,
                    categoryName: eq.question?.category?.name || '',
                    points: eq.points != null ? eq.points : 1,
                })));
            } else if (cats.length > 0) {
                setForm((prev) => ({ ...prev, category_id: String(cats[0].id) }));
            }
        } catch (err) {
            console.error('Error loading exam form:', err);
            setError('No se pudieron cargar los datos del examen.');
        } finally {
            setLoading(false);
        }
    }, [identificador, isEdit]);

    useEffect(() => { loadInitial(); }, [loadInitial]);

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
        setQuestionsLoading(true);
        setQuestionsError(null);
        try {
            const params = { page, per_page: QUESTION_PAGE_SIZE };
            const term = search.trim().toLowerCase();
            if (term) params.q = search.trim();
            if (categoryId) params.category_id = categoryId;
            const response = await ExamService.getAllQuestions(params);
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
            console.error('Error loading questions for exam:', err);
            setQuestions([]);
            setQuestionsError('No se pudieron cargar las preguntas.');
        } finally {
            setQuestionsLoading(false);
        }
    }, [loadAllCategoryQuestions]);

    const loadCases = useCallback(async (page, search) => {
        setCasesLoading(true);
        setCasesError(null);
        try {
            const q = search.trim();
            const response = await ExamService.getClinicalCases(page, q ? { q } : {});
            const data = response.data || {};
            const list = Array.isArray(data.clinical_cases) ? data.clinical_cases : [];
            const total = Number(data.total_entries) || list.length;
            const perPage = Number(data.per_page) > 0 ? Number(data.per_page) : CASE_PAGE_SIZE;
            const current = Number(data.current_page) || page;
            setCases(list);
            setCasePagination({ current, perPage, total, totalPages: Math.max(1, Math.ceil(total / (perPage || 1))) });
        } catch (err) {
            console.error('Error loading cases for exam:', err);
            setCases([]);
            setCasesError('No se pudieron cargar los casos clínicos.');
        } finally {
            setCasesLoading(false);
        }
    }, []);

    useEffect(() => {
        loadQuestions(1, '', '');
        loadCases(1, '');
    }, [loadQuestions, loadCases]);

    const handleFieldChange = (event) => {
        const { name, value, type, checked } = event.target;
        setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    };

    const handleQuestionSearch = (event) => {
        event.preventDefault();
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
        setSelected((prev) => {
            if (prev.some((item) => item.questionId === question.id)) return prev;
            return [...prev, {
                key: `new-${question.id}`,
                examQuestionId: null,
                questionId: question.id,
                text: question.text || `Pregunta #${question.id}`,
                categoryName: question.category?.name || categoryMap.get(String(question.category_id)) || '',
                points: 1,
            }];
        });
    };

    const removeSelected = (index) => {
        const item = selected[index];
        if (item?.examQuestionId) setRemovedIds((prev) => [...prev, item.examQuestionId]);
        setSelected((prev) => prev.filter((_, idx) => idx !== index));
    };

    const moveSelected = (index, delta) => {
        const target = index + delta;
        if (target < 0 || target >= selected.length) return;
        setSelected((prev) => {
            const next = [...prev];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });
    };

    const changePoints = (index, value) => {
        setSelected((prev) => prev.map((item, idx) => (idx === index ? { ...item, points: value } : item)));
    };

    const handleCaseSearch = (event) => {
        event.preventDefault();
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
            const caseQuestions = Array.isArray(res.data?.questions) ? res.data.questions : [];
            if (caseQuestions.length === 0) {
                setCaseNotice('El caso no tiene preguntas.');
                return;
            }
            const existing = new Set(selected.map((item) => item.questionId));
            const additions = caseQuestions
                .filter((question) => !existing.has(question.id))
                .map((question) => ({
                    key: `new-${question.id}`,
                    examQuestionId: null,
                    questionId: question.id,
                    text: question.text || `Pregunta #${question.id}`,
                    categoryName: question.category?.name || categoryMap.get(String(caso.category_id)) || '',
                    points: 1,
                }));
            if (additions.length === 0) {
                setCaseNotice('Las preguntas de este caso ya estaban agregadas.');
                return;
            }
            setSelected((prev) => [...prev, ...additions]);
            setCaseNotice(`Se agregaron ${additions.length} pregunta(s) del caso.`);
        } catch (err) {
            console.error('Error adding case questions:', err);
            setCaseNotice('No se pudieron agregar las preguntas del caso.');
        } finally {
            setAddingCaseId(null);
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError(null);
        if (!form.name.trim() || !form.category_id) {
            setError('Nombre y especialidad son obligatorios.');
            return;
        }
        setSaving(true);
        try {
            const payload = {
                ...(isEdit ? { id: Number(identificador) } : {}),
                name: form.name.trim(),
                description: form.description || '',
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
            };
            await ExamService.saveExam(payload);
            history.push('/admin/examenes');
        } catch (err) {
            console.error('Error saving exam:', err);
            setError('No se pudo guardar el examen. Inténtalo de nuevo.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="v2-center-state v2-p-40" role="status" aria-label="Cargando examen">
                <p className="v2-body-medium v2-opacity-70">Cargando examen…</p>
            </div>
        );
    }

    return (
        <div className="v2-page-container v2-page-wide" aria-live="polite">
            <header className="v2-page-header-back">
                <button className="v2-btn-icon" onClick={() => history.push('/admin/examenes')} aria-label="Volver a exámenes">
                    <i className="material-icons" aria-hidden="true">arrow_back</i>
                </button>
                <h1 className="v2-headline-small v2-m-0">{isEdit ? 'Editar Examen' : 'Nuevo Examen'}</h1>
            </header>

            {error && (
                <div className="v2-card v2-bg-error-container v2-mb-24" role="alert">
                    <p className="v2-body-medium">{error}</p>
                    {loading === false && categories.length === 0 && (
                        <button className="v2-btn-tonal v2-mt-12" onClick={loadInitial}>Reintentar</button>
                    )}
                </div>
            )}

            <div className="v2-card v2-mb-24">
                <section className="v2-mb-24">
                    <h2 className="v2-title-large v2-mb-16">Datos del examen</h2>
                    <div className="v2-grid-2 v2-gap-16">
                        <div className="v2-form-group">
                            <label htmlFor="exam-name">Nombre del Examen *</label>
                            <input id="exam-name" className="v2-input" name="name" value={form.name} onChange={handleFieldChange} required />
                        </div>
                        <div className="v2-form-group">
                            <label htmlFor="exam-category">Categoría/Especialidad *</label>
                            <select id="exam-category" className="v2-input v2-select" name="category_id" value={form.category_id} onChange={handleFieldChange} required>
                                <option value="" disabled>Selecciona una especialidad</option>
                                {categories.map((category) => (
                                    <option key={category.id} value={String(category.id)}>{category.name}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <div className="v2-form-group">
                        <label htmlFor="exam-description">Descripción</label>
                        <input id="exam-description" className="v2-input" name="description" value={form.description} onChange={handleFieldChange} />
                    </div>
                    <div className="v2-flex v2-flex-wrap v2-gap-16">
                        <div className="v2-form-group" style={{ minWidth: '140px' }}>
                            <label htmlFor="exam-passing-score">Puntuación mínima</label>
                            <input id="exam-passing-score" className="v2-input" type="number" min="0" name="passing_score" value={form.passing_score} onChange={handleFieldChange} />
                        </div>
                        <div className="v2-form-group" style={{ minWidth: '140px' }}>
                            <label htmlFor="exam-time-limit">Tiempo límite (min)</label>
                            <input id="exam-time-limit" className="v2-input" type="number" min="0" name="time_limit" value={form.time_limit} onChange={handleFieldChange} />
                        </div>
                        <div className="v2-form-group v2-flex v2-flex-align-center" style={{ gap: '8px' }}>
                            <input id="exam-active" type="checkbox" name="active" checked={form.active} onChange={handleFieldChange} />
                            <label htmlFor="exam-active" className="v2-m-0">Activo</label>
                        </div>
                    </div>
                </section>

                <section className="v2-mb-24">
                    <h2 className="v2-title-large v2-mb-16">Preguntas seleccionadas ({selected.length})</h2>
                    {selected.length === 0 ? (
                        <p className="v2-body-medium v2-opacity-70">No has agregado preguntas al examen.</p>
                    ) : (
                        <div className="v2-table-wrap">
                            <table className="v2-table">
                                <thead className="v2-bg-surface-variant">
                                    <tr>
                                        <th className="v2-label-medium v2-px-24 v2-py-16">#</th>
                                        <th className="v2-label-medium v2-px-24 v2-py-16">Pregunta</th>
                                        <th className="v2-label-medium v2-px-24 v2-py-16">Especialidad</th>
                                        <th className="v2-label-medium v2-px-24 v2-py-16">Puntos</th>
                                        <th className="v2-label-medium v2-px-24 v2-py-16 v2-text-right">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {selected.map((item, index) => (
                                        <tr key={item.key}>
                                            <td className="v2-body-medium v2-px-24 v2-py-16">{index + 1}</td>
                                            <td className="v2-body-medium v2-px-24 v2-py-16">{item.text}</td>
                                            <td className="v2-body-medium v2-px-24 v2-py-16">{item.categoryName || '—'}</td>
                                            <td className="v2-body-medium v2-px-24 v2-py-16">
                                                <input
                                                    className="v2-input"
                                                    type="number"
                                                    min="0"
                                                    step="0.5"
                                                    style={{ width: '90px' }}
                                                    aria-label={`Puntos de pregunta ${index + 1}`}
                                                    value={item.points}
                                                    onChange={(event) => changePoints(index, event.target.value)}
                                                />
                                            </td>
                                            <td className="v2-text-right v2-px-24 v2-py-16">
                                                <V2RowActions
                                                    actions={[
                                                        { key: 'up', label: `Subir pregunta ${index + 1}`, icon: 'arrow_upward', disabled: index === 0, onClick: () => moveSelected(index, -1) },
                                                        { key: 'down', label: `Bajar pregunta ${index + 1}`, icon: 'arrow_downward', disabled: index === selected.length - 1, onClick: () => moveSelected(index, 1) },
                                                        { key: 'remove', label: `Quitar pregunta ${index + 1}`, icon: 'delete', danger: true, onClick: () => removeSelected(index) },
                                                    ]}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                <section className="v2-mb-24">
                    <h2 className="v2-title-large v2-mb-16">Agregar preguntas</h2>
                    <form className="v2-flex v2-flex-wrap v2-flex-align-center v2-gap-12 v2-mb-16" onSubmit={handleQuestionSearch}>
                        <div className="v2-form-group v2-flex-1 v2-m-0" style={{ minWidth: '220px' }}>
                            <label htmlFor="exam-question-search">Buscar pregunta</label>
                            <input
                                id="exam-question-search"
                                className="v2-input"
                                type="search"
                                placeholder="Texto de la pregunta"
                                value={questionSearch}
                                onChange={(event) => setQuestionSearch(event.target.value)}
                            />
                        </div>
                        <div className="v2-form-group v2-m-0" style={{ minWidth: '190px' }}>
                            <label htmlFor="exam-question-category">Especialidad</label>
                            <select
                                id="exam-question-category"
                                className="v2-input v2-select"
                                value={questionCategory}
                                onChange={handleQuestionCategoryChange}
                            >
                                <option value="">Todas</option>
                                {categories.map((category) => (
                                    <option key={category.id} value={String(category.id)}>{category.name}</option>
                                ))}
                            </select>
                        </div>
                        <button type="submit" className="v2-btn-tonal v2-btn-sm">Buscar preguntas</button>
                    </form>

                    {questionsError && (
                        <div className="v2-card v2-bg-error-container v2-mb-16" role="alert">
                            <p className="v2-body-medium">{questionsError}</p>
                            <button type="button" className="v2-btn-tonal v2-mt-12" onClick={() => loadQuestions(1, questionSearch, questionCategory)}>
                                Reintentar
                            </button>
                        </div>
                    )}

                    {questionsLoading ? (
                        <p className="v2-body-medium v2-opacity-70" role="status">Cargando preguntas…</p>
                    ) : (
                        <div className="v2-table-wrap">
                            <table className="v2-table">
                                <thead className="v2-bg-surface-variant">
                                    <tr>
                                        <th className="v2-label-medium v2-px-24 v2-py-16">Pregunta</th>
                                        <th className="v2-label-medium v2-px-24 v2-py-16">Especialidad</th>
                                        <th className="v2-label-medium v2-px-24 v2-py-16">Caso clínico</th>
                                        <th className="v2-label-medium v2-px-24 v2-py-16 v2-text-right">Acción</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {questions.length === 0 ? (
                                        <tr><td colSpan="4" className="v2-text-center v2-p-24"><p className="v2-body-medium v2-opacity-70 v2-m-0">No se encontraron preguntas.</p></td></tr>
                                    ) : questions.map((question) => {
                                        const already = selected.some((item) => item.questionId === question.id);
                                        return (
                                            <tr key={question.id}>
                                                <td className="v2-body-medium v2-px-24 v2-py-16">{question.text}</td>
                                                <td className="v2-body-medium v2-px-24 v2-py-16">
                                                    {question.category?.name || categoryMap.get(String(question.category_id)) || '—'}
                                                </td>
                                                <td className="v2-body-medium v2-px-24 v2-py-16">
                                                    {question.clinical_case?.name || (question.clinical_case_id ? `Caso #${question.clinical_case_id}` : 'Sin caso')}
                                                </td>
                                                <td className="v2-text-right v2-px-24 v2-py-16">
                                                    <button
                                                        type="button"
                                                        className="v2-btn-tonal v2-btn-sm"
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
                    <div className="v2-flex v2-flex-wrap v2-flex-align-center v2-justify-between v2-gap-8 v2-mt-12">
                        <span className="v2-label-medium v2-opacity-70">
                            Página {questionPagination.current} de {questionPagination.totalPages} · {questionPagination.total} preguntas
                        </span>
                        <div className="v2-flex v2-flex-align-center v2-gap-8">
                            <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={() => handleQuestionPage(questionPagination.current - 1)} disabled={questionPagination.current <= 1} aria-label="Página anterior de preguntas">Anterior</button>
                            <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={() => handleQuestionPage(questionPagination.current + 1)} disabled={questionPagination.current >= questionPagination.totalPages} aria-label="Página siguiente de preguntas">Siguiente</button>
                        </div>
                    </div>
                </section>

                <section className="v2-mb-24">
                    <h2 className="v2-title-large v2-mb-8">Agregar por caso clínico</h2>
                    <p className="v2-body-medium v2-opacity-70 v2-mb-16">Al elegir un caso se agregan todas sus preguntas.</p>
                    <form className="v2-flex v2-flex-wrap v2-flex-align-center v2-gap-12 v2-mb-16" onSubmit={handleCaseSearch}>
                        <div className="v2-form-group v2-flex-1 v2-m-0" style={{ minWidth: '220px' }}>
                            <label htmlFor="exam-case-search">Buscar caso clínico</label>
                            <input
                                id="exam-case-search"
                                className="v2-input"
                                type="search"
                                placeholder="Nombre del caso"
                                value={caseSearch}
                                onChange={(event) => setCaseSearch(event.target.value)}
                            />
                        </div>
                        <button type="submit" className="v2-btn-tonal v2-btn-sm">Buscar casos</button>
                    </form>
                    {casesError && (
                        <div className="v2-card v2-bg-error-container v2-mb-16" role="alert">
                            <p className="v2-body-medium">{casesError}</p>
                            <button type="button" className="v2-btn-tonal v2-mt-12" onClick={() => loadCases(1, caseSearch)}>Reintentar</button>
                        </div>
                    )}
                    {caseNotice && <p className="v2-body-medium v2-text-primary v2-mb-12" role="status">{caseNotice}</p>}
                    {casesLoading ? (
                        <p className="v2-body-medium v2-opacity-70" role="status">Cargando casos…</p>
                    ) : (
                        <div className="v2-table-wrap">
                            <table className="v2-table">
                                <thead className="v2-bg-surface-variant">
                                    <tr>
                                        <th className="v2-label-medium v2-px-24 v2-py-16">Caso clínico</th>
                                        <th className="v2-label-medium v2-px-24 v2-py-16">Especialidad</th>
                                        <th className="v2-label-medium v2-px-24 v2-py-16 v2-text-right">Acción</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {cases.length === 0 ? (
                                        <tr><td colSpan="3" className="v2-text-center v2-p-24"><p className="v2-body-medium v2-opacity-70 v2-m-0">No se encontraron casos.</p></td></tr>
                                    ) : cases.map((caso) => (
                                        <tr key={caso.id}>
                                            <td className="v2-body-medium v2-px-24 v2-py-16">{caso.name}</td>
                                            <td className="v2-body-medium v2-px-24 v2-py-16">{categoryMap.get(String(caso.category_id)) || '—'}</td>
                                            <td className="v2-text-right v2-px-24 v2-py-16">
                                                <button
                                                    type="button"
                                                    className="v2-btn-tonal v2-btn-sm"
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
                    <div className="v2-flex v2-flex-wrap v2-flex-align-center v2-justify-between v2-gap-8 v2-mt-12">
                        <span className="v2-label-medium v2-opacity-70">
                            Página {casePagination.current} de {casePagination.totalPages} · {casePagination.total} casos
                        </span>
                        <div className="v2-flex v2-flex-align-center v2-gap-8">
                            <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={() => handleCasePage(casePagination.current - 1)} disabled={casePagination.current <= 1} aria-label="Página anterior de casos">Anterior</button>
                            <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={() => handleCasePage(casePagination.current + 1)} disabled={casePagination.current >= casePagination.totalPages} aria-label="Página siguiente de casos">Siguiente</button>
                        </div>
                    </div>
                </section>

                <div className="v2-flex v2-flex-wrap v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="v2-btn-tonal" onClick={() => history.push('/admin/examenes')} disabled={saving}>
                        Cancelar
                    </button>
                    <button type="button" className="v2-btn-filled" onClick={handleSubmit} disabled={saving}>
                        {saving ? 'Guardando…' : (isEdit ? 'Actualizar Examen' : 'Crear Examen')}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default V2AdminExamenForm;
