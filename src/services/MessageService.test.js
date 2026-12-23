import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import MessageService from './MessageService';

vi.mock('axios');

vi.mock('./BaseService', () => ({
  default: class {
    static getURL(url) {
      return `http://api.example.com/${url}`;
    }

    static getHeaders() {
      return { headers: { Authorization: 'bearer test-token' }, params: {} };
    }
  },
}));

describe('MessageService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    axios.get.mockResolvedValue({ data: [] });
  });

  it('forwards pagination params for the conversation history', async () => {
    await MessageService.getConversation(10, { page: 1, per_page: 50 });
    expect(axios.get).toHaveBeenCalledWith('http://api.example.com/messages/10', {
      headers: { Authorization: 'bearer test-token' },
      params: { page: 1, per_page: 50 },
    });
  });

  it('keeps the legacy call shape when no pagination params are sent', async () => {
    await MessageService.getConversation(10);
    expect(axios.get).toHaveBeenCalledWith('http://api.example.com/messages/10', {
      headers: { Authorization: 'bearer test-token' },
      params: {},
    });
  });
});
