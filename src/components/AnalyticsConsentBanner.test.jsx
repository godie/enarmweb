import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AnalyticsConsentBanner from './AnalyticsConsentBanner';

const analyticsState = vi.hoisted(() => ({
  consent: 'unset',
  configured: true,
  setConsent: vi.fn(),
  clearConsent: vi.fn(),
}));

vi.mock('../services/analytics', () => ({
  isAnalyticsConfigured: () => analyticsState.configured,
  useAnalyticsConsent: () => analyticsState.consent,
  setAnalyticsConsent: (value) => {
    analyticsState.setConsent(value);
    analyticsState.consent = value;
    return true;
  },
  clearAnalyticsConsent: () => {
    analyticsState.clearConsent();
    analyticsState.consent = 'unset';
    return true;
  },
}));

describe('AnalyticsConsentBanner', () => {
  beforeEach(() => {
    analyticsState.consent = 'unset';
    analyticsState.configured = true;
    analyticsState.setConsent.mockClear();
    analyticsState.clearConsent.mockClear();
  });

  it('stays hidden when analytics is not configured', () => {
    analyticsState.configured = false;
    const { container } = render(<AnalyticsConsentBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('explains PostHog scope and stores accept/reject decisions', () => {
    const { rerender } = render(<AnalyticsConsentBanner />);
    expect(screen.getByRole('region', { name: 'Preferencias de analítica' })).toBeInTheDocument();
    expect(screen.getByText(/Analítica de producto con PostHog/)).toBeInTheDocument();
    expect(screen.getByText(/solo controla PostHog; Google Analytics\/GTM no cambia/)).toBeInTheDocument();
    expect(screen.getByText(/ID numérico seudónimo/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }));
    expect(analyticsState.setConsent).toHaveBeenCalledWith('rejected');

    rerender(<AnalyticsConsentBanner />);
    expect(screen.queryByRole('region', { name: 'Preferencias de analítica' })).toBeNull();

    analyticsState.consent = 'unset';
    rerender(<AnalyticsConsentBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }));
    expect(analyticsState.setConsent).toHaveBeenLastCalledWith('accepted');

    rerender(<AnalyticsConsentBanner />);
    expect(screen.queryByRole('region', { name: 'Preferencias de analítica' })).toBeNull();
  });

  it('keeps a preferences link available after deciding so consent can be reviewed or withdrawn without a session', () => {
    analyticsState.consent = 'rejected';
    const { rerender } = render(<AnalyticsConsentBanner />);

    const link = screen.getByRole('button', { name: 'Cambiar preferencias de analítica (PostHog)' });
    expect(link).toHaveTextContent('Preferencias de analítica');
    fireEvent.click(link);
    expect(analyticsState.clearConsent).toHaveBeenCalledTimes(1);

    rerender(<AnalyticsConsentBanner />);
    expect(screen.getByRole('region', { name: 'Preferencias de analítica' })).toBeInTheDocument();
  });
});
