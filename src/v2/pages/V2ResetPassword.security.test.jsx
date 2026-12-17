import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import axios from 'axios';
import { GTMRouteTracker } from '../../components/google/GoogleTagManager';
import V2ResetPassword from './V2ResetPassword';

vi.mock('axios');

describe('V2ResetPassword token leak prevention', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.dataLayer = [];
  });

  it('strips query-string reset tokens from dataLayer, browser URL, and GET requests', async () => {
    axios.post.mockResolvedValue({ data: { valid: true } });
    window.history.pushState({}, '', '/reset-password?token=marker-reset-token-123');

    render(
      <BrowserRouter>
        <GTMRouteTracker />
        <V2ResetPassword />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining('users/password/reset/validate'),
        { token: 'marker-reset-token-123' }
      );
    });

    expect(
      window.dataLayer.some((entry) => String(entry?.page_location || '').includes('marker-reset-token-123'))
    ).toBe(false);
    expect(window.location.search).not.toContain('marker-reset-token-123');
    expect(window.location.hash).not.toContain('marker-reset-token-123');
    expect(window.location.pathname).toBe('/reset-password');
    expect(axios.get).not.toHaveBeenCalled();
  });

  it('strips URL-fragment reset tokens from dataLayer, browser URL, and GET requests', async () => {
    axios.post.mockResolvedValue({ data: { valid: true } });
    window.history.pushState({}, '', '/reset-password#token=marker-reset-token-456');

    render(
      <BrowserRouter>
        <GTMRouteTracker />
        <V2ResetPassword />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining('users/password/reset/validate'),
        { token: 'marker-reset-token-456' }
      );
    });

    expect(
      window.dataLayer.some((entry) => String(entry?.page_location || '').includes('marker-reset-token-456'))
    ).toBe(false);
    expect(window.location.search).not.toContain('marker-reset-token-456');
    expect(window.location.hash).not.toContain('marker-reset-token-456');
    expect(window.location.pathname).toBe('/reset-password');
    expect(axios.get).not.toHaveBeenCalled();
  });
});
