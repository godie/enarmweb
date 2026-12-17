import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import CategoryAdminService from './CategoryAdminService';

vi.mock('axios');

describe('CategoryAdminService transport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    axios.post.mockResolvedValue({ data: {} });
    axios.put.mockResolvedValue({ data: {} });
    axios.delete.mockResolvedValue({ data: {} });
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
});
