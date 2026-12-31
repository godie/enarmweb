import { useCallback, useEffect, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import UserService from '../../services/UserService';
import { trackGoogleAuthCompleted } from '../../services/analyticsEvents';
import Auth from '../../modules/Auth';
import { getErrorMessage, getRateLimitMessage } from '../utils/errorMessages';

const DEFAULT_GOOGLE_CLIENT_ID = '32979180819-lob8rj66qsjukuq9dnjgqckv04nv5tof.apps.googleusercontent.com';

const decodeGoogleCredential = (idToken) => {
  const base64Url = idToken.split('.')[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = decodeURIComponent(
    atob(base64)
      .split('')
      .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
      .join('')
  );
  return JSON.parse(jsonPayload);
};

export default function useGoogleAuth({
  context,
  getDestination,
  fallbackErrorMessage,
  errorLogLabel,
  setLoading,
  setFormError,
  onClearErrors,
  onError,
}) {
  const history = useHistory();
  const googleCallbackRef = useRef(null);
  const optionsRef = useRef({
    getDestination,
    fallbackErrorMessage,
    errorLogLabel,
    setLoading,
    setFormError,
    onClearErrors,
    onError,
  });

  useEffect(() => {
    optionsRef.current = {
      getDestination,
      fallbackErrorMessage,
      errorLogLabel,
      setLoading,
      setFormError,
      onClearErrors,
      onError,
    };
  }, [
    getDestination,
    fallbackErrorMessage,
    errorLogLabel,
    setLoading,
    setFormError,
    onClearErrors,
    onError,
  ]);

  const handleGoogleAuth = useCallback(() => {
    const { setFormError: updateFormError, onClearErrors: clearErrors } = optionsRef.current;
    updateFormError(null);
    clearErrors?.();
    if (typeof window.google === 'undefined' || !window.google.accounts) {
      updateFormError('Google Sign-In no está disponible. Por favor, intenta más tarde.');
      return;
    }
    window.google.accounts.id.prompt((notification) => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        optionsRef.current.setFormError('Por favor permite las ventanas emergentes para continuar con Google.');
      }
    });
  }, []);

  const handleGoogleResponse = useCallback(async (response) => {
    const {
      getDestination: resolveDestination,
      fallbackErrorMessage: fallbackMsg,
      errorLogLabel: logLabel,
      setLoading: updateLoading,
      setFormError: updateFormError,
      onClearErrors: clearErrors,
      onError: handleError,
    } = optionsRef.current;

    updateLoading(true);
    updateFormError(null);
    clearErrors?.();
    try {
      const idToken = response.credential;
      const googleUser = decodeGoogleCredential(idToken);

      const res = await UserService.googleLogin({
        google_id: googleUser.sub,
        email: googleUser.email,
        name: googleUser.name,
        id_token: idToken,
      });

      Auth.authenticateUser(res.data.token);
      Auth.saveUserInfo({
        name: res.data.name || googleUser.name,
        email: res.data.email || googleUser.email,
        id: res.data.id,
        role: res.data.role,
        preferences: res.data.preferences,
      });

      trackGoogleAuthCompleted(context === 'signup' ? 'signup' : 'login');
      const isNewUser = res.status === 201;
      history.replace(resolveDestination(res.data, { status: res.status, isNewUser }));
    } catch (err) {
      console.error(logLabel, err?.response?.status ?? 'sin estado');
      const errorMsg = getRateLimitMessage(err)
        || (err?.response?.data?.error_code
          ? getErrorMessage(err, fallbackMsg)
          : fallbackMsg);
      updateFormError(errorMsg);
      handleError?.(err);
    } finally {
      updateLoading(false);
    }
  }, [context, history]);

  useEffect(() => {
    googleCallbackRef.current = handleGoogleResponse;

    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID;

    const initGoogle = () => {
      if (typeof window.google === 'undefined' || typeof window.google.accounts === 'undefined') return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (googleCallbackRef.current) {
            googleCallbackRef.current(response);
          }
        },
        context,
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
  }, [context, handleGoogleResponse]);

  return { handleGoogleAuth };
}
