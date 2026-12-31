import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminFlashcardModeration from './V2AdminFlashcardModeration';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';

const mockPush = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({ push: mockPush }),
  };
});

vi.mock('../../services/FlashcardService');
vi.mock('../../services/ExamService');

const renderPage = () => render(
  <MemoryRouter><V2AdminFlashcardModeration /></MemoryRouter>
);

describe('V2AdminFlashcardModeration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.loadCategories.mockResolvedValue({
      data: [
        { id: 1, name: 'Cardiología' },
        { id: 2, name: 'Pediatría' },
      ],
    });
  });

  it('lists pending cards with specialty, author, tags, date, edit link, and approving removes the row with a dismissible banner', async () => {
    FlashcardService.getPendingFlashcards.mockResolvedValue({
      data: [{
        id: 1,
        front: '¿Q1?',
        back: 'A1',
        status: 'waiting_approval',
        category_id: 1,
        category_name: 'Cardiología',
        author: { id: 5, name: 'Dra. Sofía', username: 'sofia' },
        tags: 'ecg,urgencias',
        created_at: '2026-12-18T12:00:00Z',
      }],
    });
    FlashcardService.approveFlashcard.mockResolvedValue({ data: { id: 1, status: 'published' } });

    renderPage();
    await waitFor(() => expect(screen.getByText('¿Q1?')).toBeTruthy());

    expect(screen.getAllByText('Cardiología').length).toBeGreaterThan(0);
    expect(screen.getByText('Dra. Sofía')).toBeTruthy();
    expect(screen.getByText('ecg')).toBeTruthy();
    expect(screen.getByText('urgencias')).toBeTruthy();
    expect(screen.getByText(/2026/)).toBeTruthy();

    const editLink = screen.getByLabelText('Editar flashcard ¿Q1?');
    expect(editLink.getAttribute('href')).toBe('/admin/flashcards/1/edit');

    fireEvent.click(screen.getByLabelText('Aprobar flashcard ¿Q1?'));
    await waitFor(() => {
      expect(FlashcardService.approveFlashcard).toHaveBeenCalledWith(1);
      expect(screen.queryByText('¿Q1?')).toBeNull();
    });
    expect(screen.getByText('Flashcard aprobada y publicada correctamente.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByText('Flashcard aprobada y publicada correctamente.')).toBeNull();
  });

  it('opens V2AdminDialog on reject, validates non-empty reason, and does not reject when cancelled', async () => {
    FlashcardService.getPendingFlashcards.mockResolvedValue({
      data: [{
        id: 2,
        front: '¿Q2?',
        back: 'A2',
        status: 'waiting_approval',
        category_id: 2,
        category_name: 'Pediatría',
      }],
    });

    renderPage();
    await waitFor(() => expect(screen.getByText('¿Q2?')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Rechazar flashcard ¿Q2?'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Rechazar flashcard' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));
    expect(await within(dialog).findByText('El motivo de rechazo es obligatorio.')).toBeTruthy();
    expect(FlashcardService.rejectFlashcard).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(FlashcardService.rejectFlashcard).not.toHaveBeenCalled();
    expect(screen.getByText('¿Q2?')).toBeTruthy();
  });

  it('rejects a pending card with reason, removes the row, and displays a success banner', async () => {
    FlashcardService.getPendingFlashcards.mockResolvedValue({
      data: [{ id: 2, front: '¿Q2?', back: 'A2', status: 'waiting_approval' }],
    });
    FlashcardService.rejectFlashcard.mockResolvedValue({ data: { id: 2, status: 'not_approved' } });

    renderPage();
    await waitFor(() => expect(screen.getByText('¿Q2?')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Rechazar flashcard ¿Q2?'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Motivo de rechazo *'), {
      target: { value: 'Contenido desactualizado' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));

    await waitFor(() => {
      expect(FlashcardService.rejectFlashcard).toHaveBeenCalledWith(2, 'Contenido desactualizado');
      expect(screen.queryByText('¿Q2?')).toBeNull();
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Flashcard rechazada correctamente.')).toBeTruthy();
  });

  it('filters pending flashcards by specialty and text search', async () => {
    FlashcardService.getPendingFlashcards.mockResolvedValue({
      data: [
        {
          id: 10,
          front: 'Manejo de fibrilación auricular',
          back: 'Control de frecuencia',
          status: 'waiting_approval',
          category_id: 1,
          category_name: 'Cardiología',
          author: { id: 1, name: 'Dr. Uno' },
          tags: 'arritmias',
        },
        {
          id: 11,
          front: 'Bronquiolitis en lactantes',
          back: 'Soporte respiratorio',
          status: 'waiting_approval',
          category_id: 2,
          category_name: 'Pediatría',
          author: { id: 2, name: 'Dra. Dos' },
          tags: 'vias-aereas',
        },
      ],
    });

    renderPage();
    await screen.findByText('Manejo de fibrilación auricular');
    expect(screen.getByText('Bronquiolitis en lactantes')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: '2' } });
    expect(screen.queryByText('Manejo de fibrilación auricular')).toBeNull();
    expect(screen.getByText('Bronquiolitis en lactantes')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Buscar flashcard'), { target: { value: 'arritmias' } });
    await waitFor(() => expect(screen.queryByText('Bronquiolitis en lactantes')).toBeNull());
    expect(screen.getByText('Manejo de fibrilación auricular')).toBeTruthy();
  });

  it('shows error with Reintentar when pending load fails', async () => {
    FlashcardService.getPendingFlashcards.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    expect(await screen.findByText('No se pudieron cargar las flashcards pendientes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => expect(FlashcardService.getPendingFlashcards).toHaveBeenCalledTimes(2));
  });

  it('back button returns to flashcards list and actions are flat', async () => {
    FlashcardService.getPendingFlashcards.mockResolvedValue({
      data: [{ id: 3, front: '¿Q3?', back: 'A3', status: 'waiting_approval' }],
    });
    renderPage();
    await screen.findByText('¿Q3?');
    expect(screen.getByLabelText('Aprobar flashcard ¿Q3?').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Rechazar flashcard ¿Q3?').className).toContain('v2-btn-flat');
    fireEvent.click(screen.getByRole('button', { name: 'Volver a flashcards' }));
    expect(mockPush).toHaveBeenCalledWith('/admin/flashcards');
  });

  it('paginates pending flashcards beyond pageSize and clamps page when last page empties', async () => {
    const cards = Array.from({ length: 11 }, (_, idx) => ({
      id: idx + 1,
      front: `Flashcard pendiente #${idx + 1}`,
      back: `Reverso #${idx + 1}`,
      status: 'waiting_approval',
      category_id: 1,
      category_name: 'Cardiología',
    }));
    FlashcardService.getPendingFlashcards.mockResolvedValue({ data: cards });
    FlashcardService.approveFlashcard.mockResolvedValue({ data: { id: 11, status: 'published' } });

    renderPage();
    await screen.findByText('Flashcard pendiente #1');
    expect(screen.getByText('Flashcard pendiente #10')).toBeTruthy();
    expect(screen.queryByText('Flashcard pendiente #11')).toBeNull();
    expect(screen.getByText('Mostrando 1–10 de 11 flashcards')).toBeTruthy();
    expect(screen.getByText('Página 1 de 2 · 11 flashcards')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Página anterior' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(screen.getByText('Flashcard pendiente #11')).toBeTruthy();
    expect(screen.queryByText('Flashcard pendiente #1')).toBeNull();
    expect(screen.getByText('Mostrando 11–11 de 11 flashcards')).toBeTruthy();
    expect(screen.getByText('Página 2 de 2 · 11 flashcards')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Página siguiente' }).disabled).toBe(true);

    // Approving the only card on page 2 clamps back to page 1.
    fireEvent.click(screen.getByLabelText('Aprobar flashcard Flashcard pendiente #11'));
    await waitFor(() => {
      expect(FlashcardService.approveFlashcard).toHaveBeenCalledWith(11);
      expect(screen.getByText('Flashcard pendiente #1')).toBeTruthy();
    });
    expect(screen.getByText('Mostrando 1–10 de 10 flashcards')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Página siguiente' })).toBeNull();
  });

  it('shows empty state when nothing is pending', async () => {
    FlashcardService.getPendingFlashcards.mockResolvedValue({ data: [] });
    renderPage();
    await waitFor(() => expect(screen.getByText(/No hay flashcards pendientes/i)).toBeTruthy());
  });
});
