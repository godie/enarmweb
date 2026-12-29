import { useSyncExternalStore } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AnalyticsConsentBanner from './AnalyticsConsentBanner';
import V2ConsentFooterTrigger from '../v2/components/V2ConsentFooterTrigger';

const analyticsState = vi.hoisted(() => ({
  consent: 'unset',
  configured: true,
  setConsent: vi.fn(),
  clearConsent: vi.fn(),
  listeners: new Set(),
  emit() {
    this.listeners.forEach((listener) => listener());
  },
}));

vi.mock('../services/analytics', () => ({
  isAnalyticsConfigured: () => analyticsState.configured,
  useAnalyticsConsent: () =>
    useSyncExternalStore(
      (listener) => {
        analyticsState.listeners.add(listener);
        return () => analyticsState.listeners.delete(listener);
      },
      () => analyticsState.consent
    ),
  setAnalyticsConsent: (value) => {
    analyticsState.setConsent(value);
    analyticsState.consent = value;
    analyticsState.emit();
    return true;
  },
  clearAnalyticsConsent: () => {
    analyticsState.clearConsent();
    analyticsState.consent = 'unset';
    analyticsState.emit();
    return true;
  },
}));

const renderBannerAt = (route = '/dashboard') => {
  const result = render(
    <MemoryRouter initialEntries={[route]}>
      <AnalyticsConsentBanner />
    </MemoryRouter>
  );
  return {
    ...result,
    rerenderBanner: () =>
      result.rerender(
        <MemoryRouter initialEntries={[route]}>
          <AnalyticsConsentBanner />
        </MemoryRouter>
      ),
  };
};

