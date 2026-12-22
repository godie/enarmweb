import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Landing from './V2Landing';

describe('V2Landing', () => {
  it('renders clean Spanish ENARM branding without internal jargon', () => {
    render(
      <MemoryRouter>
        <V2Landing />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Domina el ENARM con Preparación Inteligente');
    expect(screen.getByText('ENARM')).toBeTruthy();
    expect(screen.queryByText(/Tecnología MD3/i)).toBeNull();
    expect(screen.queryByText(/ENARM V2/i)).toBeNull();
  });
});
