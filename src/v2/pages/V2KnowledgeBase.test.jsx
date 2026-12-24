import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { Router, MemoryRouter } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2KnowledgeBase from './V2KnowledgeBase';
import KnowledgeBaseService from '../../services/KnowledgeBaseService';

vi.mock('../../services/KnowledgeBaseService', () => ({
  default: {
    getTopics: vi.fn(),
    searchTopics: vi.fn(),
    getArticle: vi.fn()
  }
}));

const DEFAULT_TOPICS = [
  {
    id: 't1',
    title: 'Guías de Práctica Clínica',
    articles: [
      { id: 'a101', title: 'GPC Hipertensión Arterial Sistémica', has_content: true },
      { id: 'a102', title: 'GPC Diabetes Mellitus Tipo 2', has_content: true }
    ]
  },
  {
    id: 't2',
    title: 'Esquemas de Vacunación',
    articles: [
      { id: 'a201', title: 'Vacunación Infantil', has_content: false }
    ]
  }
];

const renderKnowledgeBase = (initialEntries = ['/biblioteca']) => {
  const history = createMemoryHistory({ initialEntries });
  const utils = render(
    <Router history={history}>
      <V2KnowledgeBase />
    </Router>
  );
  return { ...utils, history };
};

describe('V2KnowledgeBase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    KnowledgeBaseService.getTopics.mockResolvedValue({
      data: { topics: DEFAULT_TOPICS }
    });
    KnowledgeBaseService.searchTopics.mockResolvedValue({
      data: { topics: [] }
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses v2-spin animation while loading topics', () => {
    KnowledgeBaseService.getTopics.mockReturnValue(new Promise(() => {}));
    const { container } = render(
      <MemoryRouter initialEntries={['/biblioteca']}>
        <V2KnowledgeBase />
      </MemoryRouter>
    );

    const spinner = container.querySelector('.material-icons');
    expect(spinner.style.animation).toContain('v2-spin');
  });

  it('renders v2-btn-filled retry button when loading topics fails', async () => {
    KnowledgeBaseService.getTopics
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValueOnce({ data: { topics: [] } });

    renderKnowledgeBase();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Reintentar/i })).toBeTruthy();
    });

    const retryButton = screen.getByRole('button', { name: /Reintentar/i });
    expect(retryButton.className).toContain('v2-btn-filled');

    fireEvent.click(retryButton);

    await waitFor(() => {
      expect(KnowledgeBaseService.getTopics).toHaveBeenCalledTimes(2);
    });
  });

  it('renders correctly with categories', async () => {
    renderKnowledgeBase();

    await waitFor(() => {
      expect(screen.getByText('Base de Conocimientos')).toBeTruthy();
    });
    expect(screen.getByText('Guías de Práctica Clínica')).toBeTruthy();
    expect(screen.getByText('Esquemas de Vacunación')).toBeTruthy();
  });

  it('expands categories when clicked and renders stub badge for empty articles', async () => {
    renderKnowledgeBase();

    await waitFor(() => {
      expect(screen.getByText('Esquemas de Vacunación')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Esquemas de Vacunación'));

    await waitFor(() => {
      expect(screen.getByText('Vacunación Infantil')).toBeTruthy();
    });
    expect(screen.getByText('Sin contenido')).toBeTruthy();
    const stubRow = screen.getByRole('button', { name: /Vacunación Infantil/i });
    expect(stubRow.className).toContain('is-stub');

    fireEvent.click(screen.getByText('Guías de Práctica Clínica'));
    await waitFor(() => {
      expect(screen.getByText('GPC Hipertensión Arterial Sistémica')).toBeTruthy();
    });
    expect(screen.getByText('GPC Diabetes Mellitus Tipo 2')).toBeTruthy();
    const populatedRow = screen.getByRole('button', { name: /GPC Diabetes Mellitus Tipo 2/i });
    expect(populatedRow.className).not.toContain('is-stub');
  });

  it('fetches and renders article content safely and updates URL when an article row is clicked', async () => {
    KnowledgeBaseService.getArticle.mockResolvedValue({
      data: {
        id: 'a102',
        title: 'GPC Diabetes Mellitus Tipo 2',
        topic_title: 'Guías de Práctica Clínica',
        updated_at: '2026-11-15T12:00:00Z',
        content: '## Criterios diagnósticos\n- HbA1c >= 6.5%\n- <script>alert("xss")</script>Texto seguro'
      }
    });

    const { container, history } = renderKnowledgeBase();

    await waitFor(() => {
      expect(screen.getByText('Guías de Práctica Clínica')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Guías de Práctica Clínica'));
    fireEvent.click(screen.getByText('GPC Diabetes Mellitus Tipo 2'));

    await waitFor(() => {
      expect(KnowledgeBaseService.getArticle).toHaveBeenCalledWith('a102');
    });
    expect(history.location.search).toBe('?articulo=a102');
    await waitFor(() => {
      expect(screen.getByText('Criterios diagnósticos')).toBeTruthy();
    });
    expect(screen.getByText('HbA1c >= 6.5%')).toBeTruthy();
    // Script tag is escaped as plain text and never injected into DOM
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText(/<script>alert\("xss"\)<\/script>Texto seguro/)).toBeTruthy();
  });

  it('shows an empty-content notice when an article has no body', async () => {
    KnowledgeBaseService.getArticle.mockResolvedValue({
      data: {
        id: 'a201',
        title: 'Vacunación Infantil',
        topic_title: 'Esquemas de Vacunación',
        updated_at: '2026-11-12T12:00:00Z',
        content: '   '
      }
    });

    renderKnowledgeBase();

    await waitFor(() => {
      expect(screen.getByText('Esquemas de Vacunación')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Esquemas de Vacunación'));
    fireEvent.click(screen.getByText('Vacunación Infantil'));

    await waitFor(() => {
      expect(screen.getByText(/Este artículo aún no tiene contenido disponible/i)).toBeTruthy();
    });
  });

  it('debounces server search, auto-expands matching topics, shows match counts, and clears search', async () => {
    KnowledgeBaseService.searchTopics.mockResolvedValue({
      data: {
        topics: [
          {
            id: 't1',
            title: 'Endocrinología',
            articles: [
              { id: 'a102', title: 'GPC: Diabetes Mellitus Tipo 2', has_content: true },
              { id: 'a103', title: 'Algoritmo: Cetoacidosis Diabética', has_content: false }
            ]
          },
          {
            id: 't3',
            title: 'Medicina Interna',
            articles: [
              { id: 'a301', title: 'Tamizaje de Síndrome Metabólico', has_content: true }
            ]
          }
        ]
      }
    });

    const { history } = renderKnowledgeBase();

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...')).toBeTruthy();
    });

    vi.useFakeTimers();
    const searchInput = screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...');
    fireEvent.change(searchInput, { target: { value: 'HbA1c' } });

    expect(KnowledgeBaseService.searchTopics).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    vi.useRealTimers();

    await waitFor(() => {
      expect(KnowledgeBaseService.searchTopics).toHaveBeenCalledWith('HbA1c');
    });

    expect(history.location.search).toBe('?q=HbA1c');
    expect(await screen.findByText('GPC: Diabetes Mellitus Tipo 2')).toBeTruthy();
    expect(screen.getByText('Algoritmo: Cetoacidosis Diabética')).toBeTruthy();
    expect(screen.getByText('Tamizaje de Síndrome Metabólico')).toBeTruthy();
    expect(screen.getByText('2 coincidencias')).toBeTruthy();
    expect(screen.getByText('1 coincidencia')).toBeTruthy();
    expect(screen.getByText('Sin contenido')).toBeTruthy();

    // Clear search reloads full topics and clears URL param
    const clearBtn = screen.getByRole('button', { name: 'Limpiar búsqueda' });
    fireEvent.click(clearBtn);

    await waitFor(() => {
      expect(KnowledgeBaseService.getTopics).toHaveBeenCalledTimes(2);
    });
    expect(history.location.search).toBe('');
    expect(searchInput.value).toBe('');
  });

  it('keeps the active reader visible and shows inline sidebar loading during search', async () => {
    let resolveSearch;
    KnowledgeBaseService.searchTopics.mockImplementation(
      () => new Promise((resolve) => { resolveSearch = resolve; })
    );
    KnowledgeBaseService.getArticle.mockResolvedValue({
      data: {
        id: 'a102',
        title: 'GPC Diabetes Mellitus Tipo 2',
        topic_title: 'Guías de Práctica Clínica',
        content: '## Metas\n- HbA1c < 7.0%'
      }
    });

    renderKnowledgeBase(['/biblioteca?articulo=a102']);

    await waitFor(() => {
      expect(screen.getByText('HbA1c < 7.0%')).toBeTruthy();
    });

    vi.useFakeTimers();
    const searchInput = screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...');
    fireEvent.change(searchInput, { target: { value: 'HbA1c' } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    vi.useRealTimers();

    await waitFor(() => {
      expect(screen.getByText('Buscando guías...')).toBeTruthy();
    });
    // Reader remains intact while searching
    expect(screen.getByText('HbA1c < 7.0%')).toBeTruthy();

    await act(async () => {
      resolveSearch({
        data: {
          topics: [
            {
              id: 't1',
              title: 'Guías de Práctica Clínica',
              articles: [{ id: 'a102', title: 'GPC Diabetes Mellitus Tipo 2', has_content: true }]
            }
          ]
        }
      });
    });

    await waitFor(() => {
      expect(screen.queryByText('Buscando guías...')).toBeNull();
    });
  });

  it('guards against out-of-order search responses', async () => {
    let resolveFirst;
    let resolveSecond;
    KnowledgeBaseService.searchTopics
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveSecond = resolve; }));

    renderKnowledgeBase();
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...')).toBeTruthy();
    });

    const searchInput = screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...');

    vi.useFakeTimers();
    fireEvent.change(searchInput, { target: { value: 'primero' } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    fireEvent.change(searchInput, { target: { value: 'segundo' } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    vi.useRealTimers();

    await waitFor(() => {
      expect(KnowledgeBaseService.searchTopics).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      resolveSecond({
        data: {
          topics: [
            {
              id: 't-new',
              title: 'Resultado Más Reciente',
              articles: [{ id: 'a900', title: 'Guía Reciente', has_content: true }]
            }
          ]
        }
      });
    });

    expect(await screen.findByText('Resultado Más Reciente')).toBeTruthy();

    await act(async () => {
      resolveFirst({
        data: {
          topics: [
            {
              id: 't-old',
              title: 'Resultado Obsoleto',
              articles: [{ id: 'a800', title: 'Guía Vieja', has_content: true }]
            }
          ]
        }
      });
    });

    expect(screen.getByText('Resultado Más Reciente')).toBeTruthy();
    expect(screen.queryByText('Resultado Obsoleto')).toBeNull();
  });

  it('restores article and expands parent topic from URL query and supports mobile back and history navigation', async () => {
    KnowledgeBaseService.getArticle
      .mockResolvedValueOnce({
        data: {
          id: 'a102',
          title: 'GPC Diabetes Mellitus Tipo 2',
          topic_title: 'Guías de Práctica Clínica',
          content: '## Contenido Diabetes'
        }
      })
      .mockResolvedValueOnce({
        data: {
          id: 'a201',
          title: 'Vacunación Infantil',
          topic_title: 'Esquemas de Vacunación',
          content: '## Esquema Nacional'
        }
      })
      .mockResolvedValueOnce({
        data: {
          id: 'a102',
          title: 'GPC Diabetes Mellitus Tipo 2',
          topic_title: 'Guías de Práctica Clínica',
          content: '## Contenido Diabetes'
        }
      });

    const { history } = renderKnowledgeBase(['/biblioteca?articulo=a102']);

    await waitFor(() => {
      expect(KnowledgeBaseService.getArticle).toHaveBeenCalledWith('a102');
    });
    expect(await screen.findByText('Contenido Diabetes')).toBeTruthy();
    // Parent topic auto-expanded so sibling article is visible
    expect(screen.getByText('GPC Hipertensión Arterial Sistémica')).toBeTruthy();

    // Navigate to another article
    fireEvent.click(screen.getByText('Esquemas de Vacunación'));
    fireEvent.click(screen.getByText('Vacunación Infantil'));

    await waitFor(() => {
      expect(history.location.search).toBe('?articulo=a201');
    });
    expect(await screen.findByText('Esquema Nacional')).toBeTruthy();

    // Browser back restores previous article
    act(() => {
      history.goBack();
    });

    await waitFor(() => {
      expect(history.location.search).toBe('?articulo=a102');
    });
    expect(await screen.findByText('Contenido Diabetes')).toBeTruthy();

    // Mobile back clears articulo param
    fireEvent.click(screen.getByRole('button', { name: /Volver a temas/i }));
    await waitFor(() => {
      expect(history.location.search).toBe('');
    });
    expect(screen.getByText('Selecciona una guía clínica')).toBeTruthy();
  });

  it('shows no results message for non-existent searches', async () => {
    KnowledgeBaseService.searchTopics.mockResolvedValue({ data: { topics: [] } });

    renderKnowledgeBase();

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...')).toBeTruthy();
    });

    vi.useFakeTimers();
    const searchInput = screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...');
    fireEvent.change(searchInput, { target: { value: 'Inexistente' } });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    vi.useRealTimers();

    expect(await screen.findByText('No se encontraron temas que coincidan con tu búsqueda')).toBeTruthy();
  });

  it('uses v2-btn-filled class on the error retry button', async () => {
    KnowledgeBaseService.getTopics.mockRejectedValueOnce(new Error('Network error'));
    renderKnowledgeBase();

    const retryButton = await screen.findByRole('button', { name: 'Reintentar' });
    expect(retryButton.className).toContain('v2-btn-filled');
    expect(retryButton.className).not.toContain('v2-button-primary');
  });

  it('shows the empty catalog message when no topics are published', async () => {
    KnowledgeBaseService.getTopics.mockResolvedValueOnce({ data: { topics: [] } });
    renderKnowledgeBase();

    expect(await screen.findByText('Aún no hay guías disponibles')).toBeTruthy();
    expect(screen.queryByText('No se encontraron temas que coincidan con tu búsqueda')).toBeNull();
  });
});
