import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2Contribuir from './V2Contribuir';
import V2FeedbackProvider from '../components/V2FeedbackProvider';
import ExamService from '../../services/ExamService';
import Auth from '../../modules/Auth';

vi.mock('../../services/ExamService', () => ({
  default: {
    loadCategories: vi.fn(),
    saveCaso: vi.fn(),
    uploadClinicalCaseImage: vi.fn(),
    getClinicalCases: vi.fn(),
    getCaso: vi.fn(),
    createQuestionContribution: vi.fn(),
  }
}));

vi.mock('../../modules/Auth', () => ({
  default: { getUserInfo: vi.fn(() => null) },
}));

const mockCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
];

const mockPublishedCases = [
  { id: 12, name: 'Colecistitis Aguda', description: 'Paciente femenino de 42 años con dolor en hipocondrio derecho.' },
  { id: 15, name: 'Neumonía Adquirida en la Comunidad', description: 'Paciente masculino de 65 años con fiebre y tos productiva.' },
];

const fillCaseForm = () => {
  fireEvent.change(screen.getByLabelText(/Título del caso/i), { target: { value: 'Caso de prueba E2E' } });
  fireEvent.change(screen.getByLabelText(/Descripción detallada/i), { target: { value: 'Paciente masculino de 45 años con cuadro clínico de prueba.' } });
  fireEvent.change(screen.getByLabelText(/Enunciado de la pregunta/i), { target: { value: '¿Diagnóstico?' } });
  fireEvent.change(screen.getByPlaceholderText('Opción A'), { target: { value: 'Opción 1' } });
  fireEvent.change(screen.getByPlaceholderText('Opción B'), { target: { value: 'Opción 2' } });
  fireEvent.change(screen.getByPlaceholderText('Opción C'), { target: { value: 'Opción 3' } });
  fireEvent.change(screen.getByPlaceholderText('Opción D'), { target: { value: 'Opción 4' } });
  fireEvent.change(screen.getByLabelText(/Perla Médica/i), { target: { value: 'Explicación médica' } });
};

