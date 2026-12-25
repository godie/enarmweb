import {
  clearAnalyticsConsent,
  isAnalyticsConfigured,
  setAnalyticsConsent,
  useAnalyticsConsent,
} from '../services/analytics';

const AnalyticsConsentBanner = () => {
  const consent = useAnalyticsConsent();

  if (!isAnalyticsConfigured()) return null;

  if (consent !== 'unset') {
    return (
      <button
        type='button'
        className='v2-consent-link'
        aria-label='Cambiar preferencias de analítica (PostHog)'
        onClick={() => clearAnalyticsConsent()}
      >
        Preferencias de analítica
      </button>
    );
  }

  return (
    <section className='v2-consent-banner' role='region' aria-label='Preferencias de analítica'>
      <div className='v2-consent-banner-body'>
        <p className='v2-consent-banner-title'>Analítica de producto con PostHog</p>
        <p className='v2-consent-banner-text'>
          Usamos PostHog para medir páginas vistas y eventos de uso. Si inicias sesión,
          asociamos esos eventos a tu cuenta con un ID numérico seudónimo, no con tu nombre
          ni correo. No enviamos respuestas de exámenes ni datos clínicos. Esta elección
          solo controla PostHog; Google Analytics/GTM no cambia. Puedes revisarla o
          retirarla después.
        </p>
      </div>
      <div className='v2-consent-banner-actions'>
        <button
          type='button'
          className='v2-btn-tonal'
          onClick={() => setAnalyticsConsent('rejected')}
        >
          Rechazar
        </button>
        <button
          type='button'
          className='v2-btn-filled'
          onClick={() => setAnalyticsConsent('accepted')}
        >
          Aceptar
        </button>
      </div>
    </section>
  );
};

export default AnalyticsConsentBanner;
