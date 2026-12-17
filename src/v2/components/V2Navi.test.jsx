import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Navi from './V2Navi';
import Auth from '../../modules/Auth';

describe('V2Navi', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders all navigation items for an admin', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(true);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    const navItems = [
      "Inicio", "Práctica", "Simulacro", "Ranking", "Imágenes",
      "Repaso", "Biblioteca", "Errores", "Contribuir", "Mis Casos",
      "Mensajes", "Suscripción", "Cupones", "Admin", "Perfil"
    ];

    navItems.forEach(item => {
      expect(screen.getByText(item)).toBeDefined();
    });
  });

  it('hides the Admin item for non-admin users', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    expect(screen.queryByText('Admin')).toBeNull();
    expect(screen.getByText('Perfil')).toBeDefined();
  });

  it('contains refactored CSS classes', () => {
    const { container } = render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    expect(container.querySelector('.v2-nav-rail')).toBeDefined();
    expect(container.querySelector('.v2-nav-logo')).toBeDefined();
    expect(container.querySelector('.v2-nav-items-container')).toBeDefined();
    expect(container.querySelector('.v2-nav-footer')).toBeDefined();
  });

  it('toggles theme on button click', () => {
    const setAttributeSpy = vi.spyOn(document.documentElement, 'setAttribute');
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation((key) => {
      if (key === 'theme') return 'light';
      return null;
    });
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    const themeButton = screen.getByLabelText('Cambiar a modo oscuro');
    fireEvent.click(themeButton);

    expect(setAttributeSpy).toHaveBeenCalledWith('theme', 'dark');
    expect(setItemSpy).toHaveBeenCalledWith('theme', 'dark');

    // Icon and label should update
    expect(screen.getByLabelText('Cambiar a modo claro')).toBeDefined();
    expect(screen.getByText('light_mode')).toBeDefined();

    setAttributeSpy.mockRestore();
    getItemSpy.mockRestore();
    setItemSpy.mockRestore();
  });

  it('renders logo as a link to dashboard', () => {
    render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    const logoLink = screen.getByLabelText('Ir al inicio');
    expect(logoLink.getAttribute('href')).toBe('/dashboard');
  });

  it('keeps a fixed order independent of stored frequency and removes the frequency hint', () => {
    vi.spyOn(Auth, 'isAdmin').mockReturnValue(false);
    localStorage.setItem('v2_nav_frequency', JSON.stringify({ '/perfil': 99, '/mensajes': 50 }));

    const { container } = render(
      <MemoryRouter>
        <V2Navi />
      </MemoryRouter>
    );

    const railLabels = [...container.querySelectorAll('.v2-nav-items-container .v2-nav-label')]
      .map((el) => el.textContent);
    expect(railLabels).toEqual([
      'Inicio', 'Práctica', 'Simulacro', 'Ranking', 'Imágenes', 'Repaso', 'Ver más',
    ]);

    const drawerLabels = [...container.querySelectorAll('.v2-nav-drawer-item .v2-label-large')]
      .map((el) => el.textContent);
    expect(drawerLabels).toEqual([
      'Biblioteca', 'Errores', 'Contribuir', 'Mis Casos', 'Mensajes',
      'Suscripción', 'Cupones', 'Perfil',
    ]);

    expect(screen.queryByText('Los items se ordenan según tu uso')).toBeNull();
    localStorage.removeItem('v2_nav_frequency');
  });
});
