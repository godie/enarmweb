import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2AdminApp, { ADMIN_SECTIONS } from './V2AdminApp';
import { assertCleanConsole, CONSOLE_ERROR_PATTERNS } from '../../test/setupTests';

const renderLayout = (path = '/admin') => render(
  <MemoryRouter initialEntries={[path]}>
    <V2AdminApp>
      <div data-testid="admin-child">Contenido</div>
    </V2AdminApp>
  </MemoryRouter>
);

describe('V2AdminApp', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.setAttribute('theme', 'light');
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

  it('closes the mobile menu and restores scroll on history navigation with the menu open', () => {
    const history = createMemoryHistory({ initialEntries: ['/admin', '/admin/casos/1'], initialIndex: 1 });
    const { container } = render(
      <Router history={history}>
        <V2AdminApp>
          <div data-testid="admin-child">Contenido</div>
        </V2AdminApp>
      </Router>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    expect(container.querySelector('.v2-admin-sidebar').className).toContain('open');
    expect(document.body.style.overflow).toBe('hidden');

    act(() => { history.goBack(); });

    expect(history.location.pathname).toBe('/admin');
    expect(container.querySelector('.v2-admin-sidebar').className).not.toContain('open');
    expect(document.body.style.overflow).toBe('');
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
