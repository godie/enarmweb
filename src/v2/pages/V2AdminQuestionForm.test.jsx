import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import V2AdminQuestionForm from './V2AdminQuestionForm';
import ExamService from '../../services/ExamService';
import AIService from '../../services/AIService';
import { alertSuccess, alertError, confirmDialog } from '../../services/AlertService';

const mockPush = vi.fn();
const mockHistory = {
  push: mockPush,
  goBack: vi.fn(),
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
vi.mock('../../services/AIService', () => ({
  default: {
    generateQuestion: vi.fn(),
  },
}));
vi.mock('../../services/AlertService', () => ({
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
  confirmDialog: vi.fn(),
}));

const categories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatría' },
  { id: 3, name: 'Medicina Interna' },
];

const loadedQuestion = {
  id: 9,
  text: '¿Cuál es el diagnóstico más probable?',
  category_id: null,
  clinical_case_id: 55,
  clinical_case: { id: 55, name: 'Caso clínico mock', category_id: 2 },
  answers: [
    { id: 101, text: 'Respuesta A', description: 'Explicación A', is_correct: true },
    { id: 102, text: 'Respuesta B', description: '', is_correct: false },
  ],
};

const loadedDirectQuestion = {
  id: 10,
  text: '¿Pregunta suelta?',
  category_id: 2,
  clinical_case_id: null,
  clinical_case: null,
  answers: [
    { id: 201, text: 'Opción A', description: '', is_correct: false },
    { id: 202, text: 'Opción B', description: 'Justificación B', is_correct: true },
  ],
};

const renderPage = (props = {}) => render(<V2AdminQuestionForm {...props} />);

const fillValidQuestion = () => {
  fireEvent.change(screen.getByLabelText(/Texto de la pregunta/i), { target: { value: '  ¿Pregunta nueva?  ' } });
  fireEvent.change(screen.getByLabelText(/Especialidad/i), { target: { value: '1' } });
  const texts = screen.getAllByLabelText(/^Respuesta \d+ \*$/);
  texts.forEach((input, index) => fireEvent.change(input, { target: { value: `  Opción ${index + 1}  ` } }));
  const explanations = screen.getAllByLabelText('Explicación académica');
  fireEvent.change(explanations[0], { target: { value: '  Justificación GPC  ' } });
  fireEvent.click(screen.getAllByLabelText('¿Es la respuesta correcta?')[0]);
};

