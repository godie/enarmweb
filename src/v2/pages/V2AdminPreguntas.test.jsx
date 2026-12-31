import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import V2AdminPreguntas from './V2AdminPreguntas';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';
import { showSnackbar } from '../../services/feedbackBus';

vi.mock('../../services/ExamService');
vi.mock('../../services/AlertService', () => ({
  confirmDialog: vi.fn(),
  alertSuccess: vi.fn(),
}));
vi.mock('../../services/feedbackBus', () => ({
  showSnackbar: vi.fn(),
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
    clinical_case: { id: 5, name: 'Caso E2E', category_id: 1 },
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
    ExamService.getAllQuestions.mockImplementation(async ({ page = 1, per_page } = {}) => {
      if (per_page === 100) {
        return {
          data: {
            current_page: 1,
            per_page: 100,
            total_entries: 5,
            questions: [
              ...page1Questions,
              { id: 12, text: '¿Pregunta página 2?', category_id: 2, clinical_case_id: null, answers: [] },
              { id: 13, text: '¿Pregunta heredada?', category_id: null, clinical_case_id: 6, clinical_case: { id: 6, name: 'Caso Cardio', category_id: 2 }, answers: [] },
              { id: 14, text: '¿Pregunta suelta?', category_id: 1, clinical_case_id: null, answers: [] },
            ],
          },
        };
      }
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
    expect(screen.getByRole('heading', { level: 1, name: 'Gestión de Preguntas (5)' })).toBeTruthy();
    expect(ExamService.getAllQuestions).toHaveBeenCalledWith({ page: 1, per_page: 10 });
    const rows = container.querySelectorAll('table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('¿Pregunta E2E uno?');
    expect(rows[0].textContent).toContain('Caso E2E');
    expect(rows[0].textContent).toContain('Urgencias');
    expect(rows[0].textContent).toContain('Heredada del caso Caso E2E');
    expect(rows[0].textContent).toContain('4');
    expect(rows[1].textContent).toContain('Pediatría');
    expect(rows[1].textContent).toContain('Suelta');
    expect(screen.getByText('Mostrando 1–2 de 5 preguntas')).toBeTruthy();
    expect(screen.getByText('Página 1 de 3')).toBeTruthy();
    expect(screen.queryByText('Página 1 de 3 · 5 preguntas')).toBeNull();
    expect(container.querySelector('a[href="/admin/questions/10"]').className).toContain('v2-btn-flat');
    expect(container.querySelector('a[href="/admin/questions/10/edit"]').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Eliminar pregunta 10').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Ver pregunta 10').title).toBe('Ver pregunta 10');
    expect(screen.getByRole('link', { name: /Nueva pregunta/i }).getAttribute('href')).toBe('/admin/questions/new');
  });

  it('paginates using query page and per_page from response', async () => {
    const { container } = renderPage();
    await screen.findByText('Gestión de Preguntas (5)');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(await screen.findByText('Página 2 de 3')).toBeTruthy();
    expect(screen.getByText('Mostrando 3–4 de 5 preguntas')).toBeTruthy();
    await waitFor(() => expect(ExamService.getAllQuestions).toHaveBeenCalledWith({ page: 2, per_page: 10 }));
    expect(container.querySelector('table tbody tr').textContent).toContain('¿Pregunta página 2?');
  });


  it('filters locally by specialty, case presence and search over all pages', async () => {
    const { container } = renderPage();
    await screen.findByText('Gestión de Preguntas (5)');

    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: '2' } });
    await waitFor(() => expect(screen.getByText('Gestión de Preguntas (3)')).toBeTruthy());
    expect(container.querySelectorAll('table tbody tr').length).toBe(3);
    expect(screen.getByText('Mostrando 1–3 de 3 preguntas')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Caso clínico'), { target: { value: 'with' } });
    await waitFor(() => expect(screen.getByText('Gestión de Preguntas (1)')).toBeTruthy());
    expect(container.querySelector('table tbody tr').textContent).toContain('¿Pregunta heredada?');
    expect(container.querySelector('table tbody tr').textContent).toContain('Heredada del caso Caso Cardio');

    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: '' } });
    await waitFor(() => expect(screen.getByText('Gestión de Preguntas (2)')).toBeTruthy());

    fireEvent.change(screen.getByLabelText('Caso clínico'), { target: { value: 'without' } });
    await waitFor(() => expect(screen.getByText('Gestión de Preguntas (3)')).toBeTruthy());

    fireEvent.change(screen.getByLabelText('Caso clínico'), { target: { value: '' } });
    await waitFor(() => expect(screen.getByText('Gestión de Preguntas (5)')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Buscar pregunta'), { target: { value: 'página 2' } });
    await waitFor(() => expect(screen.getByText('Gestión de Preguntas (1)')).toBeTruthy(), { timeout: 1200 });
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

  it('shows dismissible success banner on delete and clears empty filtered state', async () => {
    confirmDialog.mockResolvedValue(true);
    renderPage();
    await screen.findByText('Gestión de Preguntas (5)');

    fireEvent.click(screen.getByLabelText('Eliminar pregunta 10'));
    expect(await screen.findByText('Pregunta eliminada correctamente.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByText('Pregunta eliminada correctamente.')).toBeNull();

    fireEvent.change(screen.getByLabelText('Buscar pregunta'), { target: { value: 'inexistente' } });
    expect(await screen.findByText('No se encontraron preguntas.', {}, { timeout: 1200 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByText('¿Pregunta E2E uno?')).toBeTruthy();
    expect(screen.getByLabelText('Buscar pregunta').value).toBe('');
  });

  it('muestra un snackbar de error cuando falla la carga de especialidades', async () => {
    ExamService.loadCategories.mockRejectedValue(new Error('network down'));
    renderPage();

    await waitFor(() => {
      expect(showSnackbar).toHaveBeenCalledWith(
        'No se pudieron cargar las especialidades. Inténtalo de nuevo.',
        { variant: 'error' }
      );
    });
  });
});
