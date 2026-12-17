import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { GTMRouteTracker } from './GoogleTagManager';

describe('GTMRouteTracker', () => {
  beforeEach(() => {
    window.dataLayer = [];
  });

  it('pushes page_location without query strings', () => {
    window.history.pushState({}, '', '/reset-password?token=secret-query-token');

    render(
      <BrowserRouter>
        <GTMRouteTracker />
      </BrowserRouter>
    );

    const pageView = window.dataLayer.find((entry) => entry.event === 'page_view');
    expect(pageView).toBeDefined();
    expect(pageView.page_path).toBe('/reset-password');
    expect(pageView.page_location).toBe(`${window.location.origin}/reset-password`);
    expect(pageView.page_location).not.toContain('secret-query-token');
    expect(pageView.page_location).not.toContain('?');
  });

  it('pushes page_location without URL fragments', () => {
    window.history.pushState({}, '', '/reset-password#token=secret-hash-token');

    render(
      <BrowserRouter>
        <GTMRouteTracker />
      </BrowserRouter>
    );

    const pageView = window.dataLayer.find((entry) => entry.event === 'page_view');
    expect(pageView).toBeDefined();
    expect(pageView.page_path).toBe('/reset-password');
    expect(pageView.page_location).toBe(`${window.location.origin}/reset-password`);
    expect(pageView.page_location).not.toContain('secret-hash-token');
    expect(pageView.page_location).not.toContain('#');
  });
});
