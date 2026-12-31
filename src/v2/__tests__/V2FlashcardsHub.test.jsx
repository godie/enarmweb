import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import V2FlashcardsHub from '../pages/V2FlashcardsHub';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';
import Auth from '../../modules/Auth';

vi.mock('../../services/FlashcardService', () => ({
  default: {
    getFlashcards: vi.fn(),
    getDueSummary: vi.fn(),
    getDueFlashcards: vi.fn(),
    enrollFlashcard: vi.fn(),
    enrollDeck: vi.fn(),
  },
}));

vi.mock('../../services/ExamService', () => ({
  default: {
    loadCategories: vi.fn(),
  },
}));

vi.mock('../../modules/Auth', () => ({
  default: {
    getUserInfo: vi.fn(),
  },
}));

const mockCategories = [
  { id: 1, name: 'Cardiología' },
  { id: 2, name: 'Pediatría' },
  { id: 3, name: 'Neurología' },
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
  {
    id: 103,
    front: '¿Qué escala evalúa el déficit neurológico agudo?',
    back: 'NIHSS.',
    category_id: 3,
    status: 'published',
  },
];

const buildPaginatedMock = (catalog) => (options = {}) => {
  const page = Number(options.page || 1);
  const perPage = Number(options.per_page || 24);
  let filtered = [...catalog];

  if (options.uncategorized_only) {
    filtered = filtered.filter((card) => card.category_id === null || card.category_id === undefined);
  } else if (options.category_id) {
    filtered = filtered.filter((card) => String(card.category_id) === String(options.category_id));
  } else if (Array.isArray(options.category_ids) && options.category_ids.length > 0) {
    const idSet = new Set(options.category_ids.map(String));
    filtered = filtered.filter((card) => (
      (card.category_id !== null && card.category_id !== undefined && idSet.has(String(card.category_id)))
      || (options.include_uncategorized && (card.category_id === null || card.category_id === undefined))
    ));
  }

  const start = (page - 1) * perPage;
  const slice = filtered.slice(start, start + perPage);
  const uncategorizedCount = catalog.filter((card) => card.category_id === null || card.category_id === undefined).length;

  return Promise.resolve({
    data: {
      current_page: page,
      per_page: perPage,
      total_entries: filtered.length,
      uncategorized_count: uncategorizedCount,
      flashcards: slice,
    },
  });
};

const STORAGE_PREFIX = 'enarm_flashcard_hub_specialties_v1';

const renderPage = (initialEntry = '/flashcards') => render(
  <MemoryRouter initialEntries={[initialEntry]}>
    <V2FlashcardsHub />
  </MemoryRouter>
);

