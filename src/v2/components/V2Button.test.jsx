import { createRef } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Link } from 'react-router-dom';
import V2Button, { V2_BUTTON_VARIANTS } from './V2Button';

describe('V2Button', () => {
  it.each(Object.entries(V2_BUTTON_VARIANTS))(
    'renders variant "%s" with canonical class "%s"',
    (variant, expectedClass) => {
      render(<V2Button variant={variant}>Acción</V2Button>);
      const button = screen.getByRole('button', { name: 'Acción' });
      for (const token of expectedClass.split(' ')) {
        expect(button).toHaveClass(token);
      }
      expect(button).toHaveAttribute('type', 'button');
    }
  );

  it('defaults to filled variant and falls back to filled for unknown variants', () => {
    const { rerender } = render(<V2Button>Guardar</V2Button>);
    expect(screen.getByRole('button', { name: 'Guardar' })).toHaveClass('v2-btn-filled');

    rerender(<V2Button variant='non-existent'>Guardar</V2Button>);
    expect(screen.getByRole('button', { name: 'Guardar' })).toHaveClass('v2-btn-filled');
  });

  it('forwards ref, disabled, type, className, aria-* attributes, and click handlers', () => {
    const ref = createRef();
    const onClick = vi.fn();

    render(
      <V2Button
        ref={ref}
        type='submit'
        variant='destructive'
        className='v2-btn-full'
        disabled
        aria-label='Eliminar cuenta'
        aria-describedby='delete-hint'
        onClick={onClick}
      >
        Eliminar
      </V2Button>
    );

    const button = screen.getByRole('button', { name: 'Eliminar cuenta' });
    expect(ref.current).toBe(button);
    expect(button).toHaveAttribute('type', 'submit');
    expect(button).toHaveClass('v2-btn-destructive', 'v2-btn-full');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-describedby', 'delete-hint');

    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('supports rendering as a router Link without injecting button type', () => {
    render(
      <MemoryRouter>
        <V2Button as={Link} to='/forgot-password' variant='filled' className='v2-text-decoration-none'>
          Recuperar acceso
        </V2Button>
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: 'Recuperar acceso' });
    expect(link).toHaveAttribute('href', '/forgot-password');
    expect(link).toHaveClass('v2-btn-filled', 'v2-text-decoration-none');
    expect(link).not.toHaveAttribute('type');
  });
});
