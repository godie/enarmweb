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

describe('AIService async job polling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(BaseService, 'getURL').mockImplementation((url) => `http://api.example.com/${url}`);
    vi.spyOn(BaseService, 'getHeaders').mockReturnValue(HEADERS);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const MULTIPART_HEADERS = {
    headers: {
      Authorization: 'bearer test-token',
      'Content-Type': 'multipart/form-data',
    },
    params: {},
  };

  const generationEndpoints = [
    ['generateFlashcards', [{ topic: 'Diabetes' }], 'v2/ai/generate-flashcards', { topic: 'Diabetes' }, HEADERS],
    ['generateQuestion', ['Prompt'], 'ai/generate_question', { prompt: 'Prompt' }, HEADERS],
    ['generateClinicalCase', ['Caso'], 'ai/generate_clinical_case', { prompt: 'Caso' }, HEADERS],
    ['bulkCreateExam', [{ file: 'pdf' }], 'ai/bulk_create_exam', { file: 'pdf' }, MULTIPART_HEADERS],
  ];

  it.each(generationEndpoints)(
    'returns the synchronous response for %s without polling',
    async (methodName, args, path, payload, expectedConfig) => {
      axios.post.mockResolvedValueOnce({ status: 200, data: { ok: true } });

      const response = await AIService[methodName](...args, { intervalMs: 5, timeoutMs: 2000 });

      expect(axios.post).toHaveBeenCalledWith(
        `http://api.example.com/${path}`,
        payload,
        expectedConfig
      );
      expect(axios.get).not.toHaveBeenCalled();
      expect(response.data).toEqual({ ok: true });
    }
  );

  it.each(generationEndpoints)(
    'polls GET /v2/ai/jobs/:id when %s returns HTTP 202',
    async (methodName, args, path, payload, expectedConfig) => {
      axios.post.mockResolvedValueOnce({
        status: 202,
        data: { job_id: 43, status: 'queued' },
      });
      axios.get.mockResolvedValueOnce({
        status: 200,
        data: { job_id: 43, status: 'completed', result: { ok: true } },
      });

      const response = await AIService[methodName](...args, { intervalMs: 5, timeoutMs: 2000 });

      expect(axios.post).toHaveBeenCalledWith(
        `http://api.example.com/${path}`,
        payload,
        expectedConfig
      );
      expect(axios.get).toHaveBeenCalledWith('http://api.example.com/v2/ai/jobs/43', HEADERS);
      expect(response.data).toEqual({ ok: true });
    }
  );

  it('polls GET /v2/ai/jobs/:id when generateFlashcards returns HTTP 202 until completed', async () => {
    const payload = { topic: 'Diabetes', count: 2, specialty_id: 1 };
    const flashcards = [
      { id: 10, front: 'Q1', back: 'A1', status: 'waiting_approval' },
      { id: 11, front: 'Q2', back: 'A2', status: 'waiting_approval' },
    ];

    axios.post.mockResolvedValueOnce({
      status: 202,
      data: { job_id: 42, status: 'queued' },
    });
    axios.get
      .mockResolvedValueOnce({ status: 200, data: { job_id: 42, status: 'running' } })
      .mockResolvedValueOnce({ status: 200, data: { job_id: 42, status: 'completed', result: flashcards } });

    const response = await AIService.generateFlashcards(payload, { intervalMs: 5, timeoutMs: 2000 });

    expect(axios.post).toHaveBeenCalledWith(
      'http://api.example.com/v2/ai/generate-flashcards',
      payload,
      HEADERS
    );
    expect(axios.get).toHaveBeenCalledTimes(2);
    expect(axios.get).toHaveBeenCalledWith('http://api.example.com/v2/ai/jobs/42', HEADERS);
    expect(response.status).toBe(200);
    expect(response.data).toEqual(flashcards);
  });

  it('rejects with structured response error when polled job fails', async () => {
    axios.post.mockResolvedValueOnce({
      status: 202,
      data: { job_id: 77, status: 'queued' },
    });
    axios.get.mockResolvedValueOnce({
      status: 200,
      data: { job_id: 77, status: 'failed', error: 'No se pudieron generar las flashcards', error_status: 422 },
    });

    await expect(
      AIService.generateFlashcards({ topic: 'Diabetes' }, { intervalMs: 5, timeoutMs: 2000 })
    ).rejects.toMatchObject({
      response: {
        status: 422,
        data: { error: 'No se pudieron generar las flashcards' },
      },
    });
  });

  it('propagates 503 available=false when polled job fails due to missing AI configuration', async () => {
    axios.get.mockResolvedValueOnce({
      status: 200,
      data: { job_id: 88, status: 'failed', error: 'No disponible', error_status: 503, available: false },
    });

    await expect(AIService.pollJob(88, { intervalMs: 5, timeoutMs: 2000 })).rejects.toMatchObject({
      response: {
        status: 503,
        data: { error: 'No disponible', available: false },
      },
    });
  });

  it('rejects with timeout error when job does not finish within timeoutMs', async () => {
    axios.get.mockResolvedValue({
      status: 200,
      data: { job_id: 99, status: 'running' },
    });

    await expect(AIService.pollJob(99, { intervalMs: 10, timeoutMs: 25 })).rejects.toMatchObject({
      code: 'AI_JOB_TIMEOUT',
      response: {
        status: 504,
      },
    });
  });

  it('cancels polling when AbortSignal is aborted', async () => {
    const controller = new AbortController();
    axios.get.mockResolvedValue({
      status: 200,
      data: { job_id: 101, status: 'running' },
    });

    const promise = AIService.pollJob(101, {
      intervalMs: 1000,
      timeoutMs: 5000,
      signal: controller.signal,
    });

    setTimeout(() => controller.abort(), 15);
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('forwards AbortSignal to both initial POST and polling GET requests', async () => {
    const controller = new AbortController();
    axios.post.mockResolvedValueOnce({
      status: 202,
      data: { job_id: 102, status: 'queued' },
    });
    axios.get.mockResolvedValueOnce({
      status: 200,
      data: { job_id: 102, status: 'completed', result: [{ front: 'Q', back: 'A' }] },
    });

    await AIService.generateFlashcards(
      { topic: 'IAMCEST', save: false },
      { intervalMs: 5, timeoutMs: 2000, signal: controller.signal }
    );

    expect(axios.post).toHaveBeenCalledWith(
      'http://api.example.com/v2/ai/generate-flashcards',
      { topic: 'IAMCEST', save: false },
      { ...HEADERS, signal: controller.signal }
    );
    expect(axios.get).toHaveBeenCalledWith(
      'http://api.example.com/v2/ai/jobs/102',
      { ...HEADERS, signal: controller.signal }
    );
  });

  it('propagates requestOptions.signal to polling GET and aborts after 202', async () => {
    const controller = new AbortController();
    axios.post.mockResolvedValueOnce({
      status: 202,
      data: { job_id: 104, status: 'queued' },
    });
    axios.get.mockImplementationOnce(async () => {
      setTimeout(() => controller.abort(), 15);
      return {
        status: 200,
        data: { job_id: 104, status: 'running' },
      };
    });

    const promise = AIService.postAndPoll(
      'v2/ai/generate-flashcards',
      { topic: 'IAMCEST' },
      { intervalMs: 1000, timeoutMs: 5000 },
      { signal: controller.signal }
    );

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(axios.post).toHaveBeenCalledWith(
      'http://api.example.com/v2/ai/generate-flashcards',
      { topic: 'IAMCEST' },
      { ...HEADERS, signal: controller.signal }
    );
    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(axios.get).toHaveBeenCalledWith(
      'http://api.example.com/v2/ai/jobs/104',
      { ...HEADERS, signal: controller.signal }
    );
  });

  it('normalizes Axios ERR_CANCELED and CanceledError to AbortError during post and poll', async () => {
    const controller = new AbortController();
    const axiosCanceled = new Error('canceled');
    axiosCanceled.code = 'ERR_CANCELED';
    axios.post.mockRejectedValueOnce(axiosCanceled);

    await expect(
      AIService.generateFlashcards({ topic: 'IAMCEST' }, { signal: controller.signal })
    ).rejects.toMatchObject({ name: 'AbortError' });

    const canceledErr = new Error('canceled');
    canceledErr.name = 'CanceledError';
    axios.get.mockRejectedValueOnce(canceledErr);

    await expect(
      AIService.pollJob(103, { signal: controller.signal })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
