import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminContribuciones from './V2AdminContribuciones';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';

vi.mock('../../services/ExamService');
vi.mock('../../services/AlertService', () => ({
  confirmDialog: vi.fn(),
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
}));

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminContribuciones />
  </MemoryRouter>
);

describe('V2AdminContribuciones', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    ExamService.getClinicalCases.mockImplementation(async (page) => {
      if (page === 1) {
        return {
          data: {
            current_page: 1,
            per_page: 2,
            total_entries: 4,
            clinical_cases: [
              { id: 1, name: 'Caso E2E Pendiente 1', description: 'Desc 1', category_id: 1, status: 'pending' },
              { id: 2, name: 'Caso publicado', description: 'Desc 2', category_id: 1, status: 'published' },
            ],
          },
        };
      }
      return {
        data: {
          current_page: 2,
          per_page: 2,
          total_entries: 4,
          clinical_cases: [
            { id: 3, name: 'Caso E2E Pendiente 2', description: 'Desc 3', category_id: 2, status: 'pending' },
            { id: 4, name: 'Caso rechazado', description: 'Desc 4', category_id: 2, status: 'rejected' },
          ],
        },
      };
    });
    ExamService.updateCaseStatus.mockResolvedValue({ data: { id: 1, status: 'published' } });
  });

  it('fetches all pages and shows only pending cases with approve/reject actions', async () => {
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'Contribuciones' })).toBeTruthy();
    expect(screen.getByText('Casos clínicos pendientes de revisión (2)')).toBeTruthy();
    expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1);
    expect(ExamService.getClinicalCases).toHaveBeenCalledWith(2);
    const rows = container.querySelectorAll('table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Caso E2E Pendiente 1');
    expect(rows[0].textContent).toContain('Urgencias');
    expect(rows[1].textContent).toContain('Caso E2E Pendiente 2');
    expect(screen.queryByText('Caso publicado')).toBeNull();
    expect(screen.queryByText('Caso rechazado')).toBeNull();
    expect(screen.getByLabelText('Aprobar contribución Caso E2E Pendiente 1')).toBeTruthy();
    expect(screen.getByLabelText('Rechazar contribución Caso E2E Pendiente 1')).toBeTruthy();
  });

  it('approves a pending contribution after confirmation and removes it from list', async () => {
    confirmDialog.mockResolvedValue(true);
    renderPage();
    await screen.findByText('Caso E2E Pendiente 1');

    fireEvent.click(screen.getByLabelText('Aprobar contribución Caso E2E Pendiente 1'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    await waitFor(() => expect(ExamService.updateCaseStatus).toHaveBeenCalledWith(1, 'published'));
    await waitFor(() => expect(screen.queryByText('Caso E2E Pendiente 1')).toBeNull());
  });

  it('rejects a pending contribution after confirmation', async () => {
    confirmDialog.mockResolvedValue(true);
    ExamService.updateCaseStatus.mockResolvedValue({ data: { id: 3, status: 'rejected' } });
    renderPage();
    await screen.findByText('Caso E2E Pendiente 2');

    fireEvent.click(screen.getByLabelText('Rechazar contribución Caso E2E Pendiente 2'));
    await waitFor(() => expect(ExamService.updateCaseStatus).toHaveBeenCalledWith(3, 'rejected'));
    await waitFor(() => expect(screen.queryByText('Caso E2E Pendiente 2')).toBeNull());
  });

  it('does not update when confirmation is cancelled', async () => {
    confirmDialog.mockResolvedValue(false);
    renderPage();
    await screen.findByText('Caso E2E Pendiente 1');

    fireEvent.click(screen.getByLabelText('Aprobar contribución Caso E2E Pendiente 1'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    expect(ExamService.updateCaseStatus).not.toHaveBeenCalled();
  });

  it('shows empty pending state', async () => {
    ExamService.getClinicalCases.mockResolvedValue({
      data: { current_page: 1, per_page: 10, total_entries: 1, clinical_cases: [{ id: 9, name: 'Publicado', status: 'published' }] },
    });
    renderPage();
    expect(await screen.findByText('No hay contribuciones pendientes por revisar.')).toBeTruthy();
  });

  it('shows error with Reintentar and retries', async () => {
    ExamService.getClinicalCases.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    expect(await screen.findByText('No se pudieron cargar las contribuciones pendientes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Caso E2E Pendiente 1')).toBeTruthy();
  });
});
