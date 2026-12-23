import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const { mockPosthog } = vi.hoisted(() => ({
  mockPosthog: {
    init: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    capture: vi.fn(),
    onFeatureFlags: vi.fn(),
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

  it('is a no-op when PostHog env vars are missing and never initializes the SDK', async () => {
    const analytics = await loadAnalytics();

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

    await expect(analytics.initAnalytics()).resolves.toBe(true);
    await expect(analytics.initAnalytics()).resolves.toBe(true);

    expect(mockPosthog.init).toHaveBeenCalledTimes(1);
    expect(mockPosthog.init).toHaveBeenCalledWith('phc_test_key', expect.objectContaining({
      api_host: 'https://us.i.posthog.com',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      person_profiles: 'identified_only',
      mask_all_text: true,
      mask_all_element_attributes: true,
      session_recording: expect.objectContaining({ maskAllInputs: true }),
      sanitize_properties: expect.any(Function),
    }));
  });

  it('sanitizes URLs and sensitive properties through the PostHog sanitizer', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    await analytics.initAnalytics();

    const sanitize = mockPosthog.init.mock.calls[0][1].sanitize_properties;
    const sanitized = sanitize({
      $current_url: 'https://user:secret@enarm.test/reset-password?token=secret#frag',
      $referrer: 'https://user:secret@enarm.test/login?email=user%40example.com',
      $email: 'user@example.com',
      $name: 'María',
      $set: { email: 'user@example.com' },
      page_url: 'https://enarm.test/practica?token=secret#frag',
      external_link: 'https://user:secret@otro.test/guia?token=secret',
      protocol_relative_url: '//user:secret@cdn.test/reset-password?token=secret#frag',
      generic_contact: 'contacto@example.com',
      generic_note: 'Correo de contacto: contacto@example.com',
      email: 'user@example.com',
      password: 'secret',
      answer: 'B',
      safe_count: 3,
      safe_source: 'review',
    }, '$pageview');

    expect(sanitized.$current_url).toBe('https://enarm.test/reset-password');
    expect(sanitized.$referrer).toBe('https://enarm.test/login');
    expect(sanitized.page_url).toBe('https://enarm.test/practica');
    expect(sanitized.external_link).toBe('https://otro.test/guia');
    expect(sanitized.protocol_relative_url).toBe('//cdn.test/reset-password');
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
  });

  it.each([
    ['test mode', () => vi.stubEnv('MODE', 'test')],
    ['navigator.webdriver', () => Object.defineProperty(window.navigator, 'webdriver', { value: true, configurable: true })],
    ['runtime disable flag', () => { window.__ENARM_DISABLE_ANALYTICS__ = true; }],
    ['localStorage opt-out', () => window.localStorage.setItem('enarm_analytics_opt_out', '1')],
  ])('is disabled and never initializes under %s', async (_label, disable) => {
    stubConfiguredEnv();
    disable();
    const analytics = await loadAnalytics();

    await expect(analytics.initAnalytics()).resolves.toBe(false);
    expect(mockPosthog.init).not.toHaveBeenCalled();
    expect(analytics.identifyUser(123)).toBe(false);
    expect(analytics.captureEvent('safe_event', {})).toBe(false);
  });

  it('identifies only with a positive numeric id and queues ids before init completes', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();

    expect(analytics.identifyUser(42)).toBe(true);
    expect(analytics.identifyUser(' 77 ')).toBe(true);
    expect(analytics.identifyUser('user@example.com')).toBe(false);
    expect(analytics.identifyUser('María')).toBe(false);
    expect(analytics.identifyUser(0)).toBe(false);
    expect(analytics.identifyUser(-5)).toBe(false);
    expect(analytics.identifyUser({ id: 5 })).toBe(false);

    await analytics.initAnalytics();

    expect(mockPosthog.identify).toHaveBeenCalledTimes(1);
    expect(mockPosthog.identify).toHaveBeenCalledWith('77');
    expect(mockPosthog.identify.mock.calls[0]).toHaveLength(1);

    analytics.identifyUser(123);
    expect(mockPosthog.identify).toHaveBeenLastCalledWith('123');
    expect(mockPosthog.identify.mock.calls.at(-1)).toHaveLength(1);
  });

  it('resets the SDK and clears flags on reset', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    const { result } = renderHook(() => analytics.useFeatureFlag('beta_screen'));
    await analytics.initAnalytics();

    act(() => flagsCallback(['beta_screen'], { beta_screen: true }));
    expect(result.current).toBe(true);

    act(() => {
      analytics.resetAnalytics();
    });

    expect(mockPosthog.reset).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);
  });

  it('keeps feature flags OFF until loaded, updates on callback changes and ignores errors', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    const { result } = renderHook(() => analytics.useFeatureFlag('beta_screen'));

    expect(result.current).toBe(false);
    await analytics.initAnalytics();
    expect(result.current).toBe(false);

    act(() => flagsCallback([], { beta_screen: false }));
    expect(result.current).toBe(false);

    act(() => flagsCallback(['beta_screen'], { beta_screen: true }));
    expect(result.current).toBe(true);

    act(() => flagsCallback([], {}, { errorsLoading: true }));
    expect(result.current).toBe(false);
  });

  it('sanitizes manual events and captures sanitized SPA pageviews', async () => {
    stubConfiguredEnv();
    const analytics = await loadAnalytics();
    await analytics.initAnalytics();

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
      safe_source: 'review',
    })).toBe(true);

    expect(mockPosthog.capture).toHaveBeenCalledWith('case_reviewed', {
      case_id: 9,
      generic_url: 'https://example.test/path',
      protocol_relative_asset: '//cdn.test/asset',
      safe_source: 'review',
    });

    expect(analytics.capturePageview('/practica?token=secret#frag')).toBe(true);
    expect(mockPosthog.capture).toHaveBeenLastCalledWith('$pageview', { $pathname: '/practica' });
  });

  it('disables safely if the SDK fails to initialize', async () => {
    stubConfiguredEnv();
    mockPosthog.init.mockImplementation(() => { throw new Error('blocked'); });
    const analytics = await loadAnalytics();

    await expect(analytics.initAnalytics()).resolves.toBe(false);
    expect(analytics.captureEvent('safe_event', {})).toBe(false);
    expect(analytics.identifyUser(123)).toBe(false);
  });
});
