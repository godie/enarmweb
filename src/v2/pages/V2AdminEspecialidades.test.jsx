import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminEspecialidades from './V2AdminEspecialidades';
import ExamService from '../../services/ExamService';

vi.mock('../../services/ExamService');

describe('V2AdminEspecialidades', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists especialidades', async () => {
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Cardiología', description: 'Corazón' }],
    });
    render(<MemoryRouter><V2AdminEspecialidades /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Cardiología')).toBeTruthy());
  });

  it('shows empty state', async () => {
    ExamService.loadCategories.mockResolvedValue({ data: [] });
    render(<MemoryRouter><V2AdminEspecialidades /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText(/No hay especialidades registradas/i)).toBeTruthy());
  });
});
