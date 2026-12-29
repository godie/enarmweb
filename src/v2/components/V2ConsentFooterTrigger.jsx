import { clearAnalyticsConsent, isAnalyticsConfigured } from '../../services/analytics';
import { requestAnalyticsConsentFocus } from '../../utils/analyticsConsentFocus';

const V2ConsentFooterTrigger = ({ tone = 'default' }) => {
  if (!isAnalyticsConfigured()) return null;

  const handleClick = (event) => {
    requestAnalyticsConsentFocus(event.currentTarget);
    clearAnalyticsConsent();
  };

  return (
    <button
      type='button'
      className={`v2-consent-footer-btn ${tone === 'inverse' ? 'v2-consent-footer-btn--inverse' : ''}`.trim()}
      aria-label='Cambiar preferencias de analítica (PostHog)'
      onClick={handleClick}
    >
      Preferencias de analítica
    </button>
  );
};

export default V2ConsentFooterTrigger;
