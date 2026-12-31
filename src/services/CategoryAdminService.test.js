import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import CategoryAdminService from './CategoryAdminService';
import ExamService from './ExamService';

vi.mock('axios');

describe('CategoryAdminService transport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.clearCategoriesCache();
    axios.get.mockResolvedValue({ data: [] });
    axios.post.mockResolvedValue({ data: {} });
    axios.put.mockResolvedValue({ data: {} });
    axios.delete.mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    ExamService.clearCategoriesCache();
  });

  it('sends current_password in DELETE body and never in the URL', async () => {
    await CategoryAdminService.deleteCategory(7, 'secret-admin-pass');
    expect(axios.delete).toHaveBeenCalledTimes(1);
    const [url, config] = axios.delete.mock.calls[0];
    expect(url).toMatch(/\/categories\/7$/);
    expect(url).not.toContain('secret-admin-pass');
    expect(config.data).toEqual({ current_password: 'secret-admin-pass' });
    expect(config.params).toEqual({});
  });

  it('sends current_password in POST and PUT bodies with category payload', async () => {
    await CategoryAdminService.createCategory({ name: 'Nueva' }, 'secret-admin-pass');
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/categories$/),
      { category: { name: 'Nueva' }, current_password: 'secret-admin-pass' },
      expect.anything()
    );

    await CategoryAdminService.updateCategory(3, { id: 3, name: 'Editada' }, 'secret-admin-pass');
    expect(axios.put).toHaveBeenCalledWith(
      expect.stringMatching(/\/categories\/3$/),
      { category: { id: 3, name: 'Editada' }, current_password: 'secret-admin-pass' },
      expect.anything()
    );
  });

  it('invalidates the ExamService categories cache after createCategory, updateCategory, and deleteCategory', async () => {
    axios.get
      .mockResolvedValueOnce({ data: [{ id: 1, name: 'Inicial' }] })
      .mockResolvedValueOnce({ data: [{ id: 1, name: 'Inicial' }, { id: 2, name: 'Nueva' }] })
      .mockResolvedValueOnce({ data: [{ id: 1, name: 'Editada' }] })
      .mockResolvedValueOnce({ data: [] });

    await ExamService.loadCategories();
    expect(axios.get).toHaveBeenCalledTimes(1);

    await CategoryAdminService.createCategory({ name: 'Nueva' }, 'secret-admin-pass');
    await ExamService.loadCategories();
    expect(axios.get).toHaveBeenCalledTimes(2);

    await CategoryAdminService.updateCategory(1, { id: 1, name: 'Editada' }, 'secret-admin-pass');
    await ExamService.loadCategories();
    expect(axios.get).toHaveBeenCalledTimes(3);

    await CategoryAdminService.deleteCategory(1, 'secret-admin-pass');
    await ExamService.loadCategories();
    expect(axios.get).toHaveBeenCalledTimes(4);
  });

  it('does not invalidate the categories cache when a mutation rejects', async () => {
    axios.get.mockResolvedValueOnce({ data: [{ id: 1, name: 'Inicial' }] });
    axios.delete.mockRejectedValueOnce(new Error('forbidden'));

    await ExamService.loadCategories();
    await expect(CategoryAdminService.deleteCategory(1, 'wrong-pass')).rejects.toThrow('forbidden');

    await ExamService.loadCategories();
    expect(axios.get).toHaveBeenCalledTimes(1);
  });
});
