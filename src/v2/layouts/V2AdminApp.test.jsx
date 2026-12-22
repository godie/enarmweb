import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, RouterProvider, createMemoryRouter } from 'react-router';
import V2AdminApp, { ADMIN_SECTIONS } from './V2AdminApp';
import V2AdminCasos from '../pages/V2AdminCasos';
import ExamService from '../../services/ExamService';
import { assertCleanConsole, CONSOLE_ERROR_PATTERNS } from '../../test/setupTests';

vi.mock('../../services/ExamService');

const renderLayout = (path = '/admin') => render(
  <MemoryRouter initialEntries={[path]}>
    <V2AdminApp>
      <div data-testid="admin-child">Contenido</div>
    </V2AdminApp>
  </MemoryRouter>
);

describe('V2AdminApp', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.setAttribute('theme', 'light');
    document.body.style.overflow = '';
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    ExamService.getClinicalCases.mockImplementation(async (page) => ({
      data: {
        current_page: page,
        per_page: 2,
        total_entries: 5,
        clinical_cases: [{
          id: page === 2 ? 12 : 10,
          name: page === 2 ? 'Caso C' : 'Caso A',
          category_id: 1,
          status: 'pending',
        }],
      },
    }));
    ExamService.getCaso.mockResolvedValue({ data: { questions: [] } });
  });

  afterEach(() => {
    document.body.style.overflow = '';
  });

  it('renders the 9 fixed sidebar sections and the back-to-app link', () => {
    const { container } = renderLayout('/admin/casos/1');

    const labels = [...container.querySelectorAll('.v2-admin-nav-item .v2-label-large')].map((el) => el.textContent);
    expect(labels).toEqual([
      'Resumen', 'Casos', 'Preguntas', 'Exámenes', 'Especialidades',
      'Usuarios', 'Flashcards', 'Logros', 'Contribuciones',
    ]);
    expect(ADMIN_SECTIONS).toHaveLength(9);

    const hrefs = [...container.querySelectorAll('.v2-admin-nav-item')].map((el) => el.getAttribute('href'));
    expect(hrefs).toEqual([
      '/admin', '/admin/casos/1', '/admin/questions', '/admin/examenes',
      '/admin/especialidades', '/admin/usuarios', '/admin/flashcards',
      '/admin/logros', '/admin/contribuciones',
    ]);

    const casosLink = container.querySelector('.v2-admin-nav-item[href="/admin/casos/1"]');
    expect(casosLink.className).toContain('active');

    const backLink = screen.getByRole('link', { name: 'Volver a la app' });
    expect(backLink.getAttribute('href')).toBe('/dashboard');
    expect(screen.getByTestId('admin-child')).toBeTruthy();
    expect(container.querySelector('.v2-content-wrapper.v2-admin-content')).toBeTruthy();
  });

  it('marks Resumen active on /admin and Finanzas-like subpaths not active', () => {
    const { container } = renderLayout('/admin');
    expect(container.querySelector('.v2-admin-nav-item[href="/admin"]').className).toContain('active');
    expect(container.querySelector('.v2-admin-nav-item[href="/admin/questions"]').className).not.toContain('active');
  });

  it('opens and closes the responsive menu with button, backdrop and Escape', () => {
    const { container } = renderLayout('/admin');
    const sidebar = container.querySelector('.v2-admin-sidebar');
    expect(sidebar.className).not.toContain('open');

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    expect(sidebar.className).toContain('open');
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.click(container.querySelector('.v2-admin-backdrop'));
    expect(sidebar.className).not.toContain('open');
    expect(document.body.style.overflow).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    expect(sidebar.className).toContain('open');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(sidebar.className).not.toContain('open');
  });

  it('closes the mobile menu after navigating with a sidebar link', () => {
    const { container } = renderLayout('/admin');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    expect(container.querySelector('.v2-admin-sidebar').className).toContain('open');

    fireEvent.click(container.querySelector('.v2-admin-nav-item[href="/admin/logros"]'));
    expect(container.querySelector('.v2-admin-sidebar').className).not.toContain('open');
    expect(document.body.style.overflow).toBe('');
  });

  it('closes the mobile menu on Back, restores previous overflow and returns focus to the toggle', async () => {
    document.body.style.overflow = 'scroll';
    const router = createMemoryRouter(
      [
        {
          path: '*',
          element: (
            <V2AdminApp>
              <div data-testid="admin-child">Contenido</div>
            </V2AdminApp>
          ),
        },
      ],
      { initialEntries: ['/admin', '/admin/casos/1'], initialIndex: 1 }
    );
    const { container } = render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    expect(container.querySelector('.v2-admin-sidebar').className).toContain('open');
    expect(document.body.style.overflow).toBe('hidden');

    const menuLink = container.querySelector('.v2-admin-nav-item[href="/admin/logros"]');
    menuLink.focus();
    expect(document.activeElement).toBe(menuLink);
    await act(async () => { await router.navigate(-1); });

    expect(router.state.location.pathname).toBe('/admin');
    expect(container.querySelector('.v2-admin-sidebar').className).not.toContain('open');
    expect(document.body.style.overflow).toBe('scroll');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Abrir menú de administración' }));
  });

  it('closes the drawer on query-only navigation with the menu open and restores overflow', async () => {
    document.body.style.overflow = 'auto';
    const router = createMemoryRouter(
      [
        {
          path: '*',
          element: (
            <V2AdminApp>
              <div data-testid="admin-child">Contenido</div>
            </V2AdminApp>
          ),
        },
      ],
      { initialEntries: ['/admin/casos/1?status=pending'] }
    );
    const { container } = render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    expect(container.querySelector('.v2-admin-sidebar').className).toContain('open');

    await act(async () => { await router.navigate('/admin/casos/1?status=published'); });

    expect(container.querySelector('.v2-admin-sidebar').className).not.toContain('open');
    expect(document.body.style.overflow).toBe('auto');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Abrir menú de administración' }));
  });

  it('keeps case filters/search/page size and avoids category refetch across route pagination', async () => {
    const router = createMemoryRouter(
      [
        {
          element: (
            <V2AdminApp>
              <Outlet />
            </V2AdminApp>
          ),
          children: [
            { path: '/admin/casos/:page', element: <V2AdminCasos /> },
          ],
        },
      ],
      { initialEntries: ['/admin/casos/1'] }
    );
    render(<RouterProvider router={router} />);
    expect(await screen.findByText('Casos Clínicos (5)')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Buscar caso'), { target: { value: 'Caso' } });
    await waitFor(() => expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1, { per_page: 10, q: 'Caso' }), { timeout: 1200 });
    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: '1' } });
    await waitFor(() => expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1, {
      per_page: 10, q: 'Caso', category_id: '1',
    }));
    fireEvent.change(await screen.findByLabelText('Estado'), { target: { value: 'pending' } });
    await waitFor(() => expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1, {
      per_page: 10, q: 'Caso', category_id: '1', status: 'pending',
    }));
    expect(await screen.findByText('Casos Clínicos (5)')).toBeTruthy();
    expect(ExamService.loadCategories).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(await screen.findByText('Página 2 de 3 · 5 casos')).toBeTruthy();
    await waitFor(() => expect(ExamService.getClinicalCases).toHaveBeenCalledWith(2, {
      per_page: 10, q: 'Caso', category_id: '1', status: 'pending',
    }));
    expect(screen.getByLabelText('Buscar caso').value).toBe('Caso');
    expect(screen.getByLabelText('Especialidad').value).toBe('1');
    expect(screen.getByLabelText('Estado').value).toBe('pending');
    expect(ExamService.loadCategories).toHaveBeenCalledTimes(1);
  });

  it('fails when a blocked console.error warning is emitted', () => {
    expect(() => assertCleanConsole(
      [['Warning: An update to Component inside a test was not wrapped in act(...).']],
      CONSOLE_ERROR_PATTERNS,
      'console.error'
    )).toThrow(/Unexpected console\.error warning/);
    expect(() => assertCleanConsole([['expected API error log']], CONSOLE_ERROR_PATTERNS)).not.toThrow();
  });

  it('applies the saved theme and does not use Materialize layout classes', () => {
    localStorage.setItem('theme', 'dark');
    const { container } = renderLayout('/admin');
    expect(document.documentElement.getAttribute('theme')).toBe('dark');
    expect(container.querySelector('.row, .col, .btn, .preloader-wrapper')).toBeNull();
  });
});
