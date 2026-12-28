import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import V2AdminExamenForm from './V2AdminExamenForm';
import ExamService from '../../services/ExamService';
import { alertError, alertSuccess, confirmDialog } from '../../services/AlertService';

const mockPush = vi.fn();
const mockHistory = {
  push: mockPush,
  block: vi.fn(),
};
let mockParams = {};

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => mockHistory,
    useParams: () => mockParams,
  };
});

vi.mock('../../services/ExamService');
vi.mock('../../services/AlertService', () => ({
  alertError: vi.fn(),
  alertSuccess: vi.fn(),
  confirmDialog: vi.fn(),
}));

const categories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatría' },
];

const q1 = {
  id: 101,
  text: '¿Trauma grave?',
  category_id: 1,
  category: { id: 1, name: 'Urgencias' },
  clinical_case: null,
  needs_review: false,
  answers: [
    { id: 1, text: 'Sí', is_correct: true },
    { id: 2, text: 'No', is_correct: false },
  ],
};

const q2 = {
  id: 102,
  text: '¿Otra pregunta?',
  category_id: 2,
  category: { id: 2, name: 'Pediatría' },
  clinical_case: { id: 1, name: 'Caso E2E' },
  needs_review: false,
  answers: [
    { id: 3, text: 'Sí', is_correct: false },
    { id: 4, text: 'No', is_correct: true },
  ],
};

const pendingQuestion = {
  id: 301,
  text: '¿Pregunta pendiente?',
  category_id: 1,
  category: { id: 1, name: 'Urgencias' },
  clinical_case: null,
  needs_review: true,
  answers: [
    { id: 11, text: 'A', is_correct: false },
    { id: 12, text: 'B', is_correct: false },
  ],
};

const loadedExam = {
  id: 5,
  name: 'Examen viejo',
  description: 'Desc vieja',
  category_id: 2,
  active: false,
  passing_score: 60,
  time_limit: 45,
  exam_questions: [
    { id: 11, question_id: 101, points: 2, position: 1, question: { id: 101, text: '¿Trauma grave?', category_id: 1, category: { id: 1, name: 'Urgencias' }, needs_review: false } },
    { id: 12, question_id: 102, points: 1, position: 2, question: { id: 102, text: '¿Otra pregunta?', category_id: 2, category: { id: 2, name: 'Pediatría' }, needs_review: false } },
  ],
};

const renderPage = () => render(<V2AdminExamenForm />);

const fillRequiredExamFields = () => {
  fireEvent.change(screen.getByLabelText('Nombre del examen *'), { target: { value: 'Examen E2E nuevo' } });
  fireEvent.change(screen.getByLabelText('Especialidad *'), { target: { value: '1' } });
};

