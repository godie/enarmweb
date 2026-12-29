import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import V2AdminCasoForm from './V2AdminCasoForm';
import ExamService from '../../services/ExamService';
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
vi.mock('../../services/AlertService', () => ({
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
  confirmDialog: vi.fn(),
}));

const categories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatría' },
];

const loadedCase = {
  id: 55,
  name: 'Caso viejo',
  description: 'Descripción vieja',
  category_id: 2,
  status: 'published',
  questions: [
    {
      id: 201,
      text: '¿Pregunta vieja?',
      answers: [
        { id: 301, text: 'Respuesta A', is_correct: true, description: 'Justificación A' },
        { id: 302, text: 'Respuesta B', is_correct: false, description: '' },
      ],
    },
    {
      id: 202,
      text: '¿Pregunta dos?',
      answers: [
        { id: 303, text: 'Respuesta C', is_correct: false, description: '' },
        { id: 304, text: 'Respuesta D', is_correct: true, description: 'Justificación D' },
      ],
    },
  ],
};

const renderPage = () => render(<V2AdminCasoForm />);

describe('V2AdminCasoForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = {};
    ExamService.loadCategories.mockResolvedValue({ data: categories });
    ExamService.getCaso.mockResolvedValue({ data: loadedCase });
    ExamService.saveCaso.mockResolvedValue({ data: { id: 99 } });
    ExamService.uploadClinicalCaseImage.mockResolvedValue({ data: { id: 99, image_url: 'https://cdn.example/case.png' } });
    alertSuccess.mockResolvedValue({ isConfirmed: true });
    alertError.mockResolvedValue({ isConfirmed: true });
    confirmDialog.mockResolvedValue(true);
    mockHistory.block.mockReset();
    mockHistory.block.mockReturnValue(vi.fn());
  });

  const fillValidForm = () => {
    fireEvent.change(screen.getByLabelText(/Nombre del caso/i), { target: { value: 'Caso válido' } });
    fireEvent.change(screen.getByLabelText(/Especialidad/i), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Descripción del caso/i), { target: { value: 'Descripción válida' } });
    fireEvent.change(screen.getByLabelText('Texto de la pregunta *'), { target: { value: '¿Pregunta válida?' } });
    const answers = screen.getAllByLabelText(/^Respuesta \d+ \*$/);
    answers.forEach((input, index) => fireEvent.change(input, { target: { value: `Opción ${index + 1}` } }));
    fireEvent.click(screen.getAllByLabelText('¿Es la respuesta correcta?')[0]);
  };

  it('renders the approved new case editor with one question and four empty options', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Nuevo caso clínico' })).toBeTruthy();
    expect(screen.getByText('Datos del caso')).toBeTruthy();
    expect(screen.getByText('Preguntas')).toBeTruthy();
    expect(screen.getByLabelText(/Nombre del caso/i)).toBeTruthy();
    expect(screen.getByText(/Incluye el diagnóstico principal o motivo de consulta/i)).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));
    expect(screen.getByRole('option', { name: 'Urgencias' })).toBeTruthy();
    expect(screen.getByLabelText(/Estado/i)).toHaveValue('pending');
    expect(screen.getByRole('option', { name: 'Borrador' })).toBeTruthy();
    expect(screen.getByText('0 / 2000 caracteres')).toBeTruthy();
    expect(screen.getByText(/Redacta la viñeta clínica siguiendo el formato estándar/i)).toBeTruthy();
    expect(screen.getAllByLabelText(/^Respuesta \d+ \*$/)).toHaveLength(4);
    expect(screen.getAllByLabelText('¿Es la respuesta correcta?')).toHaveLength(4);
    expect(screen.getAllByLabelText('Justificación académica')).toHaveLength(4);
    expect(screen.getByRole('button', { name: /Agregar opción/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Agregar pregunta/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Guardar caso clínico/i })).toBeTruthy();
    expect(ExamService.getCaso).not.toHaveBeenCalled();
  });

  it('shows the approved validation message and does not save an incomplete case', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo caso clínico' });

    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Completa los campos obligatorios marcados con * y selecciona una respuesta correcta antes de guardar.');
    expect(ExamService.saveCaso).not.toHaveBeenCalled();
  });

  it('saves a new case with nested questions and answers and goes back to cases', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo caso clínico' });
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));

    fireEvent.change(screen.getByLabelText(/Nombre del caso/i), { target: { value: '  Caso nuevo  ' } });
    fireEvent.change(screen.getByLabelText(/Especialidad/i), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Descripción del caso/i), { target: { value: '  Descripción clínica  ' } });
    expect(screen.getByText('23 / 2000 caracteres')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Texto de la pregunta *'), { target: { value: '  ¿Diagnóstico?  ' } });
    const answerTexts = screen.getAllByLabelText(/^Respuesta \d+ \*$/);
    fireEvent.change(answerTexts[0], { target: { value: '  Opción A  ' } });
    fireEvent.change(answerTexts[1], { target: { value: 'Opción B' } });
    fireEvent.change(answerTexts[2], { target: { value: 'Opción C' } });
    fireEvent.change(answerTexts[3], { target: { value: 'Opción D' } });
    const justifications = screen.getAllByLabelText('Justificación académica');
    fireEvent.change(justifications[0], { target: { value: '  Por guía GPC  ' } });
    fireEvent.click(screen.getAllByLabelText('¿Es la respuesta correcta?')[0]);
    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));

    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalledTimes(1));
    const payload = ExamService.saveCaso.mock.calls[0][0];
    expect(payload).toMatchObject({
      name: 'Caso nuevo',
      category_id: 1,
      status: 'pending',
      description: 'Descripción clínica',
    });
    expect(payload.id).toBeUndefined();
    expect(payload.questions_attributes).toHaveLength(1);
    expect(payload.questions_attributes[0]).toMatchObject({
      text: '¿Diagnóstico?',
      answers_attributes: [
        { text: 'Opción A', is_correct: true, description: 'Por guía GPC' },
        { text: 'Opción B', is_correct: false, description: '' },
        { text: 'Opción C', is_correct: false, description: '' },
        { text: 'Opción D', is_correct: false, description: '' },
      ],
    });
    expect(payload.questions_attributes[0].id).toBeUndefined();
    expect(payload.questions_attributes[0].answers_attributes[0].id).toBeUndefined();
    await waitFor(() => expect(alertSuccess).toHaveBeenCalledWith('Caso Clínico', 'Se ha guardado correctamente'));
    expect(mockPush).toHaveBeenCalledWith('/admin/casos/1');
  });

  it('loads an existing case and sends _destroy true for removed questions and answers', async () => {
    mockParams = { identificador: '55' };
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Editar caso clínico' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText(/Nombre del caso/i)).toHaveValue('Caso viejo'));
    expect(screen.getByLabelText(/Especialidad/i)).toHaveValue('2');
    expect(screen.getByLabelText(/Estado/i)).toHaveValue('published');
    expect(screen.getByLabelText(/Descripción del caso/i)).toHaveValue('Descripción vieja');
    expect(screen.getByDisplayValue('¿Pregunta vieja?')).toBeTruthy();
    expect(screen.getByDisplayValue('Respuesta A')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar respuesta 2 de pregunta 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar pregunta 2' }));
    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));

    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalledTimes(1));
    const payload = ExamService.saveCaso.mock.calls[0][0];
    expect(payload.id).toBe(55);
    expect(payload.name).toBe('Caso viejo');
    expect(payload.questions_attributes).toEqual([
      {
        id: 201,
        text: '¿Pregunta vieja?',
        answers_attributes: [
          { id: 301, text: 'Respuesta A', is_correct: true, description: 'Justificación A' },
          { id: 302, _destroy: true },
        ],
      },
      { id: 202, _destroy: true },
    ]);
    expect(mockPush).toHaveBeenCalledWith('/admin/casos/1');
  });

  it('loads existing case answers with a single selected correct option per question', async () => {
    mockParams = { identificador: '55' };
    renderPage();
    await screen.findByRole('heading', { name: 'Editar caso clínico' });
    await waitFor(() => expect(screen.getByDisplayValue('Respuesta A')).toBeTruthy());

    const radios = screen.getAllByLabelText('¿Es la respuesta correcta?');
    expect(radios[0].checked).toBe(true);
    expect(radios[1].checked).toBe(false);
    expect(radios[2].checked).toBe(false);
    expect(radios[3].checked).toBe(true);

    fireEvent.click(radios[2]);
    expect(radios[2].checked).toBe(true);
    expect(radios[3].checked).toBe(false);
  });

  it('shows a load error with retry when editing a case fails to load', async () => {
    mockParams = { identificador: '55' };
    ExamService.getCaso.mockRejectedValueOnce(new Error('network'));
    renderPage();

    expect(await screen.findByText('No se pudo cargar el caso clínico.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reintentar/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Volver a casos/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByRole('heading', { name: 'Editar caso clínico' })).toBeTruthy();
    expect(await screen.findByDisplayValue('Caso viejo')).toBeTruthy();
  });

  it('adds and removes options/questions while editing and reports save errors', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo caso clínico' });
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));

    fireEvent.click(screen.getByRole('button', { name: /Agregar opción/i }));
    expect(screen.getAllByLabelText(/^Respuesta \d+ \*$/)).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar respuesta 5 de pregunta 1' }));
    expect(screen.getAllByLabelText(/^Respuesta \d+ \*$/)).toHaveLength(4);

    fireEvent.click(screen.getByRole('button', { name: /Agregar pregunta/i }));
    expect(screen.getAllByLabelText('Texto de la pregunta *')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar pregunta 2' }));
    expect(screen.getAllByLabelText('Texto de la pregunta *')).toHaveLength(1);

    fireEvent.change(screen.getByLabelText(/Nombre del caso/i), { target: { value: 'Caso con error' } });
    fireEvent.change(screen.getByLabelText(/Especialidad/i), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Descripción del caso/i), { target: { value: 'Descripción' } });
    fireEvent.change(screen.getByLabelText('Texto de la pregunta *'), { target: { value: 'Pregunta' } });
    const answers = screen.getAllByLabelText(/^Respuesta \d+ \*$/);
    fireEvent.change(answers[0], { target: { value: 'A' } });
    fireEvent.change(answers[1], { target: { value: 'B' } });
    fireEvent.change(answers[2], { target: { value: 'C' } });
    fireEvent.change(answers[3], { target: { value: 'D' } });
    fireEvent.click(screen.getAllByLabelText('¿Es la respuesta correcta?')[0]);
    ExamService.saveCaso.mockRejectedValueOnce(new Error('save failed'));
    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/No se pudo conectar con el servidor/i)).toBeTruthy();
    expect(alertError).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('navigates back to cases from Volver and Cancelar', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo caso clínico' });

    fireEvent.click(screen.getByRole('button', { name: /Volver/i }));
    expect(mockPush).toHaveBeenCalledWith('/admin/casos/1');
    mockPush.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(mockPush).toHaveBeenCalledWith('/admin/casos/1');
  });
  it.each([
    ['mapped error_code', { error_code: 'invalid_key', error: 'Raw backend invalid key' }, 'Cada pregunta debe tener una sola respuesta correcta confirmada.'],
    ['unmapped raw error string', { error: 'Raw ActiveRecord validation error' }, 'No se pudo guardar el caso clínico. Intenta de nuevo.'],
  ])('maps API 422 %s through getErrorMessage without exposing raw backend strings', async (_label, responseData, expectedMessage) => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo caso clínico' });
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));
    fillValidForm();
    ExamService.saveCaso.mockRejectedValueOnce({ response: { status: 422, data: responseData } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(expectedMessage);
    expect(alert).not.toHaveTextContent('Raw ');
    expect(alertError).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('caps answer text at 255 characters and shows live character counters', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo caso clínico' });
    const answerInputs = screen.getAllByLabelText(/^Respuesta \d+ \*$/);
    expect(answerInputs[0]).toHaveAttribute('maxlength', '255');
    expect(screen.getAllByText('0/255')).toHaveLength(4);

    fireEvent.change(answerInputs[0], { target: { value: 'Respuesta corta' } });
    expect(screen.getByText('15/255')).toBeTruthy();
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
  });

  it('guards unsaved changes with beforeunload and confirms before leaving from Volver or Cancelar', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo caso clínico' });
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));

    const cleanUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanUnload);
    expect(cleanUnload.defaultPrevented).toBe(false);
    expect(mockHistory.block).toHaveBeenCalledTimes(1);
    const blockCallback = mockHistory.block.mock.calls[0][0];
    expect(blockCallback({ pathname: '/admin/casos/1' }, 'PUSH')).toBeUndefined();

    fireEvent.change(screen.getByLabelText(/Nombre del caso/i), { target: { value: 'Borrador sin guardar' } });

    const dirtyUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyUnload);
    expect(dirtyUnload.defaultPrevented).toBe(true);
    expect(blockCallback({ pathname: '/admin/casos/1' }, 'PUSH')).toBeTruthy();

    confirmDialog.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: /Volver/i }));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(mockPush).not.toHaveBeenCalled();

    confirmDialog.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/casos/1'));
  });

  it('clears the dirty guard after a successful save', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo caso clínico' });
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));
    fillValidForm();
    const blockCallback = mockHistory.block.mock.calls[0][0];
    expect(blockCallback({ pathname: '/admin/casos/1' }, 'PUSH')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/casos/1'));
    expect(blockCallback({ pathname: '/admin/casos/1' }, 'PUSH')).toBeUndefined();
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
  });
  it('loads a question with 2 correct answers preserving flags, warns, blocks save until admin picks one', async () => {
    mockParams = { identificador: '55' };
    ExamService.getCaso.mockResolvedValueOnce({
      data: {
        ...loadedCase,
        questions: [
          {
            id: 201,
            text: '¿Pregunta con dos correctas?',
            answers: [
              { id: 301, text: 'Respuesta A', is_correct: true, description: 'Justificación A' },
              { id: 302, text: 'Respuesta B', is_correct: true, description: 'Justificación B' },
            ],
          },
        ],
      },
    });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Editar caso clínico' })).toBeTruthy();
    expect(await screen.findByText('Esta pregunta tiene 2 respuestas correctas; elige una antes de guardar')).toBeTruthy();
    const radios = screen.getAllByLabelText('¿Es la respuesta correcta?');
    expect(radios[0].checked).toBe(true);
    expect(radios[1].checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));
    expect(await screen.findByText('Elige una sola respuesta correcta en las preguntas marcadas antes de guardar.')).toBeTruthy();
    expect(ExamService.saveCaso).not.toHaveBeenCalled();

    fireEvent.click(radios[0]);
    await waitFor(() => expect(screen.queryByText('Esta pregunta tiene 2 respuestas correctas; elige una antes de guardar')).toBeNull());
    expect(radios[0].checked).toBe(true);
    expect(radios[1].checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));

    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalledTimes(1));
    const payload = ExamService.saveCaso.mock.calls[0][0];
    expect(payload.questions_attributes).toEqual([
      {
        id: 201,
        text: '¿Pregunta con dos correctas?',
        answers_attributes: [
          { id: 301, text: 'Respuesta A', is_correct: true, description: 'Justificación A' },
          { id: 302, text: 'Respuesta B', is_correct: false, description: 'Justificación B' },
        ],
      },
    ]);
    expect(mockPush).toHaveBeenCalledWith('/admin/casos/1');
  });

  it('loads a question with 0 correct answers preserving flags, warns, blocks save until admin picks one', async () => {
    mockParams = { identificador: '55' };
    ExamService.getCaso.mockResolvedValueOnce({
      data: {
        ...loadedCase,
        questions: [
          {
            id: 201,
            text: '¿Pregunta sin correcta?',
            answers: [
              { id: 301, text: 'Respuesta A', is_correct: false, description: '' },
              { id: 302, text: 'Respuesta B', is_correct: false, description: '' },
            ],
          },
        ],
      },
    });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Editar caso clínico' })).toBeTruthy();
    expect(await screen.findByText('Esta pregunta tiene 0 respuestas correctas; elige una antes de guardar')).toBeTruthy();
    const radios = screen.getAllByLabelText('¿Es la respuesta correcta?');
    expect(radios[0].checked).toBe(false);
    expect(radios[1].checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));
    expect(await screen.findByText('Elige una sola respuesta correcta en las preguntas marcadas antes de guardar.')).toBeTruthy();
    expect(ExamService.saveCaso).not.toHaveBeenCalled();

    fireEvent.click(radios[1]);
    await waitFor(() => expect(screen.queryByText('Esta pregunta tiene 0 respuestas correctas; elige una antes de guardar')).toBeNull());
    expect(radios[0].checked).toBe(false);
    expect(radios[1].checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));

    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalledTimes(1));
    const payload = ExamService.saveCaso.mock.calls[0][0];
    expect(payload.questions_attributes).toEqual([
      {
        id: 201,
        text: '¿Pregunta sin correcta?',
        answers_attributes: [
          { id: 301, text: 'Respuesta A', is_correct: false, description: '' },
          { id: 302, text: 'Respuesta B', is_correct: true, description: '' },
        ],
      },
    ]);
  });

  it('keeps untouched valid loaded questions byte-identical in the payload without warnings', async () => {
    mockParams = { identificador: '55' };
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Editar caso clínico' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText(/Nombre del caso/i)).toHaveValue('Caso viejo'));
    expect(screen.queryByText(/Esta pregunta tiene/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));
    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalledTimes(1));
    const payload = ExamService.saveCaso.mock.calls[0][0];
    expect(payload.questions_attributes).toEqual([
      {
        id: 201,
        text: '¿Pregunta vieja?',
        answers_attributes: [
          { id: 301, text: 'Respuesta A', is_correct: true, description: 'Justificación A' },
          { id: 302, text: 'Respuesta B', is_correct: false, description: '' },
        ],
      },
      {
        id: 202,
        text: '¿Pregunta dos?',
        answers_attributes: [
          { id: 303, text: 'Respuesta C', is_correct: false, description: '' },
          { id: 304, text: 'Respuesta D', is_correct: true, description: 'Justificación D' },
        ],
      },
    ]);
  });

  it('omits status on update when editing a pending draft without changing status', async () => {
    mockParams = { identificador: '55' };
    ExamService.getCaso.mockResolvedValueOnce({
      data: { ...loadedCase, status: 'pending', image_url: 'https://cdn.example/existing.png' },
    });
    renderPage();

    await waitFor(() => expect(screen.getByLabelText(/Estado/i)).toHaveValue('pending'));
    expect(screen.getByText('Puedes guardar cambios mientras el caso siga en borrador')).toBeTruthy();
    expect(screen.getByAltText('Vista previa de la imagen clínica')).toHaveAttribute('src', 'https://cdn.example/existing.png');

    fireEvent.change(screen.getByLabelText(/Nombre del caso/i), { target: { value: 'Caso borrador editado' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));

    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalledTimes(1));
    const payload = ExamService.saveCaso.mock.calls[0][0];
    expect(payload.id).toBe(55);
    expect(payload.name).toBe('Caso borrador editado');
    expect(payload.status).toBeUndefined();
  });

  it('enables rejected status, requires rejection_reason, and sends both status and rejection_reason', async () => {
    mockParams = { identificador: '55' };
    ExamService.getCaso.mockResolvedValueOnce({
      data: { ...loadedCase, status: 'pending' },
    });
    renderPage();

    await waitFor(() => expect(screen.getByLabelText(/Estado/i)).toHaveValue('pending'));
    const rejectedOption = screen.getByRole('option', { name: 'Rechazado' });
    expect(rejectedOption.disabled).toBe(false);

    fireEvent.change(screen.getByLabelText(/Estado/i), { target: { value: 'rejected' } });
    expect(screen.getByLabelText(/Motivo de rechazo/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));
    expect(await screen.findByText('Indica el motivo de rechazo antes de guardar.')).toBeTruthy();
    expect(ExamService.saveCaso).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Motivo de rechazo/i), { target: { value: '  Falta referencia GPC  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));

    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalledTimes(1));
    const payload = ExamService.saveCaso.mock.calls[0][0];
    expect(payload.status).toBe('rejected');
    expect(payload.rejection_reason).toBe('Falta referencia GPC');
  });

  it('validates clinical image type and size inline and uploads valid PNG after creating a new case', async () => {
    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-case-image');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    renderPage();
    await screen.findByRole('heading', { name: 'Nuevo caso clínico' });
    await waitFor(() => expect(screen.getByLabelText(/Especialidad/i)).toHaveValue(''));

    const imageInput = screen.getByLabelText(/Imagen clínica/i);

    const invalidFile = new File(['gif-data'], 'anim.gif', { type: 'image/gif' });
    fireEvent.change(imageInput, { target: { files: [invalidFile] } });
    expect(screen.getByText('La imagen debe ser PNG o JPG.')).toBeTruthy();

    const oversizedFile = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'huge.jpg', { type: 'image/jpeg' });
    fireEvent.change(imageInput, { target: { files: [oversizedFile] } });
    expect(screen.getByText('La imagen no debe superar 5 MB.')).toBeTruthy();

    const validFile = new File(['png-data'], 'ecg.png', { type: 'image/png' });
    fireEvent.change(imageInput, { target: { files: [validFile] } });
    expect(screen.queryByText('La imagen no debe superar 5 MB.')).toBeNull();
    expect(screen.getByAltText('Vista previa de la imagen clínica')).toHaveAttribute('src', 'blob:mock-case-image');

    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /Guardar caso clínico/i }));

    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(ExamService.uploadClinicalCaseImage).toHaveBeenCalledWith(99, validFile));
    expect(mockPush).toHaveBeenCalledWith('/admin/casos/1');

    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
  });
});
