import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import V2UnderConstruction from './V2UnderConstruction';

describe('V2UnderConstruction', () => {
  it('renders the title and description', () => {
    render(
      <V2UnderConstruction
        title='Pagos en construcción'
        description='Todavía no está disponible.'
      />
    );

    expect(screen.getByText('Pagos en construcción')).toBeTruthy();
    expect(screen.getByText('Todavía no está disponible.')).toBeTruthy();
  });

  it('renders children when provided', () => {
    render(
      <V2UnderConstruction title='En construcción'>
        <button>Ir al inicio</button>
      </V2UnderConstruction>
    );

    expect(screen.getByText('Ir al inicio')).toBeTruthy();
  });
});
