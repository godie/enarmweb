import { useState, useEffect } from 'react';
import { useHistory, useLocation, Link } from 'react-router-dom';
import PasswordService from '../../services/PasswordService';
import { getErrorMessage } from '../utils/errorMessages';
import V2Spinner from '../components/V2Spinner';
import V2AlertBanner from '../components/V2AlertBanner';
import V2ConsentFooterTrigger from '../components/V2ConsentFooterTrigger';
import '../styles/v2-theme.css';

const extractResetToken = (location) =>
  new URLSearchParams((location.hash || '').replace(/^#/, '')).get('token') || '';

const V2ResetPassword = () => {
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);
  const history = useHistory();
  const location = useLocation();
  const [token] = useState(() => extractResetToken(location));

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.history?.replaceState &&
      (location.hash || location.search || window.location.hash || window.location.search)
    ) {
      window.history.replaceState({}, document.title, location.pathname);
    }
  }, [location.hash, location.pathname, location.search]);

  useEffect(() => {
    const checkToken = async () => {
      if (!token) {
        setTokenValid(false);
        setValidating(false);
        return;
      }
      try {
        const response = await PasswordService.validateToken(token);
        setTokenValid(Boolean(response.data?.valid));
      } catch (err) {
        console.error('Error validating token', { status: err?.response?.status ?? 'network_error' });
        setTokenValid(false);
      } finally {
        setValidating(false);
      }
    };

    checkToken();
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (password !== passwordConfirmation) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await PasswordService.resetPassword({
        token,
        password,
        password_confirmation: passwordConfirmation
      });
      setDone(true);
    } catch (err) {
      console.error('Error resetting password', { status: err?.response?.status ?? 'network_error' });
      setError(getErrorMessage(err, 'No pudimos restablecer tu contraseña. Intenta más tarde.'));
    } finally {
      setLoading(false);
    }
  };

  const renderBody = () => {
    if (validating) {
      return (
        <div className='v2-center-state v2-py-40'>
          <V2Spinner size='big' />
        </div>
      );
    }

    if (!tokenValid) {
      return (
        <div className='v2-text-center'>
          <i className="material-icons v2-text-error" style={{ fontSize: '48px' }} aria-hidden='true'>link_off</i>
          <h2 className='v2-title-large v2-mt-16'>Enlace inválido o expirado</h2>
          <p className='v2-body-medium v2-opacity-70 v2-mb-24'>
            Los enlaces de recuperación duran 30 minutos y solo se pueden usar una vez.
          </p>
          <Link to='/forgot-password' className='v2-btn-filled v2-text-decoration-none'>
            Solicitar un nuevo enlace
          </Link>
        </div>
      );
    }

    if (done) {
      return (
        <div className='v2-text-center'>
          <i className="material-icons v2-text-primary" style={{ fontSize: '48px' }} aria-hidden='true'>check_circle</i>
          <h2 className='v2-title-large v2-mt-16'>Contraseña actualizada</h2>
          <p className='v2-body-medium v2-opacity-70 v2-mb-24'>
            Ya puedes iniciar sesión con tu nueva contraseña.
          </p>
          <button className='v2-btn-filled' onClick={() => history.push('/login')}>
            Volver al inicio de sesión
          </button>
        </div>
      );
    }

    return (
      <form onSubmit={handleSubmit} className='v2-flex-col v2-gap-20 v2-text-left'>
        {error && (
          <V2AlertBanner
            variant='error'
            message={error}
            onDismiss={() => setError(null)}
          />
        )}

        <div className='v2-input-outlined'>
          <label htmlFor='password'>Nueva contraseña</label>
          <i className='material-icons v2-input-prefix-icon' aria-hidden='true'>lock</i>
          <input
            id='password'
            type='password'
            placeholder='Mínimo 6 caracteres'
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            aria-required='true'
            className='v2-input-with-prefix'
          />
        </div>

        <div className='v2-input-outlined'>
          <label htmlFor='password-confirmation'>Confirma tu contraseña</label>
          <i className='material-icons v2-input-prefix-icon' aria-hidden='true'>lock</i>
          <input
            id='password-confirmation'
            type='password'
            placeholder='Repite tu contraseña'
            value={passwordConfirmation}
            onChange={(e) => setPasswordConfirmation(e.target.value)}
            required
            minLength={6}
            aria-required='true'
            className='v2-input-with-prefix'
          />
        </div>

        <button type='submit' className='v2-btn-filled v2-btn-full v2-btn-h-56' disabled={loading}>
          {loading ? (
            <span className='v2-flex-align-center v2-gap-12'>
              <V2Spinner size='small' />
              Guardando...
            </span>
          ) : (
            <>
              Guardar contraseña
              <i className='material-icons' aria-hidden='true'>check</i>
            </>
          )}
        </button>
      </form>
    );
  };

  return (
    <main className='v2-app-container v2-page-centered'>
      <div className='v2-auth-stack'>
      <div className='v2-card v2-page-centered-content'>
        <div className='v2-mb-24'>
          <div className='v2-icon-box-xl v2-icon-box-primary v2-mx-auto v2-mb-16'>
            <i className='material-icons' style={{ fontSize: '40px' }} aria-hidden='true'>lock_reset</i>
          </div>
          <h1 className='v2-headline-medium v2-text-primary'>Nueva contraseña</h1>
          <p className='v2-body-large v2-opacity-70'>Elige una contraseña nueva para tu cuenta.</p>
        </div>

        {renderBody()}

        <div className='v2-mt-32 v2-border-top v2-pt-24'>
          <Link to='/login' className='v2-text-primary v2-text-decoration-none v2-text-bold'>
            Volver al inicio de sesión
          </Link>
        </div>
      </div>
      <footer className='v2-auth-footer'>
        <V2ConsentFooterTrigger />
      </footer>
      </div>
    </main>
  );
};

export default V2ResetPassword;