describe('V2Contribuir Component', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    vi.clearAllMocks();
    Auth.getUserInfo.mockReturnValue(null);
    window.sessionStorage.clear();
    URL.createObjectURL = vi.fn(() => 'blob:mock-preview-url');
    URL.revokeObjectURL = vi.fn();
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    ExamService.saveCaso.mockResolvedValue({ status: 201, data: { id: 99 } });
    ExamService.uploadClinicalCaseImage.mockResolvedValue({ status: 200, data: { id: 99, image_url: 'https://cdn.example.com/ecg.png' } });
    ExamService.getClinicalCases.mockResolvedValue({ data: { clinical_cases: mockPublishedCases } });
    ExamService.getCaso.mockResolvedValue({ data: mockPublishedCases[0] });
    ExamService.createQuestionContribution.mockResolvedValue({ status: 201, data: { id: 501, clinical_case_id: 12, status: 'pending' } });
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('renders header, mode switcher, title, specialty, scenario, image card, and question editor', async () => {
    render(
      <MemoryRouter>
        <V2Contribuir />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: /^Contribuir$/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Caso clínico' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Pregunta a caso existente' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByLabelText(/Título del caso/i)).toBeTruthy();
    expect(await screen.findByLabelText(/Especialidad \/ Categoría/i)).toBeTruthy();
    expect(screen.getByLabelText(/Descripción detallada/i)).toBeTruthy();
    expect(screen.getByLabelText(/Enunciado de la pregunta/i)).toBeTruthy();
    expect(screen.getByPlaceholderText('Opción A')).toBeTruthy();
    expect(screen.getByPlaceholderText('Opción B')).toBeTruthy();
    expect(screen.getByPlaceholderText('Opción C')).toBeTruthy();
    expect(screen.getByPlaceholderText('Opción D')).toBeTruthy();
    expect(screen.getByLabelText(/Perla Médica/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Enviar para Revisión/i })).toBeTruthy();
  });

  it('submits a multi-question clinical case with custom title and optional PNG image', async () => {
    render(
      <MemoryRouter>
        <V2FeedbackProvider>
          <V2Contribuir />
        </V2FeedbackProvider>
      </MemoryRouter>
    );
    await screen.findByLabelText(/Especialidad \/ Categoría/i);
    fireEvent.click(screen.getByLabelText(/Marcar Opción B como correcta/i));
    fillCaseForm();

    // Add a second question
    fireEvent.click(screen.getByRole('button', { name: /\+ Agregar pregunta/i }));
    expect(screen.getByText('Preguntas del caso (2)')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Enunciado de la pregunta/i), { target: { value: '¿Complicación aguda?' } });
    fireEvent.change(screen.getByPlaceholderText('Opción A'), { target: { value: 'Edema cerebral' } });
    fireEvent.change(screen.getByPlaceholderText('Opción B'), { target: { value: 'Hipoglucemia' } });
    fireEvent.change(screen.getByPlaceholderText('Opción C'), { target: { value: 'Hipokalemia' } });
    fireEvent.change(screen.getByPlaceholderText('Opción D'), { target: { value: 'Todas' } });
    fireEvent.change(screen.getByLabelText(/Perla Médica/i), { target: { value: 'Vigilar potasio sérico.' } });

    // Attach valid PNG image
    const fileInput = screen.getByLabelText(/Seleccionar imagen clínica/i);
    const pngFile = new File(['png-bytes'], 'ecg_ingreso.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    expect(screen.getByText(/ecg_ingreso\.png/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Enviar para Revisión/i }));

    await waitFor(() => {
      expect(ExamService.saveCaso).toHaveBeenCalledWith({
        name: 'Caso de prueba E2E',
        description: 'Paciente masculino de 45 años con cuadro clínico de prueba.',
        category_id: 1,
        questions_attributes: [
          {
            text: '¿Diagnóstico?',
            answers_attributes: [
              { text: 'Opción 1', is_correct: false, description: '' },
              { text: 'Opción 2', is_correct: true, description: 'Explicación médica' },
              { text: 'Opción 3', is_correct: false, description: '' },
              { text: 'Opción 4', is_correct: false, description: '' },
            ],
          },
          {
            text: '¿Complicación aguda?',
            answers_attributes: [
              { text: 'Edema cerebral', is_correct: true, description: 'Vigilar potasio sérico.' },
              { text: 'Hipoglucemia', is_correct: false, description: '' },
              { text: 'Hipokalemia', is_correct: false, description: '' },
              { text: 'Todas', is_correct: false, description: '' },
            ],
          },
        ],
      });
    });

    await waitFor(() => {
      expect(ExamService.uploadClinicalCaseImage).toHaveBeenCalledWith(99, pngFile);
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      '¡Aporte enviado! Tu caso clínico fue enviado a revisión con éxito.'
    );
  });

  it('clears the file input value and resets form when case creation succeeds but image upload fails', async () => {
    ExamService.uploadClinicalCaseImage.mockRejectedValueOnce({
      response: { status: 500 },
    });

    render(
      <MemoryRouter>
        <V2FeedbackProvider>
          <V2Contribuir />
        </V2FeedbackProvider>
      </MemoryRouter>
    );
    await screen.findByLabelText(/Especialidad \/ Categoría/i);
    fillCaseForm();

    const fileInput = screen.getByLabelText(/Seleccionar imagen clínica/i);
    const pngFile = new File(['png-bytes'], 'ecg_fallido.png', { type: 'image/png' });
    let simulatedInputValue = 'C:\\fakepath\\ecg_fallido.png';
    Object.defineProperty(fileInput, 'value', {
      configurable: true,
      get: () => simulatedInputValue,
      set: (nextValue) => {
        simulatedInputValue = nextValue;
      },
    });

    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    expect(screen.getByText(/ecg_fallido\.png/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Enviar para Revisión/i }));

    await waitFor(() => {
      expect(ExamService.uploadClinicalCaseImage).toHaveBeenCalledWith(99, pngFile);
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Tu caso fue enviado a revisión, pero la imagen no pudo subirse.'
    );
    expect(fileInput.value).toBe('');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-preview-url');
  });

  it('rejects non-PNG/JPG images and files larger than 5 MB on the client', async () => {
    render(
      <MemoryRouter>
        <V2Contribuir />
      </MemoryRouter>
    );
    await screen.findByLabelText(/Especialidad \/ Categoría/i);

    const fileInput = screen.getByLabelText(/Seleccionar imagen clínica/i);

    const pdfFile = new File(['pdf-bytes'], 'estudio.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/La imagen debe ser PNG o JPG/i);

    const hugeFile = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [hugeFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/no debe superar 5 MB/i);
  });

  it('prefills full rejected clinical case payload and toggles collapsible rejection banner', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/contribuir',
            state: {
              prefill: {
                mode: 'case',
                name: 'Cetoacidosis diabética en adolescente',
                description: 'Paciente masculino de 16 años con poliuria y polidipsia.',
                categoryId: 2,
                categoryName: 'Pediatría',
                imageUrl: 'https://api.example.com/blobs/ecg.png',
                rejectionReason: 'Falta especificar dosis de insulina.',
                questions: [
                  {
                    text: '¿Cuál es el manejo inicial prioritario?',
                    answers: [
                      { text: 'Bicarbonato IV', is_correct: false, description: '' },
                      { text: 'Solución salina e insulina IV', is_correct: true, description: 'Expandir volumen primero.' },
                      { text: 'Insulina NPH subcutánea', is_correct: false, description: '' },
                      { text: 'Antibióticos empíricos', is_correct: false, description: '' },
                    ],
                  },
                ],
              },
            },
          },
        ]}
      >
        <V2Contribuir />
      </MemoryRouter>
    );

    const select = await screen.findByLabelText(/Especialidad \/ Categoría/i);
    expect(select.value).toBe('2');
    expect(screen.getByLabelText(/Título del caso/i).value).toBe('Cetoacidosis diabética en adolescente');
    expect(screen.getByLabelText(/Descripción detallada/i).value).toBe(
      'Paciente masculino de 16 años con poliuria y polidipsia.'
    );
    expect(screen.getByLabelText(/Enunciado de la pregunta/i).value).toBe('¿Cuál es el manejo inicial prioritario?');
    expect(screen.getByPlaceholderText('Opción B').value).toBe('Solución salina e insulina IV');
    expect(screen.getByLabelText(/Marcar Opción B como correcta/i).checked).toBe(true);
    expect(screen.getByLabelText(/Perla Médica/i).value).toBe('Expandir volumen primero.');
    expect(screen.getByAltText(/Vista previa de la imagen clínica/i)).toHaveAttribute('src', 'https://api.example.com/blobs/ecg.png');

    // Rejection banner visible and collapsible
    expect(screen.getByText('Falta especificar dosis de insulina.')).toBeTruthy();
    const toggleBtn = screen.getByRole('button', { name: /Ocultar motivo de rechazo/i });
    fireEvent.click(toggleBtn);
    expect(screen.queryByText('Falta especificar dosis de insulina.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Mostrar motivo de rechazo/i }));
    expect(screen.getByText('Falta especificar dosis de insulina.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Enviar versión corregida/i })).toBeTruthy();
  });

  it('supports standalone question mode via URL query preselection and submits without is_correct flags', async () => {
    render(
      <MemoryRouter initialEntries={['/contribuir?mode=question&caseId=12']}>
        <V2FeedbackProvider>
          <V2Contribuir />
        </V2FeedbackProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('tab', { name: 'Pregunta a caso existente' })).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => {
      expect(ExamService.getCaso).toHaveBeenCalledWith('12');
    });
    expect(await screen.findByText('Colecistitis Aguda')).toBeTruthy();
    expect(screen.getByText(/moderadores revisarán tu pregunta y confirmarán la respuesta correcta/i)).toBeTruthy();
    // Ensure no radio buttons for is_correct are rendered in standalone question mode
    expect(screen.queryAllByRole('radio')).toHaveLength(0);

    // Remove 2 options to test submitting with 2 options (allowed: 2 to 4)
    fireEvent.click(screen.getByRole('button', { name: /Quitar Opción D/i }));
    fireEvent.click(screen.getByRole('button', { name: /Quitar Opción C/i }));

    fireEvent.change(screen.getByLabelText(/Enunciado de la pregunta/i), {
      target: { value: '¿Cuál es el estudio inicial de elección?' },
    });
    fireEvent.change(screen.getByPlaceholderText('Opción A'), { target: { value: 'Ultrasonido abdominal' } });
    fireEvent.change(screen.getByPlaceholderText('Opción B'), { target: { value: 'Colangiografía retrógrada' } });

    fireEvent.click(screen.getByRole('button', { name: /Enviar pregunta a revisión/i }));

    await waitFor(() => {
      expect(ExamService.createQuestionContribution).toHaveBeenCalledWith(12, {
        text: '¿Cuál es el estudio inicial de elección?',
        answers_attributes: [
          { text: 'Ultrasonido abdominal' },
          { text: 'Colangiografía retrógrada' },
        ],
      });
    });

    expect(await screen.findByRole('status')).toHaveTextContent(/¡Pregunta enviada!/i);
  });

  it('guards unsaved edits on navigation, clears dirty state on submit, and recovers session draft on remount', async () => {
    const history = createMemoryHistory({ initialEntries: ['/contribuir'] });
    const blockSpy = vi.spyOn(history, 'block');

    const { unmount } = render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Contribuir />
        </V2FeedbackProvider>
      </Router>
    );

    await screen.findByLabelText(/Especialidad \/ Categoría/i);
    expect(blockSpy).toHaveBeenCalled();
    const blockCallback = blockSpy.mock.calls[0][0];

    // Pristine form does not block navigation
    expect(blockCallback()).toBeUndefined();

    // Editing marks form dirty and saves draft in sessionStorage
    fireEvent.change(screen.getByLabelText(/Título del caso/i), { target: { value: 'Borrador en progreso' } });
    expect(blockCallback()).toMatch(/cambios sin guardar/i);
    expect(screen.getByText(/Borrador protegido/i)).toBeTruthy();

    // Unmount and remount without prefill -> restores session draft
    unmount();

    const history2 = createMemoryHistory({ initialEntries: ['/contribuir'] });
    const blockSpy2 = vi.spyOn(history2, 'block');
    render(
      <Router history={history2}>
        <V2FeedbackProvider>
          <V2Contribuir />
        </V2FeedbackProvider>
      </Router>
    );

    await screen.findByLabelText(/Especialidad \/ Categoría/i);
    expect(screen.getByLabelText(/Título del caso/i).value).toBe('Borrador en progreso');

    // Fill remaining fields and submit -> clears dirty state
    fillCaseForm();
    fireEvent.click(screen.getByRole('button', { name: /Enviar para Revisión/i }));
    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalled());

    const blockCallback2 = blockSpy2.mock.calls[0][0];
    expect(blockCallback2()).toBeUndefined();
    expect(window.sessionStorage.getItem('v2_contribuir_draft_v1:anonymous')).toBeNull();
  });

  it('scopes the session draft by user id so another user cannot restore it', async () => {
    // User A starts drafting a case
    Auth.getUserInfo.mockReturnValue({ id: 'user-a' });
    const { unmount } = render(
      <MemoryRouter>
        <V2FeedbackProvider>
          <V2Contribuir />
        </V2FeedbackProvider>
      </MemoryRouter>
    );
    await screen.findByLabelText(/Especialidad \/ Categoría/i);
    fireEvent.change(screen.getByLabelText(/Título del caso/i), { target: { value: 'Borrador del usuario A' } });

    // Draft is stored under user A's key only
    expect(window.sessionStorage.getItem('v2_contribuir_draft_v1:user-a')).toContain('Borrador del usuario A');
    expect(window.sessionStorage.getItem('v2_contribuir_draft_v1:anonymous')).toBeNull();
    unmount();

    // User B opens the same tab with a different user id -> must not restore user A's draft
    Auth.getUserInfo.mockReturnValue({ id: 'user-b' });
    const history = createMemoryHistory({ initialEntries: ['/contribuir'] });
    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Contribuir />
        </V2FeedbackProvider>
      </Router>
    );

    await screen.findByLabelText(/Especialidad \/ Categoría/i);
    expect(screen.getByLabelText(/Título del caso/i).value).toBe('');
    expect(window.sessionStorage.getItem('v2_contribuir_draft_v1:user-b')).toBeNull();
  });

  it('shows error with Reintentar when save fails and retries', async () => {
    ExamService.saveCaso.mockRejectedValueOnce({
      response: { status: 500, data: { error: 'Raw server error' } },
    });
    render(
      <MemoryRouter>
        <V2FeedbackProvider>
          <V2Contribuir />
        </V2FeedbackProvider>
      </MemoryRouter>
    );
    await screen.findByLabelText(/Especialidad \/ Categoría/i);
    fillCaseForm();
    fireEvent.click(screen.getByRole('button', { name: /Enviar para Revisión/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/servidor tuvo un problema/i);
    expect(screen.queryByText('Raw server error')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => expect(ExamService.saveCaso).toHaveBeenCalledTimes(2));
  });

  it('shows neutral empty state when no specialties are available', async () => {
    ExamService.loadCategories.mockResolvedValueOnce({ data: [] });
    render(
      <MemoryRouter>
        <V2Contribuir />
      </MemoryRouter>
    );

    expect(await screen.findByText('No hay especialidades disponibles en este momento.')).toBeTruthy();
    expect(screen.queryByText(/Próximamente/i)).toBeNull();
  });

  it('shows categories error with Reintentar and retries loading', async () => {
    ExamService.loadCategories.mockRejectedValueOnce(new Error('Network'));
    render(
      <MemoryRouter>
        <V2Contribuir />
      </MemoryRouter>
    );

    expect(await screen.findByText('No se pudieron cargar las especialidades.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByLabelText(/Especialidad \/ Categoría/i)).toBeTruthy();
  });

  it('shows a dismissible notice when visiting /contribuir?id= directly', async () => {
    render(
      <MemoryRouter initialEntries={['/contribuir?id=42']}>
        <V2Contribuir />
      </MemoryRouter>
    );

    await screen.findByLabelText(/Especialidad \/ Categoría/i);

    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent(/No es posible editar una contribución existente desde este enlace/i);

    fireEvent.click(screen.getByRole('button', { name: /Cerrar mensaje/i }));
    expect(screen.queryByText(/No es posible editar una contribución existente desde este enlace/i)).toBeNull();
  });
});
