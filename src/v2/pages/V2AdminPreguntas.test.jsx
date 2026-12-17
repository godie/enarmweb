import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import V2AdminPreguntas from './V2AdminPreguntas';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';

vi.mock('../../services/ExamService');
vi.mock('../../services/AlertService', () => ({
  confirmDialog: vi.fn(),
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
}));

const renderPage = (path = '/admin/questions') => render(
  <MemoryRouter initialEntries={[path]}>
    <Route path="/admin/questions" exact>
      <V2AdminPreguntas />
    </Route>
  </MemoryRouter>
);

const page1Questions = [
  {
    id: 10,
    text: '¿Pregunta E2E uno?',
    category_id: 1,
    clinical_case_id: 5,
    clinical_case: { id: 5, name: 'Caso E2E' },
    answers: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
  },
  {
    id: 11,
    text: '¿Pregunta E2E dos?',
    category_id: 2,
    clinical_case_id: null,
    answers: [],
  },
];

describe('V2AdminPreguntas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    ExamService.getAllQuestions.mockImplementation(async ({ page }) => {
      if (page === 2) {
        return {
          data: {
            current_page: 2,
            per_page: 2,
            total_entries: 5,
            questions: [{ id: 12, text: '¿Pregunta página 2?', category_id: 1, answers: [] }],
          },
        };
      }
      return {
        data: { current_page: 1, per_page: 2, total_entries: 5, questions: page1Questions },
      };
    });
    ExamService.deleteQuestion.mockResolvedValue({});
  });

  it('renders real questions with pagination from API per_page and V1 links', async () => {
    const { container } = renderPage();

    expect(await screen.findByText('Gestión de Preguntas (5)')).toBeTruthy();
    expect(ExamService.getAllQuestions).toHaveBeenCalledWith({ page: 1, per_page: 10 });
    const rows = container.querySelectorAll('table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('¿Pregunta E2E uno?');
    expect(rows[0].textContent).toContain('Caso E2E');
    expect(rows[0].textContent).toContain('4');
    expect(rows[1].textContent).toContain('Suelta');
    expect(screen.getByText('Página 1 de 3 · 5 preguntas')).toBeTruthy();
    expect(container.querySelector('a[href="/admin/questions/10"]')).toBeTruthy();
    expect(container.querySelector('a[href="/admin/questions/10/edit"]')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Nueva pregunta/i }).getAttribute('href')).toBe('/admin/questions/new');
  });

  it('paginates using query page and per_page from response', async () => {
    const { container } = renderPage();
    await screen.findByText('Gestión de Preguntas (5)');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(await screen.findByText('Página 2 de 3 · 5 preguntas')).toBeTruthy();
    await waitFor(() => expect(ExamService.getAllQuestions).toHaveBeenCalledWith({ page: 2, per_page: 10 }));
    expect(container.querySelector('table tbody tr').textContent).toContain('¿Pregunta página 2?');
  });

  it('deletes a question after confirmation', async () => {
    confirmDialog.mockResolvedValue(true);
    renderPage();
    await screen.findByText('Gestión de Preguntas (5)');

    fireEvent.click(screen.getByLabelText('Eliminar pregunta 10'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    await waitFor(() => expect(ExamService.deleteQuestion).toHaveBeenCalledWith(10));
  });

  it('does not delete when confirmation is cancelled', async () => {
    confirmDialog.mockResolvedValue(false);
    renderPage();
    await screen.findByText('Gestión de Preguntas (5)');

    fireEvent.click(screen.getByLabelText('Eliminar pregunta 10'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    expect(ExamService.deleteQuestion).not.toHaveBeenCalled();
  });

  it('shows error with Reintentar and retries', async () => {
    ExamService.getAllQuestions.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    expect(await screen.findByText('No se pudieron cargar las preguntas.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Gestión de Preguntas (5)')).toBeTruthy();
  });
});
