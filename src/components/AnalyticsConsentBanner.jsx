import {
  isAnalyticsConfigured,
  setAnalyticsConsent,
  useAnalyticsConsent,
} from '../services/analytics';

const AnalyticsConsentBanner = () => {
  const consent = useAnalyticsConsent();

  if (!isAnalyticsConfigured() || consent !== 'unset') return null;

  return (
    <section className='v2-consent-banner' role='region' aria-label='Preferencias de analítica'>
      <div className='v2-consent-banner-body'>
        <p className='v2-consent-banner-title'>¿Nos ayudas a mejorar ENARM?</p>
        <p className='v2-consent-banner-text'>
          Usamos analítica de uso para entender cómo se utiliza la plataforma. No
          registramos respuestas, datos clínicos ni información personal. Puedes aceptar o
          rechazar; tu elección se guarda y puede cambiarse después.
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
