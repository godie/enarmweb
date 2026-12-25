import { useRef, useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2NavDrawer from './V2NavDrawer';

const SAMPLE_GROUPS = [
  {
    id: 'recursos',
    title: 'Recursos',
    items: [
      { path: '/imagenes', icon: 'collections', label: 'Imágenes' },
      { path: '/biblioteca', icon: 'menu_book', label: 'Biblioteca' },
    ],
  },
  {
    id: 'cuenta',
    title: 'Cuenta',
    items: [
      { path: '/suscripcion', icon: 'workspace_premium', label: 'Suscripción' },
    ],
  },
];

const DrawerHarness = ({ initialOpen = false, variant = 'desktop', groups = SAMPLE_GROUPS }) => {
  const [open, setOpen] = useState(initialOpen);
  const triggerRef = useRef(null);

  return (
    <MemoryRouter initialEntries={['/dashboard']}>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        Abrir más opciones
      </button>
      <V2NavDrawer
        isOpen={open}
        onClose={() => setOpen(false)}
        groups={groups}
        variant={variant}
        returnFocusRef={triggerRef}
      />
    </MemoryRouter>
  );
};

describe('V2NavDrawer', () => {
  afterEach(() => {
    document.body.style.overflow = '';
  });

  it('focuses the close button on open, locks body scroll, and exposes dialog semantics with tabIndex=-1', () => {
    document.body.style.overflow = 'auto';
    render(<DrawerHarness />);

    const trigger = screen.getByRole('button', { name: 'Abrir más opciones' });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Más opciones' });
    expect(dialog).toHaveAttribute('id', 'v2-nav-drawer');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cerrar menú' }));
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('traps Tab and Shift+Tab focus inside #v2-nav-drawer', () => {
    render(<DrawerHarness initialOpen />);

    const closeBtn = screen.getByRole('button', { name: 'Cerrar menú' });
    const lastLink = screen.getByRole('link', { name: 'Suscripción' });

    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab on first focusable wraps to last
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastLink);

    // Tab on last focusable wraps back to first
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);
  });

  it('closes on Escape, restores previous body overflow, and returns focus to returnFocusRef', () => {
    document.body.style.overflow = 'scroll';
    render(<DrawerHarness />);

    const trigger = screen.getByRole('button', { name: 'Abrir más opciones' });
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('scroll');
    expect(document.activeElement).toBe(trigger);
  });

  it('restores focus to returnFocusRef when closed via close button', () => {
    render(<DrawerHarness />);

    const trigger = screen.getByRole('button', { name: 'Abrir más opciones' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
