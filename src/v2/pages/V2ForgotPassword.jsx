import { useState } from 'react';
import { useHistory, Link } from 'react-router-dom';
import { resolveApiError } from '../utils/errorMessages';
import { AUTH_COPY } from '../constants/copy';
import PasswordService from '../../services/PasswordService';
import V2AlertBanner from '../components/V2AlertBanner';
import V2Spinner from '../components/V2Spinner';
import '../styles/v2-theme.css';

const V2ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState(null);
  const history = useHistory();

  const handleResetRequest = async (e) => {
    e.preventDefault();
    setLoading(true);
    setFormError(null);
    try {
      await PasswordService.requestReset(email.trim());
      // El backend responde 200 exista o no el correo, para no filtrar
      // que correos estan registrados.
      setSubmitted(true);
    } catch (err) {
      console.error('Error requesting password reset:', err?.response?.status ?? 'sin estado');
      setFormError(
        resolveApiError(err, 'No pudimos procesar tu solicitud. Intenta más tarde.')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className='v2-app-container v2-page-centered'>
      <div className='v2-card v2-page-centered-content'>
        <div className='v2-mb-24'>
          <div className='v2-icon-box-xl v2-icon-box-primary v2-mx-auto v2-mb-16'>
            <i className='material-icons' style={{ fontSize: '40px' }} aria-hidden='true'>lock_reset</i>
          </div>
          <h1 className='v2-headline-medium v2-text-primary'>Recuperar Acceso</h1>
          <p className='v2-body-large v2-opacity-70'>
            {submitted
                ? 'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.'
                : 'Ingresa tu correo para restablecer tu contraseña.'}
          </p>
        </div>

        {!submitted ? (
          <form onSubmit={handleResetRequest} className='v2-flex-col v2-gap-20 v2-text-left'>
            {formError && (
              <V2AlertBanner
                variant='error'
                message={formError}
                onDismiss={() => setFormError(null)}
              />
            )}

            <div className='v2-input-outlined'>
              <label htmlFor='email'>Correo Electrónico</label>
              <i className='material-icons v2-input-prefix-icon' aria-hidden='true'>mail</i>
              <input
                id='email'
                type='email'
                placeholder='doctor@medical.com'
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                aria-required='true'
                className='v2-input-with-prefix'
              />
            </div>

            <button type='submit' className='v2-btn-filled v2-btn-full v2-btn-h-56' disabled={loading}>
              {loading ? (
                <span className='v2-flex-align-center v2-gap-12'>
                  <V2Spinner size='small' />
                  Procesando...
                </span>
              ) : (
                <>
                  Enviar Instrucciones
                  <i className='material-icons' aria-hidden='true'>send</i>
                </>
              )}
            </button>
          </form>
        ) : (
            <button
                className='v2-btn-tonal v2-btn-full v2-btn-h-56'
                onClick={() => history.push(AUTH_COPY.loginRoute)}
            >
                {AUTH_COPY.backToLogin}
            </button>
        )}

        <div className='v2-mt-32 v2-border-top v2-pt-24'>
          <Link to={AUTH_COPY.loginRoute} className='v2-text-primary v2-text-decoration-none v2-text-bold'>
            {AUTH_COPY.backToLogin}
          </Link>
        </div>
      </div>
    </main>
  );
};

export default V2ForgotPassword;
