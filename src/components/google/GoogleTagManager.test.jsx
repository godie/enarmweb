import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, Link } from 'react-router-dom';
import {
  GoogleTagManager,
  GTMRouteTracker,
  useGTMEvent,
  isResetPasswordRoute
} from './GoogleTagManager';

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

    const gtmLoaderScript = document.head.querySelector(
      'script[src*="googletagmanager.com/gtm.js?id=G-TEST-123"]'
    );
    const noscripts = document.body.querySelectorAll('noscript');
    expect(gtmLoaderScript).not.toBeNull();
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
