import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminLogros from './V2AdminLogros';
import V2AdminLogroForm from './V2AdminLogroForm';
import AchievementService from '../../services/AchievementService';

vi.mock('../../services/AchievementService');

describe('V2AdminLogros', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.confirm = vi.fn(() => true);
  });

  it('lists logros and deletes a row', async () => {
    AchievementService.getAchievements.mockResolvedValue({
      data: [{ id: 7, name: 'Primera sangre', description: 'Primer examen', points: 30 }],
    });
    AchievementService.deleteAchievement.mockResolvedValue({ data: {} });

    render(<MemoryRouter><V2AdminLogros /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Primera sangre')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Eliminar logro Primera sangre'));
    await waitFor(() => {
      expect(AchievementService.deleteAchievement).toHaveBeenCalledWith(7);
      expect(screen.queryByText('Primera sangre')).toBeNull();
    });
  });

  it('create form saves a new logro', async () => {
    AchievementService.createAchievement.mockResolvedValue({ data: { id: 9 } });
    render(<MemoryRouter><V2AdminLogroForm /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText(/Nombre/i), { target: { value: 'Nuevo logro' } });
    fireEvent.change(screen.getByLabelText(/Descripción/i), { target: { value: 'Desc' } });
    fireEvent.change(screen.getByLabelText(/Puntos/i), { target: { value: '50' } });
    fireEvent.click(screen.getByText('Guardar logro'));

    await waitFor(() => {
      expect(AchievementService.createAchievement).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Nuevo logro', points: 50 })
      );
    });
  });
});
