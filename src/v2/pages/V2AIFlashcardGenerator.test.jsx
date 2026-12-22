import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AIFlashcardGenerator from './V2AIFlashcardGenerator';
import AIService from '../../services/AIService';

const mockPush = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({
      push: mockPush,
      goBack: vi.fn()
    })
  };
});

vi.mock('../../services/AIService');

describe('V2AIFlashcardGenerator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
      expect(screen.getByText('Q: AI Question')).toBeTruthy();
      expect(screen.getByText('A: AI Answer')).toBeTruthy();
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

    await waitFor(() => screen.getByText('Q: Q1'));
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

  it('shows an inline Spanish error banner instead of window.alert on non-503 failures', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    AIService.generateFlashcards.mockRejectedValueOnce({
      response: { status: 400, data: { error: 'param is missing or the value is empty: topic' } }
    });

    render(
      <MemoryRouter>
        <V2AIFlashcardGenerator />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText(/Diabetes Mellitus/i), { target: { value: 'Diabetes' } });
    fireEvent.click(screen.getByText('Generar Sugerencias'));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Faltan datos obligatorios en la solicitud. Verifica el formulario e inténtalo de nuevo.'
      );
    });
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });
});
