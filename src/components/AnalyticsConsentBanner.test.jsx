import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AnalyticsConsentBanner from './AnalyticsConsentBanner';

const analyticsState = vi.hoisted(() => ({
  consent: 'unset',
  configured: true,
  setConsent: vi.fn(),
}));

vi.mock('../services/analytics', () => ({
  isAnalyticsConfigured: () => analyticsState.configured,
  useAnalyticsConsent: () => analyticsState.consent,
  setAnalyticsConsent: (value) => {
    analyticsState.setConsent(value);
    analyticsState.consent = value;
    return true;
  },
}));

describe('AnalyticsConsentBanner', () => {
  beforeEach(() => {
    analyticsState.consent = 'unset';
    analyticsState.configured = true;
    analyticsState.setConsent.mockClear();
  });

  it('stays hidden when analytics is not configured', () => {
    analyticsState.configured = false;
    const { container } = render(<AnalyticsConsentBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows accept/reject choices and persists the selected decision', () => {
    const { rerender } = render(<AnalyticsConsentBanner />);
    expect(screen.getByRole('region', { name: 'Preferencias de analítica' })).toBeInTheDocument();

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
});
