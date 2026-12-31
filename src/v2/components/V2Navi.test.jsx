import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2Navi from './V2Navi';
import Auth from '../../modules/Auth';
import UnreadMessagesContext from '../contexts/UnreadMessagesContext';

const featureState = vi.hoisted(() => ({ stripeEnabled: true, couponsEnabled: true, loading: false }));
vi.mock('../hooks/useFeatureFlags', () => ({
  default: () => ({
    features: { stripeEnabled: featureState.stripeEnabled, couponsEnabled: featureState.couponsEnabled, specialistsEnabled: false },
    loading: featureState.loading,
  }),
}));

const mockMatchMedia = (matches) => {
  const listeners = new Set();
  const mql = {
    matches,
    media: '(max-width: 767px)',
    addEventListener: vi.fn((event, cb) => {
      if (event === 'change') listeners.add(cb);
    }),
    removeEventListener: vi.fn((event, cb) => {
      if (event === 'change') listeners.delete(cb);
    }),
    addListener: vi.fn((cb) => listeners.add(cb)),
    removeListener: vi.fn((cb) => listeners.delete(cb)),
    dispatchChange: (nextMatches) => {
      mql.matches = nextMatches;
      listeners.forEach((cb) => cb({ matches: nextMatches }));
    },
  };

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockReturnValue(mql),
  });

  return mql;
};

