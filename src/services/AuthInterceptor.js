import axios from 'axios';
import Auth from '../modules/Auth';
import { DEFAULT_ERROR_MESSAGE, getErrorMessage, getFieldErrors } from '../v2/utils/errorMessages';

export const normalizeApiError = (error, fallback = DEFAULT_ERROR_MESSAGE) => {
  if (error && (typeof error === 'object' || typeof error === 'function')) {
    error.userMessage = getErrorMessage(error, fallback);
    error.fieldErrors = getFieldErrors(error);
  }
  return error;
};

export const installErrorInterceptor = ({ axiosInstance = axios, fallback = DEFAULT_ERROR_MESSAGE } = {}) => {
  const interceptorId = axiosInstance.interceptors.response.use(
    (response) => response,
    (error) => Promise.reject(normalizeApiError(error, fallback))
  );
  return () => axiosInstance.interceptors.response.eject(interceptorId);
};

const getAuthorizationHeader = (config) => {
  const headers = config?.headers;
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    return headers.get('Authorization') || headers.get('authorization') || '';
  }
  return headers.Authorization || headers.authorization || headers.AUTHORIZATION || '';
};

const getBearerToken = (config) => {
  const match = String(getAuthorizationHeader(config) || '').trim().match(/^bearer\s+(.+)$/i);
  if (!match) return '';
  const token = match[1].trim();
  if (!token) return '';
  const normalized = token.toLowerCase();
  return normalized === 'null' || normalized === 'undefined' ? '' : token;
};

export const isProtectedRequest = (config) => Boolean(getBearerToken(config));

export const shouldHandleUnauthorized = (error) => (
  error?.response?.status === 401 && isProtectedRequest(error?.config)
);

export const installAuthInterceptor = ({ history, axiosInstance = axios } = {}) => {
  const interceptorId = axiosInstance.interceptors.response.use(
    (response) => response,
    (error) => {
      if (shouldHandleUnauthorized(error)) {
        const failedToken = getBearerToken(error.config);
        const activeToken = Auth.getToken();
        const isStaleToken = Boolean(activeToken && failedToken && failedToken !== activeToken);
        if (!isStaleToken) {
          Auth.deauthenticateUser();
          if (history) {
            if (history.location?.pathname !== '/login') {
              history.push('/login');
            }
          } else if (typeof window !== 'undefined' && window.location?.pathname !== '/login') {
            window.location.assign('/login');
          }
        }
      }
      return Promise.reject(error);
    }
  );
  return () => axiosInstance.interceptors.response.eject(interceptorId);
};
