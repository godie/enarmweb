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
  { id: 1, name: 'Examen E2E', description: 'Descripción E2E', exam_questions: [{ id: 1 }] },
  { id: 2, name: 'Examen sin descripción', description: '', exam_questions: [] },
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
  });

  it('renders real exams with links to edit/new and case counts', async () => {
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'Gestión de Exámenes' })).toBeTruthy();
    const rows = container.querySelectorAll('table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Examen E2E');
    expect(rows[0].children[2].textContent).toBe('1');
    expect(rows[1].textContent).toContain('Sin descripción');
    expect(container.querySelector('a[href="/admin/edit/exam/1"]')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Nuevo examen/i }).getAttribute('href')).toBe('/admin/new/exam');
  });

  it('shows empty state', async () => {
    ExamService.getExams.mockResolvedValue({ data: [] });
    renderPage();
    expect(await screen.findByText('No hay exámenes configurados')).toBeTruthy();
  });

  it('deletes an exam after confirmation', async () => {
    confirmDialog.mockResolvedValue(true);
    ExamService.deleteExam.mockResolvedValue({});
    ExamService.getExams
      .mockResolvedValueOnce({ data: mockExams })
      .mockResolvedValueOnce({ data: [mockExams[1]] });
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
