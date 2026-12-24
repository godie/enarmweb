import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2PixcompBadge from './V2PixcompBadge';
import V2App from '../layouts/V2App';
import V2Landing from '../pages/V2Landing';

describe('V2PixcompBadge', () => {
  it('renders the Pixcomp logo, copyright and external social links with safe attributes', () => {
    const { container } = render(<V2PixcompBadge />);

    const logo = screen.getByAltText('Pixcomp');
    expect(logo).toHaveAttribute('src', '/img/powered-pixcomp.png');
    const logoLink = logo.closest('a');
    expect(logoLink).toHaveAttribute('href', 'https://pixcomp.com');
    expect(logoLink).toHaveAttribute('target', '_blank');
    expect(logoLink).toHaveAttribute('rel', 'noreferrer noopener');
    expect(logoLink).toHaveAttribute('aria-label', 'Pixcomp');

    expect(screen.getByText('© 2026')).toBeInTheDocument();

    const facebook = screen.getByRole('link', { name: /facebook/i });
    expect(facebook).toHaveAttribute('href', 'https://www.facebook.com/PixcompStudio/');
    expect(facebook).toHaveAttribute('target', '_blank');
    expect(facebook).toHaveAttribute('rel', 'noreferrer noopener');
    expect(facebook).toHaveAttribute('aria-label', 'Pixcomp on Facebook');

    const instagram = screen.getByRole('link', { name: /instagram/i });
    expect(instagram).toHaveAttribute('href', 'https://www.instagram.com/pixcompstudio');
    expect(instagram).toHaveAttribute('target', '_blank');
    expect(instagram).toHaveAttribute('rel', 'noreferrer noopener');
    expect(instagram).toHaveAttribute('aria-label', 'Pixcomp on Instagram');

    expect(container.querySelector('.v2-pixcomp-badge')).toBeInTheDocument();
    expect(container.querySelector('.fixed, .sticky')).toBeNull();
  });

  it('supports the inverse tone used on dark footers', () => {
    const { container } = render(<V2PixcompBadge tone="inverse" />);
    expect(container.querySelector('.v2-pixcomp-badge--inverse')).toBeInTheDocument();
  });

  it('is placed in the V2 app shell footer and the landing footer', () => {
    const app = render(
      <MemoryRouter>
        <V2App>
          <div>Contenido</div>
        </V2App>
      </MemoryRouter>
    );
    expect(app.container.querySelector('.v2-app-footer')).toContainElement(screen.getByAltText('Pixcomp'));
    app.unmount();

    const landing = render(
      <MemoryRouter>
        <V2Landing />
      </MemoryRouter>
    );
    expect(landing.container.querySelector('.v2-landing-footer')).toContainElement(screen.getByAltText('Pixcomp'));
  });
});
