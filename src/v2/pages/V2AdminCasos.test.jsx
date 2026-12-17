import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import V2AdminCasos from './V2AdminCasos';
import ExamService from '../../services/ExamService';

vi.mock('../../services/ExamService');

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
    expect(screen.getByText('Página 1 de 3 · 5 casos')).toBeTruthy();
    expect(container.querySelector('a[href="/admin/edit/caso/10"]')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Nuevo caso/i }).getAttribute('href')).toBe('/admin/new/caso');
  });

  it('paginates using per_page from the API response', async () => {
    const { container } = renderPage();
    await screen.findByText('Casos Clínicos (5)');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(await screen.findByText('Página 2 de 3 · 5 casos')).toBeTruthy();
    await waitFor(() => expect(ExamService.getClinicalCases).toHaveBeenCalledWith(2, { per_page: 10 }));
    expect(container.querySelector('table tbody tr').textContent).toContain('Caso C');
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
});
