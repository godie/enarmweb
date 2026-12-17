import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import axios from 'axios';
import { GoogleTagManager, GTMRouteTracker } from '../../components/google/GoogleTagManager';
import V2ResetPassword from './V2ResetPassword';

vi.mock('axios');

describe('V2ResetPassword token leak prevention & integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.dataLayer = [];
  });

  afterEach(() => {
    document.head.querySelectorAll('script').forEach((el) => el.remove());
    document.body.querySelectorAll('noscript').forEach((el) => el.remove());
  });

  it('validates a query-string token, renders and submits the form, and prevents analytics/URL/GET leaks', async () => {
    axios.post
      .mockResolvedValueOnce({ data: { valid: true } })
      .mockResolvedValueOnce({ data: { message: 'ok' } });
    window.history.pushState({}, '', '/reset-password?token=marker-reset-token-123');

    render(
      <BrowserRouter>
        <GoogleTagManager gtmId="G-TEST-123" />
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

    const passwordInput = await screen.findByLabelText(/Nueva contraseña/i);
    const confirmInput = screen.getByLabelText(/Confirma tu contraseña/i);

    expect(window.location.search).not.toContain('marker-reset-token-123');
    expect(window.location.hash).not.toContain('marker-reset-token-123');
    expect(window.location.pathname).toBe('/reset-password');
    expect(document.head.querySelectorAll('script').length).toBe(0);
    expect(document.body.querySelectorAll('noscript').length).toBe(0);
    expect(window.dataLayer).toHaveLength(0);
    expect(axios.get).not.toHaveBeenCalled();

    fireEvent.change(passwordInput, { target: { value: 'nuevaSegura123' } });
    fireEvent.change(confirmInput, { target: { value: 'nuevaSegura123' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining('users/password/reset'),
        {
          token: 'marker-reset-token-123',
          password: 'nuevaSegura123',
          password_confirmation: 'nuevaSegura123'
        }
      );
    });

    expect(await screen.findByText(/Contraseña actualizada/i)).toBeTruthy();
    expect(axios.get).not.toHaveBeenCalled();
  });

  it('validates a URL-fragment token, renders and submits the form, and prevents analytics/URL/GET leaks', async () => {
    axios.post
      .mockResolvedValueOnce({ data: { valid: true } })
      .mockResolvedValueOnce({ data: { message: 'ok' } });
    window.history.pushState({}, '', '/reset-password#token=marker-reset-token-456');

    render(
      <BrowserRouter>
        <GoogleTagManager gtmId="G-TEST-123" />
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

    const passwordInput = await screen.findByLabelText(/Nueva contraseña/i);
    const confirmInput = screen.getByLabelText(/Confirma tu contraseña/i);

    expect(window.location.search).not.toContain('marker-reset-token-456');
    expect(window.location.hash).not.toContain('marker-reset-token-456');
    expect(window.location.pathname).toBe('/reset-password');
    expect(document.head.querySelectorAll('script').length).toBe(0);
    expect(document.body.querySelectorAll('noscript').length).toBe(0);
    expect(window.dataLayer).toHaveLength(0);
    expect(axios.get).not.toHaveBeenCalled();

    fireEvent.change(passwordInput, { target: { value: 'otraSegura456' } });
    fireEvent.change(confirmInput, { target: { value: 'otraSegura456' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining('users/password/reset'),
        {
          token: 'marker-reset-token-456',
          password: 'otraSegura456',
          password_confirmation: 'otraSegura456'
        }
      );
    });

    expect(await screen.findByText(/Contraseña actualizada/i)).toBeTruthy();
    expect(axios.get).not.toHaveBeenCalled();
  });

  it('supports backward-compatible GET fallback when paired API returns 404 on POST validate', async () => {
    axios.post
      .mockRejectedValueOnce({ response: { status: 404 } })
      .mockResolvedValueOnce({ data: { message: 'ok' } });
    axios.get.mockResolvedValueOnce({ data: { valid: true } });
    window.history.pushState({}, '', '/reset-password#token=rollout-token-789');

    render(
      <BrowserRouter>
        <GoogleTagManager gtmId="G-TEST-123" />
        <GTMRouteTracker />
        <V2ResetPassword />
      </BrowserRouter>
    );

    const passwordInput = await screen.findByLabelText(/Nueva contraseña/i);
    const confirmInput = screen.getByLabelText(/Confirma tu contraseña/i);

    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('users/password/reset/validate'),
      { params: { token: 'rollout-token-789' } }
    );
    expect(window.location.hash).not.toContain('rollout-token-789');
    expect(window.dataLayer).toHaveLength(0);

    fireEvent.change(passwordInput, { target: { value: 'rolloutPass789' } });
    fireEvent.change(confirmInput, { target: { value: 'rolloutPass789' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar contraseña/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining('users/password/reset'),
        {
          token: 'rollout-token-789',
          password: 'rolloutPass789',
          password_confirmation: 'rolloutPass789'
        }
      );
    });

    expect(await screen.findByText(/Contraseña actualizada/i)).toBeTruthy();
  });
});
