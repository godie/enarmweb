import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminFlashcardForm from './V2AdminFlashcardForm';
import FlashcardService from '../../services/FlashcardService';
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

vi.mock('../../services/FlashcardService');
vi.mock('../../services/ExamService');
vi.mock('../../services/AlertService', () => ({
  alertSuccess: vi.fn(),
  confirmDialog: vi.fn(),
}));

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminFlashcardForm />
  </MemoryRouter>
);

describe('V2AdminFlashcardForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = {};
    mockHistory.block.mockReturnValue(vi.fn());
    alertSuccess.mockResolvedValue({ isConfirmed: true });
    confirmDialog.mockResolvedValue(true);
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    FlashcardService.createFlashcard.mockResolvedValue({ data: { id: 99 } });
    FlashcardService.updateFlashcard.mockResolvedValue({ data: { id: 5 } });
    FlashcardService.getFlashcard.mockResolvedValue({
      data: { id: 5, front: 'Frente viejo', back: 'Reverso viejo', category_id: 2, status: 'published', tags: ['tag1'] },
    });
  });

  it('creates a flashcard with real categories, fires alertSuccess, and navigates back to list', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Nueva flashcard' })).toBeTruthy();
    expect(screen.getByLabelText('Frente *').className).toContain('v2-textarea');
    await waitFor(() => expect(screen.getByLabelText('Especialidad *').value).toBe('1'));

    fireEvent.change(screen.getByLabelText('Frente *'), { target: { value: ' E2E Frente ' } });
    fireEvent.change(screen.getByLabelText('Reverso *'), { target: { value: ' E2E Reverso ' } });
    fireEvent.change(screen.getByLabelText('Especialidad *'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar flashcard/i }));

    await waitFor(() => {
      expect(FlashcardService.createFlashcard).toHaveBeenCalledWith({
        front: 'E2E Frente',
        back: 'E2E Reverso',
        specialty_id: 2,
      });
    });
    expect(alertSuccess).toHaveBeenCalledWith('Flashcards', 'Flashcard creada correctamente.');
    expect(mockPush).toHaveBeenCalledWith('/admin/flashcards');
  });

  it('loads and updates an existing flashcard in edit mode with alertSuccess', async () => {
    mockParams = { id: '5' };
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Editar flashcard' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('Frente *').value).toBe('Frente viejo'));
    expect(screen.getByLabelText('Reverso *').value).toBe('Reverso viejo');
    expect(screen.getByLabelText('Especialidad *').value).toBe('2');

    fireEvent.change(screen.getByLabelText('Frente *'), { target: { value: 'Frente nuevo' } });
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(FlashcardService.updateFlashcard).toHaveBeenCalledWith('5', {
        front: 'Frente nuevo',
        back: 'Reverso viejo',
        category_id: 2,
        status: 'published',
        tags: 'tag1',
      });
    });
    expect(alertSuccess).toHaveBeenCalledWith('Flashcards', 'Flashcard actualizada correctamente.');
    expect(mockPush).toHaveBeenCalledWith('/admin/flashcards');
  });

  it('previews comma-separated tags inline and persists them on create', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByLabelText('Especialidad *').value).toBe('1'));
    expect(screen.queryByLabelText('Estado')).toBeNull();

    fireEvent.change(screen.getByLabelText('Frente *'), { target: { value: 'Dosis adrenalina' } });
    fireEvent.change(screen.getByLabelText('Reverso *'), { target: { value: '1 mg IV cada 3-5 min' } });
    fireEvent.change(screen.getByLabelText(/Etiquetas/i), { target: { value: 'cardiología, urgencias, RCP' } });

    const preview = screen.getByLabelText('Vista previa de etiquetas');
    expect(preview).toHaveTextContent('cardiología');
    expect(preview).toHaveTextContent('urgencias');
    expect(preview).toHaveTextContent('RCP');

    fireEvent.click(screen.getByRole('button', { name: /Guardar flashcard/i }));

    await waitFor(() => {
      expect(FlashcardService.createFlashcard).toHaveBeenCalledWith({
        front: 'Dosis adrenalina',
        back: '1 mg IV cada 3-5 min',
        specialty_id: 1,
        tags: 'cardiología, urgencias, RCP',
      });
    });
  });

  it('allows editing tags and status on an existing flashcard', async () => {
    mockParams = { id: '5' };
    renderPage();
    await waitFor(() => expect(screen.getByLabelText('Frente *').value).toBe('Frente viejo'));
    expect(screen.getByLabelText('Estado')).toHaveValue('published');
    expect(screen.getByLabelText(/^Etiquetas/i)).toHaveValue('tag1');

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'waiting_approval' } });
    fireEvent.change(screen.getByLabelText(/^Etiquetas/i), { target: { value: 'pediatría, neonato' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(FlashcardService.updateFlashcard).toHaveBeenCalledWith('5', {
        front: 'Frente viejo',
        back: 'Reverso viejo',
        category_id: 2,
        status: 'waiting_approval',
        tags: 'pediatría, neonato',
      });
    });
  });

  it('shows No disponible aún when update endpoint returns 404 without Reintentar', async () => {
    mockParams = { id: '5' };
    FlashcardService.updateFlashcard.mockRejectedValueOnce({ response: { status: 404 } });
    renderPage();
    await waitFor(() => expect(screen.getByLabelText('Frente *').value).toBe('Frente viejo'));
    fireEvent.change(screen.getByLabelText('Frente *'), { target: { value: 'Editado' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));
    expect(await screen.findByText('No disponible aún.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(screen.getByLabelText('Frente *')).toHaveValue('Editado');
  });

  it('hides form on categories load error and loads cleanly on Reintentar', async () => {
    ExamService.loadCategories.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    expect(await screen.findByText('No se pudieron cargar las especialidades.')).toBeTruthy();
    expect(screen.queryByLabelText('Frente *')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByLabelText('Especialidad *')).toBeTruthy();
  });

  it('shows dismissible save and validation errors without Reintentar and preserves edited fields', async () => {
    mockParams = { id: '5' };
    FlashcardService.updateFlashcard.mockRejectedValueOnce(new Error('Fail'));
    renderPage();
    await waitFor(() => expect(screen.getByLabelText('Frente *')).toHaveValue('Frente viejo'));

    fireEvent.change(screen.getByLabelText('Frente *'), { target: { value: 'Texto clínico editado' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    expect(await screen.findByText('No se pudo actualizar la flashcard. Inténtalo de nuevo.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(screen.getByLabelText('Frente *')).toHaveValue('Texto clínico editado');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByText('No se pudo actualizar la flashcard. Inténtalo de nuevo.')).toBeNull();
    expect(screen.getByLabelText('Frente *')).toHaveValue('Texto clínico editado');
    expect(FlashcardService.getFlashcard).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Reverso *'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));
    expect(await screen.findByText('Frente, reverso y especialidad son obligatorios.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(screen.getByLabelText('Frente *')).toHaveValue('Texto clínico editado');
  });

  it('guards unsaved edits on back button, Cancelar, and history block', async () => {
    renderPage();
    await screen.findByLabelText('Especialidad *');
    const blockCallback = mockHistory.block.mock.calls[0][0];
    expect(blockCallback({ pathname: '/admin/flashcards' }, 'PUSH')).toBeUndefined();

    fireEvent.change(screen.getByLabelText('Frente *'), { target: { value: 'Borrador' } });
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(blockCallback({ pathname: '/admin/flashcards' }, 'PUSH')).toBeTruthy();

    confirmDialog.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(mockPush).not.toHaveBeenCalled();

    confirmDialog.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Volver a flashcards' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/flashcards'));
  });
});
