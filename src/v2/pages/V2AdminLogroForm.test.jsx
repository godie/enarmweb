import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminLogroForm from './V2AdminLogroForm';
import AchievementService from '../../services/AchievementService';
import { alertSuccess, confirmDialog } from '../../services/AlertService';

const mockPush = vi.fn();
const mockHistory = {
  push: mockPush,
  block: vi.fn(),
};
let mockParams = {};

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => mockHistory,
    useParams: () => mockParams,
  };
});

vi.mock('../../services/AchievementService');
vi.mock('../../services/AlertService', () => ({
  alertSuccess: vi.fn(),
  confirmDialog: vi.fn(),
}));

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminLogroForm />
  </MemoryRouter>
);

describe('V2AdminLogroForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = {};
    mockHistory.block.mockReturnValue(vi.fn());
    alertSuccess.mockResolvedValue({ isConfirmed: true });
    confirmDialog.mockResolvedValue(true);
    AchievementService.getAchievements.mockResolvedValue({
      data: [
        { id: 7, name: 'Primera guardia', description: 'Completa 1 simulacro', icon_url: 'https://cdn.example/icon.png', points: 50 },
      ],
    });
    AchievementService.createAchievement.mockResolvedValue({ data: { id: 8 } });
    AchievementService.updateAchievement.mockResolvedValue({ data: { id: 7 } });
  });

  it('creates an achievement, triggers alertSuccess, and navigates back to list', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Agregar un nuevo logro' })).toBeTruthy();
    expect(screen.queryByText('Cambios sin guardar')).toBeNull();

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Racha 7 días' } });
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Estudia 7 días seguidos' } });
    fireEvent.change(screen.getByLabelText('Puntos'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar logro' }));

    await waitFor(() => {
      expect(AchievementService.createAchievement).toHaveBeenCalledWith({
        name: 'Racha 7 días',
        description: 'Estudia 7 días seguidos',
        icon_url: '',
        points: 100,
        criteria: { type: 'manual' },
      });
    });
    expect(alertSuccess).toHaveBeenCalledWith('Logros', 'Logro creado correctamente.');
    expect(mockPush).toHaveBeenCalledWith('/admin/logros');
  });

  it('guards unsaved edits on Cancelar, back button, and history block', async () => {
    renderPage();
    const blockCallback = mockHistory.block.mock.calls[0][0];
    expect(blockCallback({ pathname: '/admin/logros' }, 'PUSH')).toBeUndefined();

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Borrador logro' } });
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(blockCallback({ pathname: '/admin/logros' }, 'PUSH')).toBeTruthy();

    confirmDialog.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(mockPush).not.toHaveBeenCalled();

    confirmDialog.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Volver a logros' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/logros'));
  });

  it('shows dismissible save error without Reintentar and preserves edited fields', async () => {
    mockParams = { id: '7' };
    AchievementService.updateAchievement.mockRejectedValueOnce(new Error('500'));
    renderPage();
    await waitFor(() => expect(screen.getByLabelText('Nombre')).toHaveValue('Primera guardia'));

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Guardia editada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar logro' }));

    expect(await screen.findByText('No se pudo guardar el logro.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Guardia editada');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByText('No se pudo guardar el logro.')).toBeNull();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Guardia editada');
  });

  it('hides form on edit load failure and retries cleanly', async () => {
    mockParams = { id: '7' };
    AchievementService.getAchievements
      .mockRejectedValueOnce(new Error('fail 1'))
      .mockRejectedValueOnce(new Error('fail 2'));
    renderPage();

    expect(await screen.findByText('No se pudo cargar el logro.')).toBeTruthy();
    expect(screen.queryByLabelText('Nombre')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.getByLabelText('Nombre')).toHaveValue('Primera guardia'));
  });
});
