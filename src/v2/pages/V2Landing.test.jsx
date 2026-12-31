import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Landing from './V2Landing';

const analyticsMock = vi.hoisted(() => ({
  configured: false,
  clearAnalyticsConsent: vi.fn(),
}));

vi.mock('../../services/analytics', () => ({
  isAnalyticsConfigured: () => analyticsMock.configured,
  clearAnalyticsConsent: analyticsMock.clearAnalyticsConsent,
}));

describe('V2Landing', () => {
  beforeEach(() => {
    analyticsMock.configured = false;
    analyticsMock.clearAnalyticsConsent.mockClear();
  });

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

  it('renders interactive footer directory links to landing sections and public auth routes without dead placeholders', () => {
    render(
      <MemoryRouter>
        <V2Landing />
      </MemoryRouter>
    );

    expect(document.getElementById('especialidades')).toBeInTheDocument();
    expect(document.getElementById('comunidad')).toBeInTheDocument();

    const footer = document.querySelector('.v2-landing-footer');
    const footerNav = within(footer).getByRole('navigation', { name: 'Enlaces del pie de página' });

    const expectedLinks = [
      ['Especialidades', '#especialidades'],
      ['Comunidad', '#comunidad'],
      ['Crear cuenta', '/signup'],
      ['Iniciar sesión', '/login'],
      ['Recuperar contraseña', '/forgot-password'],
    ];

    const links = within(footerNav).getAllByRole('link');
    expect(links).toHaveLength(expectedLinks.length);

    expectedLinks.forEach(([label, href]) => {
      const link = within(footerNav).getByRole('link', { name: label });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveClass('v2-landing-footer-link');
    });

    ['Características', 'Simulacros', 'Ranking', 'Guías GPC', 'Blog Médico', 'Soporte'].forEach((label) => {
      expect(within(footer).queryByText(label)).toBeNull();
    });
  });

  it('renders a non-floating analytics preferences trigger in the landing footer when configured', () => {
    analyticsMock.configured = true;
    render(
      <MemoryRouter>
        <V2Landing />
      </MemoryRouter>
    );

    const footer = document.querySelector('.v2-landing-footer');
    const trigger = screen.getByRole('button', { name: 'Cambiar preferencias de analítica (PostHog)' });
    expect(footer).toContainElement(trigger);
    expect(trigger).toHaveClass('v2-consent-footer-btn', 'v2-consent-footer-btn--inverse');

    fireEvent.click(trigger);
    expect(analyticsMock.clearAnalyticsConsent).toHaveBeenCalledTimes(1);
  });
});