describe('V2Navi', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    featureState.stripeEnabled = true;
    featureState.couponsEnabled = true;
    featureState.loading = false;
    mockMatchMedia(false);
  });

  it('renders the five core study tabs and Más trigger in fixed order', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);
    localStorage.setItem('v2_nav_frequency', JSON.stringify({ '/perfil': 99, '/mensajes': 50 }));

    const { container } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <V2Navi />
      </MemoryRouter>
    );

    const railLabels = [...container.querySelectorAll('.v2-nav-items-container .v2-nav-label')]
      .map((el) => el.textContent);
    expect(railLabels).toEqual([
      'Inicio', 'Práctica', 'Simulacro', 'Repaso', 'Errores', 'Más',
    ]);
    expect(screen.queryByText('Los items se ordenan según tu uso')).toBeNull();

    localStorage.removeItem('v2_nav_frequency');
  });

  it('renders a distinct brand logo icon that links to dashboard and differs from Práctica', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    const logoLink = screen.getByLabelText('Ir al inicio');
    expect(logoLink.getAttribute('href')).toBe('/dashboard');
    expect(logoLink.querySelector('svg')).not.toBeNull();
    expect(logoLink.textContent).not.toContain('medical_services');

    const practicaLink = screen.getByRole('link', { name: 'Práctica' });
    expect(practicaLink.querySelector('i')?.textContent).toBe('medical_services');
  });

  it('gives every rail navigation link an accessible name', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);
    const { container } = render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    const links = [...container.querySelectorAll('.v2-nav-items-container a.v2-nav-item')];
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      'Inicio', 'Práctica', 'Simulacro', 'Repaso', 'Errores',
    ]);
    expect(screen.getByRole('link', { name: 'Repaso' })).toHaveAttribute('href', '/flashcards');
  });

  it('declares the Spanish-Mexico document language', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    expect(html).toContain('<html lang="es-MX">');
  });

  it('keeps the closed drawer out of the DOM and accessibility tree', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(true);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('Recursos')).toBeNull();
    expect(screen.queryByText('Comunidad')).toBeNull();
    expect(screen.queryByText('Cuenta')).toBeNull();
    expect(screen.queryByText('Biblioteca')).toBeNull();
    expect(screen.queryByText('Admin')).toBeNull();
  });

  it('opens grouped Recursos, Comunidad, and Cuenta sections on desktop without duplicating footer links', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }));

    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    expect(dialog).toBeInTheDocument();

    const recursos = within(dialog).getByRole('region', { name: 'Recursos' });
    expect(within(recursos).getByRole('link', { name: 'Imágenes' })).toHaveAttribute('href', '/imagenes');
    const bibliotecaLink = within(recursos).getByRole('link', { name: 'Biblioteca' });
    expect(bibliotecaLink).toHaveAttribute('href', '/biblioteca');
    expect(within(bibliotecaLink).queryByText('Pronto')).toBeNull();
    expect(within(dialog).queryByText('Pronto')).toBeNull();

    const comunidad = within(dialog).getByRole('region', { name: 'Comunidad' });
    expect(within(comunidad).getByRole('link', { name: 'Ranking' })).toHaveAttribute('href', '/leaderboard');
    expect(within(comunidad).getByRole('link', { name: 'Contribuir' })).toHaveAttribute('href', '/contribuir');
    expect(within(comunidad).getByRole('link', { name: 'Mis Casos' })).toHaveAttribute('href', '/mis-contribuciones');
    expect(within(comunidad).getByRole('link', { name: 'Mensajes' })).toHaveAttribute('href', '/mensajes');

    const cuenta = within(dialog).getByRole('region', { name: 'Cuenta' });
    expect(within(cuenta).queryByRole('link', { name: 'Perfil' })).toBeNull();
    expect(within(cuenta).getByRole('link', { name: 'Suscripción' })).toHaveAttribute('href', '/suscripcion');
    expect(within(cuenta).getByRole('link', { name: 'Cupones' })).toHaveAttribute('href', '/cupones');
    expect(within(cuenta).queryByRole('link', { name: 'Admin' })).toBeNull();
    expect(within(cuenta).queryByRole('link', { name: 'Cerrar sesión' })).toBeNull();
  });

  it('shows Admin inside Cuenta only for admin users', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(true);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }));

    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    const cuenta = within(dialog).getByRole('region', { name: 'Cuenta' });
    expect(within(cuenta).getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  });

  it('exposes direct Perfil, Cerrar sesión, and theme toggle actions in desktop rail footer', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);
    const setAttributeSpy = vi.spyOn(document.documentElement, 'setAttribute');
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation((key) => {
      if (key === 'theme') return 'light';
      return null;
    });
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    const { container } = render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    const footer = container.querySelector('.v2-nav-footer');
    expect(footer).not.toBeNull();
    const perfilLink = within(footer).getByRole('link', { name: 'Perfil' });
    expect(perfilLink).toHaveAttribute('href', '/perfil');
    expect(perfilLink).toHaveAttribute('aria-label', 'Perfil');
    expect(within(footer).getByRole('link', { name: 'Cerrar sesión' })).toHaveAttribute('href', '/logout');

    const themeButton = within(footer).getByLabelText('Cambiar a modo oscuro');
    fireEvent.click(themeButton);

    expect(setAttributeSpy).toHaveBeenCalledWith('theme', 'dark');
    expect(setItemSpy).toHaveBeenCalledWith('theme', 'dark');
    expect(within(footer).getByLabelText('Cambiar a modo claro')).toBeInTheDocument();
    expect(within(footer).getByText('light_mode')).toBeInTheDocument();

    setAttributeSpy.mockRestore();
    getItemSpy.mockRestore();
    setItemSpy.mockRestore();
  });

  it('restores focus to the Más trigger when the drawer closes via Escape or close button', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    const moreButton = screen.getByRole('button', { name: 'Más opciones' });
    fireEvent.click(moreButton);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(moreButton);

    fireEvent.click(moreButton);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(moreButton);
  });

  it('uses mobile bottom sheet at <= 767px without duplicating primary tabs', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);
    mockMatchMedia(true);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    expect(window.matchMedia).toHaveBeenCalledWith('(max-width: 767px)');

    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    expect(dialog).toHaveClass('v2-nav-bottom-sheet');

    // Primary study tabs must not be duplicated inside the mobile sheet
    ['Inicio', 'Práctica', 'Simulacro', 'Repaso', 'Errores'].forEach((label) => {
      expect(within(dialog).queryByRole('link', { name: label })).toBeNull();
    });

    // Secondary items, Perfil, and Cerrar sesión are present on mobile
    expect(within(dialog).getByRole('link', { name: 'Imágenes' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Perfil' })).toHaveAttribute('href', '/perfil');
    expect(within(dialog).getByRole('link', { name: 'Cerrar sesión' })).toHaveAttribute('href', '/logout');
  });

  it.each([
    ['/caso/1', 'Práctica'],
    ['/caso-estudio/1', 'Práctica'],
    ['/simulacro/sesion/1', 'Simulacro'],
    ['/simulacro/resumen', 'Simulacro'],
    ['/flashcards', 'Repaso'],
    ['/flashcards/repaso', 'Repaso'],
    ['/flashcards/crear', 'Repaso'],
    ['/flashcards/generar', 'Repaso'],
  ])('highlights only %s parent tab (%s) with aria-current="page"', (route, expectedLabel) => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    const { container } = render(
      <MemoryRouter initialEntries={[route]}>
        <V2Navi />
      </MemoryRouter>
    );

    const primaryLinks = [...container.querySelectorAll('.v2-nav-items-container a.v2-nav-item')];
    const activeLinks = primaryLinks.filter((link) => link.classList.contains('active'));
    const currentLinks = primaryLinks.filter((link) => link.getAttribute('aria-current') === 'page');

    expect(activeLinks.map((link) => link.getAttribute('aria-label'))).toEqual([expectedLabel]);
    expect(currentLinks.map((link) => link.getAttribute('aria-label'))).toEqual([expectedLabel]);
  });

  it('highlights only footer Perfil on desktop /perfil and leaves Más inactive', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    const { container } = render(
      <MemoryRouter initialEntries={['/perfil']}>
        <V2Navi />
      </MemoryRouter>
    );

    const footer = container.querySelector('.v2-nav-footer');
    const perfilLink = within(footer).getByRole('link', { name: 'Perfil' });
    expect(perfilLink).toHaveClass('active');
    expect(perfilLink).toHaveAttribute('aria-current', 'page');

    const moreButton = screen.getByRole('button', { name: 'Más opciones' });
    expect(moreButton).not.toHaveClass('active');
  });

  it('keeps Más and nested secondary drawer item active on child secondary routes', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(true);

    render(
      <MemoryRouter initialEntries={['/admin/usuarios']}>
        <V2Navi />
      </MemoryRouter>
    );

    const moreButton = screen.getByRole('button', { name: 'Más opciones' });
    expect(moreButton).toHaveClass('active');

    fireEvent.click(moreButton);
    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    const adminLink = within(dialog).getByRole('link', { name: 'Admin' });
    expect(adminLink).toHaveClass('active');
    expect(adminLink).toHaveAttribute('aria-current', 'page');
  });

  it('highlights Más and Perfil inside mobile bottom sheet on /perfil', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);
    mockMatchMedia(true);

    render(
      <MemoryRouter initialEntries={['/perfil']}>
        <V2Navi />
      </MemoryRouter>
    );

    const moreButton = screen.getByRole('button', { name: 'Más opciones' });
    expect(moreButton).toHaveClass('active');

    fireEvent.click(moreButton);
    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    const perfilLink = within(dialog).getByRole('link', { name: 'Perfil' });
    expect(perfilLink).toHaveClass('active');
    expect(perfilLink).toHaveAttribute('aria-current', 'page');
  });

  it('disables Suscripción with Próximamente when stripeEnabled is false without affecting Cupones', () => {
    featureState.stripeEnabled = false;
    featureState.couponsEnabled = true;
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    const cuenta = within(dialog).getByRole('region', { name: 'Cuenta' });

    expect(within(cuenta).queryByRole('link', { name: 'Suscripción' })).toBeNull();
    expect(within(cuenta).getByText('Suscripción').closest('[aria-disabled="true"]')).toBeTruthy();
    expect(within(cuenta).getByRole('link', { name: 'Cupones' })).toHaveAttribute('href', '/cupones');
    expect(within(cuenta).getAllByText('Próximamente')).toHaveLength(1);
  });

  it('disables Cupones with Próximamente when couponsEnabled is false without affecting Suscripción', () => {
    featureState.stripeEnabled = true;
    featureState.couponsEnabled = false;
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    const cuenta = within(dialog).getByRole('region', { name: 'Cuenta' });

    expect(within(cuenta).getByRole('link', { name: 'Suscripción' })).toHaveAttribute('href', '/suscripcion');
    expect(within(cuenta).queryByRole('link', { name: 'Cupones' })).toBeNull();
    expect(within(cuenta).getByText('Cupones').closest('[aria-disabled="true"]')).toBeTruthy();
    expect(within(cuenta).getAllByText('Próximamente')).toHaveLength(1);
  });

  it('disables both Suscripción and Cupones with Próximamente when both flags are false', () => {
    featureState.stripeEnabled = false;
    featureState.couponsEnabled = false;
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    const recursos = within(dialog).getByRole('region', { name: 'Recursos' });
    const bibliotecaLink = within(recursos).getByRole('link', { name: 'Biblioteca' });
    expect(bibliotecaLink).toHaveAttribute('href', '/biblioteca');
    expect(within(bibliotecaLink).queryByText('Pronto')).toBeNull();
    expect(within(bibliotecaLink).queryByText('Próximamente')).toBeNull();

    const cuenta = within(dialog).getByRole('region', { name: 'Cuenta' });

    expect(within(cuenta).queryByRole('link', { name: 'Suscripción' })).toBeNull();
    expect(within(cuenta).queryByRole('link', { name: 'Cupones' })).toBeNull();
    expect(within(cuenta).getAllByText('Próximamente')).toHaveLength(2);
  });

  it('traps Tab focus inside V2NavDrawer and isolates background content while open', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    const { container, unmount } = render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    const moreButton = screen.getByRole('button', { name: 'Más opciones' });
    fireEvent.click(moreButton);

    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(document.body.style.overflow).toBe('hidden');
    expect(container.inert || container.getAttribute('aria-hidden') === 'true').toBe(true);

    const closeBtn = within(dialog).getByRole('button', { name: 'Cerrar menú' });
    const links = within(dialog).getAllByRole('link');
    const lastLink = links[links.length - 1];
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab from first focusable wraps to last
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastLink);

    // Tab from last focusable wraps to first
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);

    // Unmounting while open still cleans up inert and scroll lock
    unmount();
    expect(document.body.style.overflow).toBe('');
    expect(Boolean(container.inert)).toBe(false);
    expect(container.getAttribute('aria-hidden')).toBeNull();
  });

  it('displays unread badge on Más button and Mensajes drawer item without changing the five primary tabs', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    const { container } = render(
      <UnreadMessagesContext.Provider
        value={{
          totalUnread: 3,
          unreadConversationsCount: 2,
          latestMessageAt: null,
          refreshUnreadSummary: vi.fn(),
          syncUnreadCounts: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={['/dashboard']}>
          <V2Navi />
        </MemoryRouter>
      </UnreadMessagesContext.Provider>
    );

    const railLabels = [...container.querySelectorAll('.v2-nav-items-container .v2-nav-label')]
      .map((el) => el.textContent);
    expect(railLabels).toEqual([
      'Inicio', 'Práctica', 'Simulacro', 'Repaso', 'Errores', 'Más',
    ]);

    const moreButton = screen.getByRole('button', { name: 'Más opciones (3 mensajes sin leer)' });
    const moreBadge = moreButton.querySelector('.v2-nav-unread-badge');
    expect(moreBadge).not.toBeNull();
    expect(moreBadge.textContent).toBe('3');

    fireEvent.click(moreButton);
    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    const comunidad = within(dialog).getByRole('region', { name: 'Comunidad' });
    const mensajesLink = within(comunidad).getByRole('link', { name: /Mensajes/i });
    expect(mensajesLink).toHaveAttribute('href', '/mensajes');
    const drawerBadge = mensajesLink.querySelector('.v2-nav-drawer-badge-unread');
    expect(drawerBadge).not.toBeNull();
    expect(drawerBadge.textContent).toBe('3');
  });

  it('closes the navigation drawer when location.pathname changes via browser back navigation', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);
    const history = createMemoryHistory({ initialEntries: ['/dashboard', '/practica'], initialIndex: 1 });

    render(
      <Router history={history}>
        <V2Navi />
      </Router>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    expect(screen.getByRole('dialog', { name: 'Más opciones' })).toBeInTheDocument();

    act(() => {
      history.goBack();
    });

    expect(history.location.pathname).toBe('/dashboard');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
