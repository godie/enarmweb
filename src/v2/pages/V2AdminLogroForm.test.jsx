import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminLogroForm from './V2AdminLogroForm';
import AchievementService from '../../services/AchievementService';
import ExamService from '../../services/ExamService';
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
vi.mock('../../services/ExamService');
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
    ExamService.loadCategories.mockResolvedValue({
      data: [
        { id: 1, name: 'Cardiología' },
        { id: 2, name: 'Pediatría' },
      ],
    });
    AchievementService.getAchievements.mockResolvedValue({
      data: [
        {
          id: 7,
          name: 'Primera guardia',
          description: 'Completa 1 simulacro',
          icon_url: 'https://cdn.example/icon.png',
          points: 50,
          criteria: { type: 'exams_completed', count: 3 },
        },
        {
          id: 9,
          name: 'Experto en Pediatría',
          description: 'Logra 90% en Pediatría',
          icon_url: 'https://cdn.example/peds.png',
          points: 150,
          criteria: { type: 'category_accuracy', category_id: 2, accuracy_threshold: 90, min_exams_in_category: 4 },
        },
      ],
    });
    AchievementService.createAchievement.mockResolvedValue({ data: { id: 8 } });
    AchievementService.updateAchievement.mockResolvedValue({ data: { id: 7 } });
    AchievementService.uploadAchievementIcon.mockResolvedValue({ data: { id: 8, icon_url: 'https://cdn.example/new-icon.png' } });
  });

  it('creates an achievement with exams_completed criteria, uploads icon, triggers alertSuccess, and navigates back to list', async () => {
    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-icon');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    renderPage();
    expect(screen.getByRole('heading', { name: 'Agregar un nuevo logro' })).toBeTruthy();
    expect(screen.queryByText('Cambios sin guardar')).toBeNull();

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Racha 5 exámenes' } });
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Completa 5 exámenes' } });
    fireEvent.change(screen.getByLabelText('Puntos'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText(/Exámenes completados requeridos/i), { target: { value: '5' } });

    const validIcon = new File(['png-bytes'], 'badge.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText(/Ícono del logro/i), { target: { files: [validIcon] } });
    expect(screen.getByAltText('Vista previa del ícono del logro')).toHaveAttribute('src', 'blob:mock-icon');

    fireEvent.click(screen.getByRole('button', { name: 'Guardar logro' }));

    await waitFor(() => {
      expect(AchievementService.createAchievement).toHaveBeenCalledWith({
        name: 'Racha 5 exámenes',
        description: 'Completa 5 exámenes',
        icon_url: '',
        points: 100,
        criteria: { type: 'exams_completed', count: 5 },
      });
    });
    expect(AchievementService.uploadAchievementIcon).toHaveBeenCalledWith(8, validIcon);
    expect(alertSuccess).toHaveBeenCalledWith('Logros', 'Logro creado correctamente.');
    expect(mockPush).toHaveBeenCalledWith('/admin/logros');
    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
  });

  it('creates an achievement with category_accuracy criteria', async () => {
    renderPage();
    await waitFor(() => expect(ExamService.loadCategories).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Dominio Cardio' } });
    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: '85% en Cardiología' } });
    fireEvent.change(screen.getByLabelText('Puntos'), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText('Regla de desbloqueo'), { target: { value: 'category_accuracy' } });
    fireEvent.change(screen.getByLabelText(/^Especialidad/i), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Precisión mínima/i), { target: { value: '85' } });
    fireEvent.change(screen.getByLabelText(/Exámenes mínimos en la especialidad/i), { target: { value: '3' } });

    fireEvent.click(screen.getByRole('button', { name: 'Guardar logro' }));

    await waitFor(() => {
      expect(AchievementService.createAchievement).toHaveBeenCalledWith({
        name: 'Dominio Cardio',
        description: '85% en Cardiología',
        icon_url: '',
        points: 120,
        criteria: {
          type: 'category_accuracy',
          category_id: 1,
          accuracy_threshold: 85,
          min_exams_in_category: 3,
        },
      });
    });
  });

  it('preserves existing category_accuracy criteria when editing an older achievement', async () => {
    mockParams = { id: '9' };
    renderPage();

    await waitFor(() => expect(screen.getByLabelText('Nombre')).toHaveValue('Experto en Pediatría'));
    expect(screen.getByLabelText('Regla de desbloqueo')).toHaveValue('category_accuracy');
    expect(screen.getByLabelText(/^Especialidad/i)).toHaveValue('2');
    expect(screen.getByLabelText(/Precisión mínima/i)).toHaveValue(90);
    expect(screen.getByLabelText(/Exámenes mínimos en la especialidad/i)).toHaveValue(4);
    expect(screen.getByAltText('Vista previa del ícono del logro')).toHaveAttribute('src', 'https://cdn.example/peds.png');

    fireEvent.click(screen.getByRole('button', { name: 'Guardar logro' }));

    await waitFor(() => {
      expect(AchievementService.updateAchievement).toHaveBeenCalledWith('9', {
        name: 'Experto en Pediatría',
        description: 'Logra 90% en Pediatría',
        icon_url: 'https://cdn.example/peds.png',
        points: 150,
        criteria: {
          type: 'category_accuracy',
          category_id: 2,
          accuracy_threshold: 90,
          min_exams_in_category: 4,
        },
      });
    });
  });

  it('rejects invalid icon file types and oversized icons (> 1 MB) inline', async () => {
    renderPage();
    await waitFor(() => expect(ExamService.loadCategories).toHaveBeenCalled());
    const input = screen.getByLabelText(/Ícono del logro/i);

    const svgFile = new File(['<svg></svg>'], 'icon.svg', { type: 'image/svg+xml' });
    fireEvent.change(input, { target: { files: [svgFile] } });
    expect(screen.getByText('El ícono debe ser PNG o JPG.')).toBeTruthy();

    const oversizedFile = new File([new Uint8Array(1024 * 1024 + 1)], 'huge.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [oversizedFile] } });
    expect(screen.getByText('El ícono no debe superar 1 MB.')).toBeTruthy();
    expect(AchievementService.uploadAchievementIcon).not.toHaveBeenCalled();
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
