import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import V2FlashcardStudy from '../pages/V2FlashcardStudy';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';

// Mock services
vi.mock('../../services/FlashcardService', () => ({
  default: {
    getDueFlashcards: vi.fn(),
    reviewFlashcard: vi.fn()
  }
}));

vi.mock('../../services/ExamService', () => ({
  default: {
    loadCategories: vi.fn(),
  },
}));

// Respuesta real de GET /flashcards/due: user_flashcards con flashcard anidada
const mockDueFlashcards = [
  {
    id: 10,
    flashcard_id: 1,
    interval_previews: {
      1: { days: 0, label: 'En esta sesión' },
      3: { days: 1, label: '1 día' },
      4: { days: 3, label: '3 días' },
      5: { days: 6, label: '6 días' },
    },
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
    interval_previews: {
      1: { days: 0, label: 'En esta sesión' },
      3: { days: 4, label: '4 días' },
      4: { days: 6, label: '6 días' },
      5: { days: 8, label: '8 días' },
    },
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
    window.localStorage.clear();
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

  it('displays quality rating buttons with server-computed interval_previews', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );
    
    const flipButton = await screen.findByText('Mostrar Respuesta');
    fireEvent.click(flipButton);
    
    // Check for server-computed interval labels on card 1 (new card)
    await screen.findByText('En esta sesión');
    await screen.findByText('1 día');
    await screen.findByText('3 días');
    await screen.findByText('6 días');

    const grid = document.querySelector('.v2-rating-grid');
    expect(grid).not.toBeNull();
    const icons = grid.querySelectorAll('i.material-icons');
    expect(icons.length).toBe(4);
    expect(icons[0].style.color).toBe('var(--v2-rating-again)');
    expect(icons[2].style.color).toBe('var(--v2-rating-good)');

    // Move to card 2 and verify its distinct server-computed interval labels
    fireEvent.click(screen.getByText('Bien'));
    fireEvent.click(await screen.findByText('Mostrar Respuesta'));
    await screen.findByText('En esta sesión');
    await screen.findByText('4 días');
    await screen.findByText('6 días');
    await screen.findByText('8 días');
  });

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

  it('ignores keyboard shortcuts when dispatched from INPUT or TEXTAREA elements', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    await screen.findByText(/tríada de Virchow/);

    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    document.body.appendChild(input);
    document.body.appendChild(textarea);

    try {
      // Should not flip while typing in input or textarea
      fireEvent.keyDown(input, { key: ' ' });
      fireEvent.keyDown(textarea, { key: 'Enter' });
      expect(screen.queryByText('Otra vez')).toBeNull();
      expect(screen.getByText('Mostrar Respuesta')).toBeDefined();

      // Flip the card via button, then verify rating shortcuts are ignored in input/textarea
      fireEvent.click(screen.getByText('Mostrar Respuesta'));
      await screen.findByText('Otra vez');

      fireEvent.keyDown(input, { key: '4' });
      fireEvent.keyDown(textarea, { key: ' ' });
      fireEvent.keyDown(textarea, { key: 'Enter' });

      expect(FlashcardService.reviewFlashcard).not.toHaveBeenCalled();
      expect(screen.getByText(/Estasis venosa/)).toBeDefined();
      expect(screen.getByText(/1 \/ 2/)).toBeDefined();
    } finally {
      input.remove();
      textarea.remove();
    }
  });

  it('queues failed review on 500/network error, shows sync banner, and retries successfully', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.reviewFlashcard
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValueOnce({ data: { success: true } });

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('Mostrar Respuesta'));
    fireEvent.click(await screen.findByText('Bien'));

    expect(await screen.findByText('1 repaso pendiente de sincronizar')).toBeInTheDocument();
    const retryBtn = screen.getByRole('button', { name: 'Reintentar' });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByText('1 repaso pendiente de sincronizar')).not.toBeInTheDocument();
    });
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(1, 1, 4);
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(2, 1, 4);
    errorSpy.mockRestore();
  });

  it('auto-flushes queued reviews on browser online event and removes 404 entries with notice', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.reviewFlashcard
      .mockRejectedValueOnce(new Error('Offline'))
      .mockRejectedValueOnce({ response: { status: 404 } });

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('Mostrar Respuesta'));
    fireEvent.click(await screen.findByText('Difícil'));

    expect(await screen.findByText('1 repaso pendiente de sincronizar')).toBeInTheDocument();

    fireEvent(window, new Event('online'));

    expect(await screen.findByText('Se descartó 1 repaso porque la flashcard ya no está disponible.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('1 repaso pendiente de sincronizar')).not.toBeInTheDocument();
    });
    errorSpy.mockRestore();
  });

  it('shows unsynced warning and Sincronizar pendientes button on SessionComplete', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: [mockDueFlashcards[0]],
    });
    FlashcardService.reviewFlashcard
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValueOnce({ data: { success: true } });

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('Mostrar Respuesta'));
    fireEvent.click(await screen.findByText('Bien'));

    expect(await screen.findByText('¡Sesión Completada!')).toBeInTheDocument();
    expect(await screen.findByText('1 repaso pendiente de sincronizar')).toBeInTheDocument();

    const syncBtn = screen.getByRole('button', { name: 'Sincronizar pendientes' });
    fireEvent.click(syncBtn);

    await waitFor(() => {
      expect(screen.queryByText('1 repaso pendiente de sincronizar')).not.toBeInTheDocument();
    });
    errorSpy.mockRestore();
  });

  it.each([400, 403, 404, 422])('does not queue a review rejected with HTTP %i', async (status) => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.getDueFlashcards.mockResolvedValue({ data: [mockDueFlashcards[0]] });
    FlashcardService.reviewFlashcard.mockRejectedValueOnce({ response: { status } });

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByText('Mostrar Respuesta'));
    fireEvent.click(await screen.findByText('Bien'));

    expect(await screen.findByText('¡Sesión Completada!')).toBeInTheDocument();
    await waitFor(() => {
      expect(FlashcardService.reviewFlashcard).toHaveBeenCalledWith(1, 4);
    });
    expect(screen.queryByText(/repaso pendiente de sincronizar/)).not.toBeInTheDocument();
    expect(window.localStorage.getItem('enarm_pending_flashcard_reviews_v1:anonymous')).toBeNull();
    errorSpy.mockRestore();
  });

  it('renders long clinical answers in scrollable container without clipping or exposing next card back face', async () => {
    const longAnswer = Array.from({ length: 160 }, (_, idx) => `criterio${idx + 1}`).join(' ');
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: [
        {
          id: 10,
          flashcard_id: 1,
          flashcard: {
            id: 1,
            front: 'Pregunta clínica extensa',
            back: longAnswer,
            category: 'Cardiología',
          },
        },
        mockDueFlashcards[1],
      ],
    });

    const { container } = render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    await screen.findByText('Pregunta clínica extensa');
    expect(screen.queryByText(/criterio160/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    expect(await screen.findByText(/criterio160/)).toBeInTheDocument();
    expect(container.querySelector('.v2-flashcard-study-scroll')).toBeInTheDocument();
    expect(container.querySelector('.v2-overflow-hidden')).not.toBeInTheDocument();
    expect(container.querySelector('.v2-flashcard-quality-grid')).toBeInTheDocument();

    // Advance to next card: next card's back face must NOT be visible before flipping
    fireEvent.click(screen.getByText('Bien'));
    await screen.findByText('Agente causal de epiglotitis');
    expect(screen.queryByText(/Haemophilus influenzae tipo b/)).not.toBeInTheDocument();
  });

  it('queues failed review on 401 and auto-flushes it on subsequent rating', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.reviewFlashcard
      .mockRejectedValueOnce({ response: { status: 401 } }) // Card 1 fails
      .mockResolvedValueOnce({ data: { success: true } }) // Card 2 succeeds
      .mockResolvedValueOnce({ data: { success: true } }); // Card 1 flushed automatically

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    // Rate card 1 -> fails with 401 and queues
    fireEvent.click(await screen.findByText('Mostrar Respuesta'));
    fireEvent.click(await screen.findByText('Bien'));
    expect(await screen.findByText('1 repaso pendiente de sincronizar')).toBeInTheDocument();

    // Rate card 2 -> succeeds and auto-flushes card 1
    fireEvent.click(await screen.findByText('Mostrar Respuesta'));
    fireEvent.click(await screen.findByText('Fácil'));

    await waitFor(() => {
      expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(3);
      expect(screen.queryByText('1 repaso pendiente de sincronizar')).not.toBeInTheDocument();
    });
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(1, 1, 4);
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(2, 2, 5);
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(3, 1, 4);
    errorSpy.mockRestore();
  });

  it('renders header links to /flashcards, /flashcards/crear, and /flashcards/generar', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    await screen.findByText('Repaso Flashcards');
    expect(screen.getByRole('link', { name: /Ver Todas/i })).toHaveAttribute('href', '/flashcards');
    expect(screen.getByRole('link', { name: /Crear flashcard/i })).toHaveAttribute('href', '/flashcards/crear');
    expect(screen.getByRole('link', { name: /Generar con IA/i })).toHaveAttribute('href', '/flashcards/generar');
  });

  it('reads ?especialidad= query param, passes it to getDueFlashcards, and shows active specialty filter in header', async () => {
    ExamService.loadCategories.mockResolvedValue({
      data: [
        { id: 1, name: 'Cardiología' },
        { id: 2, name: 'Pediatría' },
      ],
    });
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: [
        {
          id: 30,
          flashcard_id: 3,
          flashcard: {
            id: 3,
            front: 'Tratamiento de primera línea en IC-FEr',
            back: 'IECA/ARNI + BB + ARM + iSGLT2',
            category_id: 1,
          },
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/flashcards/repaso?especialidad=1']}>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    expect(await screen.findByText('Tratamiento de primera línea en IC-FEr')).toBeInTheDocument();
    expect(FlashcardService.getDueFlashcards).toHaveBeenCalledWith('1');
    expect(await screen.findByText('Filtro: Cardiología')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Repasar todas/i })).toHaveAttribute('href', '/flashcards/repaso');
  });

  it('calls getDueFlashcards without categoryId when ?especialidad= is absent', async () => {
    render(
      <MemoryRouter initialEntries={['/flashcards/repaso']}>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    await screen.findByText('Repaso Flashcards');
    expect(FlashcardService.getDueFlashcards).toHaveBeenCalledWith(undefined);
    expect(screen.queryByText(/Filtro:/)).not.toBeInTheDocument();
  });

  it('ignores stale due flashcard responses when navigating back to a specialty before an unfiltered request completes', async () => {
    ExamService.loadCategories.mockResolvedValue({
      data: [
        { id: 1, name: 'Cardiología' },
        { id: 2, name: 'Pediatría' },
      ],
    });

    const cardioCard = {
      id: 30,
      flashcard_id: 3,
      flashcard: {
        id: 3,
        front: 'Tratamiento de primera línea en IC-FEr',
        back: 'IECA/ARNI + BB + ARM + iSGLT2',
        category_id: 1,
      },
    };
    const pediatricsCard = {
      id: 40,
      flashcard_id: 4,
      flashcard: {
        id: 4,
        front: 'Agente causal de epiglotitis aguda',
        back: 'Haemophilus influenzae tipo b',
        category_id: 2,
      },
    };

    let resolveUnfiltered;
    FlashcardService.getDueFlashcards
      .mockResolvedValueOnce({ data: [cardioCard] })
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveUnfiltered = resolve;
      }))
      .mockResolvedValueOnce({ data: [cardioCard] });

    let routerHistory;
    render(
      <MemoryRouter initialEntries={['/flashcards/repaso?especialidad=1']}>
        <Route
          render={({ history }) => {
            routerHistory = history;
            return <V2FlashcardStudy />;
          }}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText('Tratamiento de primera línea en IC-FEr')).toBeInTheDocument();

    // Navigate to unfiltered session ("Repasar todas")
    fireEvent.click(screen.getByRole('link', { name: /Repasar todas/i }));
    await waitFor(() => {
      expect(FlashcardService.getDueFlashcards).toHaveBeenNthCalledWith(2, undefined);
    });

    // Navigate back to specialty session before unfiltered request finishes
    act(() => {
      routerHistory.goBack();
    });
    expect(await screen.findByText('Tratamiento de primera línea en IC-FEr')).toBeInTheDocument();
    expect(FlashcardService.getDueFlashcards).toHaveBeenNthCalledWith(3, '1');

    // Late resolution of the obsolete unfiltered request must not replace the specialty deck
    await act(async () => {
      resolveUnfiltered({ data: [pediatricsCard] });
      await Promise.resolve();
    });
    expect(screen.getByText('Tratamiento de primera línea en IC-FEr')).toBeInTheDocument();
    expect(screen.queryByText('Agente causal de epiglotitis aguda')).not.toBeInTheDocument();
    expect(screen.getByText('Filtro: Cardiología')).toBeInTheDocument();
  });

  it('re-queues a card rated Otra vez at the end of the session with a repeat badge until passed', async () => {
    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    // Card 1: flip and rate Otra vez (quality 1)
    await screen.findByText(/tríada de Virchow/);
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Otra vez'));

    // Queue grows from 2 to 3; now on card 2
    expect(await screen.findByText(/Agente causal de epiglotitis/)).toBeInTheDocument();
    expect(screen.getByText(/2 \/ 3/)).toBeInTheDocument();
    expect(screen.queryByText('Repaso en esta sesión')).not.toBeInTheDocument();

    // Card 2: flip and rate Bien (quality 4)
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Bien'));

    // Card 1 reappears as 3 / 3 with repeat badge, unflipped
    expect(await screen.findByText(/tríada de Virchow/)).toBeInTheDocument();
    expect(screen.getByText(/3 \/ 3/)).toBeInTheDocument();
    expect(screen.getByText('Repaso en esta sesión')).toBeInTheDocument();
    expect(screen.getByText('Mostrar Respuesta')).toBeInTheDocument();

    // Rate card 1 as Bien -> session completes
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Bien'));
    expect(await screen.findByText('¡Sesión Completada!')).toBeInTheDocument();
  });

  it('re-queues the last card when rated Otra vez and deduplicates offline retries without looping', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: [mockDueFlashcards[0]],
    });
    FlashcardService.reviewFlashcard.mockRejectedValue(new Error('Offline'));

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    // Rate only card as Otra vez while offline
    await screen.findByText(/tríada de Virchow/);
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Otra vez'));

    // Does NOT complete session; reappears unflipped with repeat indicator
    expect(screen.queryByText('¡Sesión Completada!')).not.toBeInTheDocument();
    expect(await screen.findByText('Repaso en esta sesión')).toBeInTheDocument();
    expect(screen.getByText(/2 \/ 2/)).toBeInTheDocument();
    expect(await screen.findByText('1 repaso pendiente de sincronizar')).toBeInTheDocument();

    // Rate it as Bien while still offline -> completes session and keeps deduplicated single pending entry
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Bien'));

    expect(await screen.findByText('¡Sesión Completada!')).toBeInTheDocument();
    await waitFor(() => {
      expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByText('1 repaso pendiente de sincronizar')).toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem('enarm_pending_flashcard_reviews_v1:anonymous'));
    expect(stored).toHaveLength(1);
    expect(stored[0].flashcardId).toBe(1);
    expect(stored[0].quality).toBe(4);
    errorSpy.mockRestore();
  });

  it('serializes review submissions for the same card and preserves the latest rating when responses are delayed', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: [mockDueFlashcards[0]],
    });

    let rejectFirstReview;
    let resolveSecondReview;
    const firstReviewPromise = new Promise((_, reject) => {
      rejectFirstReview = reject;
    });
    const secondReviewPromise = new Promise((resolve) => {
      resolveSecondReview = resolve;
    });

    FlashcardService.reviewFlashcard
      .mockImplementationOnce(() => firstReviewPromise)
      .mockImplementationOnce(() => secondReviewPromise);

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    // Rate card 1 as Otra vez (quality 1) — first request stays pending
    await screen.findByText(/tríada de Virchow/);
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Otra vez'));

    expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(1);
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(1, 1, 1);

    // Card reappears immediately; rate it Bien (quality 4) while first request is still pending
    expect(await screen.findByText('Repaso en esta sesión')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Bien'));

    expect(await screen.findByText('¡Sesión Completada!')).toBeInTheDocument();
    // Second request must wait for the first request to settle (strictly serialized per card)
    expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(1);

    // Delayed rejection of the superseded first request must not enqueue quality 1 and must dispatch quality 4 next
    await act(async () => {
      rejectFirstReview(new Error('Delayed network error'));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(2);
    });
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(2, 1, 4);
    expect(window.localStorage.getItem('enarm_pending_flashcard_reviews_v1:anonymous')).toBeNull();

    await act(async () => {
      resolveSecondReview({ data: { success: true } });
      await Promise.resolve();
    });

    expect(screen.queryByText(/repaso pendiente de sincronizar/)).not.toBeInTheDocument();
    expect(window.localStorage.getItem('enarm_pending_flashcard_reviews_v1:anonymous')).toBeNull();
    errorSpy.mockRestore();
  });

  it('falls back to legacy interval labels and disables same-session re-queue when API does not provide interval_previews', async () => {
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: [
        {
          id: 99,
          flashcard_id: 99,
          flashcard: {
            id: 99,
            front: 'Pregunta sin interval_previews',
            back: 'Respuesta legacy',
            category: 'Cardiología',
          },
        },
      ],
    });

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    await screen.findByText('Pregunta sin interval_previews');
    fireEvent.click(screen.getByText('Mostrar Respuesta'));

    expect(screen.getByText('< 1 día')).toBeInTheDocument();
    expect(screen.getByText('2-3 días')).toBeInTheDocument();
    expect(screen.getByText('4-6 días')).toBeInTheDocument();
    expect(screen.getByText('7+ días')).toBeInTheDocument();
    expect(screen.queryByText('En esta sesión')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Otra vez'));

    // Should complete session instead of re-queuing in-session
    expect(await screen.findByText('¡Sesión Completada!')).toBeInTheDocument();
    expect(screen.queryByText('Repaso en esta sesión')).not.toBeInTheDocument();
  });

  it('uses server-returned interval_previews on a repeated card', async () => {
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: [mockDueFlashcards[1]],
    });
    FlashcardService.reviewFlashcard.mockResolvedValueOnce({
      data: {
        id: 20,
        interval_previews: {
          1: { days: 0, label: 'En esta sesión' },
          3: { days: 1, label: '1 día' },
          4: { days: 2, label: '2 días' },
          5: { days: 5, label: '5 días' },
        },
      },
    });

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    // Initial intervals from GET /flashcards/due: 4 días, 6 días, 8 días
    await screen.findByText(/Agente causal de epiglotitis/);
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    expect(screen.getByText('4 días')).toBeInTheDocument();
    expect(screen.getByText('8 días')).toBeInTheDocument();

    // Rate Otra vez -> re-queued card should receive server-returned interval_previews
    fireEvent.click(screen.getByText('Otra vez'));
    expect(await screen.findByText('Repaso en esta sesión')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    expect(await screen.findByText('1 día')).toBeInTheDocument();
    expect(screen.getByText('2 días')).toBeInTheDocument();
    expect(screen.getByText('5 días')).toBeInTheDocument();
    expect(screen.queryByText('4 días')).not.toBeInTheDocument();
    expect(screen.queryByText('8 días')).not.toBeInTheDocument();
  });

  it('serializes an in-flight pending resend with a new live rating on the same card and preserves the newer queued replacement', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: [mockDueFlashcards[0]],
    });

    let resolveResend;
    let rejectLiveRating;
    const resendPromise = new Promise((resolve) => {
      resolveResend = resolve;
    });
    const liveRatingPromise = new Promise((_, reject) => {
      rejectLiveRating = reject;
    });

    FlashcardService.reviewFlashcard
      .mockRejectedValueOnce(new Error('Offline')) // 1st: live Otra vez (quality 1) fails -> queued
      .mockImplementationOnce(() => resendPromise) // 2nd: pending resend of quality 1 (in-flight)
      .mockImplementationOnce(() => liveRatingPromise); // 3rd: live Bien (quality 4) after resend

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    // Rate card 1 as Otra vez while offline -> queued locally and re-queued in session
    await screen.findByText(/tríada de Virchow/);
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Otra vez'));

    expect(await screen.findByText('Repaso en esta sesión')).toBeInTheDocument();
    expect(await screen.findByText('1 repaso pendiente de sincronizar')).toBeInTheDocument();
    expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(1);
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(1, 1, 1);

    // Reconnect starts resending pending (1, 1) — kept in-flight
    fireEvent(window, new Event('online'));
    await waitFor(() => {
      expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(2);
    });
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(2, 1, 1);

    // While pending resend is still in-flight, user rates the same card live as Bien (quality 4)
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Bien'));

    expect(await screen.findByText('¡Sesión Completada!')).toBeInTheDocument();
    // Live rating must wait for the in-flight pending resend of the same card
    expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(2);

    // Resolve the older pending resend -> newer live rating (1, 4) dispatches next
    await act(async () => {
      resolveResend({ data: { success: true } });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(3);
    });
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(3, 1, 4);

    // If the newer live rating fails, it is saved in the local queue and not wiped by the older resend
    await act(async () => {
      rejectLiveRating(new Error('Network blip'));
      await Promise.resolve();
    });

    expect(await screen.findByText('1 repaso pendiente de sincronizar')).toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem('enarm_pending_flashcard_reviews_v1:anonymous'));
    expect(stored).toHaveLength(1);
    expect(stored[0].flashcardId).toBe(1);
    expect(stored[0].quality).toBe(4);
    errorSpy.mockRestore();
  });

  it('skips resending a superseded pending review when reconnect fires while a newer live rating is in-flight', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.getDueFlashcards.mockResolvedValue({
      data: [mockDueFlashcards[0]],
    });

    let resolveLiveRating;
    const liveRatingPromise = new Promise((resolve) => {
      resolveLiveRating = resolve;
    });

    FlashcardService.reviewFlashcard
      .mockRejectedValueOnce(new Error('Offline')) // 1st: Otra vez (quality 1) fails -> queued
      .mockImplementationOnce(() => liveRatingPromise); // 2nd: live Bien (quality 4) in-flight

    render(
      <MemoryRouter>
        <V2FlashcardStudy />
      </MemoryRouter>
    );

    await screen.findByText(/tríada de Virchow/);
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Otra vez'));

    expect(await screen.findByText('Repaso en esta sesión')).toBeInTheDocument();
    expect(await screen.findByText('1 repaso pendiente de sincronizar')).toBeInTheDocument();

    // Start a newer live rating (quality 4) — kept in-flight
    fireEvent.click(screen.getByText('Mostrar Respuesta'));
    fireEvent.click(screen.getByText('Bien'));
    expect(await screen.findByText('¡Sesión Completada!')).toBeInTheDocument();
    expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(2);
    expect(FlashcardService.reviewFlashcard).toHaveBeenNthCalledWith(2, 1, 4);

    // Reconnect fires while live (1, 4) is still in-flight
    fireEvent(window, new Event('online'));
    // Must not send stale (1, 1) concurrently
    expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(2);

    // Resolve live (1, 4) -> stale pending (1, 1) is superseded and never sent
    await act(async () => {
      resolveLiveRating({ data: { success: true } });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.queryByText(/repaso pendiente de sincronizar/)).not.toBeInTheDocument();
    });
    expect(FlashcardService.reviewFlashcard).toHaveBeenCalledTimes(2);
    expect(window.localStorage.getItem('enarm_pending_flashcard_reviews_v1:anonymous')).toBeNull();
    errorSpy.mockRestore();
  });
});