describe('AnalyticsConsentBanner', () => {
  beforeEach(() => {
    analyticsState.consent = 'unset';
    analyticsState.configured = true;
    analyticsState.setConsent.mockClear();
    analyticsState.clearConsent.mockClear();
  });

  it('stays hidden when analytics is not configured', () => {
    analyticsState.configured = false;
    const { container } = renderBannerAt('/dashboard');
    expect(container).toBeEmptyDOMElement();
  });

  it('explains PostHog scope and stores accept/reject decisions without rendering a floating pill afterwards', () => {
    const { container, rerenderBanner } = renderBannerAt('/dashboard');
    expect(screen.getByRole('region', { name: 'Preferencias de analítica' })).toBeInTheDocument();
    expect(screen.getByText(/Analítica de producto con PostHog/)).toBeInTheDocument();
    expect(screen.getByText(/solo controla PostHog; Google Analytics\/GTM no cambia/)).toBeInTheDocument();
    expect(screen.getByText(/ID numérico seudónimo/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }));
    expect(analyticsState.setConsent).toHaveBeenCalledWith('rejected');

    rerenderBanner();
    expect(screen.queryByRole('region', { name: 'Preferencias de analítica' })).toBeNull();
    expect(container.querySelector('.v2-consent-link')).toBeNull();
    expect(container).toBeEmptyDOMElement();

    analyticsState.consent = 'unset';
    rerenderBanner();
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }));
    expect(analyticsState.setConsent).toHaveBeenLastCalledWith('accepted');

    rerenderBanner();
    expect(screen.queryByRole('region', { name: 'Preferencias de analítica' })).toBeNull();
    expect(container.querySelector('.v2-consent-link')).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });

  it.each(['/dashboard', '/practica', '/simulacro/setup', '/flashcards', '/mensajes', '/admin'])(
    'does not render a fixed floating pill on %s when consent is already set',
    (route) => {
      analyticsState.consent = 'accepted';
      const { container } = renderBannerAt(route);
      expect(container).toBeEmptyDOMElement();
      expect(container.querySelector('.v2-consent-link')).toBeNull();
    }
  );

  it('applies route-appropriate layout offset classes for player, admin, and public routes', () => {
    const player = renderBannerAt('/dashboard');
    const playerRegion = screen.getByRole('region', { name: 'Preferencias de analítica' });
    expect(playerRegion).toHaveClass('v2-consent-banner', 'v2-consent-banner--player');
    expect(playerRegion).not.toHaveClass('v2-consent-banner--admin');
    player.unmount();

    const admin = renderBannerAt('/admin/usuarios');
    const adminRegion = screen.getByRole('region', { name: 'Preferencias de analítica' });
    expect(adminRegion).toHaveClass('v2-consent-banner', 'v2-consent-banner--admin');
    expect(adminRegion).not.toHaveClass('v2-consent-banner--player');
    admin.unmount();

    const landing = renderBannerAt('/');
    const landingRegion = screen.getByRole('region', { name: 'Preferencias de analítica' });
    expect(landingRegion).toHaveClass('v2-consent-banner');
    expect(landingRegion).not.toHaveClass('v2-consent-banner--player');
    expect(landingRegion).not.toHaveClass('v2-consent-banner--admin');
    landing.unmount();

    renderBannerAt('/login');
    const loginRegion = screen.getByRole('region', { name: 'Preferencias de analítica' });
    expect(loginRegion).toHaveClass('v2-consent-banner');
    expect(loginRegion).not.toHaveClass('v2-consent-banner--player');
    expect(loginRegion).not.toHaveClass('v2-consent-banner--admin');
  });

  it('suppresses the unset consent banner during active timed mock exam sessions', () => {
    const mockSession = renderBannerAt('/simulacro/sesion/42');
    expect(mockSession.container).toBeEmptyDOMElement();
    mockSession.unmount();

    const timedCase = renderBannerAt('/caso/101?modo=simulacro');
    expect(timedCase.container).toBeEmptyDOMElement();
    timedCase.unmount();

    // Non-timed practice case still shows the unset banner aligned to the player rail
    renderBannerAt('/caso/101?modo=aprendizaje');
    expect(screen.getByRole('region', { name: 'Preferencias de analítica' })).toHaveClass(
      'v2-consent-banner',
      'v2-consent-banner--player'
    );
  });

  it('does not steal focus when the initial unset banner appears automatically', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AnalyticsConsentBanner />
        <main>
          <button type='button'>Acción principal</button>
        </main>
        <footer>
          <V2ConsentFooterTrigger />
        </footer>
      </MemoryRouter>
    );

    const banner = screen.getByRole('region', { name: 'Preferencias de analítica' });
    expect(banner).toBeInTheDocument();
    expect(banner.contains(document.activeElement)).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it('moves focus into the banner on keyboard activation from the footer trigger and restores focus on decision', () => {
    analyticsState.consent = 'accepted';
    render(
      <MemoryRouter initialEntries={['/']}>
        <AnalyticsConsentBanner />
        <footer>
          <V2ConsentFooterTrigger />
        </footer>
      </MemoryRouter>
    );

    expect(screen.queryByRole('region', { name: 'Preferencias de analítica' })).toBeNull();

    const trigger = screen.getByRole('button', { name: 'Cambiar preferencias de analítica (PostHog)' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    // Simulate keyboard activation (Enter on native button triggers click)
    fireEvent.keyDown(trigger, { key: 'Enter' });
    fireEvent.click(trigger);

    const banner = screen.getByRole('region', { name: 'Preferencias de analítica' });
    const rejectBtn = screen.getByRole('button', { name: 'Rechazar' });
    const acceptBtn = screen.getByRole('button', { name: 'Aceptar' });
    expect(banner).toBeInTheDocument();
    expect(document.activeElement).toBe(rejectBtn);

    // Deciding via keyboard on Aceptar closes the banner and restores focus to the footer trigger
    acceptBtn.focus();
    fireEvent.keyDown(acceptBtn, { key: 'Enter' });
    fireEvent.click(acceptBtn);

    expect(screen.queryByRole('region', { name: 'Preferencias de analítica' })).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Reopening via Space and rejecting also restores focus to the footer trigger
    fireEvent.keyDown(trigger, { key: ' ' });
    fireEvent.click(trigger);

    const reopenedRejectBtn = screen.getByRole('button', { name: 'Rechazar' });
    expect(document.activeElement).toBe(reopenedRejectBtn);

    fireEvent.keyDown(reopenedRejectBtn, { key: ' ' });
    fireEvent.click(reopenedRejectBtn);

    expect(screen.queryByRole('region', { name: 'Preferencias de analítica' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('moves focus into an already-open banner when activated explicitly from the footer trigger', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AnalyticsConsentBanner />
        <footer>
          <V2ConsentFooterTrigger />
        </footer>
      </MemoryRouter>
    );

    const trigger = screen.getByRole('button', { name: 'Cambiar preferencias de analítica (PostHog)' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.keyDown(trigger, { key: 'Enter' });
    fireEvent.click(trigger);

    const rejectBtn = screen.getByRole('button', { name: 'Rechazar' });
    expect(document.activeElement).toBe(rejectBtn);

    fireEvent.click(rejectBtn);
    expect(screen.queryByRole('region', { name: 'Preferencias de analítica' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
