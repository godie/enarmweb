import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import LeaderboardService from './LeaderboardService';
import BaseService from './BaseService';
import Auth from '../modules/Auth';
import { MOCK_TOKEN } from '../test/testConstants';

vi.mock('axios');
vi.mock('../modules/Auth');

describe('LeaderboardService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Auth.getToken).mockReturnValue(MOCK_TOKEN);
    vi.spyOn(BaseService, 'getURL').mockImplementation((path) => `http://api.example.com/${path}`);
    vi.spyOn(BaseService, 'getHeaders').mockReturnValue({ headers: { Authorization: `bearer ${MOCK_TOKEN}` } });
    vi.mocked(axios.get).mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GETs v2/leaderboard/national with auth headers', async () => {
    const headers = { headers: { Authorization: `bearer ${MOCK_TOKEN}` } };
    await LeaderboardService.getNationalLeaderboard();

    expect(BaseService.getURL).toHaveBeenCalledWith('v2/leaderboard/national');
    expect(axios.get).toHaveBeenCalledWith('http://api.example.com/v2/leaderboard/national', headers);
  });
});