describe('V2AdminQuestionForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = {};
    ExamService.loadCategories.mockResolvedValue({ data: categories });
    ExamService.getQuestion.mockResolvedValue({ data: loadedQuestion });
    ExamService.getClinicalCases.mockResolvedValue({
      data: { clinical_cases: [{ id: 55, name: 'Caso clínico mock', category_id: 2 }] },
    });
    ExamService.saveQuestion.mockResolvedValue({ data: { id: 9 } });
    alertSuccess.mockResolvedValue({ isConfirmed: true });
    alertError.mockResolvedValue({ isConfirmed: true });
    confirmDialog.mockResolvedValue(true);
    mockHistory.block.mockReset();
    mockHistory.block.mockReturnValue(vi.fn());
  });

  it('renders the approved new question editor with four empty answers and no warning', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Nueva pregunta' })).toBeTruthy();
    expect(screen.getByText('Contenido de la pregunta')).toBeTruthy();
    expect(screen.getByText('Respuestas')).toBeTruthy();
    expect(screen.getByText('Marca una sola respuesta correcta.')).toBeTruthy();
    expect(screen.getByText('0 / 1000 caracteres')).toBeTruthy();
    expect(screen.getByText(/Redacta un enunciado clínico claro y directo/i)).toBeTruthy();
    expect(screen.getByLabelText(/Texto de la pregunta/i)).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));
    expect(screen.getByRole('option', { name: 'Urgencias' })).toBeTruthy();
    expect(screen.getByLabelText(/Caso clínico asociado/i)).toBeTruthy();
    expect(screen.getByText(/Escribe 2 o más letras para buscar/i)).toBeTruthy();
    expect(screen.getAllByLabelText(/^Respuesta \d+ \*$/)).toHaveLength(4);
    expect(screen.getAllByLabelText('¿Es la respuesta correcta?')).toHaveLength(4);
    expect(screen.getAllByLabelText('Explicación académica')).toHaveLength(4);
    expect(screen.queryByText(/Esta pregunta tiene/)).toBeNull();
    expect(screen.getByRole('button', { name: /Agregar respuesta/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Guardar pregunta/i })).toBeTruthy();
    expect(ExamService.getQuestion).not.toHaveBeenCalled();
  });

  it('shows the approved validation message and does not save an incomplete new question', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });

    fireEvent.click(screen.getByRole('button', { name: /Guardar pregunta/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Completa los campos obligatorios marcados con * y selecciona una respuesta correcta antes de guardar.');
    expect(ExamService.saveQuestion).not.toHaveBeenCalled();
  });

  it('creates a question with trimmed text, category and answers_attributes', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));
    fillValidQuestion();
    fireEvent.click(screen.getByRole('button', { name: /Guardar pregunta/i }));

    await waitFor(() => expect(ExamService.saveQuestion).toHaveBeenCalledTimes(1));
    const payload = ExamService.saveQuestion.mock.calls[0][0];
    expect(payload).toEqual({
      id: 0,
      text: '¿Pregunta nueva?',
      clinical_case_id: null,
      category_id: 1,
      answers_attributes: [
        { text: 'Opción 1', description: 'Justificación GPC', is_correct: true },
        { text: 'Opción 2', description: '', is_correct: false },
        { text: 'Opción 3', description: '', is_correct: false },
        { text: 'Opción 4', description: '', is_correct: false },
      ],
    });
    await waitFor(() => expect(alertSuccess).toHaveBeenCalledWith('Preguntas', 'Pregunta creada correctamente.'));
    expect(mockPush).toHaveBeenCalledWith('/admin/questions');
  });

  it('associates a clinical case from search, inherits specialty and can clear association', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    const search = screen.getByLabelText(/Caso clínico asociado/i);
    fireEvent.change(search, { target: { value: 'Caso clínico' } });

    const listbox = await screen.findByRole('listbox', { name: 'Casos clínicos encontrados' }, { timeout: 3000 });
    const option = await screen.findByRole('option', { name: /Caso clínico mock/i });
    expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1, { q: 'Caso clínico' });
    expect(listbox).toBeTruthy();
    fireEvent.click(option);

    expect(screen.getByText(/Especialidad heredada: Pediatría/i)).toBeTruthy();
    expect(screen.getByLabelText(/Especialidad/i)).toBeDisabled();
    expect(screen.getByLabelText(/Especialidad/i)).toHaveValue('2');
    const clear = screen.getByRole('button', { name: /Quitar asociación/i });
    expect(clear).toBeTruthy();

    fireEvent.click(clear);
    expect(screen.queryByText(/Especialidad heredada/i)).toBeNull();
    expect(screen.getByLabelText(/Especialidad/i)).toBeEnabled();
    expect(screen.getByLabelText(/Caso clínico asociado/i)).toHaveValue('');
  });

  it('shows an honest empty state after case search returns no results', async () => {
    ExamService.getClinicalCases.mockResolvedValueOnce({ data: { clinical_cases: [] } });
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    const search = screen.getByLabelText(/Caso clínico asociado/i);
    fireEvent.change(search, { target: { value: 'zz' } });

    const emptyStatus = await screen.findByText('No se encontraron casos clínicos.');
    expect(emptyStatus.getAttribute('role')).toBe('status');
    expect(emptyStatus.getAttribute('aria-live')).toBe('polite');
    expect(screen.queryByRole('listbox')).toBeNull();

    fireEvent.change(search, { target: { value: 'z' } });
    expect(screen.queryByText('No se encontraron casos clínicos.')).toBeNull();
  });

  it('saves a new question associated to a clinical case with category_id null', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));
    fireEvent.change(screen.getByLabelText(/Texto de la pregunta/i), { target: { value: '¿Pregunta asociada?' } });
    fireEvent.change(screen.getByLabelText(/Caso clínico asociado/i), { target: { value: 'Caso clínico' } });
    fireEvent.click(await screen.findByRole('option', { name: /Caso clínico mock/i }, { timeout: 3000 }));
    const answers = screen.getAllByLabelText(/^Respuesta \d+ \*$/);
    answers.forEach((input, index) => fireEvent.change(input, { target: { value: `Respuesta ${index + 1}` } }));
    fireEvent.click(screen.getAllByLabelText('¿Es la respuesta correcta?')[1]);
    fireEvent.click(screen.getByRole('button', { name: /Guardar pregunta/i }));

    await waitFor(() => expect(ExamService.saveQuestion).toHaveBeenCalledTimes(1));
    expect(ExamService.saveQuestion.mock.calls[0][0]).toMatchObject({
      text: '¿Pregunta asociada?',
      clinical_case_id: 55,
      category_id: null,
    });
  });

  it('loads an existing case-associated question, inherits specialty and sends _destroy for removed answers', async () => {
    mockParams = { id: '9' };
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Editar pregunta' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveValue('¿Cuál es el diagnóstico más probable?'));
    expect(screen.getByText('Caso clínico mock')).toBeTruthy();
    expect(screen.getByLabelText(/Especialidad/i)).toBeDisabled();
    expect(screen.getByLabelText(/Especialidad/i)).toHaveValue('2');
    expect(screen.getByText(/Especialidad heredada: Pediatría/i)).toBeTruthy();
    expect(screen.getAllByLabelText(/^Respuesta \d+ \*$/)).toHaveLength(2);
    expect(ExamService.getQuestion).toHaveBeenCalledWith('9');

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar respuesta 2' }));
    fireEvent.change(screen.getByLabelText(/Texto de la pregunta/i), { target: { value: 'Pregunta editada' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar pregunta/i }));

    await waitFor(() => expect(ExamService.saveQuestion).toHaveBeenCalledTimes(1));
    expect(ExamService.saveQuestion.mock.calls[0][0]).toEqual({
      id: 9,
      text: 'Pregunta editada',
      clinical_case_id: 55,
      category_id: null,
      answers_attributes: [
        { id: 101, text: 'Respuesta A', description: 'Explicación A', is_correct: true },
        { id: 102, _destroy: true },
      ],
    });
    await waitFor(() => expect(alertSuccess).toHaveBeenCalledWith('Preguntas', 'Pregunta actualizada correctamente.'));
    expect(mockPush).toHaveBeenCalledWith('/admin/questions/9');
  });

  it.each([
    ['2 correctas', [
      { id: 101, text: 'A', description: 'JA', is_correct: true },
      { id: 102, text: 'B', description: 'JB', is_correct: true },
    ], 'Esta pregunta tiene 2 respuestas correctas; elige una antes de guardar'],
    ['0 correctas', [
      { id: 101, text: 'A', description: '', is_correct: false },
      { id: 102, text: 'B', description: '', is_correct: false },
    ], 'Esta pregunta tiene 0 respuestas correctas; elige una antes de guardar'],
  ])('preserves loaded flags with %s, warns and blocks save until admin picks one', async (_label, answers, warningText) => {
    mockParams = { id: '10' };
    ExamService.getQuestion.mockResolvedValueOnce({
      data: { ...loadedDirectQuestion, answers },
    });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Editar pregunta' })).toBeTruthy();
    expect(await screen.findByText(warningText)).toBeTruthy();
    const radios = screen.getAllByLabelText('¿Es la respuesta correcta?');
    expect(radios.filter((radio) => radio.checked)).toHaveLength(answers.filter((a) => a.is_correct).length);

    fireEvent.click(screen.getByRole('button', { name: /Guardar pregunta/i }));
    expect(await screen.findByText('Elige una sola respuesta correcta antes de guardar.')).toBeTruthy();
    expect(ExamService.saveQuestion).not.toHaveBeenCalled();

    fireEvent.click(radios[0]);
    await waitFor(() => expect(screen.queryByText(warningText)).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: /Guardar pregunta/i }));
    await waitFor(() => expect(ExamService.saveQuestion).toHaveBeenCalledTimes(1));
    expect(ExamService.saveQuestion.mock.calls[0][0].answers_attributes).toEqual([
      { id: 101, text: 'A', description: answers[0].description, is_correct: true },
      { id: 102, text: 'B', description: answers[1].description, is_correct: false },
    ]);
  });

  it('maps API 422 error_code through getErrorMessage without exposing raw errors', async () => {
    mockParams = { id: '10' };
    ExamService.getQuestion.mockResolvedValueOnce({ data: loadedDirectQuestion });
    renderPage();
    await screen.findByRole('heading', { name: 'Editar pregunta' });
    await waitFor(() => expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveValue('¿Pregunta suelta?'));
    ExamService.saveQuestion.mockRejectedValueOnce({
      response: { status: 422, data: { error_code: 'invalid_key', errors: ['Raw backend error'] } },
    });
    fireEvent.click(screen.getByRole('button', { name: /Guardar pregunta/i }));

    const expected = 'Cada pregunta debe tener una sola respuesta correcta confirmada.';
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(expected);
    expect(alert).not.toHaveTextContent('Raw backend error');
    expect(alertError).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
  });

  it('guards dirty changes on beforeunload, Volver and Cancelar and clears after save', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));

    const blockCallback = mockHistory.block.mock.calls[0][0];
    expect(blockCallback({ pathname: '/admin/questions' }, 'PUSH')).toBeUndefined();
    fireEvent.change(screen.getByLabelText(/Texto de la pregunta/i), { target: { value: 'Borrador' } });
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    expect(blockCallback({ pathname: '/admin/questions' }, 'PUSH')).toBeTruthy();

    confirmDialog.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: /Volver/i }));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(mockPush).not.toHaveBeenCalled();
    confirmDialog.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/questions'));
  });

  it('supports read-only view mode with Editar pregunta action', async () => {
    mockParams = { id: '9' };
    renderPage({ readOnly: true });

    expect(await screen.findByRole('heading', { name: 'Ver pregunta #9' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveValue('¿Cuál es el diagnóstico más probable?'));
    expect(screen.getByLabelText(/Texto de la pregunta/i)).toBeDisabled();
    expect(screen.queryByText('Cambios sin guardar')).toBeNull();
    expect(screen.queryByRole('button', { name: /Guardar pregunta/i })).toBeNull();
    const editButton = screen.getByRole('button', { name: /Editar pregunta/i });
    expect(editButton).toBeTruthy();
    fireEvent.click(editButton);
    expect(mockPush).toHaveBeenCalledWith('/admin/questions/9/edit');
  });

  it('caps answer text at 255 characters and updates the live character counter', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    const answerInputs = screen.getAllByLabelText(/^Respuesta \d+ \*$/);
    expect(answerInputs[0]).toHaveAttribute('maxlength', '255');
    expect(screen.getAllByText('0/255')).toHaveLength(4);

    fireEvent.change(answerInputs[0], { target: { value: 'IECA o ARA II' } });
    expect(screen.getByText('13/255')).toBeTruthy();
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
  });

  it('shows a load error with retry when the question fails to load', async () => {
    mockParams = { id: '9' };
    ExamService.getQuestion.mockRejectedValueOnce(new Error('network'));
    renderPage();

    expect(await screen.findByText('No se pudo cargar la pregunta.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByRole('heading', { name: 'Editar pregunta' })).toBeTruthy();
    expect(await screen.findByDisplayValue('¿Cuál es el diagnóstico más probable?')).toBeTruthy();
  });

  it('adds and removes answers with stable keys', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    await waitFor(() => expect(screen.getAllByLabelText(/^Respuesta \d+ \*$/)).toHaveLength(4));

    fireEvent.click(screen.getByRole('button', { name: /Agregar respuesta/i }));
    expect(screen.getAllByLabelText(/^Respuesta \d+ \*$/)).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar respuesta 5' }));
    expect(screen.getAllByLabelText(/^Respuesta \d+ \*$/)).toHaveLength(4);
  });

  it('generates a question with AI into the form without selecting a correct answer or auto-saving', async () => {
    AIService.generateQuestion.mockResolvedValueOnce({
      data: {
        question: '¿Cuál es el manejo inicial del IAMCEST?',
        answers: [
          { text: 'Angioplastia primaria', is_correct: true },
          { text: 'Observación domiciliaria', is_correct: false },
          { text: 'Antibióticos', is_correct: false },
          { text: 'Cirugía electiva', is_correct: false },
        ],
      },
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));

    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta con IA/i }));
    const prompt = screen.getByLabelText('Tema o concepto clínico');
    expect(screen.getByRole('button', { name: /Generar pregunta/i })).toBeDisabled();
    fireEvent.change(prompt, { target: { value: '  IAMCEST  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta/i }));

    await waitFor(() => expect(AIService.generateQuestion).toHaveBeenCalledWith(
      'IAMCEST',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    ));
    expect(await screen.findByDisplayValue('¿Cuál es el manejo inicial del IAMCEST?')).toBeTruthy();
    const answerInputs = screen.getAllByLabelText(/^Respuesta \d+ \*$/);
    expect(answerInputs.map((input) => input.value)).toEqual([
      'Angioplastia primaria',
      'Observación domiciliaria',
      'Antibióticos',
      'Cirugía electiva',
    ]);
    expect(screen.getAllByLabelText('¿Es la respuesta correcta?').every((radio) => !radio.checked)).toBe(true);
    expect(screen.getByText(/Pregunta generada con IA/)).toBeTruthy();
    expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveFocus();
    expect(ExamService.saveQuestion).not.toHaveBeenCalled();
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Guardar pregunta/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Completa los campos obligatorios');
    expect(ExamService.saveQuestion).not.toHaveBeenCalled();
  });

  it('does not expose AI generation in read-only mode', async () => {
    mockParams = { id: '9' };
    AIService.generateQuestion.mockClear();
    renderPage({ readOnly: true });
    expect(await screen.findByRole('heading', { name: 'Ver pregunta #9' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Generar pregunta con IA/i })).toBeNull();
  });

  it('shows loading, cancels generation, and leaves the form untouched', async () => {
    let signalSeen;
    AIService.generateQuestion.mockImplementationOnce((_prompt, { signal }) => {
      signalSeen = signal;
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('cancelada');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta con IA/i }));
    fireEvent.change(screen.getByLabelText('Tema o concepto clínico'), { target: { value: 'Sepsis' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta/i }));

    const generatingButton = await screen.findByRole('button', { name: /Generando/i });
    expect(generatingButton).toBeDisabled();
    expect(screen.getByLabelText('Tema o concepto clínico')).toBeDisabled();
    const aiPanel = screen.getByRole('region', { name: 'Generar pregunta con IA' });
    fireEvent.click(within(aiPanel).getByRole('button', { name: 'Cancelar' }));

    expect(signalSeen.aborted).toBe(true);
    expect(await screen.findByRole('button', { name: /Generar pregunta/i })).not.toBeDisabled();
    expect(await screen.findByText('Generación cancelada. Puedes intentarlo de nuevo.')).toBeTruthy();
    expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveValue('');
    expect(ExamService.saveQuestion).not.toHaveBeenCalled();
  });

  it('shows AI unavailable guidance on 503 and keeps the manual form usable', async () => {
    AIService.generateQuestion.mockRejectedValueOnce({ response: { status: 503 } });
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta con IA/i }));
    fireEvent.change(screen.getByLabelText('Tema o concepto clínico'), { target: { value: 'Asma' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('El servicio de IA no está disponible o no está configurado');
    expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveValue('');
    expect(ExamService.saveQuestion).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Texto de la pregunta/i), { target: { value: 'Pregunta manual' } });
    expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveValue('Pregunta manual');
  });

  it('maps non-503 generation errors and rejects invalid AI payloads without touching the form', async () => {
    AIService.generateQuestion.mockRejectedValueOnce(new Error('Network Error'));
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta con IA/i }));
    fireEvent.change(screen.getByLabelText('Tema o concepto clínico'), { target: { value: 'IAM' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con el servidor');

    AIService.generateQuestion.mockResolvedValueOnce({ data: { question: '', answers: [] } });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta/i }));
    expect(await screen.findByText('La IA no devolvió una pregunta válida. Intenta de nuevo.')).toBeTruthy();
    expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveValue('');
  });

  it('replaces answers on an existing question after confirmation and marks persisted answers for removal on save', async () => {
    mockParams = { id: '10' };
    ExamService.getQuestion.mockResolvedValueOnce({ data: loadedDirectQuestion });
    AIService.generateQuestion.mockResolvedValueOnce({
      data: {
        question: 'Pregunta generada para edición',
        answers: [
          { text: 'Opción IA 1', is_correct: false },
          { text: 'Opción IA 2', is_correct: false },
        ],
      },
    });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Editar pregunta' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveValue('¿Pregunta suelta?'));

    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta con IA/i }));
    fireEvent.change(screen.getByLabelText('Tema o concepto clínico'), { target: { value: 'Neumonía' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta/i }));

    await waitFor(() => expect(confirmDialog).toHaveBeenCalledWith(
      'Reemplazar contenido de la pregunta',
      expect.stringContaining('¿Deseas reemplazar el contenido actual?')
    ));
    expect(await screen.findByDisplayValue('Pregunta generada para edición')).toBeTruthy();
    const radios = screen.getAllByLabelText('¿Es la respuesta correcta?');
    expect(radios).toHaveLength(2);
    expect(radios.every((radio) => !radio.checked)).toBe(true);
    fireEvent.click(radios[0]);
    fireEvent.click(screen.getByRole('button', { name: /Guardar pregunta/i }));

    await waitFor(() => expect(ExamService.saveQuestion).toHaveBeenCalledTimes(1));
    const payload = ExamService.saveQuestion.mock.calls[0][0];
    expect(payload.id).toBe(10);
    expect(payload.text).toBe('Pregunta generada para edición');
    expect(payload.answers_attributes).toEqual([
      { text: 'Opción IA 1', description: '', is_correct: true },
      { text: 'Opción IA 2', description: '', is_correct: false },
      { id: 201, _destroy: true },
      { id: 202, _destroy: true },
    ]);
  });

  it.each([
    ['existing question', true],
    ['new question', false],
  ])('keeps existing content and does not queue _destroy when the admin cancels replacement on %s', async (_label, editing) => {
    if (editing) {
      mockParams = { id: '10' };
      ExamService.getQuestion.mockResolvedValueOnce({ data: loadedDirectQuestion });
    }
    confirmDialog.mockResolvedValueOnce(false);
    AIService.generateQuestion.mockResolvedValueOnce({
      data: {
        question: 'Pregunta IA que no debe aplicarse',
        answers: [
          { text: 'IA 1', is_correct: false },
          { text: 'IA 2', is_correct: false },
        ],
      },
    });
    renderPage();
    expect(await screen.findByRole('heading', { name: editing ? 'Editar pregunta' : 'Nueva pregunta' })).toBeTruthy();
    if (!editing) {
      await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));
      fireEvent.change(screen.getByLabelText(/Texto de la pregunta/i), { target: { value: 'Borrador manual existente' } });
      fireEvent.change(screen.getAllByLabelText(/^Respuesta \d+ \*$/)[0], { target: { value: 'Opción manual' } });
    } else {
      await waitFor(() => expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveValue('¿Pregunta suelta?'));
    }

    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta con IA/i }));
    fireEvent.change(screen.getByLabelText('Tema o concepto clínico'), { target: { value: 'Neumonía' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta/i }));

    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText(/Texto de la pregunta/i)).toHaveValue(editing ? '¿Pregunta suelta?' : 'Borrador manual existente');
    expect(screen.getByLabelText(/^Respuesta 1 \*$/)).toHaveValue(editing ? 'Opción A' : 'Opción manual');
    expect(screen.getByLabelText(/^Respuesta 2 \*$/)).toHaveValue(editing ? 'Opción B' : '');
    expect(screen.queryByDisplayValue('Pregunta IA que no debe aplicarse')).toBeNull();
    expect(ExamService.saveQuestion).not.toHaveBeenCalled();
    if (editing) {
      fireEvent.click(screen.getByRole('button', { name: /Guardar pregunta/i }));
      await waitFor(() => expect(ExamService.saveQuestion).toHaveBeenCalledTimes(1));
      expect(ExamService.saveQuestion.mock.calls[0][0].answers_attributes).toEqual([
        { id: 201, text: 'Opción A', description: '', is_correct: false },
        { id: 202, text: 'Opción B', description: 'Justificación B', is_correct: true },
      ]);
    }
  });

  it('confirms before overwriting manual edits typed while the AI job is in flight', async () => {
    let resolveAi;
    AIService.generateQuestion.mockReturnValueOnce(new Promise((resolve) => {
      resolveAi = resolve;
    }));
    confirmDialog.mockResolvedValueOnce(false);
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva pregunta' });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta con IA/i }));
    fireEvent.change(screen.getByLabelText('Tema o concepto clínico'), { target: { value: 'EPOC' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar pregunta/i }));

    const textarea = screen.getByLabelText(/Texto de la pregunta/i);
    fireEvent.change(textarea, { target: { value: 'Edición manual durante la generación' } });
    fireEvent.change(screen.getAllByLabelText(/^Respuesta \d+ \*$/)[1], { target: { value: 'Opción escrita mientras tanto' } });
    await act(async () => {
      resolveAi({
        data: {
          question: 'Pregunta IA tardía',
          answers: [
            { text: 'IA A', is_correct: false },
            { text: 'IA B', is_correct: false },
          ],
        },
      });
    });

    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(textarea).toHaveValue('Edición manual durante la generación');
    expect(screen.getAllByLabelText(/^Respuesta \d+ \*$/)[1]).toHaveValue('Opción escrita mientras tanto');
    expect(screen.queryByDisplayValue('Pregunta IA tardía')).toBeNull();
    expect(ExamService.saveQuestion).not.toHaveBeenCalled();
  });
});
