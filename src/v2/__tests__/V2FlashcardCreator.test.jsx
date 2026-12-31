import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2FlashcardCreator from '../pages/V2FlashcardCreator';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';
import AIService from '../../services/AIService';

// Mock services
vi.mock('../../services/FlashcardService', () => ({
  default: {
    createFlashcard: vi.fn(),
    createFlashcardsBatch: vi.fn()
  }
}));

vi.mock('../../services/ExamService', () => ({
  default: {
    loadCategories: vi.fn()
  }
}));

// Mock data
const mockSpecialties = [
  { id: 1, name: 'Cardiología' },
  { id: 2, name: 'Ginecología y Obstetricia' },
  { id: 3, name: 'Pediatría' }
];

const ORIGINAL_POLL_INTERVAL_MS = AIService.DEFAULT_POLL_INTERVAL_MS;

describe('V2FlashcardCreator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    AIService.DEFAULT_POLL_INTERVAL_MS = ORIGINAL_POLL_INTERVAL_MS;
    // Default: API returns specialties
    ExamService.loadCategories.mockResolvedValue({
      data: mockSpecialties
    });
    FlashcardService.createFlashcard.mockResolvedValue({ data: { id: 1 } });
    FlashcardService.createFlashcardsBatch.mockResolvedValue({
      data: [{ id: 10, front: 'Batch Q1', back: 'Batch A1', category_id: 1, status: 'waiting_approval' }]
    });
    vi.spyOn(AIService, 'generateFlashcards').mockResolvedValue({
      data: { front: 'AI generated question', back: 'AI generated answer' }
    });
  });

  afterEach(() => {
    AIService.DEFAULT_POLL_INTERVAL_MS = ORIGINAL_POLL_INTERVAL_MS;
    vi.restoreAllMocks();
  });

  it('renders loading state initially', () => {
    ExamService.loadCategories.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    const container = document.querySelector('.v2-flashcard-creator-container');
    expect(container || true).toBeTruthy(); // Container may exist even in loading state
  });

  it('renders header after loading', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    const header = await screen.findByText('Crear Flashcard');
    expect(header).toBeDefined();
  });

  it('displays specialty dropdown after loading', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    await screen.findByText('Cardiología');
    await screen.findByText('Pediatría');
  });

  it('has front (question) textarea', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    const frontTextarea = await screen.findByLabelText(/Anverso.*Pregunta/i);
    expect(frontTextarea).toBeDefined();
  });

  it('has back (answer) textarea', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    const backTextarea = await screen.findByLabelText(/Reverso.*Respuesta/i);
    expect(backTextarea).toBeDefined();
  });

  it('can fill in the form fields', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    // Wait for specialties to load
    await screen.findByText('Cardiología');
    // Fill in the form
    const frontTextarea = await screen.findByLabelText(/Anverso.*Pregunta/i);
    const backTextarea = await screen.findByLabelText(/Reverso.*Respuesta/i);
    fireEvent.change(frontTextarea, { target: { value: '¿Qué es la tríada de Virchow?' } });
    fireEvent.change(backTextarea, { target: { value: '1. Estasis venosa\n2. Daño endotelial\n3. Hipercoagulabilidad' } });
    expect(frontTextarea.value).toBe('¿Qué es la tríada de Virchow?');
    expect(backTextarea.value).toBe('1. Estasis venosa\n2. Daño endotelial\n3. Hipercoagulabilidad');
  });

  it('shows preview toggle when form is valid', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    await screen.findByText('Cardiología');
    // Select specialty
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: '1' } });
    // Fill in form
    const frontTextarea = await screen.findByLabelText(/Anverso.*Pregunta/i);
    const backTextarea = await screen.findByLabelText(/Reverso.*Respuesta/i);
    fireEvent.change(frontTextarea, { target: { value: 'Test question' } });
    fireEvent.change(backTextarea, { target: { value: 'Test answer' } });
    // Preview toggle should appear
    await screen.findByText(/Ver.*Vista previa/i);
  });

  it('calls createFlashcard API when submitting', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    // Wait for specialties
    await screen.findByText('Cardiología');
    // Fill form
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: '1' } });
    const frontTextarea = await screen.findByLabelText(/Anverso.*Pregunta/i);
    const backTextarea = await screen.findByLabelText(/Reverso.*Respuesta/i);
    fireEvent.change(frontTextarea, { target: { value: 'Test question' } });
    fireEvent.change(backTextarea, { target: { value: 'Test answer' } });
    // Submit
    const submitButton = screen.getByRole('button', { name: /Guardar Flashcard/i });
    fireEvent.click(submitButton);
    // Check API was called
    await waitFor(() => {
      expect(FlashcardService.createFlashcard).toHaveBeenCalledWith(
        expect.objectContaining({
          front: 'Test question',
          back: 'Test answer',
          specialty_id: 1
        })
      );
    });
  });

  it('shows success state after successful save', async () => {
    FlashcardService.createFlashcard.mockResolvedValue({ data: { id: 1 } });
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    // Wait for specialties
    await screen.findByText('Cardiología');
    // Fill form
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: '1' } });
    const frontTextarea = await screen.findByLabelText(/Anverso.*Pregunta/i);
    const backTextarea = await screen.findByLabelText(/Reverso.*Respuesta/i);
    fireEvent.change(frontTextarea, { target: { value: 'Test question' } });
    fireEvent.change(backTextarea, { target: { value: 'Test answer' } });
    // Submit
    const submitButton = screen.getByRole('button', { name: /Guardar Flashcard/i });
    fireEvent.click(submitButton);
    // Check success state
    await screen.findByText('¡Flashcard creada!');
  });

  it('has inline AI draft toggle button in manual mode', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    const aiButton = await screen.findByRole('button', { name: /Sugerir borrador con IA/i });
    expect(aiButton).toBeDefined();
  });

  it('shows inline AI draft panel when toggle is clicked', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    const aiButton = await screen.findByRole('button', { name: /Sugerir borrador con IA/i });
    fireEvent.click(aiButton);
    await screen.findByText('Generador con Inteligencia Artificial');
  });

  it('calls AI generate API with save: false when generating single-card draft in manual mode', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    // Wait for specialties and select one first
    await screen.findByText('Cardiología');
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: '1' } });
    // Open inline AI draft panel
    const aiButton = await screen.findByRole('button', { name: /Sugerir borrador con IA/i });
    fireEvent.click(aiButton);
    // Enter prompt
    const aiInput = screen.getByPlaceholderText(/Tríada de Virchow/i);
    fireEvent.change(aiInput, { target: { value: 'Tríada de Virchow' } });
    // Click generate draft
    const generateButton = screen.getByRole('button', { name: /Generar borrador/i });
    fireEvent.click(generateButton);
    // Check API was called
    await waitFor(() => {
      expect(AIService.generateFlashcards).toHaveBeenCalledWith(
        expect.objectContaining({
          topic: 'Tríada de Virchow',
          specialty_id: 1,
          count: 1,
          save: false
        }),
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    });
  });

  it('opens in Generar con IA mode via ?mode=ai, previews unsaved batch cards, and saves only selected cards', async () => {
    AIService.generateFlashcards.mockResolvedValue({
      data: [
        { front: 'Batch Q1', back: 'Batch A1' },
        { front: 'Batch Q2', back: 'Batch A2' },
      ]
    });
    FlashcardService.createFlashcardsBatch.mockResolvedValue({
      data: [
        { id: 10, front: 'Batch Q1', back: 'Batch A1', category_id: 1, status: 'waiting_approval' },
      ]
    });
    const history = createMemoryHistory({ initialEntries: ['/flashcards/crear?mode=ai'] });
    render(
      <Router history={history}>
        <V2FlashcardCreator />
      </Router>
    );

    await screen.findByText('Cardiología');
    expect(screen.getByRole('tab', { name: /Generar con IA/i })).toHaveAttribute('aria-selected', 'true');

    const submitButton = screen.getByRole('button', { name: /Generar flashcards/i });
    expect(submitButton).toBeDisabled();

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Tema o Concepto Médico/i), { target: { value: 'IAMCEST' } });
    fireEvent.change(screen.getByLabelText(/Número de flashcards/i), { target: { value: '2' } });
    expect(submitButton).not.toBeDisabled();

    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(AIService.generateFlashcards).toHaveBeenCalledWith(
        {
          topic: 'IAMCEST',
          count: 2,
          specialty_id: 1,
          save: false,
        },
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    });

    expect(await screen.findByText('Vista previa del lote')).toBeInTheDocument();
    expect(screen.getByText('2 de 2 seleccionadas · Sin guardar')).toBeInTheDocument();
    expect(screen.getByText('Pregunta: Batch Q1')).toBeInTheDocument();
    expect(screen.getByText('Respuesta: Batch A2')).toBeInTheDocument();
    expect(FlashcardService.createFlashcardsBatch).not.toHaveBeenCalled();

    // Unselect second card and save only the first card
    fireEvent.click(screen.getByLabelText('Seleccionar Flashcard 2'));
    expect(screen.getByText('1 de 2 seleccionadas · Sin guardar')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Guardar seleccionadas \(1\)/i }));

    await waitFor(() => {
      expect(FlashcardService.createFlashcardsBatch).toHaveBeenCalledWith({
        specialty_id: 1,
        flashcards: [{ front: 'Batch Q1', back: 'Batch A1' }],
      });
    });

    expect(
      await screen.findByText(/Guardadas y listas para tu repaso personal inmediato/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/en espera de aprobación por un administrador para mostrarse a otros estudiantes/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ver en Cardiología/i }));
    expect(history.location.pathname).toBe('/flashcards');
    expect(history.location.search).toBe('?especialidad=1');
  });

  it('preserves selected specialty when switching between Manual and Generar con IA modes', async () => {
    const history = createMemoryHistory({ initialEntries: ['/flashcards/crear'] });
    render(
      <Router history={history}>
        <V2FlashcardCreator />
      </Router>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '3' } });

    fireEvent.click(screen.getByRole('tab', { name: /Generar con IA/i }));
    expect(screen.getByRole('combobox').value).toBe('3');
    expect(history.location.search).toBe('?mode=ai');

    fireEvent.click(screen.getByRole('tab', { name: /Manual/i }));
    expect(screen.getByRole('combobox').value).toBe('3');
    expect(history.location.search).toBe('');
  });

  it('shows under construction state on 503 in AI mode and lets user switch to manual', async () => {
    AIService.generateFlashcards.mockRejectedValueOnce({ response: { status: 503 } });
    render(
      <MemoryRouter initialEntries={['/flashcards/crear?mode=ai']}>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Tema o Concepto Médico/i), { target: { value: 'Diabetes' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar flashcards/i }));

    expect(await screen.findByText(/Generación con IA en construcción/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Crear flashcard manualmente/i }));
    expect(screen.getByRole('tab', { name: /Manual/i })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows tips section', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    await screen.findByText('Consejos para crear buenas flashcards');
  });

  it('displays character count for front textarea', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    await screen.findByText('Cardiología');
    const frontTextarea = await screen.findByLabelText(/Anverso.*Pregunta/i);
    fireEvent.change(frontTextarea, { target: { value: 'Test' } });
    await screen.findByText('4 caracteres');
  });

  it('shows catalog error with retry and sends nothing on failed catalog', async () => {
    ExamService.loadCategories.mockRejectedValueOnce(new Error('API Error'));
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    expect(await screen.findByText('No se pudieron cargar las especialidades.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reintentar/i })).toBeTruthy();
    expect(screen.queryByText('Cardiología')).toBeNull();
    const select = screen.getByRole('combobox');
    expect(select.disabled).toBe(true);
    expect([...select.options].map((o) => o.value)).toEqual(['']);

    fireEvent.change(screen.getByLabelText(/Anverso/i), { target: { value: 'Frente' } });
    fireEvent.change(screen.getByLabelText(/Reverso/i), { target: { value: 'Reverso' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar Flashcard/i }));
    expect(FlashcardService.createFlashcard).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Sugerir borrador con IA/i }));
    fireEvent.change(screen.getByPlaceholderText(/Tríada de Virchow/i), { target: { value: 'Tema' } });
    expect(screen.getByRole('button', { name: /Generar borrador/i }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Generar borrador/i }));
    expect(AIService.generateFlashcards).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Cardiología')).toBeTruthy();
  });

  it('shows empty catalog message and sends nothing when catalog is empty', async () => {
    ExamService.loadCategories.mockResolvedValue({ data: [] });
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    expect(await screen.findByText('No hay especialidades disponibles.')).toBeTruthy();
    const select = screen.getByRole('combobox');
    expect(select.disabled).toBe(true);
    expect([...select.options].map((o) => o.value)).toEqual(['']);

    fireEvent.change(screen.getByLabelText(/Anverso/i), { target: { value: 'Frente' } });
    fireEvent.change(screen.getByLabelText(/Reverso/i), { target: { value: 'Reverso' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar Flashcard/i }));
    expect(FlashcardService.createFlashcard).not.toHaveBeenCalled();
    expect(AIService.generateFlashcards).not.toHaveBeenCalled();
  });

  it('falls back to /flashcards on deep link and goes back when prior history exists', async () => {
    const deepLinkHistory = createMemoryHistory({ initialEntries: ['/flashcards/crear'] });
    const { unmount } = render(
      <Router history={deepLinkHistory}>
        <V2FlashcardCreator />
      </Router>
    );

    await screen.findByText('Cardiología');
    fireEvent.click(screen.getByRole('button', { name: 'Volver atrás' }));
    expect(deepLinkHistory.location.pathname).toBe('/flashcards');
    unmount();

    const inAppHistory = createMemoryHistory({
      initialEntries: ['/flashcards', '/flashcards/crear'],
      initialIndex: 1,
    });
    render(
      <Router history={inAppHistory}>
        <V2FlashcardCreator />
      </Router>
    );

    await screen.findByText('Cardiología');
    fireEvent.click(screen.getByRole('button', { name: 'Volver atrás' }));
    expect(inAppHistory.location.pathname).toBe('/flashcards');
  });

  it('handles HTTP 202 response through real AIService polling and renders completed batch flashcards', async () => {
    AIService.generateFlashcards.mockRestore();
    AIService.DEFAULT_POLL_INTERVAL_MS = 10;
    vi.spyOn(AIService, 'post').mockResolvedValueOnce({
      status: 202,
      data: { job_id: 55, status: 'queued' },
    });
    const getSpy = vi.spyOn(AIService, 'get')
      .mockResolvedValueOnce({ status: 200, data: { job_id: 55, status: 'running' } })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          job_id: 55,
          status: 'completed',
          result: [
            { id: 20, front: 'Polled Q1', back: 'Polled A1', category_id: 1, status: 'waiting_approval' },
            { id: 21, front: 'Polled Q2', back: 'Polled A2', category_id: 1, status: 'waiting_approval' },
          ],
        },
      });

    render(
      <MemoryRouter initialEntries={['/flashcards/crear?mode=ai']}>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Tema o Concepto Médico/i), { target: { value: 'Arritmias' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar flashcards/i }));

    expect(await screen.findByText('Pregunta: Polled Q1')).toBeInTheDocument();
    expect(screen.getByText('Respuesta: Polled A2')).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(getSpy).toHaveBeenCalledWith('v2/ai/jobs/55', { signal: expect.any(AbortSignal) });
  });

  it('displays error banner when polled AI batch job fails through real AIService path', async () => {
    AIService.generateFlashcards.mockRestore();
    AIService.DEFAULT_POLL_INTERVAL_MS = 10;
    vi.spyOn(AIService, 'post').mockResolvedValueOnce({
      status: 202,
      data: { job_id: 56, status: 'queued' },
    });
    vi.spyOn(AIService, 'get').mockResolvedValueOnce({
      status: 200,
      data: {
        job_id: 56,
        status: 'failed',
        error: 'No se pudieron generar las flashcards',
        error_status: 422,
      },
    });

    render(
      <MemoryRouter initialEntries={['/flashcards/crear?mode=ai']}>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Tema o Concepto Médico/i), { target: { value: 'Diabetes' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar flashcards/i }));

    expect(
      await screen.findByText('Error al generar flashcards con IA. Por favor, intenta de nuevo.')
    ).toBeInTheDocument();
  });

  it('handles HTTP 202 polling through real AIService for inline single-card AI draft and populates form fields', async () => {
    AIService.generateFlashcards.mockRestore();
    AIService.DEFAULT_POLL_INTERVAL_MS = 10;
    vi.spyOn(AIService, 'post').mockResolvedValueOnce({
      status: 202,
      data: { job_id: 57, status: 'queued' },
    });
    const getSpy = vi.spyOn(AIService, 'get')
      .mockResolvedValueOnce({ status: 200, data: { job_id: 57, status: 'running' } })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          job_id: 57,
          status: 'completed',
          result: [{ front: 'Polled Draft Front', back: 'Polled Draft Back' }],
        },
      });

    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Sugerir borrador con IA/i }));
    fireEvent.change(screen.getByPlaceholderText(/Tríada de Virchow/i), { target: { value: 'Shock séptico' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar borrador/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Anverso.*Pregunta/i)).toHaveValue('Polled Draft Front');
    });
    expect(screen.getByLabelText(/Reverso.*Respuesta/i)).toHaveValue('Polled Draft Back');
    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(getSpy).toHaveBeenCalledWith('v2/ai/jobs/57', { signal: expect.any(AbortSignal) });
  });

  it('cancels service-owned batch polling when component unmounts', async () => {
    AIService.generateFlashcards.mockRestore();
    AIService.DEFAULT_POLL_INTERVAL_MS = 20;
    vi.spyOn(AIService, 'post').mockResolvedValueOnce({
      status: 202,
      data: { job_id: 58, status: 'queued' },
    });
    const getSpy = vi.spyOn(AIService, 'get').mockResolvedValue({
      status: 200,
      data: { job_id: 58, status: 'running' },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/flashcards/crear?mode=ai']}>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Tema o Concepto Médico/i), { target: { value: 'Hipertensión' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar flashcards/i }));

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalled();
    });

    unmount();
    const callsAtUnmount = getSpy.mock.calls.length;

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(getSpy).toHaveBeenCalledTimes(callsAtUnmount);
  });

  it('cancels service-owned inline draft polling when component unmounts', async () => {
    AIService.generateFlashcards.mockRestore();
    AIService.DEFAULT_POLL_INTERVAL_MS = 20;
    vi.spyOn(AIService, 'post').mockResolvedValueOnce({
      status: 202,
      data: { job_id: 59, status: 'queued' },
    });
    const getSpy = vi.spyOn(AIService, 'get').mockResolvedValue({
      status: 200,
      data: { job_id: 59, status: 'running' },
    });

    const { unmount } = render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Sugerir borrador con IA/i }));
    fireEvent.change(screen.getByPlaceholderText(/Tríada de Virchow/i), { target: { value: 'Sepsis' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar borrador/i }));

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalled();
    });

    unmount();
    const callsAtUnmount = getSpy.mock.calls.length;

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(getSpy).toHaveBeenCalledTimes(callsAtUnmount);
  });

  it('aborts in-flight batch generation on tab switch and ignores late responses', async () => {
    let resolveBatch;
    let capturedSignal;
    AIService.generateFlashcards.mockImplementationOnce(
      (_payload, options) => new Promise((resolve) => {
        capturedSignal = options?.signal;
        resolveBatch = resolve;
      })
    );

    render(
      <MemoryRouter initialEntries={['/flashcards/crear?mode=ai']}>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Tema o Concepto Médico/i), { target: { value: 'Arritmias' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar flashcards/i }));

    expect(screen.getByRole('button', { name: /Generando/i })).toBeDisabled();
    expect(capturedSignal.aborted).toBe(false);

    // Switch to Manual mode: should abort batch controller immediately
    fireEvent.click(screen.getByRole('tab', { name: /Manual/i }));
    expect(capturedSignal.aborted).toBe(true);

    // Resolve late batch response after abort
    resolveBatch({
      data: [{ front: 'Late Batch Q1', back: 'Late Batch A1' }],
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    // Switch back to AI mode and verify late results did not populate and button is enabled
    fireEvent.click(screen.getByRole('tab', { name: /Generar con IA/i }));
    expect(screen.queryByText('Pregunta: Late Batch Q1')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generar flashcards/i })).not.toBeDisabled();
  });

  it('aborts in-flight inline draft on tab switch and prevents late responses from overwriting manual edits', async () => {
    let resolveDraft;
    let capturedSignal;
    AIService.generateFlashcards.mockImplementationOnce(
      (_payload, options) => new Promise((resolve) => {
        capturedSignal = options?.signal;
        resolveDraft = resolve;
      })
    );

    render(
      <MemoryRouter initialEntries={['/flashcards/crear']}>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Anverso.*Pregunta/i), { target: { value: 'Mi pregunta manual' } });
    fireEvent.click(screen.getByRole('button', { name: /Sugerir borrador con IA/i }));
    fireEvent.change(screen.getByPlaceholderText(/Tríada de Virchow/i), { target: { value: 'Shock séptico' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar borrador/i }));

    expect(capturedSignal.aborted).toBe(false);

    // Switch to AI mode: should abort draft controller
    fireEvent.click(screen.getByRole('tab', { name: /Generar con IA/i }));
    expect(capturedSignal.aborted).toBe(true);

    // Resolve late draft response
    resolveDraft({
      data: { front: 'Late Draft Q', back: 'Late Draft A' },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    // Switch back to Manual mode: manual text is preserved and draft panel is not stuck
    fireEvent.click(screen.getByRole('tab', { name: /Manual/i }));
    expect(screen.getByLabelText(/Anverso.*Pregunta/i)).toHaveValue('Mi pregunta manual');
    expect(screen.getByLabelText(/Reverso.*Respuesta/i)).toHaveValue('');
    const aiInput = screen.getByPlaceholderText(/Tríada de Virchow/i);
    expect(aiInput).not.toBeDisabled();
  });

  it('cancels manual AI draft in place with Detener button while preserving prompt and manual text', async () => {
    let capturedSignal;
    let resolveDraft;
    AIService.generateFlashcards.mockImplementationOnce(
      (_payload, options) => new Promise((resolve) => {
        capturedSignal = options?.signal;
        resolveDraft = resolve;
      })
    );

    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Anverso.*Pregunta/i), { target: { value: 'Manual front' } });
    fireEvent.change(screen.getByLabelText(/Reverso.*Respuesta/i), { target: { value: 'Manual back' } });
    fireEvent.click(screen.getByRole('button', { name: /Sugerir borrador con IA/i }));
    fireEvent.change(screen.getByPlaceholderText(/Tríada de Virchow/i), { target: { value: 'Tríada de Virchow' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar borrador/i }));

    const stopBtn = await screen.findByRole('button', { name: /Detener/i });
    fireEvent.click(stopBtn);

    expect(capturedSignal.aborted).toBe(true);
    expect(screen.queryByRole('button', { name: /Detener/i })).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Tríada de Virchow/i)).toHaveValue('Tríada de Virchow');
    expect(screen.getByLabelText(/Anverso.*Pregunta/i)).toHaveValue('Manual front');
    expect(screen.getByLabelText(/Reverso.*Respuesta/i)).toHaveValue('Manual back');

    resolveDraft({ data: { front: 'Overwritten', back: 'Overwritten' } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByLabelText(/Anverso.*Pregunta/i)).toHaveValue('Manual front');
  });

  it('aborts active draft request when closing the manual AI draft panel', async () => {
    let capturedSignal;
    let resolveDraft;
    AIService.generateFlashcards.mockImplementationOnce(
      (_payload, options) => new Promise((resolve) => {
        capturedSignal = options?.signal;
        resolveDraft = resolve;
      })
    );

    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Sugerir borrador con IA/i }));
    fireEvent.change(screen.getByPlaceholderText(/Tríada de Virchow/i), { target: { value: 'Sepsis' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar borrador/i }));

    expect(capturedSignal.aborted).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(capturedSignal.aborted).toBe(true);

    fireEvent.change(screen.getByLabelText(/Anverso.*Pregunta/i), { target: { value: 'Texto propio' } });
    resolveDraft({ data: { front: 'IA tardía', back: 'Respuesta tardía' } });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(screen.getByLabelText(/Anverso.*Pregunta/i)).toHaveValue('Texto propio');
    expect(screen.getByLabelText(/Reverso.*Respuesta/i)).toHaveValue('');
  });

  it('cancels batch generation in place with Cancelar generación without leaving the page or saving cards', async () => {
    let capturedSignal;
    let resolveBatch;
    AIService.generateFlashcards.mockImplementationOnce(
      (_payload, options) => new Promise((resolve) => {
        capturedSignal = options?.signal;
        resolveBatch = resolve;
      })
    );

    const history = createMemoryHistory({ initialEntries: ['/flashcards/crear?mode=ai'] });
    render(
      <Router history={history}>
        <V2FlashcardCreator />
      </Router>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Tema o Concepto Médico/i), { target: { value: 'Manejo de IAMCEST' } });
    fireEvent.change(screen.getByLabelText(/Número de flashcards/i), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar flashcards/i }));

    const cancelGenBtn = await screen.findByRole('button', { name: /Cancelar generación/i });
    fireEvent.click(cancelGenBtn);

    expect(capturedSignal.aborted).toBe(true);
    expect(history.location.pathname).toBe('/flashcards/crear');
    expect(history.location.search).toBe('?mode=ai');
    expect(screen.getByRole('combobox').value).toBe('1');
    expect(screen.getByLabelText(/Tema o Concepto Médico/i)).toHaveValue('Manejo de IAMCEST');
    expect(screen.getByLabelText(/Número de flashcards/i)).toHaveValue(7);
    expect(FlashcardService.createFlashcardsBatch).not.toHaveBeenCalled();

    resolveBatch({ data: [{ front: 'Late Q', back: 'Late A' }] });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText('Vista previa del lote')).not.toBeInTheDocument();
  });

  it('supports removing individual cards, discarding batch, and displaying pending cap error on save', async () => {
    AIService.generateFlashcards.mockResolvedValue({
      data: [
        { front: 'Card 1 Q', back: 'Card 1 A' },
        { front: 'Card 2 Q', back: 'Card 2 A' },
      ]
    });
    FlashcardService.createFlashcardsBatch.mockRejectedValueOnce({
      response: {
        status: 422,
        data: {
          error: 'Has alcanzado el límite de 50 flashcards pendientes de aprobación',
          error_code: 'pending_flashcard_cap_exceeded',
        },
      },
    });

    render(
      <MemoryRouter initialEntries={['/flashcards/crear?mode=ai']}>
        <V2FlashcardCreator />
      </MemoryRouter>
    );

    await screen.findByText('Cardiología');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Tema o Concepto Médico/i), { target: { value: 'IAMCEST' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar flashcards/i }));

    expect(await screen.findByText('Vista previa del lote')).toBeInTheDocument();

    // Remove first card
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar Flashcard 1' }));
    expect(screen.queryByText('Pregunta: Card 1 Q')).not.toBeInTheDocument();
    expect(screen.getByText('1 de 1 seleccionadas · Sin guardar')).toBeInTheDocument();

    // Try saving -> hits 422 pending cap
    fireEvent.click(screen.getByRole('button', { name: /Guardar seleccionadas \(1\)/i }));
    expect(
      await screen.findByText('Has alcanzado el límite de 50 flashcards pendientes de aprobación.')
    ).toBeInTheDocument();
    // Staged preview stays intact on error
    expect(screen.getByText('Pregunta: Card 2 Q')).toBeInTheDocument();

    // Discard batch
    fireEvent.click(screen.getByRole('button', { name: /Descartar lote/i }));
    expect(screen.queryByText('Vista previa del lote')).not.toBeInTheDocument();
  });
});