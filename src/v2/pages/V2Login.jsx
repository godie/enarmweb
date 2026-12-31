import { useState, useEffect } from 'react';
import { useHistory, useLocation, Link } from 'react-router-dom';
import UserService from '../../services/UserService';
import { trackLoginCompleted } from '../../services/analyticsEvents';
import Auth from '../../modules/Auth';
import { getErrorMessage, getRateLimitMessage } from '../utils/errorMessages';
import { resolvePostAuthDestination } from '../utils/postAuthRedirect';
import { useFeedback } from '../components/V2FeedbackProvider';
import GoogleSocialButton from '../components/GoogleSocialButton';
import useGoogleAuth from '../hooks/useGoogleAuth';
import V2AlertBanner from '../components/V2AlertBanner';
import V2Spinner from '../components/V2Spinner';
import V2PixcompBadge from '../components/V2PixcompBadge';
import V2ConsentFooterTrigger from '../components/V2ConsentFooterTrigger';
import '../styles/v2-theme.css';

// Sin botón de Facebook: la API responderá 409 en registros duplicados
// (enarmapi#146), lo que rompe ese flujo. Ver issue de tracking #123.
const V2Login = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState(null);
  const [fieldError, setFieldError] = useState(null);
  const { showSnackbar } = useFeedback();
  const history = useHistory();
  const location = useLocation();
  const [loginMessage] = useState(() => (
    typeof location?.state?.message === 'string'
      ? location.state.message.trim()
      : ''
  ));

  useEffect(() => {
    if (!location?.state?.message) return;
    const nextState = { ...location.state };
    delete nextState.message;
    history.replace({
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
      state: Object.keys(nextState).length > 0 ? nextState : undefined,
    });
  }, [history, location]);
  
  const { handleGoogleAuth: handleGoogleLogin } = useGoogleAuth({
    context: 'signin',
    getDestination: (data, meta) => resolvePostAuthDestination({
      from: location?.state?.from,
      role: data?.role,
      isNewUser: Boolean(meta?.isNewUser),
    }),
    fallbackErrorMessage: 'No se pudo iniciar sesión con Google.',
    errorLogLabel: 'Google Login error',
    setLoading,
    setFormError,
    onClearErrors: () => setFieldError(null),
    onError: () => showSnackbar('No se pudo iniciar sesión', { variant: 'error' }),
  });

  // Email or username Login Handler
  const handleLogin = async (e) => {
    e.preventDefault();
    setFormError(null);
    setFieldError(null);
    if (!identifier.trim()) {
      setFormError('Ingresa tu correo o usuario.');
      setFieldError('identifier');
      return;
    }
    setLoading(true);
    try {
      const response = await UserService.login({ email: identifier, password });
      Auth.authenticateUser(response.data.token);
      Auth.saveUserInfo({
        name: response.data.name,
        email: response.data.email,
        id: response.data.id,
        role: response.data.role,
        preferences: response.data.preferences
      });

      trackLoginCompleted('email');
      const destination = resolvePostAuthDestination({
        from: location?.state?.from,
        role: response.data.role,
        isNewUser: false,
      });
      history.push(destination);
    } catch (err) {
      console.error('Error de inicio de sesión', err?.response?.status ?? 'sin estado');
      const status = err?.response?.status;
      const errorMsg = getRateLimitMessage(err)
        || (err?.response?.data?.error_code
          ? getErrorMessage(err, 'Correo o contraseña incorrectos. Revisa tus datos e intenta de nuevo.')
          : status === 401
            ? 'Correo o contraseña incorrectos. Revisa tus datos e intenta de nuevo.'
            : getErrorMessage(err, 'No se pudo iniciar sesión. Intenta de nuevo.'));
      setFormError(errorMsg);
      if (status === 401 || err?.response?.data?.error_code === 'invalid_credentials') {
        setFieldError('credentials');
      }
      showSnackbar('No se pudo iniciar sesión', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const hasIdentifierError = fieldError === 'identifier' || fieldError === 'credentials';
  const hasPasswordError = fieldError === 'credentials';

  return (
    <main className='v2-app-container v2-page-centered'>
      <div className='v2-auth-stack'>
      <div className='v2-card v2-page-centered-content'>
        <div className='v2-mb-24'>
          <div className='v2-icon-box-xl v2-icon-box-primary v2-mx-auto v2-mb-16'>
            <i className='material-icons' style={{ fontSize: '40px' }} aria-hidden='true'>medical_services</i>
          </div>
          <h1 className='v2-headline-medium v2-text-primary'>ENARM</h1>
          <p className='v2-body-large v2-opacity-70'>Bienvenido de nuevo, Doctor</p>
        </div>

        {loginMessage && (
          <div className='v2-card v2-bg-primary-container v2-mb-24' role='status' style={{ padding: '12px 16px' }}>
            <p className='v2-body-medium v2-m-0'>{loginMessage}</p>
          </div>
        )}

        {/* Social Login Buttons */}
        <div className='v2-flex-col v2-gap-12 v2-mb-24'>
          <GoogleSocialButton
            onClick={handleGoogleLogin}
            label='Continuar con Google'
            ariaLabel='Iniciar sesión con Google'
          />
        </div>

        <div className='v2-divider v2-mb-24'>
          <span className='v2-label-medium v2-text-outline v2-text-uppercase'>o</span>
        </div>

        <form onSubmit={handleLogin} className='v2-flex-col v2-gap-20 v2-text-left'>
          {formError && (
            <V2AlertBanner
              variant='error'
              message={formError}
              onDismiss={() => {
                setFormError(null);
                setFieldError(null);
              }}
            />
          )}

          <div className={`v2-input-outlined${hasIdentifierError ? ' v2-input-error' : ''}`}>
            <label htmlFor='email'>Correo o usuario</label>
            <i className='material-icons v2-input-prefix-icon' aria-hidden='true'>mail</i>
            <input
              id='email'
              type='text'
              inputMode='text'
              autoComplete='username'
              autoCapitalize='none'
              spellCheck={false}
              placeholder='doctor@medical.com o usuario'
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (fieldError) setFieldError(null);
              }}
              required
              aria-required='true'
              aria-invalid={hasIdentifierError ? 'true' : undefined}
              className='v2-input-with-prefix'
            />
          </div>

          <div>
            <div className={`v2-input-outlined v2-position-relative${hasPasswordError ? ' v2-input-error' : ''}`}>
              <label htmlFor='password'>Contraseña</label>
              <i className='material-icons v2-input-prefix-icon' aria-hidden='true'>lock</i>
              <input
                id='password'
                type={showPassword ? 'text' : 'password'}
                autoComplete='current-password'
                placeholder='••••••••'
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                required
                aria-required='true'
                aria-invalid={hasPasswordError ? 'true' : undefined}
                aria-describedby={hasPasswordError ? 'password-error-helper' : undefined}
                className='v2-input-with-prefix v2-input-with-suffix'
              />
              <button
                type='button'
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className='v2-password-toggle'
              >
                <i className='material-icons'>{showPassword ? 'visibility_off' : 'visibility'}</i>
              </button>
            </div>
            {hasPasswordError && (
              <p id='password-error-helper' className='v2-input-helper-error'>
                Verifica tus credenciales o recupera tu contraseña.
              </p>
            )}
          </div>

          <div className='v2-text-right'>
            <Link to='/forgot-password' className='v2-text-primary v2-text-decoration-none v2-label-large'>
              ¿Olvidaste tu contraseña?
            </Link>
          </div>

          <button type='submit' className='v2-btn-filled v2-btn-full v2-btn-h-56' disabled={loading}>
            {loading ? (
              <span className='v2-flex-align-center v2-gap-12'>
                <V2Spinner size='small' />
                Iniciando sesión...
              </span>
            ) : (
              <>
                Entrar
                <i className='material-icons' aria-hidden='true'>arrow_forward</i>
              </>
            )}
          </button>
        </form>

        <div className='v2-mt-32 v2-border-top v2-pt-24'>
          <p className='v2-body-medium'>
            ¿No tienes una cuenta?{' '}
            <Link
              to={location?.state?.from ? { pathname: '/signup', state: { from: location.state.from } } : '/signup'}
              className='v2-text-primary v2-text-decoration-none v2-text-bold'
            >
              Regístrate aquí
            </Link>
          </p>
        </div>
      </div>
      <footer className='v2-auth-footer'>
        <V2PixcompBadge />
        <V2ConsentFooterTrigger />
      </footer>
      </div>
    </main>
  );
};

export default V2Login;