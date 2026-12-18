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

  it('does not fall back to GET on 404, 405, or 500 errors', async () => {
    for (const status of [404, 405, 500]) {
      vi.clearAllMocks();
      const apiError = { response: { status } };
      axios.post.mockRejectedValue(apiError);

      await expect(PasswordService.validateToken(`secret-token-${status}`)).rejects.toBe(apiError);
      expect(axios.get).not.toHaveBeenCalled();
    }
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
