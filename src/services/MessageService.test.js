import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import BaseService from './BaseService';
import MessageService from './MessageService';

vi.mock('axios');

describe('MessageService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(BaseService, 'getURL').mockImplementation((url) => `http://api.example.com/${url}`);
    vi.spyOn(BaseService, 'getHeaders').mockReturnValue({
      headers: { Authorization: 'bearer test-token' },
      params: {},
    });
    axios.get.mockResolvedValue({ data: [] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  it('requests GET /messages/unread_summary for the unread summary endpoint', async () => {
    await MessageService.getUnreadSummary();
    expect(axios.get).toHaveBeenCalledWith('http://api.example.com/messages/unread_summary', {
      headers: { Authorization: 'bearer test-token' },
      params: {},
    });
  });

  it('forwards AbortSignal alongside pagination params', async () => {
    const controller = new AbortController();
    await MessageService.getConversation(10, { page: 1, per_page: 50 }, { signal: controller.signal });
    expect(axios.get).toHaveBeenCalledWith('http://api.example.com/messages/10', {
      headers: { Authorization: 'bearer test-token' },
      params: { page: 1, per_page: 50 },
      signal: controller.signal,
    });
  });

  it('forwards AbortSignal even when pagination params are omitted', async () => {
    const controller = new AbortController();
    await MessageService.getConversation(10, undefined, { signal: controller.signal });
    expect(axios.get).toHaveBeenCalledWith('http://api.example.com/messages/10', {
      headers: { Authorization: 'bearer test-token' },
      params: {},
      signal: controller.signal,
    });
  });

  it('passes undefined options to BaseService.get when both params and signal are absent', async () => {
    const getSpy = vi.spyOn(BaseService, 'get');
    await MessageService.getConversation(10, {}, {});
    expect(getSpy).toHaveBeenCalledWith('messages/10', undefined);
  });
});
