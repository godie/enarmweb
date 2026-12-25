import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, act } from '@testing-library/react';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import AnalyticsLifecycle from './AnalyticsLifecycle';

const analyticsMock = vi.hoisted(() => ({
  initAnalytics: vi.fn(),
  identifyUser: vi.fn(),
  capturePageview: vi.fn(),
  sanitizeAnalyticsPath: vi.fn(),
  useAnalyticsConsent: vi.fn(),
}));

vi.mock('../services/analytics', () => ({
  initAnalytics: analyticsMock.initAnalytics,
  identifyUser: analyticsMock.identifyUser,
  capturePageview: analyticsMock.capturePageview,
  sanitizeAnalyticsPath: analyticsMock.sanitizeAnalyticsPath,
  useAnalyticsConsent: analyticsMock.useAnalyticsConsent,
}));

const authMock = vi.hoisted(() => ({
  getUserInfo: vi.fn(),
}));

vi.mock('../modules/Auth', () => ({
  default: { getUserInfo: authMock.getUserInfo },
}));

const renderAt = (path = '/dashboard') => {
  const history = createMemoryHistory({ initialEntries: [path] });
  render(
    <Router history={history}>
      <AnalyticsLifecycle />
    </Router>
  );
  return history;
};

describe('AnalyticsLifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    analyticsMock.useAnalyticsConsent.mockReturnValue('accepted');
    analyticsMock.initAnalytics.mockResolvedValue(true);
    analyticsMock.identifyUser.mockReturnValue(true);
    analyticsMock.capturePageview.mockReturnValue(true);
    analyticsMock.sanitizeAnalyticsPath.mockImplementation((path) => {
      if (['/reset-password', '/forgot-password'].includes(path) || path.startsWith('/ruta-desconocida')) return null;
      if (path.startsWith('/perfil/publico/')) return '/perfil/publico/:userId';
      return path.split('?')[0] || '/';
    });
    authMock.getUserInfo.mockReturnValue({ id: 42, name: 'Doctora' });
  });

  it('does nothing while consent is unset or rejected', () => {
    analyticsMock.useAnalyticsConsent.mockReturnValue('unset');
    renderAt('/dashboard');
    expect(analyticsMock.initAnalytics).not.toHaveBeenCalled();
    expect(analyticsMock.identifyUser).not.toHaveBeenCalled();
    expect(analyticsMock.capturePageview).not.toHaveBeenCalled();
  });

  it.each(['/reset-password', '/forgot-password', '/ruta-desconocida/Maria'])(
    'does not initialize or track recovery/unknown route %s',
    (path) => {
      renderAt(path);
      expect(analyticsMock.initAnalytics).not.toHaveBeenCalled();
      expect(analyticsMock.identifyUser).not.toHaveBeenCalled();
      expect(analyticsMock.capturePageview).not.toHaveBeenCalled();
    }
  );

  it('initializes, identifies the signed-in user, and tracks each SPA route', async () => {
    const history = renderAt('/dashboard');

    await waitFor(() => {
      expect(analyticsMock.capturePageview).toHaveBeenCalledWith('/dashboard');
    });
    expect(analyticsMock.identifyUser).toHaveBeenCalledWith(42);

    act(() => {
      history.push('/practica?tema=cardio');
    });
    await waitFor(() => {
      expect(analyticsMock.capturePageview).toHaveBeenCalledWith('/practica');
    });
    expect(analyticsMock.identifyUser).toHaveBeenLastCalledWith(42);

    act(() => {
      history.push('/perfil/publico/Maria-Secreta?token=secret');
    });
    await waitFor(() => {
      expect(analyticsMock.capturePageview).toHaveBeenLastCalledWith('/perfil/publico/:userId');
    });
    expect(analyticsMock.capturePageview).not.toHaveBeenCalledWith('/perfil/publico/Maria-Secreta');

    const callsBeforeRecovery = analyticsMock.capturePageview.mock.calls.length;
    act(() => {
      history.push('/reset-password?token=secret');
    });
    expect(analyticsMock.capturePageview).toHaveBeenCalledTimes(callsBeforeRecovery);

    authMock.getUserInfo.mockReturnValue(null);
    act(() => {
      history.push('/login');
    });
    await waitFor(() => {
      expect(analyticsMock.capturePageview).toHaveBeenLastCalledWith('/login');
    });
    expect(analyticsMock.identifyUser).toHaveBeenCalledTimes(3);

    authMock.getUserInfo.mockReturnValue({ id: 42, name: 'Doctora' });
    act(() => {
      history.push('/dashboard');
    });
    await waitFor(() => {
      expect(analyticsMock.capturePageview).toHaveBeenLastCalledWith('/dashboard');
    });
    expect(analyticsMock.identifyUser).toHaveBeenLastCalledWith(42);
  });

  it('skips identify and pageviews when analytics cannot initialize', async () => {
    analyticsMock.initAnalytics.mockResolvedValue(false);
    renderAt('/dashboard');
    await waitFor(() => {
      expect(analyticsMock.initAnalytics).toHaveBeenCalledTimes(1);
    });
    expect(analyticsMock.identifyUser).not.toHaveBeenCalled();
    expect(analyticsMock.capturePageview).not.toHaveBeenCalled();
  });

  it('still tracks the pageview if stored user info is corrupted', async () => {
    authMock.getUserInfo.mockImplementation(() => {
      throw new Error('bad json');
    });
    renderAt('/biblioteca');
    await waitFor(() => {
      expect(analyticsMock.capturePageview).toHaveBeenCalledWith('/biblioteca');
    });
    expect(analyticsMock.identifyUser).not.toHaveBeenCalled();
  });
});
