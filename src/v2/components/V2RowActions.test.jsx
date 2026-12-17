import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2RowActions, { ROW_ACTIONS_VARIANT_KEY } from './V2RowActions';

const actions = [
  { key: 'edit', label: 'Editar elemento', icon: 'edit', to: '/admin/item/1/edit' },
  { key: 'delete', label: 'Eliminar elemento', icon: 'delete', danger: true, onClick: vi.fn() },
];

const renderActions = (props = {}) => render(
  <MemoryRouter>
    <V2RowActions actions={actions} {...props} />
  </MemoryRouter>
);

describe('V2RowActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renders flat icon actions by default with tooltip/aria-label', () => {
    const { container } = renderActions();

    expect(container.querySelector('.v2-row-actions--flat')).toBeTruthy();
    const edit = screen.getByRole('link', { name: 'Editar elemento' });
    expect(edit.getAttribute('href')).toBe('/admin/item/1/edit');
    expect(edit.getAttribute('title')).toBe('Editar elemento');
    expect(edit.className).toContain('v2-btn-flat');
    const del = screen.getByRole('button', { name: 'Eliminar elemento' });
    expect(del.getAttribute('title')).toBe('Eliminar elemento');
    expect(del.className).toContain('v2-btn-flat-danger');

    fireEvent.click(del);
    expect(actions[1].onClick).toHaveBeenCalled();
  });

  it('renders menu variant with 3-dot trigger and role=menu actions', () => {
    renderActions({ variant: 'menu', menuLabel: 'Acciones de fila' });

    const trigger = screen.getByRole('button', { name: 'Acciones de fila' });
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Editar elemento' }).getAttribute('href')).toBe('/admin/item/1/edit');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar elemento' }));
    expect(actions[1].onClick).toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes menu with Escape and outside click', () => {
    renderActions({ variant: 'menu' });
    const trigger = screen.getByRole('button', { name: 'Más acciones' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('localStorage flag overrides default and explicit variants for A/B', () => {
    localStorage.setItem(ROW_ACTIONS_VARIANT_KEY, 'flat');
    const { unmount } = renderActions({ variant: 'menu' });
    expect(screen.queryByRole('button', { name: 'Más acciones' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Eliminar elemento' })).toBeTruthy();
    unmount();

    localStorage.setItem(ROW_ACTIONS_VARIANT_KEY, 'menu');
    renderActions();
    expect(screen.getByRole('button', { name: 'Más acciones' })).toBeTruthy();
  });
});
