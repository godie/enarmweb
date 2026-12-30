import { describe, it, expect, vi } from 'vitest';
import axios from 'axios';
import FeatureService from './FeatureService';
import Auth from '../modules/Auth';

vi.mock('axios');
vi.mock('../modules/Auth');

describe('FeatureService', () => {
  it('reads v2/features with the authenticated headers', async () => {
    Auth.getToken.mockReturnValue('test-token');
    axios.get.mockResolvedValue({
      data: { stripeEnabled: true, specialistsEnabled: false },
    });

    const response = await FeatureService.getFeatures();

    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('v2/features'),
      expect.objectContaining({
        headers: { Authorization: 'bearer test-token' },
      })
    );
    expect(response.data.stripeEnabled).toBe(true);
  });
});
