import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminFlashcardForm from './V2AdminFlashcardForm';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';

const mockPush = vi.fn();
let mockParams = {};
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({ push: mockPush }),
    useParams: () => mockParams,
  };
});

vi.mock('../../services/FlashcardService');
vi.mock('../../services/ExamService');

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminFlashcardForm />
  </MemoryRouter>
);

describe('V2AdminFlashcardForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = {};
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    FlashcardService.createFlashcard.mockResolvedValue({ data: { id: 99 } });
    FlashcardService.updateFlashcard.mockResolvedValue({ data: { id: 5 } });
    FlashcardService.getFlashcard.mockResolvedValue({
      data: { id: 5, front: 'Frente viejo', back: 'Reverso viejo', category_id: 2, status: 'published', tags: ['tag1'] },
    });
  });

  it('creates a flashcard with real categories and navigates back to list', async () => {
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
    expect(mockPush).toHaveBeenCalledWith('/admin/flashcards');
  });

  it('loads and updates an existing flashcard in edit mode', async () => {
    mockParams = { id: '5' };
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Editar flashcard' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('Frente *').value).toBe('Frente viejo'));
    expect(screen.getByLabelText('Reverso *').value).toBe('Reverso viejo');
    expect(screen.getByLabelText('Especialidad *').value).toBe('2');

    fireEvent.change(screen.getByLabelText('Frente *'), { target: { value: 'Frente nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(FlashcardService.updateFlashcard).toHaveBeenCalledWith('5', {
        front: 'Frente nuevo',
        back: 'Reverso viejo',
        category_id: 2,
        status: 'published',
        tags: ['tag1'],
      });
    });
    expect(mockPush).toHaveBeenCalledWith('/admin/flashcards');
  });

  it('shows No disponible aún when update endpoint returns 404', async () => {
    mockParams = { id: '5' };
    FlashcardService.updateFlashcard.mockRejectedValueOnce({ response: { status: 404 } });
    renderPage();
    await waitFor(() => expect(screen.getByLabelText('Frente *').value).toBe('Frente viejo'));
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));
    expect(await screen.findByText('No disponible aún.')).toBeTruthy();
  });

  it('shows categories error with Reintentar', async () => {
    ExamService.loadCategories.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    expect(await screen.findByText('No se pudieron cargar las especialidades.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByLabelText('Especialidad *')).toBeTruthy();
  });

  it('shows create error', async () => {
    FlashcardService.createFlashcard.mockRejectedValueOnce(new Error('Fail'));
    renderPage();
    await screen.findByLabelText('Especialidad *');
    fireEvent.change(screen.getByLabelText('Frente *'), { target: { value: 'Front' } });
    fireEvent.change(screen.getByLabelText('Reverso *'), { target: { value: 'Back' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar flashcard/i }));
    expect(await screen.findByText('No se pudo crear la flashcard. Inténtalo de nuevo.')).toBeTruthy();
  });
});
