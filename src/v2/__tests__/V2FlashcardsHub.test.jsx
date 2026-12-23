import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2FlashcardsHub from '../pages/V2FlashcardsHub';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';

vi.mock('../../services/FlashcardService', () => ({
  default: {
    getFlashcards: vi.fn(),
    getDueFlashcards: vi.fn(),
  },
}));

vi.mock('../../services/ExamService', () => ({
  default: {
    loadCategories: vi.fn(),
  },
}));

vi.mock('../../modules/Auth', () => ({
  default: {
    getUserInfo: vi.fn(() => null),
  },
}));

const mockCategories = [
  { id: 1, name: 'Cardiología' },
  { id: 2, name: 'Pediatría' },
];

const mockAllFlashcards = [
  {
    id: 101,
    front: '¿Cuáles son los criterios mayores de Framingham?',
    back: 'Disnea paroxística nocturna, ingurgitación yugular, estertores, cardiomegalia, EAP y galope S3.',
    category_id: 1,
    status: 'published',
  },
  {
    id: 102,
    front: 'Agente causal de epiglotitis aguda',
    back: 'Haemophilus influenzae tipo b',
    category_id: 2,
    status: 'published',
  },
];

describe('V2FlashcardsHub', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    FlashcardService.getFlashcards.mockResolvedValue({ data: mockAllFlashcards });
    FlashcardService.getDueFlashcards.mockResolvedValue({ data: [{ id: 1, flashcard_id: 101 }] });
  });

  it('loads visible flashcards, due summary, and authoring/study links', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardsHub />
      </MemoryRouter>
    );

    expect(await screen.findByText('¿Cuáles son los criterios mayores de Framingham?')).toBeInTheDocument();
    expect(screen.getByText('Agente causal de epiglotitis aguda')).toBeInTheDocument();
    expect(await screen.findByText('1 flashcard pendiente para hoy')).toBeInTheDocument();

    const studyLink = screen.getByRole('link', { name: /Repasar pendientes/i });
    expect(studyLink).toHaveAttribute('href', '/flashcards/repaso');

    const createLink = screen.getByRole('link', { name: /Crear flashcard/i });
    expect(createLink).toHaveAttribute('href', '/flashcards/crear');

    const aiLink = screen.getByRole('link', { name: /Generar con IA/i });
    expect(aiLink).toHaveAttribute('href', '/flashcards/generar');
  });

  it('filters flashcards by specialty via FlashcardService.getFlashcards(categoryId)', async () => {
    FlashcardService.getFlashcards
      .mockResolvedValueOnce({ data: mockAllFlashcards })
      .mockResolvedValueOnce({ data: [mockAllFlashcards[0]] });

    render(
      <MemoryRouter>
        <V2FlashcardsHub />
      </MemoryRouter>
    );

    await screen.findByText('Agente causal de epiglotitis aguda');

    const cardioChip = await screen.findByRole('button', { name: 'Cardiología' });
    fireEvent.click(cardioChip);

    await waitFor(() => {
      expect(FlashcardService.getFlashcards).toHaveBeenCalledWith('1');
    });
    expect(screen.getByText('¿Cuáles son los criterios mayores de Framingham?')).toBeInTheDocument();
    expect(screen.queryByText('Agente causal de epiglotitis aguda')).not.toBeInTheDocument();
  });

  it('toggles answer visibility on individual cards without edit/delete actions', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardsHub />
      </MemoryRouter>
    );

    await screen.findByText('¿Cuáles son los criterios mayores de Framingham?');
    expect(screen.queryByText(/Disnea paroxística nocturna/)).not.toBeInTheDocument();

    const toggleButtons = screen.getAllByRole('button', { name: /Ver respuesta/i });
    fireEvent.click(toggleButtons[0]);

    expect(await screen.findByText(/Disnea paroxística nocturna/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Eliminar/i })).not.toBeInTheDocument();
  });

  it('shows error state and retries loading flashcards', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.getFlashcards
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValueOnce({ data: mockAllFlashcards });

    render(
      <MemoryRouter>
        <V2FlashcardsHub />
      </MemoryRouter>
    );

    await screen.findByText('No se pudieron cargar las flashcards');
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));

    await screen.findByText('¿Cuáles son los criterios mayores de Framingham?');
    expect(FlashcardService.getFlashcards).toHaveBeenCalledTimes(2);
    expect(errorSpy).toHaveBeenCalledWith('Error loading flashcards hub:', { status: 500 });
    errorSpy.mockRestore();
  });
});
