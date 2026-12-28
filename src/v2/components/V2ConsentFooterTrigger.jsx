import { clearAnalyticsConsent, isAnalyticsConfigured } from '../../services/analytics';

const V2ConsentFooterTrigger = ({ tone = 'default' }) => {
  if (!isAnalyticsConfigured()) return null;

  return (
    <button
      type='button'
      className={`v2-consent-footer-btn ${tone === 'inverse' ? 'v2-consent-footer-btn--inverse' : ''}`.trim()}
      aria-label='Cambiar preferencias de analítica (PostHog)'
      onClick={() => clearAnalyticsConsent()}
    >
      Preferencias de analítica
    </button>
  );
};

export default V2ConsentFooterTrigger;
