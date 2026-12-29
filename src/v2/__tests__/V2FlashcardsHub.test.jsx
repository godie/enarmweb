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
    FlashcardService.getFlashcards.mockResolvedValue({ data: mockAllFlashcards });
    FlashcardService.getDueFlashcards.mockResolvedValue({ data: [{ id: 1, flashcard_id: 101 }] });
  });

  it('loads visible flashcards, due summary, and authoring/study links', async () => {
    renderPage();

    expect(await screen.findByText('¿Cuáles son los criterios mayores de Framingham?')).toBeInTheDocument();
    expect(screen.getByText('Agente causal de epiglotitis aguda')).toBeInTheDocument();
    expect(await screen.findByText('1 flashcard pendiente para hoy')).toBeInTheDocument();

    const studyLink = screen.getByRole('link', { name: /Repasar pendientes/i });
    expect(studyLink).toHaveAttribute('href', '/flashcards/repaso');

    const createLink = screen.getByRole('link', { name: /Crear o generar/i });
    expect(createLink).toHaveAttribute('href', '/flashcards/crear');
  });

  it('shows only configured specialties by default and filters out other specialties', async () => {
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
    expect(FlashcardService.getFlashcards).toHaveBeenCalledWith(undefined);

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
    FlashcardService.getFlashcards.mockImplementation((categoryId) => {
      if (categoryId === '1') return Promise.resolve({ data: [mockAllFlashcards[0]] });
      return Promise.resolve({ data: [...mockAllFlashcards, legacyCard] });
    });

    renderPage();

    expect(await screen.findByText('¿Qué criterios confirman cetoacidosis diabética?')).toBeInTheDocument();
    expect(screen.getByText('¿Cuáles son los criterios mayores de Framingham?')).toBeInTheDocument();
    expect(screen.getByText('En revisión')).toBeInTheDocument();

    const generalChip = screen.getByRole('button', { name: 'General (1)' });
    expect(generalChip).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(generalChip);
    expect(generalChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('¿Qué criterios confirman cetoacidosis diabética?')).toBeInTheDocument();
    expect(screen.queryByText('¿Cuáles son los criterios mayores de Framingham?')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));
    await waitFor(() => {
      expect(FlashcardService.getFlashcards).toHaveBeenCalledWith('1');
    });
    expect(screen.getByRole('button', { name: 'General (1)' })).toBeInTheDocument();
  });

  it('pre-selects specialty from ?especialidad query parameter', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      preferences: { specialties: [1], priority_category_id: 1 },
    });
    FlashcardService.getFlashcards.mockImplementation((categoryId) => {
      if (categoryId === '3') return Promise.resolve({ data: [mockAllFlashcards[2]] });
      return Promise.resolve({ data: mockAllFlashcards });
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
    FlashcardService.getFlashcards.mockImplementation((categoryId) => {
      if (categoryId === '1') return Promise.resolve({ data: [mockAllFlashcards[0]] });
      if (categoryId === '2') return Promise.resolve({ data: [mockAllFlashcards[1]] });
      return Promise.resolve({ data: mockAllFlashcards });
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

  it('filters flashcards by specialty via FlashcardService.getFlashcards(categoryId)', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      preferences: { specialties: [1, 2], priority_category_id: 1 },
    });
    FlashcardService.getFlashcards
      .mockResolvedValueOnce({ data: mockAllFlashcards })
      .mockResolvedValueOnce({ data: [mockAllFlashcards[0]] });

    renderPage();

    await screen.findByText('Agente causal de epiglotitis aguda');

    const cardioChip = await screen.findByRole('button', { name: 'Cardiología' });
    fireEvent.click(cardioChip);

    await waitFor(() => {
      expect(FlashcardService.getFlashcards).toHaveBeenCalledWith('1');
    });
    expect(screen.getByText('¿Cuáles son los criterios mayores de Framingham?')).toBeInTheDocument();
    expect(screen.queryByText('Agente causal de epiglotitis aguda')).not.toBeInTheDocument();
    expect(screen.queryByText('¿Qué escala evalúa el déficit neurológico agudo?')).not.toBeInTheDocument();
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
      .mockResolvedValueOnce({ data: mockAllFlashcards });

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

    // Select Cardiología first
    fireEvent.click(screen.getByRole('button', { name: 'Cardiología' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Cardiología' })).toHaveAttribute('aria-pressed', 'true');
    });

    // Remove active Cardiología chip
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
    FlashcardService.getFlashcards.mockImplementation((categoryId) => {
      if (categoryId === '3') return Promise.resolve({ data: [mockAllFlashcards[2]] });
      return Promise.resolve({ data: mockAllFlashcards });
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

  it('scopes due count and review CTA when a specialty chip is selected and shows a secondary link to all due cards', async () => {
    FlashcardService.getDueFlashcards.mockImplementation((categoryId) => {
      if (categoryId === '1') {
        return Promise.resolve({ data: [{ id: 1, flashcard_id: 101 }, { id: 2, flashcard_id: 104 }] });
      }
      return Promise.resolve({
        data: [
          { id: 1, flashcard_id: 101 },
          { id: 2, flashcard_id: 104 },
          { id: 3, flashcard_id: 102 },
          { id: 4, flashcard_id: 103 },
        ],
      });
    });

    renderPage();

    expect(await screen.findByText('4 flashcards pendientes para hoy')).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: 'Cardiología' }));

    expect(await screen.findByText('2 flashcards pendientes en Cardiología')).toBeInTheDocument();
    expect(FlashcardService.getDueFlashcards).toHaveBeenCalledWith('1');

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
    FlashcardService.getFlashcards.mockImplementation((categoryId) => {
      if (categoryId === '3') return Promise.resolve({ data: [mockAllFlashcards[2]] });
      return Promise.resolve({ data: mockAllFlashcards });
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

    // Simulate reload at the updated URL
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
    FlashcardService.getFlashcards.mockImplementation((categoryId) => {
      if (categoryId === '3') return Promise.resolve({ data: [mockAllFlashcards[2]] });
      return Promise.resolve({ data: mockAllFlashcards });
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

    // Simulate reload at the updated URL
    unmount();
    renderPage(`${currentLocation.pathname}${currentLocation.search}`);

    expect(await screen.findByRole('button', { name: 'Cardiología' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Neurología' })).not.toBeInTheDocument();
  });
});
