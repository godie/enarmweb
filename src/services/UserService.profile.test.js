import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import UserService from './UserService';
import BaseService from './BaseService';
import Auth from '../modules/Auth';
import { MOCK_TOKEN } from '../test/testConstants';

vi.mock('../modules/Auth');
vi.mock('axios');

describe('UserService profile/preferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Auth.getToken).mockReturnValue(MOCK_TOKEN);
    vi.spyOn(BaseService, 'getURL').mockImplementation((path) => `http://api.example.com/${path}`);
    vi.spyOn(BaseService, 'getHeaders').mockReturnValue({ headers: { Authorization: `bearer ${MOCK_TOKEN}` } });
    vi.mocked(axios.patch).mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('PATCHes users/:id wrapping params in { user }', async () => {
    const preferences = { specialties: [1, 2], exam_year: 2026 };
    await UserService.updateUser(7, { preferences });
    expect(BaseService.getURL).toHaveBeenCalledWith('users/7');
    expect(axios.patch).toHaveBeenCalledWith(
      'http://api.example.com/users/7',
      { user: { preferences } },
      { headers: { Authorization: `bearer ${MOCK_TOKEN}` } }
    );
  });
});
