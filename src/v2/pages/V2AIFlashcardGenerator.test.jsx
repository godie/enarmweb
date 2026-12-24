import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AIFlashcardGenerator from './V2AIFlashcardGenerator';
import AIService from '../../services/AIService';

const mockPush = vi.fn();
const mockGoBack = vi.fn();
let mockHistoryIndex = 1;
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({
      get index() { return mockHistoryIndex; },
      push: mockPush,
      goBack: mockGoBack
    })
  };
});

vi.mock('../../services/AIService');

describe('V2AIFlashcardGenerator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHistoryIndex = 1;
  });

  it('generates suggestions on form submit', async () => {
    AIService.generateFlashcards.mockResolvedValue({
      data: [
        { front: 'AI Question', back: 'AI Answer' }
      ]
    });

    render(
      <MemoryRouter>
        <V2AIFlashcardGenerator />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText(/Diabetes Mellitus/i), { target: { value: 'Diabetes' } });
    fireEvent.click(screen.getByText('Generar Sugerencias'));

    await waitFor(() => {
      expect(screen.getByText('Pregunta: AI Question')).toBeTruthy();
      expect(screen.getByText('Respuesta: AI Answer')).toBeTruthy();
    });
  });

  it('does not save the generated flashcards again', async () => {
    AIService.generateFlashcards.mockResolvedValue({
      data: [{ id: 10, front: 'Q1', back: 'A1', status: 'waiting_approval' }]
    });

    render(
      <MemoryRouter>
        <V2AIFlashcardGenerator />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText(/Diabetes Mellitus/i), { target: { value: 'Diabetes' } });
    fireEvent.click(screen.getByText('Generar Sugerencias'));

    await waitFor(() => screen.getByText('Pregunta: Q1'));
    // El backend ya las guardo: no debe haber boton de guardar por sugerencia.
    expect(screen.queryByText('Guardar')).toBeNull();
    expect(screen.queryByText('Guardar Todas')).toBeNull();
  });

  it('navigates to the study page', async () => {
    AIService.generateFlashcards.mockResolvedValue({
      data: [{ front: 'Q1', back: 'A1' }]
    });

    render(
      <MemoryRouter>
        <V2AIFlashcardGenerator />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText(/Diabetes Mellitus/i), { target: { value: 'Diabetes' } });
    fireEvent.click(screen.getByText('Generar Sugerencias'));

    await waitFor(() => screen.getByText('Ir al repaso'));
    fireEvent.click(screen.getByText('Ir al repaso'));

    expect(mockPush).toHaveBeenCalledWith('/flashcards/repaso');
  });

  it('shows the under construction state when the AI service is unavailable', async () => {
    AIService.generateFlashcards.mockRejectedValue({ response: { status: 503 } });

    render(
      <MemoryRouter>
        <V2AIFlashcardGenerator />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText(/Diabetes Mellitus/i), { target: { value: 'Diabetes' } });
    fireEvent.click(screen.getByText('Generar Sugerencias'));

    await waitFor(() => {
      expect(screen.getByText(/Generación con IA en construcción/i)).toBeTruthy();
    });
    expect(screen.getByText(/todavía no está disponible/i)).toBeTruthy();
  });

  it('shows inline error banner with retry on non-503 failure without calling window.alert', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    AIService.generateFlashcards.mockRejectedValueOnce({
      response: { status: 500, data: { error: 'Raw English stack error' } }
    });

    render(
      <MemoryRouter>
        <V2AIFlashcardGenerator />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText(/Diabetes Mellitus/i), { target: { value: 'Diabetes' } });
    fireEvent.click(screen.getByText('Generar Sugerencias'));

    const alertBanner = await screen.findByRole('alert');
    expect(alertBanner).toHaveTextContent(/servidor tuvo un problema/i);
    expect(alertSpy).not.toHaveBeenCalled();

    AIService.generateFlashcards.mockResolvedValueOnce({
      data: [{ front: 'Retry Q', back: 'Retry A' }]
    });
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));

    await waitFor(() => {
      expect(screen.getByText('Pregunta: Retry Q')).toBeTruthy();
    });
    alertSpy.mockRestore();
  });

  it('navigates back when in-app history exists and falls back to /flashcards/repaso on deep link', () => {
    render(
      <MemoryRouter>
        <V2AIFlashcardGenerator />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mockGoBack).toHaveBeenCalledTimes(1);

    mockHistoryIndex = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(mockPush).toHaveBeenCalledWith('/flashcards/repaso');
  });
});
