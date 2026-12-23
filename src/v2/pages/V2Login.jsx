import { useState, useCallback, useEffect, useRef } from 'react';
import { useHistory, useLocation, Link } from 'react-router-dom';
import UserService from '../../services/UserService';
import Auth from '../../modules/Auth';
import { getErrorMessage, getRateLimitMessage } from '../utils/errorMessages';
import { useFeedback } from '../components/V2FeedbackProvider';
import V2AlertBanner from '../components/V2AlertBanner';
import V2Spinner from '../components/V2Spinner';
import V2PixcompBadge from '../components/V2PixcompBadge';
import '../styles/v2-theme.css';

// Google Login Button Component
function GoogleSocialButton({ onClick }) {
  return (
    <button
      type='button'
      className='v2-btn-social'
      onClick={onClick}
      aria-label='Iniciar sesión con Google'
    >
      <svg width='20' height='20' viewBox='0 0 24 24' aria-hidden='true'>
        <path fill='#4285F4' d='M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z'/>
        <path fill='#34A853' d='M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z'/>
        <path fill='#FBBC05' d='M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z'/>
        <path fill='#EA4335' d='M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z'/>
      </svg>
      <span className='v2-text-semibold'>Continuar con Google</span>
    </button>
  );
}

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
  
  // Ref to store Google callback to avoid circular deps
  const googleCallbackRef = useRef(null);

  // Google Login Handler
  const handleGoogleLogin = useCallback(() => {
    setFormError(null);
    setFieldError(null);
    if (typeof window.google === 'undefined' || !window.google.accounts) {
      setFormError('Google Sign-In no está disponible. Por favor, intenta más tarde.');
      return;
    }
    window.google.accounts.id.prompt((notification) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        setFormError('Por favor permite las ventanas emergentes para continuar con Google.');
      }
    });
  }, []);

  // Google Response Handler
  const handleGoogleResponse = useCallback(async (response) => {
    setLoading(true);
    setFormError(null);
    setFieldError(null);
    try {
      const idToken = response.credential;
      // Decode and process Google token
      const base64Url = idToken.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64).split('').map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
      );
      const googleUser = JSON.parse(jsonPayload);

      const res = await UserService.googleLogin({
        google_id: googleUser.sub,
        email: googleUser.email,
        name: googleUser.name,
        id_token: idToken
      });

      Auth.authenticateUser(res.data.token);
      Auth.saveUserInfo({
        name: googleUser.name,
        email: googleUser.email,
        id: res.data.id,
        role: res.data.role,
        preferences: res.data.preferences
      });

      const destination = res.data.role === 'admin' ? '/admin' : '/dashboard';
      history.replace(destination);
    } catch (err) {
      console.error('Google Login error', err?.response?.status ?? 'sin estado');
      const errorMsg = getRateLimitMessage(err)
        || (err?.response?.data?.error_code
          ? getErrorMessage(err, 'No se pudo iniciar sesión con Google.')
          : 'No se pudo iniciar sesión con Google.');
      setFormError(errorMsg);
      showSnackbar('No se pudo iniciar sesión', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [history, showSnackbar]);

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

      const destination = response.data.role === 'admin' ? '/admin' : '/dashboard';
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

  // Initialize Google One Tap on mount - combined to avoid race condition
  useEffect(() => {
    googleCallbackRef.current = handleGoogleResponse;
    
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '32979180819-lob8rj66qsjukuq9dnjgqckv04nv5tof.apps.googleusercontent.com';
    
    const initGoogle = () => {
      if (typeof window.google === 'undefined' || typeof window.google.accounts === 'undefined') return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (googleCallbackRef.current) {
            googleCallbackRef.current(response);
          }
        },
        context: 'signin'
      });
    };
    
    const existingScript = document.querySelector('script[src*="gsi/client"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = initGoogle;
      document.head.appendChild(script);
    } else {
      existingScript.onload = initGoogle;
      initGoogle();
    }
  }, [handleGoogleResponse]);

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
          <GoogleSocialButton onClick={handleGoogleLogin} />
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
            <Link to='/signup' className='v2-text-primary v2-text-decoration-none v2-text-bold'>
              Regístrate aquí
            </Link>
          </p>
        </div>
      </div>
      <footer className='v2-auth-footer'>
        <V2PixcompBadge />
      </footer>
      </div>
    </main>
  );
};

export default V2Login;