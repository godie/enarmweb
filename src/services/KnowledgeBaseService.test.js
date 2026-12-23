import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import Auth from '../modules/Auth';
import KnowledgeBaseService from './KnowledgeBaseService';

vi.mock('axios');
vi.mock('../modules/Auth');

describe('KnowledgeBaseService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Auth.getToken.mockReturnValue('test-token');
  });

  it('fetches topics from v2/knowledge-base with auth header', async () => {
    axios.get.mockResolvedValue({ data: { topics: [] } });

    const response = await KnowledgeBaseService.getTopics();

    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('v2/knowledge-base'),
      expect.objectContaining({
        headers: { Authorization: 'bearer test-token' }
      })
    );
    expect(response.data.topics).toEqual([]);
  });

  it('fetches article details from v2/knowledge-base/articles/:id', async () => {
    axios.get.mockResolvedValue({
      data: { id: 'a42', title: 'GPC Diabetes', content: 'Texto clínico' }
    });

    const response = await KnowledgeBaseService.getArticle('a42');

    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining('v2/knowledge-base/articles/a42'),
      expect.objectContaining({
        headers: { Authorization: 'bearer test-token' }
      })
    );
    expect(response.data.id).toBe('a42');
  });
});
