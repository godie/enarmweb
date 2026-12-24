import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import V2KnowledgeBase from './V2KnowledgeBase';
import KnowledgeBaseService from '../../services/KnowledgeBaseService';

vi.mock('../../services/KnowledgeBaseService', () => ({
  default: {
    getTopics: vi.fn(),
    getArticle: vi.fn()
  }
}));

describe('V2KnowledgeBase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    KnowledgeBaseService.getTopics.mockResolvedValue({
      data: {
        topics: [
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
        ]
      }
    });
  });

  it('uses v2-spin animation while loading topics', () => {
    KnowledgeBaseService.getTopics.mockReturnValue(new Promise(() => {}));
    const { container } = render(<V2KnowledgeBase />);

    const spinner = container.querySelector('.material-icons');
    expect(spinner.style.animation).toContain('v2-spin');
  });

  it('renders v2-btn-filled retry button when loading topics fails', async () => {
    KnowledgeBaseService.getTopics
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValueOnce({ data: { topics: [] } });

    render(<V2KnowledgeBase />);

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
    render(<V2KnowledgeBase />);

    await waitFor(() => {
      expect(screen.getByText('Base de Conocimientos')).toBeTruthy();
    });
    expect(screen.getByText('Guías de Práctica Clínica')).toBeTruthy();
    expect(screen.getByText('Esquemas de Vacunación')).toBeTruthy();
  });

  it('expands categories when clicked', async () => {
    render(<V2KnowledgeBase />);

    await waitFor(() => {
      expect(screen.getByText('Guías de Práctica Clínica')).toBeTruthy();
    });

    const categoryTitle = screen.getByText('Guías de Práctica Clínica');
    fireEvent.click(categoryTitle);

    await waitFor(() => {
      expect(screen.getByText('GPC Hipertensión Arterial Sistémica')).toBeTruthy();
    });
    expect(screen.getByText('GPC Diabetes Mellitus Tipo 2')).toBeTruthy();
  });

  it('fetches and renders article content safely when an article row is clicked', async () => {
    KnowledgeBaseService.getArticle.mockResolvedValue({
      data: {
        id: 'a102',
        title: 'GPC Diabetes Mellitus Tipo 2',
        topic_title: 'Guías de Práctica Clínica',
        updated_at: '2026-11-15T12:00:00Z',
        content: '## Criterios diagnósticos\n- HbA1c >= 6.5%\n- <script>alert("xss")</script>Texto seguro'
      }
    });

    const { container } = render(<V2KnowledgeBase />);

    await waitFor(() => {
      expect(screen.getByText('Guías de Práctica Clínica')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Guías de Práctica Clínica'));
    fireEvent.click(screen.getByText('GPC Diabetes Mellitus Tipo 2'));

    await waitFor(() => {
      expect(KnowledgeBaseService.getArticle).toHaveBeenCalledWith('a102');
    });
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

    render(<V2KnowledgeBase />);

    await waitFor(() => {
      expect(screen.getByText('Esquemas de Vacunación')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Esquemas de Vacunación'));
    fireEvent.click(screen.getByText('Vacunación Infantil'));

    await waitFor(() => {
      expect(screen.getByText(/Este artículo aún no tiene contenido disponible/i)).toBeTruthy();
    });
  });

  it('searches for topics correctly', async () => {
    render(<V2KnowledgeBase />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...')).toBeTruthy();
    });

    const searchInput = screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...');
    fireEvent.change(searchInput, { target: { value: 'Diabetes' } });

    // The search filters topics; only matching topics should remain
    expect(screen.queryByText('Esquemas de Vacunación')).toBeNull();
    expect(screen.getByText('Guías de Práctica Clínica')).toBeTruthy();
  });

  it('shows no results message for non-existent searches', async () => {
    render(<V2KnowledgeBase />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...')).toBeTruthy();
    });

    const searchInput = screen.getByPlaceholderText('Ej. Diabetes, GPC, Vacunas...');
    fireEvent.change(searchInput, { target: { value: 'Inexistente' } });

    expect(screen.getByText('No se encontraron temas que coincidan con tu búsqueda')).toBeTruthy();
  });
  it('uses v2-btn-filled class on the error retry button', async () => {
    KnowledgeBaseService.getTopics.mockRejectedValueOnce(new Error('Network error'));
    render(<V2KnowledgeBase />);

    const retryButton = await screen.findByRole('button', { name: 'Reintentar' });
    expect(retryButton.className).toContain('v2-btn-filled');
    expect(retryButton.className).not.toContain('v2-button-primary');
  });

  it('shows the empty catalog message when no topics are published', async () => {
    KnowledgeBaseService.getTopics.mockResolvedValueOnce({ data: { topics: [] } });
    render(<V2KnowledgeBase />);

    expect(await screen.findByText('Aún no hay guías disponibles')).toBeTruthy();
    expect(screen.queryByText('No se encontraron temas que coincidan con tu búsqueda')).toBeNull();
  });
});
