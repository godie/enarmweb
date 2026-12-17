import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminFlashcardModeration from './V2AdminFlashcardModeration';
import FlashcardService from '../../services/FlashcardService';

const mockPush = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({ push: mockPush }),
  };
});

vi.mock('../../services/FlashcardService');

const renderPage = () => render(
  <MemoryRouter><V2AdminFlashcardModeration /></MemoryRouter>
);

describe('V2AdminFlashcardModeration', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists pending cards and approving removes the row', async () => {
    FlashcardService.getPendingFlashcards.mockResolvedValue({
      data: [{ id: 1, front: '¿Q1?', back: 'A1', status: 'waiting_approval' }],
    });
    FlashcardService.approveFlashcard.mockResolvedValue({ data: { id: 1, status: 'published' } });

    renderPage();
    await waitFor(() => expect(screen.getByText('¿Q1?')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Aprobar flashcard ¿Q1?'));
    await waitFor(() => {
      expect(FlashcardService.approveFlashcard).toHaveBeenCalledWith(1);
      expect(screen.queryByText('¿Q1?')).toBeNull();
    });
  });

  it('rejects a pending card and removes the row', async () => {
    FlashcardService.getPendingFlashcards.mockResolvedValue({
      data: [{ id: 2, front: '¿Q2?', back: 'A2', status: 'waiting_approval' }],
    });
    FlashcardService.rejectFlashcard.mockResolvedValue({ data: { id: 2, status: 'not_approved' } });

    renderPage();
    await waitFor(() => expect(screen.getByText('¿Q2?')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Rechazar flashcard ¿Q2?'));
    await waitFor(() => {
      expect(FlashcardService.rejectFlashcard).toHaveBeenCalledWith(2);
      expect(screen.queryByText('¿Q2?')).toBeNull();
    });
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

  it('shows empty state when nothing is pending', async () => {
    FlashcardService.getPendingFlashcards.mockResolvedValue({ data: [] });
    renderPage();
    await waitFor(() => expect(screen.getByText(/No hay flashcards pendientes/i)).toBeTruthy());
  });
});
