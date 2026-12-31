import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import V2AdminCasos from './V2AdminCasos';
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

const page1 = {
  current_page: 1,
  per_page: 2,
  total_entries: 5,
  clinical_cases: [
    { id: 10, name: 'Caso A', category_id: 1, status: 'pending' },
    { id: 11, name: 'Caso B', category_id: 2, status: 'published' },
  ],
};

const renderPage = (path = '/admin/casos/1') => render(
  <MemoryRouter initialEntries={[path]}>
    <Route path="/admin/casos/:page">
      <V2AdminCasos />
    </Route>
  </MemoryRouter>
);

describe('V2AdminCasos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    ExamService.getClinicalCases.mockImplementation(async (page) => {
      if (page === 2) {
        return {
          data: {
            current_page: 2,
            per_page: 2,
            total_entries: 5,
            clinical_cases: [{ id: 12, name: 'Caso C', category_id: 1, status: 'rejected' }],
          },
        };
      }
      return { data: page1 };
    });
    ExamService.getCaso.mockImplementation(async (id) => ({
      data: { id, questions: id === 10 ? [{ id: 1 }, { id: 2 }, { id: 3 }] : [] },
    }));
  });

  it('renders real cases with detail question counts and per_page pagination', async () => {
    const { container } = renderPage();

    expect(await screen.findByText('Casos Clínicos (5)')).toBeTruthy();
    expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1, { per_page: 10 });
    expect(ExamService.getCaso).toHaveBeenCalledWith(10);
    expect(ExamService.getCaso).toHaveBeenCalledWith(11);

    const rows = container.querySelectorAll('table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Caso A');
    expect(rows[0].textContent).toContain('Urgencias');
    expect(rows[0].textContent).toContain('Pendiente');
    expect(rows[0].children[3].textContent).toBe('3');
    expect(rows[1].children[3].textContent).toBe('0');
    expect(screen.getByText('Mostrando 1–2 de 5 casos')).toBeTruthy();
    expect(screen.getByText('Página 1 de 3')).toBeTruthy();
    expect(screen.queryByText('Página 1 de 3 · 5 casos')).toBeNull();
    expect(container.querySelector('a[href="/admin/casos/ver/10"]')).toBeTruthy();
    expect(container.querySelector('a[href="/admin/casos/ver/10"]').className).toContain('v2-btn-flat');
    expect(container.querySelector('a[href="/caso-estudio/10"]')).toBeNull();
    expect(container.querySelector('a[href="/admin/edit/caso/10"]')).toBeTruthy();
    expect(container.querySelector('a[href="/admin/edit/caso/10"]').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Eliminar caso Caso A').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Ver caso Caso A').title).toBe('Ver caso Caso A');
    expect(screen.getByRole('link', { name: /Nuevo caso/i }).getAttribute('href')).toBe('/admin/new/caso');
  });

  it('paginates using per_page from the API response', async () => {
    const { container } = renderPage();
    await screen.findByText('Casos Clínicos (5)');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(await screen.findByText('Página 2 de 3')).toBeTruthy();
    expect(screen.getByText('Mostrando 3–4 de 5 casos')).toBeTruthy();
    await waitFor(() => expect(ExamService.getClinicalCases).toHaveBeenCalledWith(2, { per_page: 10 }));
    expect(container.querySelector('table tbody tr').textContent).toContain('Caso C');
  });


  it('filters by search, specialty and status through API params', async () => {
    renderPage();
    await screen.findByText('Casos Clínicos (5)');

    fireEvent.change(screen.getByLabelText('Buscar caso'), { target: { value: 'E2E' } });
    await waitFor(() => expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1, { per_page: 10, q: 'E2E' }), { timeout: 1200 });

    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: '1' } });
    await waitFor(() => expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1, { per_page: 10, q: 'E2E', category_id: '1' }));

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'pending' } });
    await waitFor(() => expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1, { per_page: 10, q: 'E2E', category_id: '1', status: 'pending' }));
  });

  it('deletes a case after confirmation and updates the total', async () => {
    confirmDialog.mockResolvedValue(true);
    ExamService.deleteClinicalCase.mockResolvedValue({});
    const { container } = renderPage();
    await screen.findByText('Casos Clínicos (5)');

    fireEvent.click(screen.getByLabelText('Eliminar caso Caso A'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    await waitFor(() => expect(ExamService.deleteClinicalCase).toHaveBeenCalledWith(10));
    await waitFor(() => expect(container.querySelectorAll('table tbody tr').length).toBe(1));
    expect(screen.getByText('Casos Clínicos (4)')).toBeTruthy();
    expect(screen.queryByText('Caso A')).toBeNull();
  });

  it('does not delete a case when cancelled', async () => {
    confirmDialog.mockResolvedValue(false);
    renderPage();
    await screen.findByText('Casos Clínicos (5)');
    fireEvent.click(screen.getByLabelText('Eliminar caso Caso A'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    expect(ExamService.deleteClinicalCase).not.toHaveBeenCalled();
  });

  it('shows — when detail question count is unavailable', async () => {
    ExamService.getCaso.mockRejectedValue(new Error('detail error'));
    const { container } = renderPage();
    await screen.findByText('Casos Clínicos (5)');
    const rows = container.querySelectorAll('table tbody tr');
    expect(rows[0].children[3].textContent).toBe('—');
  });

  it('shows error with Reintentar and retries', async () => {
    ExamService.getClinicalCases.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    expect(await screen.findByText('No se pudieron cargar los casos clínicos.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Casos Clínicos (5)')).toBeTruthy();
    expect(ExamService.getClinicalCases).toHaveBeenCalledTimes(2);
  });

  it('shows dismissible success banner on delete and clears empty filtered state', async () => {
    confirmDialog.mockResolvedValue(true);
    ExamService.deleteClinicalCase.mockResolvedValue({});
    ExamService.getClinicalCases.mockImplementation(async (_page, params = {}) => {
      if (params.q === 'inexistente') {
        return { data: { current_page: 1, per_page: 10, total_entries: 0, clinical_cases: [] } };
      }
      return { data: page1 };
    });

    renderPage();
    await screen.findByText('Casos Clínicos (5)');

    fireEvent.click(screen.getByLabelText('Eliminar caso Caso A'));
    expect(await screen.findByText('Caso clínico eliminado correctamente.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByText('Caso clínico eliminado correctamente.')).toBeNull();

    fireEvent.change(screen.getByLabelText('Buscar caso'), { target: { value: 'inexistente' } });
    expect(await screen.findByText('No se encontraron casos clínicos.', {}, { timeout: 1200 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByText('Caso A')).toBeTruthy();
    expect(screen.getByLabelText('Buscar caso').value).toBe('');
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
