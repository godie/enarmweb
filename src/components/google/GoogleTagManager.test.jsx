import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import {
  BrowserRouter,
  MemoryRouter,
  Link,
  Outlet,
  RouterProvider,
  createBrowserRouter,
  createMemoryRouter
} from 'react-router';
import {
  GoogleTagManager,
  GTMRouteTracker,
  useGTMEvent,
  isResetPasswordRoute,
  browserNavigation,
  guardResetRouteNavigation
} from './GoogleTagManager';

const setDocumentReferrer = (value) => {
  Object.defineProperty(document, 'referrer', { configurable: true, value });
};

const ManualPageViewButton = ({ eventData }) => {
  const { pushEvent } = useGTMEvent();
  return (
    <button type="button" onClick={() => pushEvent(eventData)}>
      Track manual page view
    </button>
  );
};

describe('GoogleTagManager reset-route policy', () => {
  beforeEach(() => {
    window.dataLayer = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, 'referrer');
    document.head.querySelectorAll('script').forEach((el) => el.remove());
    document.body.querySelectorAll('noscript').forEach((el) => el.remove());
  });

  it('identifies reset-password routes', () => {
    expect(isResetPasswordRoute('/reset-password')).toBe(true);
    expect(isResetPasswordRoute('/v2/reset-password')).toBe(true);
    expect(isResetPasswordRoute('/reset-password/')).toBe(true);
    expect(isResetPasswordRoute('/login')).toBe(false);
    expect(isResetPasswordRoute('/forgot-password')).toBe(false);
  });

  it('does not initialize GTM scripts or noscript iframe on /reset-password routes', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/reset-password#token=secret-hash-token']}>
        <GoogleTagManager gtmId="G-TEST-123" />
      </MemoryRouter>
    );

    expect(document.head.querySelectorAll('script').length).toBe(0);
    expect(document.body.querySelectorAll('noscript').length).toBe(0);
    unmount();

    render(
      <MemoryRouter initialEntries={['/v2/reset-password?token=secret-query-token']}>
        <GoogleTagManager gtmId="G-TEST-123" />
      </MemoryRouter>
    );

    expect(document.head.querySelectorAll('script').length).toBe(0);
    expect(document.body.querySelectorAll('noscript').length).toBe(0);
  });

  it('initializes GTM on non-reset routes and defers initialization until leaving /reset-password', () => {
    const { getByText } = render(
      <MemoryRouter initialEntries={['/reset-password#token=secret-hash-token']}>
        <GoogleTagManager gtmId="G-TEST-123" />
        <Link to="/login">Go to login</Link>
        <Link to="/reset-password">Back to reset</Link>
      </MemoryRouter>
    );

    expect(document.head.querySelectorAll('script').length).toBe(0);
    expect(document.body.querySelectorAll('noscript').length).toBe(0);

    fireEvent.click(getByText('Go to login'));

    const allScripts = Array.from(document.head.querySelectorAll('script'));
    const gtmLoaderScript = document.head.querySelector(
      'script[src*="googletagmanager.com/gtm.js?id=G-TEST-123"]'
    );
    const noscripts = document.body.querySelectorAll('noscript');
    expect(gtmLoaderScript).not.toBeNull();
    expect(allScripts.every((el) => Boolean(el.getAttribute('src')) && !el.innerHTML.trim())).toBe(true);
    expect(window.dataLayer.some((entry) => entry.event === 'gtm.js' && typeof entry['gtm.start'] === 'number')).toBe(true);
    expect(noscripts.length).toBe(1);

    fireEvent.click(getByText('Back to reset'));

    expect(document.head.querySelectorAll('script').length).toBe(0);
    expect(document.body.querySelectorAll('noscript').length).toBe(0);
  });

  it('suppresses automatic page_view events on /reset-password and /v2/reset-password', () => {
    window.history.pushState({}, '', '/reset-password?token=secret-query-token');
    const { unmount } = render(
      <BrowserRouter>
        <GTMRouteTracker />
      </BrowserRouter>
    );

    expect(window.dataLayer).toHaveLength(0);
    unmount();

    window.history.pushState({}, '', '/reset-password#token=secret-hash-token');
    const { unmount: unmountHash } = render(
      <BrowserRouter>
        <GTMRouteTracker />
      </BrowserRouter>
    );

    expect(window.dataLayer).toHaveLength(0);
    unmountHash();

    render(
      <MemoryRouter initialEntries={['/v2/reset-password#token=secret-v2-token']}>
        <GTMRouteTracker />
      </MemoryRouter>
    );

    expect(window.dataLayer).toHaveLength(0);
  });

  it('strips query strings and fragments from automatic page_view on non-reset routes', () => {
    window.history.pushState({}, '', '/dashboard?tab=stats#section-1');

    render(
      <BrowserRouter>
        <GTMRouteTracker />
      </BrowserRouter>
    );

    const pageView = window.dataLayer.find((entry) => entry.event === 'page_view');
    expect(pageView).toBeDefined();
    expect(pageView.page_path).toBe('/dashboard');
    expect(pageView.page_location).toBe(`${window.location.origin}/dashboard`);
    expect(pageView.page_location).not.toContain('?');
    expect(pageView.page_location).not.toContain('#');
  });

  it('explicitly sets a sanitized page_referrer on automatic page views', () => {
    setDocumentReferrer('https://enarm.example.com/login?next=/reset-password#token=fixture-not-real-token');
    window.history.pushState({}, '', '/dashboard');

    render(
      <BrowserRouter>
        <GTMRouteTracker />
      </BrowserRouter>
    );

    const pageView = window.dataLayer.find((entry) => entry.event === 'page_view');
    expect(pageView).toBeDefined();
    expect(pageView.page_referrer).toBe('https://enarm.example.com/login');
    expect(JSON.stringify(pageView)).not.toContain('fixture-not-real-token');
  });

  it('blanks reset-route referrers and sanitizes referrers on manual page views', () => {
    setDocumentReferrer('https://enarm.example.com/reset-password?token=fixture-not-real-token#frag');

    const { getByText, unmount } = render(
      <MemoryRouter initialEntries={['/login']}>
        <ManualPageViewButton
          eventData={{
            event: 'page_view',
            page_path: '/login',
            page_location: 'https://enarm.example.com/login?tab=1#frag'
          }}
        />
      </MemoryRouter>
    );

    fireEvent.click(getByText('Track manual page view'));
    expect(window.dataLayer).toHaveLength(1);
    expect(window.dataLayer[0].page_location).toBe('https://enarm.example.com/login');
    expect(window.dataLayer[0].page_referrer).toBe('');
    expect(JSON.stringify(window.dataLayer)).not.toContain('fixture-not-real-token');
    unmount();

    window.dataLayer = [];
    const { getByText: getManualButton } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ManualPageViewButton
          eventData={{
            event: 'page_view',
            page_location: 'https://enarm.example.com/dashboard?tab=1',
            page_referrer: 'https://enarm.example.com/login?token=fixture-not-real-token#section'
          }}
        />
      </MemoryRouter>
    );

    fireEvent.click(getManualButton('Track manual page view'));
    expect(window.dataLayer).toHaveLength(1);
    expect(window.dataLayer[0].page_referrer).toBe('https://enarm.example.com/login');
  });

  it('rejects relative, protocol-relative, invalid-scheme and encoded reset referrers', () => {
    window.history.pushState({}, '', '/dashboard');
    const invalidReferrers = [
      '/login?next=/dashboard',
      '//enarm.example.com/login?token=fixture-not-real-token',
      'javascript:alert(1)',
      'https://enarm.example.com/reset%2Dpassword?token=fixture-not-real-token#frag'
    ];

    for (const referrer of invalidReferrers) {
      window.dataLayer = [];
      setDocumentReferrer(referrer);
      const { unmount } = render(
        <BrowserRouter>
          <GTMRouteTracker />
        </BrowserRouter>
      );
      const pageView = window.dataLayer.find((entry) => entry.event === 'page_view');
      expect(pageView).toBeDefined();
      expect(pageView.page_referrer).toBe('');
      unmount();
    }
  });

  it('hard-isolates an SPA transition into /reset-password with a full navigation while analytics is already running', () => {
    const assignSpy = vi.spyOn(browserNavigation, 'assign').mockImplementation(() => {});
    const router = guardResetRouteNavigation(
      createMemoryRouter(
        [
          {
            element: (
              <>
                <GoogleTagManager gtmId="G-TEST-123" />
                <GTMRouteTracker />
                <Link to="/reset-password#token=fixture-not-real-token">Open reset</Link>
                <Outlet />
              </>
            ),
            children: [
              { path: '/login', element: null },
              { path: '/reset-password', element: <div>SPA reset page</div> }
            ]
          }
        ],
        { initialEntries: ['/login'] }
      )
    );
    const simulatedRunningTag = vi.fn();
    const unlistenTag = router.subscribe(simulatedRunningTag);

    const { getByText, queryByText } = render(<RouterProvider router={router} />);

    expect(
      document.head.querySelector(
        'script[src*="googletagmanager.com/gtm.js?id=G-TEST-123"]'
      )
    ).not.toBeNull();
    const dataLayerBeforeClick = JSON.stringify(window.dataLayer);
    expect(dataLayerBeforeClick).toContain('/login');

    fireEvent.click(getByText('Open reset'));

    expect(assignSpy).toHaveBeenCalledTimes(1);
    expect(assignSpy.mock.calls[0][0]).toMatch(
      /\/reset-password#token=fixture-not-real-token$/
    );
    expect(simulatedRunningTag).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/login');
    expect(queryByText('SPA reset page')).toBeNull();
    expect(JSON.stringify(window.dataLayer)).toBe(dataLayerBeforeClick);
    expect(JSON.stringify(window.dataLayer)).not.toContain('fixture-not-real-token');
    unlistenTag();
    router.dispose();
  });

  it('leaves /reset-password with a full navigation so reset routes never share document history with tags', () => {
    const assignSpy = vi.spyOn(browserNavigation, 'assign').mockImplementation(() => {});
    const router = guardResetRouteNavigation(
      createMemoryRouter(
        [
          { path: '/reset-password', element: <Link to="/login">Go to login</Link> },
          { path: '/login', element: <div>Login</div> }
        ],
        { initialEntries: ['/reset-password'] }
      )
    );
    const { getByText } = render(<RouterProvider router={router} />);

    fireEvent.click(getByText('Go to login'));

    expect(assignSpy).toHaveBeenCalledTimes(1);
    expect(assignSpy.mock.calls[0][0]).toMatch(/\/login$/);
    expect(router.state.location.pathname).toBe('/reset-password');
    router.dispose();
  });

  it('normalizes percent-encoded, object-form and alias reset targets with real browser history', () => {
    const assignSpy = vi.spyOn(browserNavigation, 'assign').mockImplementation(() => {});
    const variants = [
      ['/reset%2Dpassword#token=fixture-encoded', /\/reset-password#token=fixture-encoded$/],
      [
        { pathname: '/reset-password', hash: 'token=fixture-object' },
        /\/reset-password#token=fixture-object$/
      ],
      ['/v2/reset%2Dpassword#token=fixture-alias', /\/v2\/reset-password#token=fixture-alias$/]
    ];

    for (const [target, expectedHref] of variants) {
      window.history.replaceState(null, '', '/login');
      const router = guardResetRouteNavigation(
        createBrowserRouter([{ path: '*', element: null }])
      );
      const runningTagListener = vi.fn();
      const unlisten = router.subscribe(runningTagListener);
      assignSpy.mockClear();

      router.navigate(target);

      expect(assignSpy).toHaveBeenCalledTimes(1);
      expect(assignSpy.mock.calls[0][0]).toMatch(expectedHref);
      expect(runningTagListener).not.toHaveBeenCalled();
      expect(router.state.location.pathname).toBe('/login');
      expect(window.location.pathname).toBe('/login');
      unlisten();
      router.dispose();
    }
  });

  it('uses location.replace for replace navigation and forces a fresh document for a second reset fragment', () => {
    const replaceSpy = vi.spyOn(browserNavigation, 'replace').mockImplementation(() => {});
    const assignSpy = vi.spyOn(browserNavigation, 'assign').mockImplementation(() => {});
    window.history.replaceState(null, '', '/login');
    const browserRouter = guardResetRouteNavigation(
      createBrowserRouter([{ path: '*', element: null }])
    );
    const browserListener = vi.fn();
    const unlistenBrowser = browserRouter.subscribe(browserListener);

    browserRouter.navigate('/v2/reset%2Dpassword#token=fixture-replace', { replace: true });

    expect(replaceSpy).toHaveBeenCalledTimes(1);
    expect(replaceSpy.mock.calls[0][0]).toMatch(/\/v2\/reset-password#token=fixture-replace$/);
    expect(assignSpy).not.toHaveBeenCalled();
    expect(browserListener).not.toHaveBeenCalled();
    expect(browserRouter.state.location.pathname).toBe('/login');
    expect(window.location.pathname).toBe('/login');
    unlistenBrowser();
    browserRouter.dispose();

    const replaceStateSpy = vi
      .spyOn(browserNavigation, 'replaceState')
      .mockImplementation(() => {});
    const reloadSpy = vi.spyOn(browserNavigation, 'reload').mockImplementation(() => {});
    const router = guardResetRouteNavigation(
      createMemoryRouter([{ path: '*', element: null }], {
        initialEntries: ['/reset-password#token=fixture-old-token']
      })
    );
    const runningTagListener = vi.fn();
    const unlisten = router.subscribe(runningTagListener);
    replaceSpy.mockClear();

    router.navigate('/reset-password#token=fixture-new-token');

    expect(replaceStateSpy).toHaveBeenCalledTimes(1);
    expect(replaceStateSpy.mock.calls[0][2]).toMatch(
      /\/reset-password#token=fixture-new-token$/
    );
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(assignSpy).not.toHaveBeenCalled();
    expect(runningTagListener).not.toHaveBeenCalled();
    expect(router.state.location.hash).toBe('#token=fixture-old-token');
    unlisten();
    router.dispose();
  });

  it('suppresses manual page views when either page_path or page_location targets a reset route', () => {
    const { getByText, unmount } = render(
      <MemoryRouter initialEntries={['/login']}>
        <ManualPageViewButton
          eventData={{
            event: 'page_view',
            page_path: '/login',
            page_location: 'https://enarm.example.com/reset%2Dpassword#token=fixture-not-real-token'
          }}
        />
      </MemoryRouter>
    );

    fireEvent.click(getByText('Track manual page view'));
    expect(window.dataLayer).toHaveLength(0);
    unmount();

    const { getByText: getByTextPath } = render(
      <MemoryRouter initialEntries={['/login']}>
        <ManualPageViewButton
          eventData={{
            event: 'page_view',
            page_path: '/reset%2Dpassword?token=fixture-not-real-token',
            page_location: 'https://enarm.example.com/login#frag'
          }}
        />
      </MemoryRouter>
    );

    fireEvent.click(getByTextPath('Track manual page view'));
    expect(window.dataLayer).toHaveLength(0);
  });

  it('suppresses manual page_view pushes on reset routes and sanitizes non-reset manual page views', () => {
    const { getByText, unmount } = render(
      <MemoryRouter initialEntries={['/reset-password#token=secret-token']}>
        <ManualPageViewButton
          eventData={{
            event: 'page_view',
            page_path: '/reset-password',
            page_location: 'https://enarm.example.com/reset-password#token=secret-token'
          }}
        />
      </MemoryRouter>
    );

    fireEvent.click(getByText('Track manual page view'));
    expect(window.dataLayer).toHaveLength(0);
    unmount();

    const { getByText: getByTextOther, unmount: unmountOther } = render(
      <MemoryRouter initialEntries={['/login']}>
        <ManualPageViewButton
          eventData={{
            event: 'page_view',
            page_location: 'https://enarm.example.com/reset-password?token=secret-token'
          }}
        />
      </MemoryRouter>
    );

    fireEvent.click(getByTextOther('Track manual page view'));
    expect(window.dataLayer).toHaveLength(0);
    unmountOther();

    const { getByText: getByTextNormal } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ManualPageViewButton
          eventData={{
            event: 'page_view',
            page_path: '/dashboard',
            page_location: 'https://enarm.example.com/dashboard?foo=bar#frag'
          }}
        />
      </MemoryRouter>
    );

    fireEvent.click(getByTextNormal('Track manual page view'));
    expect(window.dataLayer).toHaveLength(1);
    expect(window.dataLayer[0].page_location).toBe('https://enarm.example.com/dashboard');
  });
});
