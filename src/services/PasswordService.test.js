import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import PasswordService from './PasswordService';

vi.mock('axios');

describe('PasswordService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates reset tokens via POST JSON body and never calls GET', async () => {
    axios.post.mockResolvedValue({ data: { valid: true } });

    const response = await PasswordService.validateToken('marker-reset-token-123');

    expect(axios.get).not.toHaveBeenCalled();
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining('users/password/reset/validate'),
      { token: 'marker-reset-token-123' }
    );
    expect(response.data.valid).toBe(true);
  });

  it('falls back to GET validate only on 404 during coordinated rollout with enarmapi', async () => {
    axios.post.mockRejectedValue({ response: { status: 404 } });
    axios.get.mockResolvedValue({ data: { valid: true } });

    const response = await PasswordService.validateToken('rollout-token-404');

    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining('users/password/reset/validate'),
      { token: 'rollout-token-404' }
    );
    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('users/password/reset/validate'),
      { params: { token: 'rollout-token-404' } }
    );
    expect(response.data.valid).toBe(true);
  });

  it('falls back to GET validate only on 405 during coordinated rollout with enarmapi', async () => {
    axios.post.mockRejectedValue({ response: { status: 405 } });
    axios.get.mockResolvedValue({ data: { valid: false } });

    const response = await PasswordService.validateToken('rollout-token-405');

    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('users/password/reset/validate'),
      { params: { token: 'rollout-token-405' } }
    );
    expect(response.data.valid).toBe(false);
  });

  it('does not fall back to GET on non-404/405 errors', async () => {
    const serverError = { response: { status: 500 } };
    axios.post.mockRejectedValue(serverError);

    await expect(PasswordService.validateToken('secret-token-500')).rejects.toBe(serverError);
    expect(axios.get).not.toHaveBeenCalled();
  });

  it('requests a password reset via POST', async () => {
    axios.post.mockResolvedValue({ data: { message: 'ok' } });

    await PasswordService.requestReset('user@example.com');

    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining('users/password/forgot'),
      { email: 'user@example.com' }
    );
  });

  it('submits a new password via POST', async () => {
    axios.post.mockResolvedValue({ data: { message: 'ok' } });
    const payload = {
      token: 'marker-reset-token-123',
      password: 'newpassword',
      password_confirmation: 'newpassword'
    };

    await PasswordService.resetPassword(payload);

    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining('users/password/reset'),
      payload
    );
  });
});
