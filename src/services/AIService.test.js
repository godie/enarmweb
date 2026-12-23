import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import BaseService from './BaseService';
import AIService from './AIService';

vi.mock('axios');

const HEADERS = { headers: { Authorization: 'bearer test-token' }, params: {} };

describe('AIService admin AI settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(BaseService, 'getURL').mockImplementation((url) => `http://api.example.com/${url}`);
    vi.spyOn(BaseService, 'getHeaders').mockReturnValue(HEADERS);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gets admin AI settings with the admin auth header', async () => {
    axios.get.mockResolvedValue({ data: { provider: 'google' } });
    await AIService.getAdminAISettings();
    expect(axios.get).toHaveBeenCalledWith('http://api.example.com/v2/admin/ai_settings', HEADERS);
  });

  it('updates admin AI settings with top-level fields', async () => {
    const payload = { provider: 'openai_compatible', base_url: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', api_key: 'sk-test' };
    axios.put.mockResolvedValue({ data: { api_key_configured: true } });
    await AIService.updateAdminAISettings(payload);
    expect(axios.put).toHaveBeenCalledWith('http://api.example.com/v2/admin/ai_settings', payload, HEADERS);
  });

  it('tests the AI connection with an empty POST body', async () => {
    axios.post.mockResolvedValue({ data: { ok: true, message: 'ok' } });
    await AIService.testAdminAIConnection();
    expect(axios.post).toHaveBeenCalledWith('http://api.example.com/v2/admin/ai_settings/test', {}, HEADERS);
  });
});
