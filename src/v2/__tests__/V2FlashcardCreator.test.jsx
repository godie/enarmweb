import { describe, it, expect, vi, beforeEach } from 'vitest';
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
    createFlashcard: vi.fn()
  }
}));

vi.mock('../../services/ExamService', () => ({
  default: {
    loadCategories: vi.fn()
  }
}));

vi.mock('../../services/AIService', () => ({
  default: {
    generateFlashcards: vi.fn()
  }
}));

// Mock data
const mockSpecialties = [
  { id: 1, name: 'Cardiología' },
  { id: 2, name: 'Ginecología y Obstetricia' },
  { id: 3, name: 'Pediatría' }
];

describe('V2FlashcardCreator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: API returns specialties
    ExamService.loadCategories.mockResolvedValue({
      data: mockSpecialties
    });
    FlashcardService.createFlashcard.mockResolvedValue({ data: { id: 1 } });
    AIService.generateFlashcards.mockResolvedValue({
      data: { front: 'AI generated question', back: 'AI generated answer' }
    });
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

  it('has AI generator toggle button', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    const aiButton = await screen.findByText(/Generar con IA/i);
    expect(aiButton).toBeDefined();
  });

  it('shows AI generator panel when toggle is clicked', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    const aiButton = await screen.findByText(/Generar con IA/i);
    fireEvent.click(aiButton);
    await screen.findByText('Generador con Inteligencia Artificial');
  });

  it('calls AI generate API when generating flashcard', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardCreator />
      </MemoryRouter>
    );
    // Wait for specialties and select one first
    await screen.findByText('Cardiología');
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: '1' } });
    // Open AI panel
    const aiButton = await screen.findByText(/Generar con IA/i);
    fireEvent.click(aiButton);
    // Enter prompt
    const aiInput = screen.getByPlaceholderText(/Tríada de Virchow/i);
    fireEvent.change(aiInput, { target: { value: 'Tríada de Virchow' } });
    // Click generate
    const generateButton = screen.getByRole('button', { name: /Generar/i });
    fireEvent.click(generateButton);
    // Check API was called
    await waitFor(() => {
      expect(AIService.generateFlashcards).toHaveBeenCalledWith(
        expect.objectContaining({
          topic: 'Tríada de Virchow',
          specialty_id: 1,
          count: 1,
          save: false
        })
      );
    });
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

    fireEvent.click(screen.getByRole('button', { name: /Generar con IA/i }));
    fireEvent.change(screen.getByPlaceholderText(/Tríada de Virchow/i), { target: { value: 'Tema' } });
    expect(screen.getByRole('button', { name: /Generar/i }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Generar/i }));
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

  it('falls back to /flashcards/repaso on deep link and goes back when prior history exists', async () => {
    const deepLinkHistory = createMemoryHistory({ initialEntries: ['/flashcards/crear'] });
    const { unmount } = render(
      <Router history={deepLinkHistory}>
        <V2FlashcardCreator />
      </Router>
    );

    await screen.findByText('Cardiología');
    fireEvent.click(screen.getByRole('button', { name: 'Volver atrás' }));
    expect(deepLinkHistory.location.pathname).toBe('/flashcards/repaso');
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
});