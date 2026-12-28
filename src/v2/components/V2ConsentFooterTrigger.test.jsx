import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import V2ConsentFooterTrigger from './V2ConsentFooterTrigger';

const analyticsMock = vi.hoisted(() => ({
  configured: true,
  clearAnalyticsConsent: vi.fn(),
}));

vi.mock('../../services/analytics', () => ({
  isAnalyticsConfigured: () => analyticsMock.configured,
  clearAnalyticsConsent: analyticsMock.clearAnalyticsConsent,
}));

describe('V2ConsentFooterTrigger', () => {
  beforeEach(() => {
    analyticsMock.configured = true;
    analyticsMock.clearAnalyticsConsent.mockClear();
  });

  it('stays hidden when analytics is not configured', () => {
    analyticsMock.configured = false;
    const { container } = render(<V2ConsentFooterTrigger />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders a plain footer button and clears stored consent on click', () => {
    render(<V2ConsentFooterTrigger />);
    const button = screen.getByRole('button', { name: 'Cambiar preferencias de analítica (PostHog)' });
    expect(button).toHaveTextContent('Preferencias de analítica');
    expect(button).toHaveClass('v2-consent-footer-btn');
    expect(button).not.toHaveClass('v2-consent-footer-btn--inverse');

    fireEvent.click(button);
    expect(analyticsMock.clearAnalyticsConsent).toHaveBeenCalledTimes(1);
  });

  it('supports inverse tone for dark public footers', () => {
    render(<V2ConsentFooterTrigger tone='inverse' />);
    const button = screen.getByRole('button', { name: 'Cambiar preferencias de analítica (PostHog)' });
    expect(button).toHaveClass('v2-consent-footer-btn', 'v2-consent-footer-btn--inverse');
  });
});
