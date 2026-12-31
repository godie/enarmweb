import { useState } from 'react';
import { useHistory, useLocation, Link } from 'react-router-dom';
import UserService from '../../services/UserService';
import { trackSignupCompleted } from '../../services/analyticsEvents';
import Auth from '../../modules/Auth';
import { getErrorMessage, getFieldErrors } from '../utils/errorMessages';
import { resolvePostAuthDestination } from '../utils/postAuthRedirect';
import GoogleSocialButton from '../components/GoogleSocialButton';
import useGoogleAuth from '../hooks/useGoogleAuth';
import V2AlertBanner from '../components/V2AlertBanner';
import V2Spinner from '../components/V2Spinner';
import V2ConsentFooterTrigger from '../components/V2ConsentFooterTrigger';
import '../styles/v2-theme.css';

// Sin botón de Facebook: la API responderá 409 en registros duplicados
// (enarmapi#146), lo que rompe ese flujo. Ver issue de tracking #123.
const normalizeNamePart = (value) => String(value || '').trim().replace(/\s+/g, ' ');

const V2Signup = () => {
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    password: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const history = useHistory();
  const location = useLocation();
  
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const { handleGoogleAuth: handleGoogleSignup } = useGoogleAuth({
    context: 'signup',
    getDestination: (data, meta) => resolvePostAuthDestination({
      from: location?.state?.from,
      role: data?.role,
      isNewUser: Boolean(meta?.isNewUser),
    }),
    fallbackErrorMessage: 'No se pudo registrar con Google.',
    errorLogLabel: 'Google Signup error',
    setLoading,
    setFormError,
    onClearErrors: () => setFieldErrors({}),
  });

  // Email Signup Handler
  const handleSignup = async (e) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    const firstName = normalizeNamePart(formData.firstName);
    const lastName = normalizeNamePart(formData.lastName);
    if (!firstName || !lastName) {
      const missingNameErrors = {};
      if (!firstName) missingNameErrors.firstName = 'Ingresa tu nombre.';
      if (!lastName) missingNameErrors.lastName = 'Ingresa tu apellido.';
      setFieldErrors(missingNameErrors);
      setFormError('Ingresa tu nombre y apellido.');
      return;
    }
    const payload = {
      name: `${firstName} ${lastName}`,
      email: formData.email,
      username: formData.username,
      password: formData.password,
    };
    setLoading(true);
    try {
      const response = await UserService.createUser(payload);
      Auth.authenticateUser(response.data.token);
      Auth.saveUserInfo({
        name: response.data.name || payload.name,
        email: response.data.email || formData.email,
        id: response.data.id,
        role: response.data.role,
        preferences: response.data.preferences
      });
      trackSignupCompleted('email');
      history.push(resolvePostAuthDestination({
        from: location?.state?.from,
        role: response.data.role,
        isNewUser: true,
      }));
    } catch (err) {
      console.error('Error al registrarse', err?.response?.status ?? 'sin estado');
      const mappedFields = getFieldErrors(err);
      // 409 = el correo ya existe (enarmapi#146 responde sin token)
      if (err.response?.status === 409) {
        const emailMsg = err?.response?.data?.error_code
          ? getErrorMessage(err, 'Ese correo ya está registrado.')
          : 'Ese correo ya está registrado.';
        setFieldErrors(Object.keys(mappedFields).length > 0 ? mappedFields : { email: emailMsg });
        setFormError(emailMsg);
      } else if (Object.keys(mappedFields).length > 0) {
        setFieldErrors(mappedFields);
        setFormError('Revisa los campos marcados para completar tu registro.');
      } else {
        setFormError(getErrorMessage(err, 'No se pudo completar el registro. Intenta de nuevo.'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className='v2-app-container v2-page-centered'>
      <div className='v2-auth-stack v2-auth-stack--wide'>
      <div className='v2-card v2-page-centered-content-wide'>
        <div className='v2-mb-16'>
          <div className='v2-icon-box-lg v2-icon-box-primary v2-mx-auto v2-mb-12'>
            <i className='material-icons' style={{ fontSize: '32px' }} aria-hidden='true'>app_registration</i>
          </div>
          <h1 className='v2-headline-medium v2-text-primary v2-m-0'>Crear Cuenta</h1>
          <p className='v2-body-medium v2-opacity-70 v2-mt-4 v2-mb-0'>Únete a la comunidad de médicos de élite</p>
        </div>

        {/* Social Signup Buttons */}
        <div className='v2-flex-col v2-gap-12 v2-mb-16'>
          <GoogleSocialButton
            onClick={handleGoogleSignup}
            label='Registrarse con Google'
            ariaLabel='Registrarse con Google'
          />
        </div>

        <div className='v2-divider v2-mb-16'>
          <span className='v2-label-medium v2-text-outline v2-text-uppercase'>o</span>
        </div>

        <form onSubmit={handleSignup} className='v2-flex-col v2-gap-16 v2-text-left'>
          {formError && (
            <V2AlertBanner
              variant='error'
              message={formError}
              onDismiss={() => setFormError(null)}
            />
          )}

          <div className='v2-auth-form-row'>
            <div>
              <div className={`v2-input-outlined${fieldErrors.firstName ? ' v2-input-error' : ''}`}>
                <label htmlFor='firstName'>Nombre(s)</label>
                <i className='material-icons v2-input-prefix-icon' aria-hidden='true'>person</i>
                <input
                  id='firstName'
                  type='text'
                  name='firstName'
                  placeholder='Dr. Juan'
                  value={formData.firstName}
                  onChange={handleChange}
                  required
                  aria-required='true'
                  aria-invalid={fieldErrors.firstName ? 'true' : undefined}
                  aria-describedby={fieldErrors.firstName ? 'signup-firstName-error' : undefined}
                  className='v2-input-with-prefix'
                />
              </div>
              {fieldErrors.firstName && (
                <p id='signup-firstName-error' className='v2-input-helper-error'>
                  {fieldErrors.firstName}
                </p>
              )}
            </div>

            <div>
              <div className={`v2-input-outlined${fieldErrors.lastName ? ' v2-input-error' : ''}`}>
                <label htmlFor='lastName'>Apellido(s)</label>
                <i className='material-icons v2-input-prefix-icon' aria-hidden='true'>person</i>
                <input
                  id='lastName'
                  type='text'
                  name='lastName'
                  placeholder='García'
                  value={formData.lastName}
                  onChange={handleChange}
                  required
                  aria-required='true'
                  aria-invalid={fieldErrors.lastName ? 'true' : undefined}
                  aria-describedby={fieldErrors.lastName ? 'signup-lastName-error' : undefined}
                  className='v2-input-with-prefix'
                />
              </div>
              {fieldErrors.lastName && (
                <p id='signup-lastName-error' className='v2-input-helper-error'>
                  {fieldErrors.lastName}
                </p>
              )}
            </div>
          </div>

          <div className='v2-auth-form-row'>
            <div>
              <div className={`v2-input-outlined${fieldErrors.username ? ' v2-input-error' : ''}`}>
                <label htmlFor='username'>Nombre de Usuario</label>
                <i className='material-icons v2-input-prefix-icon' aria-hidden='true'>badge</i>
                <input
                  id='username'
                  type='text'
                  name='username'
                  placeholder='drgarcia'
                  value={formData.username}
                  onChange={handleChange}
                  required
                  aria-required='true'
                  aria-invalid={fieldErrors.username ? 'true' : undefined}
                  aria-describedby={fieldErrors.username ? 'signup-username-error' : 'signup-username-hint'}
                  className='v2-input-with-prefix'
                />
              </div>
              {fieldErrors.username ? (
                <p id='signup-username-error' className='v2-input-helper-error'>
                  {fieldErrors.username}
                </p>
              ) : (
                <p id='signup-username-hint' className='v2-input-helper'>
                  3 a 30 caracteres: letras, números, _ y .
                </p>
              )}
            </div>

            <div>
              <div className={`v2-input-outlined${fieldErrors.email ? ' v2-input-error' : ''}`}>
                <label htmlFor='email'>Correo Electrónico</label>
                <i className='material-icons v2-input-prefix-icon' aria-hidden='true'>mail</i>
                <input
                  id='email'
                  type='email'
                  name='email'
                  placeholder='doctor@medical.com'
                  value={formData.email}
                  onChange={handleChange}
                  required
                  aria-required='true'
                  aria-invalid={fieldErrors.email ? 'true' : undefined}
                  aria-describedby={fieldErrors.email ? 'signup-email-error' : undefined}
                  className='v2-input-with-prefix'
                />
              </div>
              {fieldErrors.email && (
                <p id='signup-email-error' className='v2-input-helper-error'>
                  {fieldErrors.email}
                </p>
              )}
            </div>
          </div>

          <div>
            <div className={`v2-input-outlined v2-position-relative${fieldErrors.password ? ' v2-input-error' : ''}`}>
              <label htmlFor='password'>Contraseña</label>
              <i className='material-icons v2-input-prefix-icon' aria-hidden='true'>lock</i>
              <input
                id='password'
                type={showPassword ? 'text' : 'password'}
                name='password'
                placeholder='Mínimo 6 caracteres'
                value={formData.password}
                onChange={handleChange}
                required
                minLength={6}
                aria-required='true'
                aria-invalid={fieldErrors.password ? 'true' : undefined}
                aria-describedby={fieldErrors.password ? 'signup-password-error' : 'signup-password-hint'}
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
            {fieldErrors.password ? (
              <p id='signup-password-error' className='v2-input-helper-error'>
                {fieldErrors.password}
              </p>
            ) : (
              <p id='signup-password-hint' className='v2-input-helper'>
                Mínimo 6 caracteres.
              </p>
            )}
          </div>

          <button type='submit' className='v2-btn-filled v2-btn-full v2-btn-h-56 v2-mt-4' disabled={loading}>
            {loading ? (
              <span className='v2-flex-align-center v2-gap-12'>
                <V2Spinner size='small' />
                Creando cuenta...
              </span>
            ) : (
              <>
                Registrarse
                <i className='material-icons' aria-hidden='true'>person_add</i>
              </>
            )}
          </button>
        </form>

        <div className='v2-mt-20 v2-border-top v2-pt-16'>
          <p className='v2-body-medium v2-m-0'>
            ¿Ya tienes cuenta?{' '}
            <Link
              to={location?.state?.from ? { pathname: '/login', state: { from: location.state.from } } : '/login'}
              className='v2-text-primary v2-text-decoration-none v2-text-bold'
            >
              Inicia sesión
            </Link>
          </p>
        </div>
      </div>
      <footer className='v2-auth-footer'>
        <V2ConsentFooterTrigger />
      </footer>
      </div>
    </main>
  );
};

export default V2Signup;