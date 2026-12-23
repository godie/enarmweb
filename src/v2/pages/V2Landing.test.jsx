import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Landing from './V2Landing';
import { LANDING_COPY } from '../constants/copy';

describe('V2Landing', () => {
  it('renders plain Spanish hero preview copy without internal V2 or SM-2 jargon', () => {
    render(
      <MemoryRouter>
        <V2Landing />
      </MemoryRouter>
    );

    expect(screen.getByText(LANDING_COPY.heroPreviewTitle)).toBeTruthy();
    expect(screen.getByText(LANDING_COPY.heroPreviewBadge)).toBeTruthy();
    expect(screen.getByRole('img', { name: LANDING_COPY.heroPreviewAriaLabel })).toBeTruthy();
    expect(screen.queryByText(/Panel ENARM V2/i)).toBeNull();
    expect(screen.queryByText(/SM-2/i)).toBeNull();
  });
});
