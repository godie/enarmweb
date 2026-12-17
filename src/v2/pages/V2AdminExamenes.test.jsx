import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminExamenes from './V2AdminExamenes';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';

vi.mock('../../services/ExamService');
vi.mock('../../services/AlertService', () => ({
  confirmDialog: vi.fn(),
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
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

  it('shows error with Reintentar and retries', async () => {
    ExamService.getExams.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    expect(await screen.findByText('No se pudieron cargar los exámenes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Examen E2E')).toBeTruthy();
  });
});
