import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Landing from './V2Landing';

describe('V2Landing', () => {
  it('displays plain Spanish hero preview labels without internal version or algorithm jargon', () => {
    render(
      <MemoryRouter>
        <V2Landing />
      </MemoryRouter>
    );

    expect(screen.getByText('Panel ENARM')).toBeInTheDocument();
    expect(screen.getByText('Repaso Inteligente')).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: 'Panel médico ENARM con métricas de preparación y dominio por especialidad',
      })
    ).toBeInTheDocument();
    expect(screen.queryByText(/Panel ENARM V2/i)).toBeNull();
    expect(screen.queryByText(/SM-2/i)).toBeNull();
  });
});
