import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminExamenes from './V2AdminExamenes';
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

const mockExams = [
  { id: 1, name: 'Examen E2E', description: 'Descripción E2E', category_id: 1, exam_questions: [{ id: 1 }] },
  { id: 2, name: 'Examen sin descripción', description: '', category_id: 2, exam_questions: [] },
];

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminExamenes />
  </MemoryRouter>
);

describe('V2AdminExamenes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.getExams.mockResolvedValue({ data: mockExams });
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
  });

  it('renders real exams with flat actions and links to edit/new', async () => {
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'Gestión de Exámenes' })).toBeTruthy();
    const rows = container.querySelectorAll('table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Examen E2E');
    expect(rows[0].children[2].textContent).toBe('1');
    expect(rows[1].textContent).toContain('Sin descripción');
    const editLink = container.querySelector('a[href="/admin/edit/exam/1"]');
    expect(editLink).toBeTruthy();
    expect(editLink.className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Eliminar examen Examen E2E').className).toContain('v2-btn-flat');
    expect(screen.getByRole('link', { name: /Nuevo examen/i }).getAttribute('href')).toBe('/admin/new/exam');
  });

  it('filters exams locally by text and category', async () => {
    const { container } = renderPage();
    await screen.findByText('Examen E2E');

    fireEvent.change(screen.getByLabelText('Buscar examen'), { target: { value: 'E2E' } });
    await waitFor(() => expect(container.querySelectorAll('table tbody tr').length).toBe(1), { timeout: 1200 });
    expect(container.querySelector('table tbody tr').textContent).toContain('Examen E2E');

    fireEvent.change(screen.getByLabelText('Buscar examen'), { target: { value: '' } });
    await waitFor(() => expect(screen.getByText('Mostrando 1–2 de 2 exámenes')).toBeTruthy(), { timeout: 1200 });
    await waitFor(() => expect(screen.getByLabelText('Especialidad').options.length).toBe(3));
    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: '2' } });
    expect(container.querySelectorAll('table tbody tr').length).toBe(1);
    expect(container.querySelector('table tbody tr').textContent).toContain('Examen sin descripción');
  });

  it('shows empty state', async () => {
    ExamService.getExams.mockResolvedValue({ data: [] });
    renderPage();
    expect(await screen.findByText('No hay exámenes configurados')).toBeTruthy();
  });

  it('deletes an exam after confirmation', async () => {
    confirmDialog.mockResolvedValue(true);
    ExamService.deleteExam.mockResolvedValue({});
    renderPage();
    await screen.findByText('Examen E2E');

    fireEvent.click(screen.getByLabelText('Eliminar examen Examen E2E'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    await waitFor(() => expect(ExamService.deleteExam).toHaveBeenCalledWith(1));
    await waitFor(() => expect(screen.queryByText('Examen E2E')).toBeNull());
  });

  it('does not delete when confirmation is cancelled', async () => {
    confirmDialog.mockResolvedValue(false);
    renderPage();
    await screen.findByText('Examen E2E');
    fireEvent.click(screen.getByLabelText('Eliminar examen Examen E2E'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    expect(ExamService.deleteExam).not.toHaveBeenCalled();
  });

  it('requests GET /exams?page=1&per_page=10 and navigates across server pages', async () => {
    ExamService.getExams.mockImplementation(async (page, categoryId, perPage) => {
      if (page === 2) {
        return {
          data: {
            current_page: 2,
            per_page: perPage || 10,
            total_entries: 11,
            exams: [{ id: 11, name: 'Examen Página 2', description: 'Desc 11', category_id: 1, exam_questions: [] }],
          },
        };
      }
      return {
        data: {
          current_page: 1,
          per_page: perPage || 10,
          total_entries: 11,
          exams: Array.from({ length: 10 }, (_, idx) => ({
            id: idx + 1,
            name: `Examen ${idx + 1}`,
            description: `Desc ${idx + 1}`,
            category_id: 1,
            exam_questions: [],
          })),
        },
      };
    });
    confirmDialog.mockResolvedValue(true);
    ExamService.deleteExam.mockResolvedValue({});

    renderPage();
    expect(await screen.findByText('Mostrando 1–10 de 11 exámenes')).toBeTruthy();
    expect(ExamService.getExams).toHaveBeenCalledWith(1, undefined, 10);
    expect(screen.getByText('Página 1 de 2')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Página siguiente'));
    await waitFor(() => expect(ExamService.getExams).toHaveBeenCalledWith(2, undefined, 10));
    expect(await screen.findByText('Examen Página 2')).toBeTruthy();
    expect(screen.getByText('Mostrando 11–11 de 11 exámenes')).toBeTruthy();
    expect(screen.getByText('Página 2 de 2')).toBeTruthy();

    // Deleting the sole item on page 2 steps back to page 1
    fireEvent.click(screen.getByLabelText('Eliminar examen Examen Página 2'));
    await waitFor(() => expect(ExamService.deleteExam).toHaveBeenCalledWith(11));
    await waitFor(() => expect(screen.getByText('Examen 1')).toBeTruthy());
  });

  it('reloads current server page on delete so records from later pages remain reachable', async () => {
    let serverExams = Array.from({ length: 11 }, (_, idx) => ({
      id: idx + 1,
      name: `Examen ${idx + 1}`,
      description: `Desc ${idx + 1}`,
      category_id: 1,
      exam_questions: [],
    }));
    ExamService.getExams.mockImplementation(async (page = 1, _categoryId, perPage = 10) => {
      const start = (page - 1) * perPage;
      return {
        data: {
          current_page: page,
          per_page: perPage,
          total_entries: serverExams.length,
          exams: serverExams.slice(start, start + perPage),
        },
      };
    });
    ExamService.deleteExam.mockImplementation(async (id) => {
      serverExams = serverExams.filter((item) => item.id !== id);
      return {};
    });
    confirmDialog.mockResolvedValue(true);

    renderPage();
    expect(await screen.findByText('Mostrando 1–10 de 11 exámenes')).toBeTruthy();
    expect(screen.queryByText('Examen 11')).toBeNull();

    fireEvent.click(screen.getByLabelText('Eliminar examen Examen 1'));
    await waitFor(() => expect(ExamService.deleteExam).toHaveBeenCalledWith(1));
    expect(await screen.findByText('Examen 11')).toBeTruthy();
    expect(screen.getByText('Mostrando 1–10 de 10 exámenes')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
  });

  it('paginates locally without truncating when text search is active', async () => {
    const manyExams = Array.from({ length: 12 }, (_, idx) => ({
      id: idx + 1,
      name: `Simulacro Cardio ${idx + 1}`,
      description: 'Cardiología',
      category_id: 1,
      exam_questions: [],
    }));
    ExamService.getExams.mockImplementation(async (page) => {
      if (page === undefined) return { data: manyExams };
      return {
        data: {
          current_page: 1,
          per_page: 10,
          total_entries: 12,
          exams: manyExams.slice(0, 10),
        },
      };
    });

    renderPage();
    expect(await screen.findByText('Simulacro Cardio 1')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Buscar examen'), { target: { value: 'Cardio' } });
    await waitFor(() => expect(ExamService.getExams).toHaveBeenCalledWith(undefined, undefined), { timeout: 1200 });
    expect(screen.getByText('Mostrando 1–10 de 12 exámenes')).toBeTruthy();
    expect(screen.getByText('Página 1 de 2')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(screen.getByText('Mostrando 11–12 de 12 exámenes')).toBeTruthy();
    expect(screen.getByText('Simulacro Cardio 12')).toBeTruthy();
  });

  it('shows error with Reintentar and retries', async () => {
    ExamService.getExams.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    expect(await screen.findByText('No se pudieron cargar los exámenes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Examen E2E')).toBeTruthy();
  });

  it('shows Preguntas, Especialidad, and Estado columns, filters by Estado, clears filters, and confirms delete', async () => {
    ExamService.getExams.mockResolvedValue({
      data: [
        { id: 1, name: 'Examen Cardio', description: 'Desc 1', category_id: 1, active: true, exam_questions: [{ id: 1 }, { id: 2 }] },
        { id: 2, name: 'Examen Inactivo', description: 'Desc 2', category_id: 2, active: false, exam_questions: [] },
      ],
    });
    confirmDialog.mockResolvedValue(true);
    ExamService.deleteExam.mockResolvedValue({});

    const { container } = renderPage();
    expect(await screen.findByText('Examen Cardio')).toBeTruthy();

    expect(screen.getByRole('columnheader', { name: 'Preguntas' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Especialidad' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Estado' })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Casos Clínicos' })).toBeNull();

    const rows = container.querySelectorAll('table tbody tr');
    expect(rows[0].textContent).toContain('Urgencias');
    expect(rows[0].textContent).toContain('Activo');
    expect(rows[1].textContent).toContain('Pediatría');
    expect(rows[1].textContent).toContain('Inactivo');

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'inactive' } });
    expect(container.querySelectorAll('table tbody tr').length).toBe(1);
    expect(screen.getByText('Examen Inactivo')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Buscar examen'), { target: { value: 'inexistente' } });
    expect(await screen.findByText('No se encontraron exámenes con los filtros actuales.', {}, { timeout: 1200 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getByLabelText('Buscar examen').value).toBe('');
    expect(screen.getByLabelText('Estado').value).toBe('');
    expect(container.querySelectorAll('table tbody tr').length).toBe(2);

    fireEvent.click(screen.getByLabelText('Eliminar examen Examen Cardio'));
    expect(await screen.findByText('Examen eliminado correctamente.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByText('Examen eliminado correctamente.')).toBeNull();
  });

  it('renders questions_count when exam_questions is absent', async () => {
    ExamService.getExams.mockResolvedValue({
      data: [
        { id: 10, name: 'Examen con conteo', description: 'Desc', category_id: 1, active: true, questions_count: 15 },
        { id: 11, name: 'Examen vacío', description: 'Desc vacía', category_id: 2, active: false, questions_count: 0 },
      ],
    });

    const { container } = renderPage();
    expect(await screen.findByText('Examen con conteo')).toBeTruthy();

    const rows = container.querySelectorAll('table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].children[2].textContent).toBe('15');
    expect(rows[1].children[2].textContent).toBe('0');
  });

  it('caps footer end to visible rows when server pagination is active with a local filter', async () => {
    let resolveFilteredFetch;
    const page1Exams = Array.from({ length: 10 }, (_, idx) => ({
      id: idx + 1,
      name: `Examen ${idx + 1}`,
      description: `Desc ${idx + 1}`,
      category_id: 1,
      active: true,
      exam_questions: [],
    }));
    const page2Exams = [
      { id: 11, name: 'Examen 11', description: 'Desc 11', category_id: 1, active: true, exam_questions: [] },
      { id: 12, name: 'Examen 12', description: 'Desc 12', category_id: 1, active: true, exam_questions: [] },
      { id: 13, name: 'Examen 13', description: 'Desc 13', category_id: 1, active: true, exam_questions: [] },
      { id: 14, name: 'Examen 14', description: 'Desc 14', category_id: 1, active: false, exam_questions: [] },
      { id: 15, name: 'Examen 15', description: 'Desc 15', category_id: 1, active: false, exam_questions: [] },
    ];

    ExamService.getExams.mockImplementation((page, _categoryId, perPage) => {
      if (page === undefined) {
        return new Promise((resolve) => {
          resolveFilteredFetch = resolve;
        });
      }
      if (page === 2) {
        return Promise.resolve({
          data: {
            current_page: 2,
            per_page: perPage || 10,
            total_entries: 15,
            exams: page2Exams,
          },
        });
      }
      return Promise.resolve({
        data: {
          current_page: 1,
          per_page: perPage || 10,
          total_entries: 15,
          exams: page1Exams,
        },
      });
    });

    const { container } = renderPage();
    expect(await screen.findByText('Mostrando 1–10 de 15 exámenes')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(await screen.findByText('Mostrando 11–15 de 15 exámenes')).toBeTruthy();

    // Apply local status filter while server pagination metadata is still active
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'active' } });
    expect(container.querySelectorAll('table tbody tr').length).toBe(3);
    expect(screen.getByText('Mostrando 11–13 de 15 exámenes')).toBeTruthy();

    // Resolve the background unpaginated fetch cleanly
    resolveFilteredFetch({ data: [...page1Exams, ...page2Exams] });
    expect(await screen.findByText('Mostrando 1–10 de 13 exámenes')).toBeTruthy();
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
