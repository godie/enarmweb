import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { gunzipSync } from 'node:zlib';

const { mockPosthog } = vi.hoisted(() => ({
  mockPosthog: {
    init: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    capture: vi.fn(),
    onFeatureFlags: vi.fn(),
    opt_out_capturing: vi.fn(),
    opt_in_capturing: vi.fn(),
  },
}));

vi.mock('posthog-js', () => ({ default: mockPosthog, posthog: mockPosthog }));

let flagsCallback = null;

const env = {
  MODE: 'production',
  VITE_POSTHOG_KEY: 'phc_test_key',
  VITE_POSTHOG_HOST: 'https://us.i.posthog.com',
};

const stubConfiguredEnv = () => {
  vi.stubEnv('MODE', env.MODE);
  vi.stubEnv('VITE_POSTHOG_KEY', env.VITE_POSTHOG_KEY);
  vi.stubEnv('VITE_POSTHOG_HOST', env.VITE_POSTHOG_HOST);
};

const loadAnalytics = async () => {
  vi.resetModules();
  return import('./analytics');
};

const acceptAndInit = async (analytics) => {
  expect(analytics.setAnalyticsConsent('accepted')).toBe(true);
  await expect(analytics.initAnalytics()).resolves.toBe(true);
};

describe('analytics wrapper', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    flagsCallback = null;
    window.localStorage.clear();
    delete window.__ENARM_DISABLE_ANALYTICS__;
    Object.defineProperty(window.navigator, 'webdriver', { value: undefined, configurable: true });
    mockPosthog.onFeatureFlags.mockImplementation((callback) => {
      flagsCallback = callback;
      return vi.fn();
    });
    mockPosthog.init.mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete window.__ENARM_DISABLE_ANALYTICS__;
    window.localStorage.clear();
  });

  it('never initializes, identifies, or captures before explicit consent', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();

    expect(analytics.getAnalyticsConsent()).toBe('unset');
    await expect(analytics.initAnalytics()).resolves.toBe(false);
    expect(analytics.identifyUser(123)).toBe(false);
    expect(analytics.captureEvent('safe_event', { ok: 1 })).toBe(false);
    expect(analytics.capturePageview('/practica?token=secret')).toBe(false);
    expect(mockPosthog.init).not.toHaveBeenCalled();
    expect(mockPosthog.identify).not.toHaveBeenCalled();
    expect(mockPosthog.capture).not.toHaveBeenCalled();
  });

  it('persists accept/reject choices and reopens consent while stopping the SDK', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    expect(analytics.isAnalyticsConfigured()).toBe(true);

    await acceptAndInit(analytics);
    expect(analytics.identifyUser(55)).toBe(true);
    expect(window.localStorage.getItem('enarm_analytics_consent')).toBe('accepted');

    expect(analytics.clearAnalyticsConsent()).toBe(true);
    expect(window.localStorage.getItem('enarm_analytics_consent')).toBeNull();
    expect(window.localStorage.getItem('enarm_analytics_opt_out')).toBeNull();
    expect(analytics.getAnalyticsConsent()).toBe('unset');
    expect(mockPosthog.opt_out_capturing).toHaveBeenCalledTimes(1);
    expect(mockPosthog.reset).toHaveBeenCalledTimes(1);
    expect(analytics.captureEvent('safe_event', {})).toBe(false);

    expect(analytics.setAnalyticsConsent('rejected')).toBe(true);
    expect(window.localStorage.getItem('enarm_analytics_consent')).toBe('rejected');
    expect(analytics.getAnalyticsConsent()).toBe('rejected');
    expect(mockPosthog.opt_out_capturing).toHaveBeenCalledTimes(2);
    expect(analytics.captureEvent('safe_event', {})).toBe(false);

    expect(analytics.setAnalyticsConsent('accepted')).toBe(true);
    expect(mockPosthog.opt_in_capturing).toHaveBeenCalledTimes(1);
    expect(analytics.captureEvent('safe_event', { ok: 1 })).toBe(true);
    expect(mockPosthog.init).toHaveBeenCalledTimes(1);

    expect(analytics.setAnalyticsConsent('rejected')).toBe(true);
    vi.resetModules();
    const reloaded = await import('./analytics');
    expect(reloaded.getAnalyticsConsent()).toBe('rejected');
  });

  it('allows accepting again after consent is revoked while init is in flight', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();

    analytics.setAnalyticsConsent('accepted');
    const inflight = analytics.initAnalytics();
    analytics.setAnalyticsConsent('rejected');
    await expect(inflight).resolves.toBe(false);
    expect(mockPosthog.init).not.toHaveBeenCalled();

    analytics.setAnalyticsConsent('accepted');
    await expect(analytics.initAnalytics()).resolves.toBe(true);
    expect(mockPosthog.init).toHaveBeenCalledTimes(1);
    expect(analytics.captureEvent('safe_event', {})).toBe(true);
  });

  it('is a no-op when PostHog env vars are missing and never initializes the SDK', async () => {
    const analytics = await loadAnalytics();
    expect(analytics.isAnalyticsConfigured()).toBe(false);

    await expect(analytics.initAnalytics()).resolves.toBe(false);
    expect(analytics.setAnalyticsConsent('accepted')).toBe(true);
    await expect(analytics.initAnalytics()).resolves.toBe(false);
    expect(mockPosthog.init).not.toHaveBeenCalled();
    expect(analytics.identifyUser(123)).toBe(false);
    expect(analytics.captureEvent('safe_event', { ok: 1 })).toBe(false);
    expect(analytics.capturePageview('/practica?token=secret')).toBe(false);
    expect(() => analytics.resetAnalytics()).not.toThrow();
  });

  it('initializes with privacy-first PostHog options and is idempotent', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();

    await acceptAndInit(analytics);
    await expect(analytics.initAnalytics()).resolves.toBe(true);

    expect(mockPosthog.init).toHaveBeenCalledTimes(1);
    expect(mockPosthog.init).toHaveBeenCalledWith('phc_test_key', expect.objectContaining({
      api_host: 'https://us.i.posthog.com',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      save_campaign_params: false,
      save_referrer: false,
      disable_session_recording: true,
      advanced_disable_flags: true,
      advanced_disable_decide: true,
      get_current_url: expect.any(Function),
      person_profiles: 'identified_only',
      mask_all_text: true,
      mask_all_element_attributes: true,
      session_recording: expect.objectContaining({ maskAllInputs: true }),
      sanitize_properties: expect.any(Function),
    }));
  });

  it('sanitizes URLs, route templates, campaign params, and sensitive properties through the PostHog sanitizer', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    await acceptAndInit(analytics);

    const origin = window.location.origin;
    const options = mockPosthog.init.mock.calls[0][1];
    const sanitize = options.sanitize_properties;
    const safeCurrentUrl = options.get_current_url;
    const sanitized = sanitize({
      $current_url: `${origin}/reset-password?token=secret#frag`,
      $referrer: `${origin}/perfil/publico/Maria-Secreta?email=user%40example.com`,
      $pathname: '/caso/caso-confidencial?token=secret',
      page_url: `${origin}/practica?token=secret#frag`,
      forgot_url: `${origin}/forgot-password?email=user%40example.com`,
      external_link: 'https://user:secret@otro.test/guia?token=secret',
      protocol_relative_url: '//user:secret@cdn.test/reset-password?token=secret#frag',
      protocol_relative_asset: '//user:secret@cdn.test/asset?token=secret',
      generic_url: 'https://user:secret@example.test/path?token=secret',
      unknown_path: '/ruta-desconocida/Maria-Secreta?token=secret',
      utm_source: 'CampañaSecreta',
      utm_campaign: 'CampañaSecreta',
      gclid: 'GCLID-SECRETO',
      $initial_campaign_params: { utm_source: 'CampañaSecreta' },
      $initial_utm_campaign: 'CampañaSecreta',
      $session_entry_utm_source: 'CampañaSecreta',
      $search_engine: 'google',
      ph_keyword: 'MariaBusqueda',
      $email: 'user@example.com',
      $name: 'María',
      $set: { email: 'user@example.com' },
      generic_contact: 'contacto@example.com',
      generic_note: 'Correo de contacto: contacto@example.com',
      email: 'user@example.com',
      password: 'secret',
      answer: 'B',
      safe_count: 3,
      safe_source: 'review',
    }, '$pageview');

    expect(sanitized.$current_url).toBeUndefined();
    expect(sanitized.$referrer).toBe(`${origin}/perfil/publico/:userId`);
    expect(sanitized.$pathname).toBe('/caso/:identificador');
    expect(sanitized.page_url).toBe(`${origin}/practica`);
    expect(sanitized.forgot_url).toBeUndefined();
    expect(sanitized.external_link).toBeUndefined();
    expect(sanitized.protocol_relative_url).toBeUndefined();
    expect(sanitized.protocol_relative_asset).toBeUndefined();
    expect(sanitized.generic_url).toBeUndefined();
    expect(sanitized.unknown_path).toBeUndefined();
    expect(sanitized.utm_source).toBeUndefined();
    expect(sanitized.utm_campaign).toBeUndefined();
    expect(sanitized.gclid).toBeUndefined();
    expect(sanitized.$initial_campaign_params).toBeUndefined();
    expect(sanitized.$initial_utm_campaign).toBeUndefined();
    expect(sanitized.$session_entry_utm_source).toBeUndefined();
    expect(sanitized.$search_engine).toBeUndefined();
    expect(sanitized.ph_keyword).toBeUndefined();
    expect(sanitized.$email).toBeUndefined();
    expect(sanitized.$name).toBeUndefined();
    expect(sanitized.$set).toBeUndefined();
    expect(sanitized.generic_contact).toBeUndefined();
    expect(sanitized.generic_note).toBeUndefined();
    expect(sanitized.email).toBeUndefined();
    expect(sanitized.password).toBeUndefined();
    expect(sanitized.answer).toBeUndefined();
    expect(sanitized.safe_count).toBe(3);
    expect(sanitized.safe_source).toBe('review');

    expect(safeCurrentUrl(`${origin}/perfil/publico/Maria?token=secret`)).toBe(`${origin}/perfil/publico/:userId`);
    expect(safeCurrentUrl(`${origin}/reset-password?token=secret`)).toBe(`${origin}/`);
    expect(safeCurrentUrl('https://externo.test/perfil/publico/Maria')).toBe(`${origin}/`);
    expect(analytics.sanitizeAnalyticsPath('/caso/caso-confidencial')).toBe('/caso/:identificador');
    expect(analytics.sanitizeAnalyticsPath('/reset-password?token=secret')).toBeNull();
    expect(analytics.sanitizeAnalyticsPath('/ruta-desconocida/Maria')).toBeNull();
  });

  it.each([
    ['test mode', () => vi.stubEnv('MODE', 'test'), true],
    ['navigator.webdriver', () => Object.defineProperty(window.navigator, 'webdriver', { value: true, configurable: true }), true],
    ['runtime disable flag', () => { window.__ENARM_DISABLE_ANALYTICS__ = true; }, true],
    ['localStorage opt-out', () => window.localStorage.setItem('enarm_analytics_opt_out', '1'), false],
  ])('is disabled and never initializes under %s', async (_label, disable, canAcceptConsent) => {
    stubConfiguredEnv();
    disable();
    const analytics = await loadAnalytics();
    if (canAcceptConsent) {
      expect(analytics.setAnalyticsConsent('accepted')).toBe(true);
    }

    await expect(analytics.initAnalytics()).resolves.toBe(false);
    expect(mockPosthog.init).not.toHaveBeenCalled();
    expect(analytics.identifyUser(123)).toBe(false);
    expect(analytics.captureEvent('safe_event', {})).toBe(false);
  });

  it('identifies only with a positive numeric id and queues ids before init completes', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();

    expect(analytics.setAnalyticsConsent('accepted')).toBe(true);
    expect(analytics.identifyUser(42)).toBe(true);
    expect(analytics.identifyUser(' 77 ')).toBe(true);
    expect(analytics.identifyUser('user@example.com')).toBe(false);
    expect(analytics.identifyUser('María')).toBe(false);
    expect(analytics.identifyUser(0)).toBe(false);
    expect(analytics.identifyUser(-5)).toBe(false);
    expect(analytics.identifyUser({ id: 5 })).toBe(false);

    await expect(analytics.initAnalytics()).resolves.toBe(true);

    expect(mockPosthog.identify).toHaveBeenCalledTimes(1);
    expect(mockPosthog.identify).toHaveBeenCalledWith('77');
    expect(mockPosthog.identify.mock.calls[0]).toHaveLength(1);

    analytics.identifyUser(123);
    expect(mockPosthog.identify).toHaveBeenLastCalledWith('123');
    expect(mockPosthog.identify.mock.calls.at(-1)).toHaveLength(1);
    analytics.identifyUser(' 123 ');
    expect(mockPosthog.identify).toHaveBeenCalledTimes(2);
  });

  it('resets the SDK and clears flags on reset', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    const { result } = renderHook(() => analytics.useFeatureFlag('beta_screen'));
    await acceptAndInit(analytics);
    analytics.identifyUser(77);

    act(() => flagsCallback(['beta_screen'], { beta_screen: true }));
    expect(result.current).toBe(true);

    act(() => {
      analytics.resetAnalytics();
    });

    expect(mockPosthog.reset).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);

    analytics.identifyUser(77);
    expect(mockPosthog.identify).toHaveBeenCalledTimes(2);
  });

  it('keeps feature flags OFF until loaded, updates on callback changes and ignores errors', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    const { result } = renderHook(() => analytics.useFeatureFlag('beta_screen'));

    expect(result.current).toBe(false);
    await acceptAndInit(analytics);
    expect(result.current).toBe(false);

    act(() => flagsCallback([], { beta_screen: false }));
    expect(result.current).toBe(false);

    act(() => flagsCallback(['beta_screen'], { beta_screen: true }));
    expect(result.current).toBe(true);

    act(() => flagsCallback([], {}, { errorsLoading: true }));
    expect(result.current).toBe(false);
  });

  it('sanitizes manual events and only captures allowed route templates as pageviews', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    await acceptAndInit(analytics);

    expect(analytics.captureEvent('case_reviewed', {
      case_id: 9,
      answer: 'B',
      password: 'secret',
      email: 'user@example.com',
      clinical_text: 'texto clínico',
      note: 'nota',
      nested: { unsafe: true },
      long_text: 'x'.repeat(201),
      $email: 'user@example.com',
      metadata: 'contacto@example.com',
      generic_url: 'https://user:secret@example.test/path?token=secret',
      protocol_relative_asset: '//user:secret@cdn.test/asset?token=secret',
      utm_source: 'CampañaManual',
      ph_keyword: 'BusquedaManual',
      safe_source: 'review',
    })).toBe(true);

    expect(mockPosthog.capture).toHaveBeenCalledWith('case_reviewed', {
      case_id: 9,
      safe_source: 'review',
    });

    expect(analytics.capturePageview('/practica?token=secret#frag')).toBe(true);
    expect(mockPosthog.capture).toHaveBeenLastCalledWith('$pageview', { $pathname: '/practica' });
    expect(analytics.capturePageview('/perfil/publico/Maria-Secreta?token=secret')).toBe(true);
    expect(mockPosthog.capture).toHaveBeenLastCalledWith('$pageview', { $pathname: '/perfil/publico/:userId' });
    expect(analytics.capturePageview('/caso/caso-confidencial')).toBe(true);
    expect(mockPosthog.capture).toHaveBeenLastCalledWith('$pageview', { $pathname: '/caso/:identificador' });

    const callsBeforeBlockedRoutes = mockPosthog.capture.mock.calls.length;
    expect(analytics.capturePageview('/reset-password?token=secret')).toBe(false);
    expect(analytics.capturePageview('/forgot-password?email=user@example.com')).toBe(false);
    expect(analytics.capturePageview('/ruta-desconocida/Maria-Secreta')).toBe(false);
    expect(mockPosthog.capture).toHaveBeenCalledTimes(callsBeforeBlockedRoutes);
  });

  it('syncs consent changes and logout from another tab', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    await acceptAndInit(analytics);
    const { result } = renderHook(() => analytics.useAnalyticsConsent());
    expect(result.current).toBe('accepted');
    analytics.identifyUser(55);
    expect(analytics.captureEvent('safe_event', {})).toBe(true);
    mockPosthog.capture.mockClear();

    window.localStorage.removeItem('token');
    window.localStorage.removeItem('userInfo');
    window.dispatchEvent(new StorageEvent('storage', { key: 'token', newValue: null, storageArea: window.localStorage }));
    expect(mockPosthog.reset).toHaveBeenCalledTimes(1);

    window.localStorage.setItem('enarm_analytics_consent', 'rejected');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'enarm_analytics_consent', newValue: 'rejected', storageArea: window.localStorage }));
    });
    expect(result.current).toBe('rejected');
    expect(mockPosthog.opt_out_capturing).toHaveBeenCalledTimes(1);
    expect(mockPosthog.reset).toHaveBeenCalledTimes(2);
    expect(analytics.captureEvent('blocked_event', {})).toBe(false);
    expect(analytics.identifyUser(55)).toBe(false);
    expect(mockPosthog.capture).not.toHaveBeenCalled();

    window.localStorage.setItem('enarm_analytics_consent', 'accepted');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'enarm_analytics_consent', newValue: 'accepted', storageArea: window.localStorage }));
    });
    expect(result.current).toBe('accepted');
    expect(mockPosthog.opt_in_capturing).toHaveBeenCalledTimes(1);
    expect(analytics.captureEvent('resumed_event', {})).toBe(true);
    expect(mockPosthog.capture).toHaveBeenCalledWith('resumed_event', {});

    window.localStorage.setItem('token', 'tok-other-tab');
    window.localStorage.setItem('userInfo', JSON.stringify({ id: 77, name: 'Otra sesión' }));
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'userInfo',
      newValue: JSON.stringify({ id: 77, name: 'Otra sesión' }),
      storageArea: window.localStorage,
    }));
    expect(mockPosthog.reset).toHaveBeenCalledTimes(3);
    expect(mockPosthog.identify).toHaveBeenLastCalledWith('77');
  });

  it('rechecks persisted consent before sending even without a storage event', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    await acceptAndInit(analytics);
    mockPosthog.capture.mockClear();

    window.localStorage.removeItem('enarm_analytics_consent');
    expect(analytics.captureEvent('blocked_without_event', {})).toBe(false);
    expect(analytics.capturePageview('/practica')).toBe(false);
    expect(analytics.identifyUser(55)).toBe(false);
    expect(mockPosthog.capture).not.toHaveBeenCalled();
    expect(mockPosthog.opt_out_capturing).toHaveBeenCalledTimes(1);
    expect(mockPosthog.reset).toHaveBeenCalledTimes(1);
    expect(analytics.getAnalyticsConsent()).toBe('unset');
  });

  it('aborts in-flight init when another tab rejects consent and can init after reaccepting', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    analytics.setAnalyticsConsent('accepted');
    const inflight = analytics.initAnalytics();
    window.localStorage.setItem('enarm_analytics_consent', 'rejected');
    window.dispatchEvent(new StorageEvent('storage', { key: 'enarm_analytics_consent', newValue: 'rejected', storageArea: window.localStorage }));
    await expect(inflight).resolves.toBe(false);
    expect(mockPosthog.init).not.toHaveBeenCalled();
    expect(analytics.getAnalyticsConsent()).toBe('rejected');

    window.localStorage.setItem('enarm_analytics_consent', 'accepted');
    window.dispatchEvent(new StorageEvent('storage', { key: 'enarm_analytics_consent', newValue: 'accepted', storageArea: window.localStorage }));
    await expect(analytics.initAnalytics()).resolves.toBe(true);
    expect(mockPosthog.init).toHaveBeenCalledTimes(1);
  });

  it('sends real PostHog payloads with route templates and no sensitive path, query, or blocked properties', async () => {
    vi.doUnmock('posthog-js');
    vi.resetModules();
    stubConfiguredEnv();
    Object.defineProperty(window.navigator, 'webdriver', { value: undefined, configurable: true });
    window.history.replaceState({}, '', '/perfil/publico/Maria-Secreta?token=secret&utm_source=MariaCampaign&utm_campaign=CampañaSecreta&gclid=GCLIDSECRET#frag');
    Object.defineProperty(document, 'referrer', {
      value: 'https://www.google.com/search?q=MariaExternaBusqueda&utm_source=MariaCampaign',
      configurable: true,
    });

    const requests = [];
    const fetchMock = vi.fn(async (url, options) => {
      const requestUrl = String(url);
      let body = options?.body;
      try {
        if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
          body = gunzipSync(Buffer.from(body)).toString('utf8');
        } else if (typeof body === 'string') {
          body = decodeURIComponent(body.replace(/^data=/, ''));
        }
      } catch {
        body = '';
      }
      requests.push({ url: requestUrl, body: typeof body === 'string' ? body : '' });
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const originalSendBeacon = navigator.sendBeacon;
    const beaconMock = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', { value: beaconMock, configurable: true });

    try {
      const analytics = await import('./analytics');
      analytics.setAnalyticsConsent('accepted');
      await expect(analytics.initAnalytics()).resolves.toBe(true);
      analytics.identifyUser(42);
      expect(analytics.capturePageview('/perfil/publico/Maria-Secreta?token=secret#frag')).toBe(true);
      expect(analytics.captureEvent('case_reviewed', {
        case_id: 9,
        answer: 'B',
        note: 'secreto-clinico',
        utm_source: 'LegacyCampaign',
        ph_keyword: 'LegacyKeyword',
        $initial_campaign_params: { utm_source: 'LegacyCampaign' },
      })).toBe(true);
      expect(analytics.captureEvent('external_url_check', {
        referrer: 'https://externo.test/privado/Maria?token=externo-secreto',
        source_url: 'https://externo.test/otro',
      })).toBe(true);

      await vi.waitFor(() => {
        const bodies = requests.map((request) => request.body).join('\n');
        expect(bodies).toContain('$identify');
        expect(bodies).toContain('$pageview');
        expect(bodies).toContain('case_reviewed');
      }, { timeout: 6000 });

      const allBodies = requests.map((request) => request.body).join('\n');
      expect(allBodies).not.toContain('Maria-Secreta');
      expect(allBodies).not.toContain('token=secret');
      expect(allBodies).not.toContain('secreto-clinico');
      expect(allBodies).not.toContain('"answer"');
      expect(allBodies).not.toContain('"note"');
      expect(allBodies).not.toContain('MariaCampaign');
      expect(allBodies).not.toContain('CampañaSecreta');
      expect(allBodies).not.toContain('GCLIDSECRET');
      expect(allBodies).not.toContain('MariaExternaBusqueda');
      expect(allBodies).not.toContain('google.com');
      expect(allBodies).not.toContain('LegacyCampaign');
      expect(allBodies).not.toContain('LegacyKeyword');
      expect(allBodies).not.toContain('externo');
      expect(allBodies).not.toContain('externo-secreto');
      expect(allBodies).toContain('/perfil/publico/:userId');
      expect(requests.every((request) => request.url.startsWith('https://us.i.posthog.com/e/'))).toBe(true);

      const posthog = (await import('posthog-js')).default;
      analytics.setAnalyticsConsent('rejected');
      expect(posthog.has_opted_out_capturing()).toBe(true);
      analytics.setAnalyticsConsent('accepted');
      expect(posthog.has_opted_out_capturing()).toBe(false);
    } finally {
      Object.defineProperty(navigator, 'sendBeacon', { value: originalSendBeacon, configurable: true });
      delete document.referrer;
      vi.unstubAllGlobals();
      window.history.replaceState({}, '', '/');
      vi.doMock('posthog-js', () => ({ default: mockPosthog, posthog: mockPosthog }));
    }
  }, 10000);

  it('disables safely if the SDK fails to initialize', async () => {
    stubConfiguredEnv();
    mockPosthog.init.mockImplementation(() => { throw new Error('blocked'); });
    const analytics = await loadAnalytics();

    expect(analytics.setAnalyticsConsent('accepted')).toBe(true);
    await expect(analytics.initAnalytics()).resolves.toBe(false);
    expect(analytics.captureEvent('safe_event', {})).toBe(false);
    expect(analytics.identifyUser(123)).toBe(false);
  });
});