describe('V2AdminExamenForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = {};
    ExamService.loadCategories.mockResolvedValue({ data: categories });
    ExamService.getAllQuestions.mockImplementation(async (params = {}) => {
      if (params.q) {
        if (String(params.q).toLowerCase().includes('trauma')) {
          return { data: { current_page: 1, per_page: 10, total_entries: 1, questions: [q1] } };
        }
        return { data: { current_page: 1, per_page: 10, total_entries: 0, questions: [] } };
      }
      return { data: { current_page: 1, per_page: 10, total_entries: 2, questions: [q1, q2] } };
    });
    ExamService.getClinicalCases.mockResolvedValue({
      data: { current_page: 1, per_page: 10, total_entries: 1, clinical_cases: [{ id: 55, name: 'Caso E2E', category_id: 1 }] },
    });
    ExamService.getCaso.mockResolvedValue({
      data: {
        id: 55,
        name: 'Caso E2E',
        category_id: 1,
        questions: [
          { id: 201, text: 'Pregunta de caso 1', category_id: 1, needs_review: false, answers: [{ id: 21, is_correct: true }] },
          { id: 202, text: 'Pregunta de caso 2', category_id: 1, needs_review: false, answers: [{ id: 22, is_correct: true }] },
        ],
      },
    });
    ExamService.getExam.mockResolvedValue({ data: loadedExam });
    ExamService.saveExam.mockResolvedValue({ data: { id: 9 } });
    alertError.mockResolvedValue({ isConfirmed: true });
    alertSuccess.mockResolvedValue({ isConfirmed: true });
    confirmDialog.mockResolvedValue(true);
    mockHistory.block.mockReset();
    mockHistory.block.mockReturnValue(vi.fn());
  });

  it('renders the approved new exam editor with empty states and defaults off', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Nuevo examen' })).toBeTruthy();
    expect(screen.getByText('Datos del examen')).toBeTruthy();
    expect(screen.getByText('Preguntas del examen')).toBeTruthy();
    expect(screen.getByText('Preguntas seleccionadas (0)')).toBeTruthy();
    expect(screen.getByText('Aún no hay preguntas seleccionadas.')).toBeTruthy();
    expect(screen.getByLabelText('Nombre del examen *')).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('Especialidad *')).toHaveValue(''));
    expect(screen.getAllByRole('option', { name: 'Urgencias' }).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Descripción')).toBeTruthy();
    expect(screen.getByLabelText('Puntuación mínima')).toBeTruthy();
    expect(screen.getByLabelText('Tiempo límite (min)')).toBeTruthy();
    expect(screen.getByLabelText('Activo')).not.toBeChecked();
    expect(screen.getByText('Un examen activo requiere al menos una pregunta con clave confirmada.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Agregar preguntas' })).toBeTruthy();
    expect(screen.getByLabelText('Buscar pregunta')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Buscar preguntas' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Agregar por caso clínico' })).toBeTruthy();
    expect(screen.getByLabelText('Buscar caso clínico')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Buscar casos' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Crear examen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Actualizar examen/i })).toBeNull();
    expect(ExamService.getExam).not.toHaveBeenCalled();
  });

  it('adds questions by search and by case, removes one, and creates the exam payload', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await waitFor(() => expect(screen.getByLabelText('Especialidad *')).toHaveValue(''));
    await screen.findAllByText('Caso E2E');
    await screen.findByText('¿Otra pregunta?');

    fillRequiredExamFields();
    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Desc E2E' } });
    fireEvent.change(screen.getByLabelText('Puntuación mínima'), { target: { value: '70' } });
    fireEvent.change(screen.getByLabelText('Tiempo límite (min)'), { target: { value: '30' } });

    fireEvent.change(screen.getByLabelText('Buscar pregunta'), { target: { value: 'trauma' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar preguntas' }));
    await waitFor(() => expect(ExamService.getAllQuestions).toHaveBeenCalledWith({ page: 1, per_page: 10, q: 'trauma' }));
    await waitFor(() => expect(screen.queryByText('¿Otra pregunta?')).toBeNull());
    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar' })[0]);
    expect(await screen.findByText('Preguntas seleccionadas (1)')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Puntos de pregunta 1'), { target: { value: '2.5' } });

    fireEvent.click(screen.getByRole('button', { name: 'Agregar sus preguntas' }));
    expect(await screen.findByText('Preguntas seleccionadas (3)')).toBeTruthy();
    expect(screen.getByText('Se agregaron 2 pregunta(s) del caso.')).toBeTruthy();
    expect(screen.getByText('Pregunta de caso 1')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Quitar pregunta 3'));
    expect(await screen.findByText('Preguntas seleccionadas (2)')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Activo'));
    expect(screen.getByLabelText('Activo')).toBeChecked();
    expect(screen.queryByText(/Un examen activo necesita al menos una pregunta/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Crear examen' }));

    await waitFor(() => {
      expect(ExamService.saveExam).toHaveBeenCalledWith({
        name: 'Examen E2E nuevo',
        description: 'Desc E2E',
        category_id: 1,
        active: true,
        passing_score: 70,
        time_limit: 30,
        exam_questions_attributes: [
          { question_id: 101, points: 2.5, position: 1 },
          { question_id: 201, points: 1, position: 2 },
        ],
      });
    });
    await waitFor(() => expect(alertSuccess).toHaveBeenCalledWith('Exámenes', 'Examen creado correctamente.'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/examenes'));
    expect(alertError).not.toHaveBeenCalled();
  });

  it('blocks saving an active exam without questions and shows the warning', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await waitFor(() => expect(screen.getByLabelText('Especialidad *')).toHaveValue(''));
    fillRequiredExamFields();

    fireEvent.click(screen.getByLabelText('Activo'));
    expect(await screen.findByText('Un examen activo necesita al menos una pregunta. Agrega preguntas o desactívalo.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Crear examen' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Un examen activo necesita al menos una pregunta. Agrega preguntas o desactívalo antes de guardar.');
    expect(ExamService.saveExam).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Activo'));
    expect(screen.queryByText(/Un examen activo necesita al menos una pregunta/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Crear examen' }));
    await waitFor(() => expect(ExamService.saveExam).toHaveBeenCalledTimes(1));
    expect(ExamService.saveExam.mock.calls[0][0].active).toBe(false);
  });

  it('marks questions without a confirmed key and blocks activating the exam', async () => {
    ExamService.getAllQuestions.mockResolvedValue({
      data: { current_page: 1, per_page: 10, total_entries: 1, questions: [pendingQuestion] },
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await waitFor(() => expect(screen.getByLabelText('Especialidad *')).toHaveValue(''));
    await screen.findByText('¿Pregunta pendiente?');
    fillRequiredExamFields();

    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByText('Preguntas seleccionadas (1)')).toBeTruthy();
    expect(screen.getByText('Sin clave confirmada')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Activo'));
    expect(await screen.findByText('Hay preguntas seleccionadas sin clave confirmada. Desactiva el examen o confirma las claves.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Crear examen' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Un examen activo necesita preguntas con clave confirmada. Confirma o corrige las claves antes de activarlo.');
    expect(ExamService.saveExam).not.toHaveBeenCalled();
  });

  it('loads an existing exam and sends _destroy for removed exam questions on update', async () => {
    mockParams = { identificador: '5' };
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Editar examen' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('Nombre del examen *')).toHaveValue('Examen viejo'));
    expect(screen.getByLabelText('Especialidad *')).toHaveValue('2');
    expect(screen.getByLabelText('Descripción')).toHaveValue('Desc vieja');
    expect(screen.getByLabelText('Activo')).not.toBeChecked();
    expect(screen.getByLabelText('Puntuación mínima')).toHaveValue(60);
    expect(screen.getByLabelText('Tiempo límite (min)')).toHaveValue(45);
    expect(ExamService.getExam).toHaveBeenCalledWith('5');
    expect(screen.getByText('Preguntas seleccionadas (2)')).toBeTruthy();
    const selectedList = screen.getByRole('list', { name: 'Preguntas seleccionadas' });
    expect(selectedList.textContent).toContain('¿Trauma grave?');
    expect(selectedList.textContent).toContain('¿Otra pregunta?');
    expect(screen.getByLabelText('Puntos de pregunta 1')).toHaveValue(2);
    expect(screen.getByLabelText('Puntos de pregunta 2')).toHaveValue(1);

    fireEvent.click(screen.getByLabelText('Quitar pregunta 1'));
    expect(await screen.findByText('Preguntas seleccionadas (1)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar examen' }));

    await waitFor(() => {
      expect(ExamService.saveExam).toHaveBeenCalledWith({
        id: 5,
        name: 'Examen viejo',
        description: 'Desc vieja',
        category_id: 2,
        active: false,
        passing_score: 60,
        time_limit: 45,
        exam_questions_attributes: [
          { id: 12, question_id: 102, points: 1, position: 1 },
          { id: 11, _destroy: true },
        ],
      });
    });
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/examenes'));
  });

  it('falls back to local filtering when the API ignores the question search query', async () => {
    const mixed = [
      { id: 1, text: 'Otra cosa', category_id: 1, answers: [{ id: 1, is_correct: true }] },
      { id: 2, text: 'Trauma grave', category_id: 1, answers: [{ id: 2, is_correct: true }] },
    ];
    const page2 = [
      { id: 3, text: 'Trauma leve', category_id: 1, answers: [{ id: 3, is_correct: true }] },
      { id: 4, text: 'Cardio', category_id: 1, answers: [{ id: 4, is_correct: true }] },
    ];
    ExamService.getAllQuestions.mockImplementation(async (params = {}) => {
      if (params.q) return { data: { current_page: 1, per_page: 2, total_entries: 4, questions: mixed } };
      if (params.page === 2) return { data: { current_page: 2, per_page: 2, total_entries: 4, questions: page2 } };
      return { data: { current_page: 1, per_page: 2, total_entries: 4, questions: mixed } };
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await screen.findByText('Otra cosa');

    fireEvent.change(screen.getByLabelText('Buscar pregunta'), { target: { value: 'trauma' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar preguntas' }));

    expect(await screen.findByText('Trauma grave')).toBeTruthy();
    expect(screen.getByText('Trauma leve')).toBeTruthy();
    expect(screen.queryByText('Otra cosa')).toBeNull();
    expect(screen.queryByText('Cardio')).toBeNull();
    expect(screen.getByText('Página 1 de 1 · 2 preguntas')).toBeTruthy();
  });

  it('moves selected questions up and down before saving', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await waitFor(() => expect(screen.getByLabelText('Especialidad *')).toHaveValue(''));
    await screen.findByText('¿Trauma grave?');
    fillRequiredExamFields();

    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar' })[0]);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Agregar' })).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByText('Preguntas seleccionadas (2)')).toBeTruthy();
    expect(screen.getByLabelText('Puntos de pregunta 1')).toHaveValue(1);
    fireEvent.click(screen.getByLabelText('Bajar pregunta 1'));
    fireEvent.click(screen.getByRole('button', { name: 'Crear examen' }));

    await waitFor(() => {
      expect(ExamService.saveExam).toHaveBeenCalledWith(expect.objectContaining({
        exam_questions_attributes: [
          { question_id: 102, points: 1, position: 1 },
          { question_id: 101, points: 1, position: 2 },
        ],
      }));
    });
  });

  it('does not duplicate questions added while a case request is still in flight', async () => {
    let resolveCaso;
    ExamService.getCaso.mockReturnValueOnce(new Promise((resolve) => {
      resolveCaso = resolve;
    }));
    ExamService.getAllQuestions.mockResolvedValue({
      data: { current_page: 1, per_page: 10, total_entries: 1, questions: [q1] },
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await waitFor(() => expect(screen.getByLabelText('Especialidad *')).toHaveValue(''));
    await screen.findByText('¿Trauma grave?');
    await screen.findByText('Caso E2E');

    fireEvent.click(screen.getByRole('button', { name: 'Agregar sus preguntas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByText('Preguntas seleccionadas (1)')).toBeTruthy();

    await act(async () => {
      resolveCaso({
        data: {
          id: 55,
          name: 'Caso E2E',
          category_id: 1,
          questions: [
            { id: 101, text: '¿Trauma grave?', category_id: 1, needs_review: false, answers: [{ id: 1, is_correct: true }] },
            { id: 201, text: 'Pregunta nueva de caso', category_id: 1, needs_review: false, answers: [{ id: 2, is_correct: true }] },
          ],
        },
      });
    });

    expect(await screen.findByText('Preguntas seleccionadas (2)')).toBeTruthy();
    expect(screen.getByText('Se agregaron 1 pregunta(s) del caso.')).toBeTruthy();
    const selectedList = screen.getByRole('list', { name: 'Preguntas seleccionadas' });
    expect(selectedList.textContent.match(/¿Trauma grave\?/g)).toHaveLength(1);
    expect(selectedList.textContent).toContain('Pregunta nueva de caso');
  });

  it('keeps the newest question search result when an older request resolves later', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await screen.findByText('¿Trauma grave?');
    let resolveSlow;
    let resolveFast;
    ExamService.getAllQuestions.mockImplementation((params = {}) => {
      if (params.q === 'slow') return new Promise((resolve) => { resolveSlow = resolve; });
      if (params.q === 'fast') return new Promise((resolve) => { resolveFast = resolve; });
      return Promise.resolve({ data: { current_page: 1, per_page: 10, total_entries: 1, questions: [q1] } });
    });

    const input = screen.getByLabelText('Buscar pregunta');
    fireEvent.change(input, { target: { value: 'slow' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar preguntas' }));
    expect(await screen.findByText('Cargando preguntas…')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'fast' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar preguntas' }));

    await act(async () => {
      resolveFast({
        data: {
          current_page: 1,
          per_page: 10,
          total_entries: 1,
          questions: [{ id: 901, text: 'Resultado fast', category_id: 1, needs_review: false, answers: [{ id: 91, is_correct: true }] }],
        },
      });
    });
    expect(await screen.findByText('Resultado fast')).toBeTruthy();
    expect(screen.queryByText('Cargando preguntas…')).toBeNull();

    await act(async () => {
      resolveSlow({
        data: {
          current_page: 1,
          per_page: 10,
          total_entries: 1,
          questions: [{ id: 902, text: 'Resultado slow', category_id: 1, needs_review: false, answers: [{ id: 92, is_correct: true }] }],
        },
      });
    });
    expect(screen.queryByText('Resultado slow')).toBeNull();
    expect(screen.getByText('Resultado fast')).toBeTruthy();
  });

  it('keeps the newest case search result when an older request resolves later', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await screen.findAllByText('Caso E2E');
    let resolveSlow;
    let resolveFast;
    ExamService.getClinicalCases.mockImplementation((page, params = {}) => {
      if (params.q === 'slow') return new Promise((resolve) => { resolveSlow = resolve; });
      if (params.q === 'fast') return new Promise((resolve) => { resolveFast = resolve; });
      return Promise.resolve({ data: { current_page: 1, per_page: 10, total_entries: 1, clinical_cases: [{ id: 55, name: 'Caso E2E', category_id: 1 }] } });
    });

    const input = screen.getByLabelText('Buscar caso clínico');
    fireEvent.change(input, { target: { value: 'slow' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar casos' }));
    expect(await screen.findByText('Cargando casos…')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'fast' } });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar casos' }));

    await act(async () => {
      resolveFast({
        data: { current_page: 1, per_page: 10, total_entries: 1, clinical_cases: [{ id: 56, name: 'Caso rápido', category_id: 1 }] },
      });
    });
    expect(await screen.findByText('Caso rápido')).toBeTruthy();
    expect(screen.queryByText('Cargando casos…')).toBeNull();

    await act(async () => {
      resolveSlow({
        data: { current_page: 1, per_page: 10, total_entries: 1, clinical_cases: [{ id: 57, name: 'Caso lento', category_id: 1 }] },
      });
    });
    expect(screen.queryByText('Caso lento')).toBeNull();
    expect(screen.getByText('Caso rápido')).toBeTruthy();
  });

  it('ignores late question and case search responses after unmount', async () => {
    let resolveQuestions;
    let resolveCases;
    ExamService.getAllQuestions.mockReturnValueOnce(new Promise((resolve) => {
      resolveQuestions = resolve;
    }));
    ExamService.getClinicalCases.mockReturnValueOnce(new Promise((resolve) => {
      resolveCases = resolve;
    }));
    const { unmount } = renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    expect(typeof resolveQuestions).toBe('function');
    expect(typeof resolveCases).toBe('function');

    unmount();
    await act(async () => {
      resolveQuestions({ data: { current_page: 1, per_page: 10, total_entries: 1, questions: [q1] } });
      resolveCases({
        data: {
          current_page: 1,
          per_page: 10,
          total_entries: 1,
          clinical_cases: [{ id: 55, name: 'Caso E2E', category_id: 1 }],
        },
      });
      await Promise.resolve();
    });

    expect(console.error).not.toHaveBeenCalled();
  });

  it('ignores a case question fetch that resolves after unmount', async () => {
    let resolveCaso;
    ExamService.getCaso.mockReturnValueOnce(new Promise((resolve) => {
      resolveCaso = resolve;
    }));
    const { unmount } = renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    const addCaseQuestionsButton = await screen.findByRole('button', { name: 'Agregar sus preguntas' });
    fireEvent.click(addCaseQuestionsButton);
    expect(typeof resolveCaso).toBe('function');

    unmount();
    await act(async () => {
      resolveCaso({
        data: {
          id: 55,
          name: 'Caso E2E',
          category_id: 1,
          questions: [
            { id: 201, text: 'Pregunta tardía', category_id: 1, needs_review: false, answers: [{ id: 21, is_correct: true }] },
          ],
        },
      });
      await Promise.resolve();
    });

    expect(console.error).not.toHaveBeenCalled();
  });

  it('maps API 422 error_code through getErrorMessage without leaking raw strings', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await waitFor(() => expect(screen.getByLabelText('Especialidad *')).toHaveValue(''));
    await screen.findByText('¿Trauma grave?');
    fillRequiredExamFields();
    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar' })[0]);
    await screen.findByText('Preguntas seleccionadas (1)');
    fireEvent.click(screen.getByLabelText('Activo'));
    ExamService.saveExam.mockRejectedValueOnce({
      response: {
        status: 422,
        data: { error_code: 'invalid_key', active: ['Raw raw raw'] },
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear examen' }));

    const expected = 'Cada pregunta debe tener una sola respuesta correcta confirmada.';
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(expected);
    expect(alert).not.toHaveTextContent('Raw raw raw');
    expect(alertError).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('shows a clear network error message when the API fails without response', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await waitFor(() => expect(screen.getByLabelText('Especialidad *')).toHaveValue(''));
    fillRequiredExamFields();
    ExamService.saveExam.mockRejectedValueOnce(new Error('network'));
    fireEvent.click(screen.getByRole('button', { name: 'Crear examen' }));

    const expected = 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(expected);
    expect(alertError).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('guards unsaved changes on beforeunload, Volver and Cancelar, and clears after save', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo examen' });
    await waitFor(() => expect(screen.getByLabelText('Especialidad *')).toHaveValue(''));

    const blockCallback = mockHistory.block.mock.calls[0][0];
    expect(blockCallback({ pathname: '/admin/examenes' }, 'PUSH')).toBeUndefined();
    fireEvent.change(screen.getByLabelText('Nombre del examen *'), { target: { value: 'Borrador' } });
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    expect(blockCallback({ pathname: '/admin/examenes' }, 'PUSH')).toBeTruthy();

    confirmDialog.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(mockPush).not.toHaveBeenCalled();
    confirmDialog.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/examenes'));

    mockPush.mockClear();
    fillRequiredExamFields();
    fireEvent.change(screen.getByLabelText('Nombre del examen *'), { target: { value: 'Examen guardado' } });
    await screen.findByText('¿Trauma grave?');
    fireEvent.click(screen.getAllByRole('button', { name: 'Agregar' })[0]);
    await screen.findByText('Preguntas seleccionadas (1)');
    fireEvent.click(screen.getByRole('button', { name: 'Crear examen' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/examenes'));
    expect(blockCallback({ pathname: '/admin/examenes' }, 'PUSH')).toBeUndefined();
    const cleanUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanUnload);
    expect(cleanUnload.defaultPrevented).toBe(false);
  });

  it('shows a load error with retry when editing an exam fails to load', async () => {
    mockParams = { identificador: '5' };
    ExamService.getExam.mockRejectedValueOnce(new Error('network'));
    renderPage();

    expect(await screen.findByText('No se pudo cargar el examen.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Volver a exámenes' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Editar examen' })).toBeTruthy();
    expect(await screen.findByDisplayValue('Examen viejo')).toBeTruthy();
  });

  it('opens key review dialog for saved exam with needs_review questions, confirms keys atomically, refreshes state, and allows activation', async () => {
    mockParams = { identificador: '5' };
    const examWithPending = {
      ...loadedExam,
      active: false,
      exam_questions: [
        {
          id: 11,
          question_id: 301,
          points: 2,
          position: 1,
          question: {
            id: 301,
            text: '¿Pregunta pendiente?',
            category_id: 1,
            category: { id: 1, name: 'Urgencias' },
            needs_review: true,
          },
        },
        {
          id: 12,
          question_id: 102,
          points: 1,
          position: 2,
          question: {
            id: 102,
            text: '¿Otra pregunta?',
            category_id: 2,
            category: { id: 2, name: 'Pediatría' },
            needs_review: false,
          },
        },
      ],
    };
    const examAfterConfirm = {
      ...examWithPending,
      exam_questions: [
        {
          ...examWithPending.exam_questions[0],
          question: { ...examWithPending.exam_questions[0].question, needs_review: false },
        },
        examWithPending.exam_questions[1],
      ],
    };

    ExamService.getExam
      .mockResolvedValueOnce({ data: examWithPending })
      .mockResolvedValueOnce({ data: examAfterConfirm });
    ExamService.reviewExamAnswerKeys.mockResolvedValue({
      data: {
        exam_id: 5,
        active: false,
        questions: [
          {
            id: 301,
            text: '¿Pregunta pendiente?',
            key_suggestion_justification: 'La guía clínica recomienda esta conducta inicial.',
            answers: [
              { id: 11, text: 'Opción A', suggested_correct: false },
              { id: 12, text: 'Opción B', suggested_correct: true },
            ],
          },
        ],
      },
    });
    ExamService.confirmExamAnswerKeys.mockResolvedValue({ data: { confirmed: 1, active: false } });

    renderPage();
    expect(await screen.findByRole('heading', { name: 'Editar examen' })).toBeTruthy();

    // Toggle active on to see warning + trigger button
    fireEvent.click(screen.getByLabelText('Activo'));
    expect(screen.getByRole('button', { name: /Revisar y confirmar claves \(1\)/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Revisar y confirmar claves \(1\)/i }));
    const dialog = await screen.findByRole('dialog');
    expect(ExamService.reviewExamAnswerKeys).toHaveBeenCalledWith('5');
    expect(await within(dialog).findByText('La guía clínica recomienda esta conducta inicial.')).toBeTruthy();
    expect(within(dialog).getByText('Sugerida por IA')).toBeTruthy();

    const confirmBtn = within(dialog).getByRole('button', { name: 'Confirmar claves' });
    expect(confirmBtn).toBeDisabled();

    fireEvent.click(within(dialog).getByLabelText(/Opción B/i));
    expect(confirmBtn).not.toBeDisabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(ExamService.confirmExamAnswerKeys).toHaveBeenCalledWith('5', [
        { question_id: 301, answer_id: 12 },
      ]);
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText('Sin clave confirmada')).toBeNull();
    expect(screen.getByLabelText('Activo')).toBeChecked();

    // Now the admin can save and activate the exam
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar examen' }));
    await waitFor(() => {
      expect(ExamService.saveExam).toHaveBeenCalledWith(expect.objectContaining({
        id: 5,
        active: true,
      }));
    });
  });
});
