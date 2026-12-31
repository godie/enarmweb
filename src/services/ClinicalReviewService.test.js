import { vi, describe, beforeEach, afterEach, it, expect } from 'vitest';
import axios from 'axios';
import ClinicalReviewService from './ClinicalReviewService';
import BaseService from './BaseService';
import Auth from '../modules/Auth';
import { MOCK_TOKEN } from '../test/testConstants';

vi.mock('../modules/Auth');
vi.mock('axios');

const baseApiUrl = 'http://api.example.com';

describe('ClinicalReviewService', () => {
  beforeEach(() => {
    vi.mocked(Auth.getToken).mockReturnValue(MOCK_TOKEN);
    vi.spyOn(BaseService, 'getURL').mockImplementation((path) => `${baseApiUrl}/${path}`);
    vi.spyOn(BaseService, 'getHeaders').mockReturnValue({
      headers: { Authorization: `bearer ${MOCK_TOKEN}`, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    vi.mocked(axios.get).mockResolvedValue({ data: {} });
    vi.mocked(axios.post).mockResolvedValue({ data: {} });
    vi.mocked(axios.put).mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('loads every page for a status with per_page 100', async () => {
    axios.get
      .mockResolvedValueOnce({
        data: {
          current_page: 1,
          per_page: 100,
          total_entries: 101,
          clinical_cases: [{ id: 1 }, { id: 2 }],
        },
      })
      .mockResolvedValueOnce({
        data: {
          current_page: 2,
          per_page: 100,
          total_entries: 101,
          clinical_cases: [{ id: 3 }],
        },
      });

    const cases = await ClinicalReviewService.listAllCases('pending');

    expect(cases).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(axios.get).toHaveBeenNthCalledWith(1, `${baseApiUrl}/clinical_cases`, expect.objectContaining({
      params: { status: 'pending', page: 1, per_page: 100 },
    }));
    expect(axios.get).toHaveBeenNthCalledWith(2, `${baseApiUrl}/clinical_cases`, expect.objectContaining({
      params: { status: 'pending', page: 2, per_page: 100 },
    }));
  });

  it('gets the admin review summary from its dedicated endpoint', async () => {
    axios.get.mockResolvedValueOnce({ data: { pending: 104, published: 0, rejected: 0 } });

    const response = await ClinicalReviewService.getReviewSummary();

    expect(response.data).toEqual({ pending: 104, published: 0, rejected: 0 });
    expect(BaseService.getURL).toHaveBeenCalledWith('v2/admin/clinical_cases/review_summary');
    expect(axios.get).toHaveBeenCalledWith(
      `${baseApiUrl}/v2/admin/clinical_cases/review_summary`,
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `bearer ${MOCK_TOKEN}` }),
      })
    );
  });

  it('computes client-side review counts from the three status totals', async () => {
    axios.get
      .mockResolvedValueOnce({ data: { total_entries: 97 } })
      .mockResolvedValueOnce({ data: { total_entries: 84 } })
      .mockResolvedValueOnce({ data: { total_entries: 13 } });

    const counts = await ClinicalReviewService.getReviewCounts();

    expect(counts).toEqual({ pending: 97, published: 84, rejected: 13 });
    expect(axios.get).toHaveBeenCalledTimes(3);
    expect(axios.get).toHaveBeenCalledWith(`${baseApiUrl}/clinical_cases`, expect.objectContaining({
      params: { status: 'pending', page: 1, per_page: 1 },
    }));
  });

  it('puts a case with one selected correct answer per question, clearing others first', async () => {
    const questions = [
      { id: 10, answers: [{ id: 101 }, { id: 102 }] },
      { id: 20, answers: [{ id: 201 }, { id: 202 }, { id: 203 }] },
    ];

    await ClinicalReviewService.saveCorrectAnswers(11, questions, { 10: '102', 20: '203' });

    expect(BaseService.getURL).toHaveBeenCalledWith('clinical_cases/11');
    expect(axios.put).toHaveBeenCalledWith(`${baseApiUrl}/clinical_cases/11`, {
      clinical_case: {
        questions_attributes: [
          {
            id: 10,
            answers_attributes: [
              { id: 101, is_correct: false },
              { id: 102, is_correct: true },
            ],
          },
          {
            id: 20,
            answers_attributes: [
              { id: 201, is_correct: false },
              { id: 202, is_correct: false },
              { id: 203, is_correct: true },
            ],
          },
        ],
      },
    }, expect.objectContaining({
      headers: expect.objectContaining({ Authorization: `bearer ${MOCK_TOKEN}` }),
    }));
  });

  it('approves and rejects contributions through the admin endpoints', async () => {
    await ClinicalReviewService.approveCase(11);
    expect(axios.post).toHaveBeenCalledWith(
      `${baseApiUrl}/v2/admin/contributions/11/approve`,
      {},
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: `bearer ${MOCK_TOKEN}` }) })
    );

    await ClinicalReviewService.rejectCase(12, '  Falta referencia  ');
    expect(axios.post).toHaveBeenCalledWith(
      `${baseApiUrl}/v2/admin/contributions/12/reject`,
      { rejection_reason: 'Falta referencia' },
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: `bearer ${MOCK_TOKEN}` }) })
    );
  });

  it('gets case detail and categories', async () => {
    await ClinicalReviewService.getCase(11);
    expect(axios.get).toHaveBeenLastCalledWith(
      `${baseApiUrl}/clinical_cases/11`,
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: `bearer ${MOCK_TOKEN}` }) })
    );

    await ClinicalReviewService.getCategories();
    expect(axios.get).toHaveBeenLastCalledWith(
      `${baseApiUrl}/categories`,
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: `bearer ${MOCK_TOKEN}` }) })
    );
  });

  it('includes trimmed moderation_notes in saveCorrectAnswers when provided', async () => {
    const questions = [{ id: 10, answers: [{ id: 101 }, { id: 102 }] }];

    await ClinicalReviewService.saveCorrectAnswers(11, questions, { 10: '102' }, '  Pregunta 1: Revisada  ');

    expect(axios.put).toHaveBeenCalledWith(
      `${baseApiUrl}/clinical_cases/11`,
      {
        clinical_case: {
          questions_attributes: [
            {
              id: 10,
              answers_attributes: [
                { id: 101, is_correct: false },
                { id: 102, is_correct: true },
              ],
            },
          ],
          moderation_notes: 'Pregunta 1: Revisada',
        },
      },
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `bearer ${MOCK_TOKEN}` }),
      })
    );
  });

  it('saves moderation_notes and reopens rejected cases via PUT clinical_cases/:id', async () => {
    await ClinicalReviewService.saveModerationNotes(12, '  Pregunta 1: Falta dosis  ');
    expect(axios.put).toHaveBeenCalledWith(
      `${baseApiUrl}/clinical_cases/12`,
      { clinical_case: { moderation_notes: 'Pregunta 1: Falta dosis' } },
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `bearer ${MOCK_TOKEN}` }),
      })
    );

    await ClinicalReviewService.reopenCase(21);
    expect(axios.put).toHaveBeenCalledWith(
      `${baseApiUrl}/clinical_cases/21`,
      { clinical_case: { status: 'pending' } },
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `bearer ${MOCK_TOKEN}` }),
      })
    );
  });
});