describe('V2FlashcardsHub', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      preferences: { specialties: [1, 2], priority_category_id: 1 },
    });
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    FlashcardService.getFlashcards.mockImplementation(buildPaginatedMock(mockAllFlashcards));
    FlashcardService.getDueSummary.mockResolvedValue({
      data: { total_due: 1, by_category: { '1': 1 } },
    });
    FlashcardService.enrollFlashcard.mockResolvedValue({ data: { enrolled: true, review_status: 'new' } });
    FlashcardService.enrollDeck.mockResolvedValue({ data: { enrolled_count: 1, remaining_unenrolled_count: 0 } });
  });

  it('loads visible flashcards, due summary once on mount, and authoring/study links without calling getDueFlashcards', async () => {
    renderPage();

    expect(await screen.findByText('¿Cuáles son los criterios mayores de Framingham?')).toBeInTheDocument();
    expect(screen.getByText('Agente causal de epiglotitis aguda')).toBeInTheDocument();
    expect(await screen.findByText('1 flashcard pendiente para hoy')).toBeInTheDocument();
    expect(FlashcardService.getDueSummary).toHaveBeenCalledTimes(1);
    expect(FlashcardService.getDueFlashcards).not.toHaveBeenCalled();

    const studyLink = screen.getByRole('link', { name: /Repasar pendientes/i });
    expect(studyLink).toHaveAttribute('href', '/flashcards/repaso');

    const createLink = screen.getByRole('link', { name: /Crear o generar/i });
    expect(createLink).toHaveAttribute('href', '/flashcards/crear');
  });

  it('shows only configured specialties by default and requests paginated specialty-filtered slice', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      preferences: { specialties: [1], priority_category_id: 1 },
    });

    renderPage();

    expect(await screen.findByText('¿Cuáles son los criterios mayores de Framingham?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cardiología' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pediatría' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Neurología' })).not.toBeInTheDocument();
    expect(screen.queryByText('Agente causal de epiglotitis aguda')).not.toBeInTheDocument();
    expect(screen.queryByText('¿Qué escala evalúa el déficit neurológico agudo?')).not.toBeInTheDocument();
    expect(FlashcardService.getFlashcards).toHaveBeenCalledWith({
      category_ids: ['1'],
      include_uncategorized: true,
      page: 1,
      per_page: 24,
    });

    await waitFor(() => {
      expect(JSON.parse(window.localStorage.getItem(`${STORAGE_PREFIX}:7`))).toEqual(['1']);
    });
  });

  it('includes uncategorized (category_id: null) cards under Todas and exposes a General filter chip', async () => {
    const legacyCard = {
      id: 201,
      front: '¿Qué criterios confirman cetoacidosis diabética?',
      back: 'Glucosa > 250 mg/dL, pH < 7.30, HCO3 < 18 mEq/L y cetonemia.',
      category_id: null,
      status: 'waiting_approval',
    };
    FlashcardService.getFlashcards.mockImplementation(
      buildPaginatedMock([...mockAllFlashcards, legacyCard])
    );

    renderPage();

    expect(await screen.findByText('¿Qué criterios confirman cetoacidosis diabética?')).toBeInTheDocument();
    expect(screen.getByText('¿Cuáles son los criterios mayores de Framingham?')).toBeInTheDocument();
    expect(screen.getByText('En revisión')).toBeInTheDocument();

    const generalChip = screen.getByRole('button', { name: 'General (1)' });
    expect(generalChip).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(generalChip);
    await waitFor(() => {
      expect(FlashcardService.getFlashcards).toHaveBeenCalledWith({
        uncategorized_only: true,
        page: 1,
        per_page: 24,
      });
    });
    expect(generalChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('¿Qué criterios confirman cetoacidosis diabética?')).toBeInTheDocument();
    expect(screen.queryByText('¿Cuáles son los criterios mayores de Framingham?')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));
    await waitFor(() => {
      expect(FlashcardService.getFlashcards).toHaveBeenCalledWith({
        category_id: '1',
        page: 1,
        per_page: 24,
      });
    });
    expect(screen.getByRole('button', { name: 'General (1)' })).toBeInTheDocument();
  });

  it('pre-selects specialty from ?especialidad query parameter', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      preferences: { specialties: [1], priority_category_id: 1 },
    });

    renderPage('/flashcards?especialidad=3');

    expect(await screen.findByText('¿Qué escala evalúa el déficit neurológico agudo?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Neurología' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('searches and adds another specialty, updates the deck, and persists it for the user', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      preferences: { specialties: [1], priority_category_id: 1 },
    });

    renderPage();
    await screen.findByText('¿Cuáles son los criterios mayores de Framingham?');
    expect(screen.queryByRole('button', { name: 'Pediatría' })).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Buscar y agregar especialidad');
    fireEvent.change(searchInput, { target: { value: 'Pedia' } });
    expect(await screen.findByRole('button', { name: 'Agregar Pediatría' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agregar Cardiología' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Agregar Pediatría' }));

    expect(await screen.findByRole('button', { name: 'Pediatría' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cardiología' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      expect(screen.getByText('Agente causal de epiglotitis aguda')).toBeInTheDocument();
    });
    expect(screen.getByText('¿Cuáles son los criterios mayores de Framingham?')).toBeInTheDocument();
    expect(screen.queryByText('¿Qué escala evalúa el déficit neurológico agudo?')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(JSON.parse(window.localStorage.getItem(`${STORAGE_PREFIX}:7`))).toEqual(['1', '2']);
    });
  });

  it('restores persisted specialties per user id instead of profile defaults', async () => {
    window.localStorage.setItem(`${STORAGE_PREFIX}:7`, JSON.stringify(['2']));
    window.localStorage.setItem(`${STORAGE_PREFIX}:8`, JSON.stringify(['1']));

    renderPage();

    expect(await screen.findByRole('button', { name: 'Pediatría' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cardiología' })).not.toBeInTheDocument();
    expect(await screen.findByText('Agente causal de epiglotitis aguda')).toBeInTheDocument();
    expect(screen.queryByText('¿Cuáles son los criterios mayores de Framingham?')).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(`${STORAGE_PREFIX}:7`))).toEqual(['2']);
    expect(JSON.parse(window.localStorage.getItem(`${STORAGE_PREFIX}:8`))).toEqual(['1']);
  });

  it('shows an honest prompt and search when the user has no configured specialties', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 7, preferences: {} });

    renderPage();

    expect(await screen.findByText('Elige tus especialidades para ver flashcards')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Buscar y agregar especialidad')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cardiología' })).not.toBeInTheDocument();
    expect(FlashcardService.getFlashcards).not.toHaveBeenCalled();
  });

  it('filters flashcards by specialty and reuses cached filter slices without duplicate catalog requests', async () => {
    renderPage();

    await screen.findByText('Agente causal de epiglotitis aguda');
    expect(FlashcardService.getFlashcards).toHaveBeenCalledTimes(1);

    const cardioChip = await screen.findByRole('button', { name: 'Cardiología' });
    fireEvent.click(cardioChip);

    await waitFor(() => {
      expect(FlashcardService.getFlashcards).toHaveBeenCalledWith({
        category_id: '1',
        page: 1,
        per_page: 24,
      });
    });
    expect(FlashcardService.getFlashcards).toHaveBeenCalledTimes(2);
    expect(screen.getByText('¿Cuáles son los criterios mayores de Framingham?')).toBeInTheDocument();
    expect(screen.queryByText('Agente causal de epiglotitis aguda')).not.toBeInTheDocument();

    // Switch back to Todas: served from cache without a new request
    fireEvent.click(screen.getByRole('button', { name: 'Todas' }));
    expect(await screen.findByText('Agente causal de epiglotitis aguda')).toBeInTheDocument();
    expect(FlashcardService.getFlashcards).toHaveBeenCalledTimes(2);

    // Switch back to Cardiología: also served from cache without a new request
    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));
    await waitFor(() => {
      expect(screen.queryByText('Agente causal de epiglotitis aguda')).not.toBeInTheDocument();
    });
    expect(FlashcardService.getFlashcards).toHaveBeenCalledTimes(2);
  });

  it('caps initial DOM cards to page size and appends subsequent pages on load-more click', async () => {
    const manyCards = Array.from({ length: 30 }, (_, index) => ({
      id: index + 1,
      front: `Pregunta paginada ${index + 1}`,
      back: `Respuesta paginada ${index + 1}`,
      category_id: 1,
      status: 'published',
    }));
    FlashcardService.getFlashcards.mockImplementation(buildPaginatedMock(manyCards));

    const { container } = renderPage();

    expect(await screen.findByText('Pregunta paginada 1')).toBeInTheDocument();
    expect(container.querySelectorAll('article').length).toBe(24);
    expect(screen.getByText('Mostrando 24 de 30 flashcards')).toBeInTheDocument();
    expect(screen.queryByText('Pregunta paginada 25')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cargar más flashcards/i }));

    expect(await screen.findByText('Pregunta paginada 25')).toBeInTheDocument();
    expect(screen.getByText('Pregunta paginada 30')).toBeInTheDocument();
    expect(container.querySelectorAll('article').length).toBe(30);
    expect(screen.queryByRole('button', { name: /Cargar más flashcards/i })).not.toBeInTheDocument();
    expect(FlashcardService.getFlashcards).toHaveBeenLastCalledWith({
      category_ids: ['1', '2'],
      include_uncategorized: true,
      page: 2,
      per_page: 24,
    });
  });

  it('toggles answer visibility on individual cards without edit/delete actions', async () => {
    renderPage();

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
      .mockImplementationOnce(buildPaginatedMock(mockAllFlashcards));

    renderPage();

    await screen.findByText('No se pudieron cargar las flashcards');
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));

    await screen.findByText('¿Cuáles son los criterios mayores de Framingham?');
    expect(FlashcardService.getFlashcards).toHaveBeenCalledTimes(2);
    expect(errorSpy).toHaveBeenCalledWith('Error loading flashcards hub:', { status: 500 });
    errorSpy.mockRestore();
  });

  it('removes a specialty chip inline, persists removal, and resets active filter to Todas when removing the active chip', async () => {
    renderPage();

    await screen.findByText('¿Cuáles son los criterios mayores de Framingham?');

    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cardiología' })).toHaveAttribute('aria-pressed', 'true');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Quitar Cardiología' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Cardiología' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Pediatría' })).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(`${STORAGE_PREFIX}:7`))).toEqual(['2']);
    expect(screen.getByRole('button', { name: /Restablecer desde perfil/i })).toBeInTheDocument();
  });

  it('shows Restablecer desde perfil when hub chips diverge and restores profile specialties in one click', async () => {
    window.localStorage.setItem(`${STORAGE_PREFIX}:7`, JSON.stringify(['3']));

    renderPage();

    expect(await screen.findByRole('button', { name: 'Neurología' })).toBeInTheDocument();
    const resetButton = screen.getByRole('button', { name: /Restablecer desde perfil/i });
    fireEvent.click(resetButton);

    expect(await screen.findByRole('button', { name: 'Cardiología' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pediatría' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Neurología' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Restablecer desde perfil/i })).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(`${STORAGE_PREFIX}:7`))).toEqual(['1', '2']);
  });

  it('treats ?especialidad= deep link as a removable chip without locking it permanently', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      preferences: { specialties: [1], priority_category_id: 1 },
    });

    renderPage('/flashcards?especialidad=3');

    expect(await screen.findByRole('button', { name: 'Neurología' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Neurología' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Neurología' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Cardiología' })).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(`${STORAGE_PREFIX}:7`))).toEqual(['1']);
  });

  it('derives scoped due count from due summary on specialty chip click with zero getDueFlashcards calls', async () => {
    FlashcardService.getDueSummary.mockResolvedValue({
      data: { total_due: 4, by_category: { '1': 2, '2': 1 } },
    });

    renderPage();

    expect(await screen.findByText('4 flashcards pendientes para hoy')).toBeInTheDocument();
    expect(FlashcardService.getDueSummary).toHaveBeenCalledTimes(1);

    fireEvent.click(await screen.findByRole('button', { name: 'Cardiología' }));

    expect(await screen.findByText('2 flashcards pendientes en Cardiología')).toBeInTheDocument();
    expect(FlashcardService.getDueSummary).toHaveBeenCalledTimes(1);
    expect(FlashcardService.getDueFlashcards).not.toHaveBeenCalled();

    const primaryLink = screen.getByRole('link', { name: /Repasar Cardiología/i });
    expect(primaryLink).toHaveAttribute('href', '/flashcards/repaso?especialidad=1');

    const secondaryLink = screen.getByRole('link', { name: /Repasar todas \(4\)/i });
    expect(secondaryLink).toHaveAttribute('href', '/flashcards/repaso');
  });

  it('clears matching ?especialidad= query param when removing a deep-linked specialty so reload keeps it removed', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      preferences: { specialties: [1], priority_category_id: 1 },
    });

    let currentLocation;
    const { unmount } = render(
      <MemoryRouter initialEntries={['/flashcards?especialidad=3']}>
        <Route
          render={({ location }) => {
            currentLocation = location;
            return <V2FlashcardsHub />;
          }}
        />
      </MemoryRouter>
    );

    expect(await screen.findByRole('button', { name: 'Neurología' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Neurología' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Neurología' })).not.toBeInTheDocument();
      expect(currentLocation.search).toBe('');
    });
    expect(JSON.parse(window.localStorage.getItem(`${STORAGE_PREFIX}:7`))).toEqual(['1']);

    unmount();
    renderPage(`${currentLocation.pathname}${currentLocation.search}`);

    expect(await screen.findByRole('button', { name: 'Cardiología' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Neurología' })).not.toBeInTheDocument();
  });

  it('clears ?especialidad= query param when Restablecer desde perfil drops the deep-linked specialty while preserving other params', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      preferences: { specialties: [1], priority_category_id: 1 },
    });

    let currentLocation;
    const { unmount } = render(
      <MemoryRouter initialEntries={['/flashcards?especialidad=3&vista=compacta']}>
        <Route
          render={({ location }) => {
            currentLocation = location;
            return <V2FlashcardsHub />;
          }}
        />
      </MemoryRouter>
    );

    expect(await screen.findByRole('button', { name: 'Neurología' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Restablecer desde perfil/i }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Neurología' })).not.toBeInTheDocument();
      expect(currentLocation.search).toBe('?vista=compacta');
    });
    expect(JSON.parse(window.localStorage.getItem(`${STORAGE_PREFIX}:7`))).toEqual(['1']);

    unmount();
    renderPage(`${currentLocation.pathname}${currentLocation.search}`);

    expect(await screen.findByRole('button', { name: 'Cardiología' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Neurología' })).not.toBeInTheDocument();
  });

  it('enrolls an individual published card, updates button to En tu repaso, and refreshes due summary', async () => {
    const cardsWithEnrollment = [
      { ...mockAllFlashcards[0], enrolled: true, review_status: 'reviewing' },
      { ...mockAllFlashcards[1], enrolled: false, review_status: null },
    ];
    FlashcardService.getFlashcards.mockImplementation(buildPaginatedMock(cardsWithEnrollment));
    FlashcardService.getDueSummary
      .mockResolvedValueOnce({ data: { total_due: 1, by_category: { '1': 1 } } })
      .mockResolvedValueOnce({ data: { total_due: 2, by_category: { '1': 1, '2': 1 } } });

    renderPage();

    expect(await screen.findByText('1 flashcard pendiente para hoy')).toBeInTheDocument();
    expect(await screen.findByText('En tu repaso')).toBeInTheDocument();

    const enrollBtn = screen.getByRole('button', { name: '+ Agregar al repaso' });
    fireEvent.click(enrollBtn);

    await waitFor(() => {
      expect(FlashcardService.enrollFlashcard).toHaveBeenCalledWith(102);
    });
    expect(await screen.findByText('2 flashcards pendientes para hoy')).toBeInTheDocument();
    expect(screen.getAllByText('En tu repaso')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: '+ Agregar al repaso' })).not.toBeInTheDocument();
    expect(FlashcardService.getDueFlashcards).not.toHaveBeenCalled();
  });

  it('shows specialty deck enrollment bar when filtering a specialty with unenrolled cards and bulk enrolls them', async () => {
    const cardioCards = [
      { ...mockAllFlashcards[0], enrolled: true, review_status: 'new' },
      {
        id: 104,
        front: '¿Hallazgo ECG característico de pericarditis aguda?',
        back: 'Elevación difusa cóncava del ST y descenso del PR.',
        category_id: 1,
        status: 'published',
        enrolled: false,
        review_status: null,
      },
      {
        id: 105,
        front: '¿Antiarrítmico de elección en FA sin cardiopatía estructural?',
        back: 'Flecainida o propafenona.',
        category_id: 1,
        status: 'published',
        enrolled: false,
        review_status: null,
      },
    ];
    FlashcardService.getFlashcards.mockImplementation(
      buildPaginatedMock([...cardioCards, { ...mockAllFlashcards[1], enrolled: false }])
    );

    let deckEnrolled = false;
    FlashcardService.enrollDeck.mockImplementation(() => {
      deckEnrolled = true;
      return Promise.resolve({ data: { enrolled_count: 2, remaining_unenrolled_count: 0 } });
    });
    FlashcardService.getDueSummary.mockImplementation(() => Promise.resolve({
      data: deckEnrolled
        ? { total_due: 3, by_category: { '1': 3 } }
        : { total_due: 1, by_category: { '1': 1 } },
    }));

    renderPage();

    await screen.findByText('¿Cuáles son los criterios mayores de Framingham?');
    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));

    expect(await screen.findByText('2 tarjetas publicadas de Cardiología aún no están en tu repaso')).toBeInTheDocument();
    expect(await screen.findByText('1 flashcard pendiente en Cardiología')).toBeInTheDocument();

    const bulkBtn = screen.getByRole('button', { name: '+ Agregar 2 al repaso' });
    fireEvent.click(bulkBtn);

    await waitFor(() => {
      expect(FlashcardService.enrollDeck).toHaveBeenCalledWith('1');
    });

    expect(await screen.findByText('3 flashcards pendientes en Cardiología')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /\+ Agregar \d+ al repaso/ })).not.toBeInTheDocument();
    expect(screen.getAllByText('En tu repaso')).toHaveLength(3);
    expect(FlashcardService.getDueFlashcards).not.toHaveBeenCalled();
  });

  it('shows an error alert when single-card enrollment fails without falsely marking the card enrolled', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    FlashcardService.getFlashcards.mockImplementation(
      buildPaginatedMock([{ ...mockAllFlashcards[0], enrolled: false, review_status: null }])
    );
    FlashcardService.enrollFlashcard.mockRejectedValueOnce({ response: { status: 500 } });

    renderPage();

    const enrollBtn = await screen.findByRole('button', { name: '+ Agregar al repaso' });
    fireEvent.click(enrollBtn);

    expect(await screen.findByText('No se pudo agregar la flashcard a tu repaso. Inténtalo de nuevo.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Agregar al repaso' })).toBeInTheDocument();
    errorSpy.mockRestore();
  });

  it('does not overwrite the new specialty catalog or scoped due count when switching specialties during deck enrollment', async () => {
    const cardioCards = [
      { ...mockAllFlashcards[0], enrolled: false, review_status: null },
    ];
    const pediaCards = [
      { ...mockAllFlashcards[1], enrolled: true, review_status: 'reviewing' },
    ];

    FlashcardService.getFlashcards.mockImplementation(
      buildPaginatedMock([...cardioCards, ...pediaCards])
    );

    FlashcardService.getDueSummary.mockResolvedValue({
      data: { total_due: 3, by_category: { '1': 1, '2': 2 } },
    });

    let resolveEnrollDeck;
    FlashcardService.enrollDeck.mockImplementationOnce(() => new Promise((resolve) => {
      resolveEnrollDeck = resolve;
    }));

    renderPage();

    await screen.findByText('¿Cuáles son los criterios mayores de Framingham?');
    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));
    expect(await screen.findByText('1 flashcard pendiente en Cardiología')).toBeInTheDocument();

    // Start deck enrollment in Cardiología
    fireEvent.click(screen.getByRole('button', { name: '+ Agregar 1 al repaso' }));
    expect(FlashcardService.enrollDeck).toHaveBeenCalledWith('1');

    // Switch to Pediatría while Cardiología enrollment is still in flight
    fireEvent.click(screen.getByRole('button', { name: 'Pediatría' }));
    expect(await screen.findByText('Agente causal de epiglotitis aguda')).toBeInTheDocument();
    expect(await screen.findByText('2 flashcards pendientes en Pediatría')).toBeInTheDocument();

    const getFlashcardsCallsBeforeResolve = FlashcardService.getFlashcards.mock.calls.length;

    // Resolve Cardiología deck enrollment with remaining_unenrolled_count > 0
    resolveEnrollDeck({ data: { enrolled_count: 1, remaining_unenrolled_count: 5 } });

    await waitFor(() => {
      expect(FlashcardService.getDueSummary).toHaveBeenCalledTimes(2);
    });

    // Must NOT refetch Cardiología catalog into Pediatría view
    expect(FlashcardService.getFlashcards).toHaveBeenCalledTimes(getFlashcardsCallsBeforeResolve);
    expect(FlashcardService.getDueFlashcards).not.toHaveBeenCalled();
    expect(screen.getByText('Agente causal de epiglotitis aguda')).toBeInTheDocument();
    expect(screen.queryByText('¿Cuáles son los criterios mayores de Framingham?')).not.toBeInTheDocument();
    expect(screen.getByText('2 flashcards pendientes en Pediatría')).toBeInTheDocument();
  });

  it('does not overwrite the new specialty scoped due count when switching specialties during single-card enrollment', async () => {
    const cardioCards = [
      { ...mockAllFlashcards[0], enrolled: false, review_status: null },
    ];
    const pediaCards = [
      { ...mockAllFlashcards[1], enrolled: true, review_status: 'reviewing' },
    ];

    FlashcardService.getFlashcards.mockImplementation(
      buildPaginatedMock([...cardioCards, ...pediaCards])
    );

    FlashcardService.getDueSummary.mockResolvedValue({
      data: { total_due: 3, by_category: { '1': 1, '2': 2 } },
    });

    let resolveEnrollCard;
    FlashcardService.enrollFlashcard.mockImplementationOnce(() => new Promise((resolve) => {
      resolveEnrollCard = resolve;
    }));

    renderPage();

    await screen.findByText('¿Cuáles son los criterios mayores de Framingham?');
    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));
    expect(await screen.findByText('1 flashcard pendiente en Cardiología')).toBeInTheDocument();

    // Start single-card enrollment in Cardiología
    fireEvent.click(screen.getByRole('button', { name: '+ Agregar al repaso' }));
    expect(FlashcardService.enrollFlashcard).toHaveBeenCalledWith(101);

    // Switch to Pediatría before enrollment resolves
    fireEvent.click(screen.getByRole('button', { name: 'Pediatría' }));
    expect(await screen.findByText('Agente causal de epiglotitis aguda')).toBeInTheDocument();
    expect(await screen.findByText('2 flashcards pendientes en Pediatría')).toBeInTheDocument();

    resolveEnrollCard({ data: { enrolled: true, review_status: 'new' } });

    await waitFor(() => {
      expect(FlashcardService.getDueSummary).toHaveBeenCalledTimes(2);
    });

    expect(FlashcardService.getDueFlashcards).not.toHaveBeenCalled();
    expect(screen.getByText('2 flashcards pendientes en Pediatría')).toBeInTheDocument();
    expect(screen.getByText('Agente causal de epiglotitis aguda')).toBeInTheDocument();
  });
});
