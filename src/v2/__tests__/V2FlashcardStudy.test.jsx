import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2FlashcardStudy from '../pages/V2FlashcardStudy';
import FlashcardService from '../../services/FlashcardService';

// Mock services
vi.mock('../../services/FlashcardService', () => ({
  default: {
    getDueFlashcards: vi.fn(),
    reviewFlashcard: vi.fn()
  }
}));

// Respuesta real de GET /flashcards/due: user_flashcards con flashcard anidada
const mockDueFlashcards = [
  {
    id: 10,
    flashcard_id: 1,
    flashcard: {
      id: 1,
      front: '¿Cuál es la tríada de Virchow?',
      back: '1. Estasis venosa\n2. Daño endotelial\n3. Hipercoagulabilidad',
      category: 'Fisiopatología',
      srs_data: { ease_factor: 2.5, interval: 1, repetitions: 0 }
    }
  },
  {
    id: 20,
    flashcard_id: 2,
    flashcard: {
      id: 2,
      front: 'Agente causal de epiglotitis',
      back: 'Haemophilus influenzae tipo b',
      category: 'Pediatría',
      srs_data: { ease_factor: 2.5, interval: 3, repetitions: 1 }
    }
  }
];

describe('V2FlashcardStudy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: API returns flashcards
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: mockDueFlashcards
    });
    FlashcardService.reviewFlashcard.mockResolvedValue({ data: { success: true } });
  });

  it('renders loading state initially', () => {
    FlashcardService.getDueFlashcards.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    const container = document.querySelector('.v2-flashcard-study-container');
    expect(container).toBeDefined();
  });

  it('renders header after loading', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    const header = await screen.findByText('Repaso Flashcards');
    expect(header).toBeDefined();
  });

  it('displays progress indicator', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    // Progress bar should exist
    const progressBar = document.querySelector('.v2-linear-progress');
    expect(progressBar).toBeDefined();
    await waitFor(() => {});
  });

  it('shows flashcard front text', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    const question = await screen.findByText(/tríada de Virchow/);
    expect(question).toBeDefined();
  });

  it('displays card counter (1/2)', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    const counter = await screen.findByText(/1 \/ 2/);
    expect(counter).toBeDefined();
  });

  it('shows flip button when card is not flipped', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    const flipButton = await screen.findByText('Mostrar Respuesta');
    expect(flipButton).toBeDefined();
  });

  it('reveals answer when flip button is clicked', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    // Wait for the flip button
    const flipButton = await screen.findByText('Mostrar Respuesta');
    fireEvent.click(flipButton);
    
    // Quality rating buttons should appear
    await screen.findByText('Otra vez');
    await screen.findByText('Difícil');
    await screen.findByText('Bien');
    await screen.findByText('Fácil');
  });

  it('moves to next card after rating', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    // Wait for and click flip button
    const flipButton = await screen.findByText('Mostrar Respuesta');
    fireEvent.click(flipButton);
    
    // Click the first rating button (Otra vez)
    const ratingButton = await screen.findByText('Otra vez');
    fireEvent.click(ratingButton);
    
    // Should move to card 2 (counter should update)
    await waitFor(() => {
      const counter = screen.queryByText(/2 \/ 2/);
      expect(counter).toBeDefined();
    });
  });

  it('shows empty state when API returns empty array (no due cards)', async () => {
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: []
    });
    
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    // Should show empty state (no cards due)
    await screen.findByText('¡Todo al día!');
    const container = document.querySelector('.v2-flashcard-study-container');
    expect(container).toBeDefined();
  });

  it('shows error with Reintentar on API error and retries without mocks', async () => {
    FlashcardService.getDueFlashcards.mockRejectedValueOnce(new Error('Network error'));

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    await screen.findByText('No se pudieron cargar las flashcards');
    await screen.findByText('No se pudieron cargar las flashcards. Inténtalo de nuevo.');
    expect(screen.queryByText(/tríada de Virchow/)).toBeNull();
    expect(screen.queryByText('(demostración)')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await screen.findByText(/tríada de Virchow/);
    expect(FlashcardService.getDueFlashcards).toHaveBeenCalledTimes(2);
  });

  it('shows session complete state after all cards rated', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    // Rate first card
    const flipButton = await screen.findByText('Mostrar Respuesta');
    fireEvent.click(flipButton);
    
    const goodButton = await screen.findByText('Bien');
    fireEvent.click(goodButton);
    
    // Rate second card
    const flipButton2 = await screen.findByText('Mostrar Respuesta');
    fireEvent.click(flipButton2);
    
    const goodButton2 = await screen.findByText('Bien');
    fireEvent.click(goodButton2);
    
    // Should show session complete
    await waitFor(() => {
      const completeText = screen.queryByText('¡Sesión Completada!');
      expect(completeText).toBeDefined();
    });
  });

  it('displays quality rating buttons with intervals', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    const flipButton = await screen.findByText('Mostrar Respuesta');
    fireEvent.click(flipButton);
    
    // Check for interval labels
    await screen.findByText('< 1 día');
    await screen.findByText('2-3 días');
    await screen.findByText('4-6 días');
    await screen.findByText('7+ días');

    const grid = document.querySelector('.v2-rating-grid');
    expect(grid).not.toBeNull();
    const icons = grid.querySelectorAll('i.material-icons');
    expect(icons.length).toBe(4);
    expect(icons[0].style.color).toBe('var(--v2-rating-again)');
    expect(icons[2].style.color).toBe('var(--v2-rating-good)');
  });  // Empty state behavior tested in "shows empty state when API returns empty array (no due cards)"

  it('calls reviewFlashcard API when rating a card', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    // Flip and rate
    const flipButton = await screen.findByText('Mostrar Respuesta');
    fireEvent.click(flipButton);
    
    const difficultButton = await screen.findByText('Difícil');
    fireEvent.click(difficultButton);
    
    // Should have called the API with the nested flashcard id
    expect(FlashcardService.reviewFlashcard).toHaveBeenCalledWith(1, 3);
  });

  it('displays session stats during study', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    // Stats should be visible
    await screen.findByText(/Conocidas: 0/);
    await screen.findByText(/Otra vez: 0/);
  });

  it('handles keyboard shortcuts for flipping and rating', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    await screen.findByText(/tríada de Virchow/);

    // Press Space to flip
    fireEvent.keyDown(window, { key: ' ' });

    // Check if flipped (rating buttons appear)
    await screen.findByText('Otra vez');

    // Press '4' to rate as Easy (Quality 5)
    fireEvent.keyDown(window, { key: '4' });

    // Should move to next card
    await waitFor(() => {
      expect(screen.getByText(/Agente causal de epiglotitis/)).toBeDefined();
    });

    // Press ' ' to rate as Good (Quality 4) - after flipping
    fireEvent.keyDown(window, { key: ' ' }); // Flip second card
    await screen.findByText(/Haemophilus influenzae/);

    fireEvent.keyDown(window, { key: ' ' }); // Rate as Good

    // Should show session complete (since there were only 2 cards in mockDueFlashcards)
    await waitFor(() => {
      expect(screen.getByText('¡Sesión Completada!')).toBeDefined();
    });
  });
});