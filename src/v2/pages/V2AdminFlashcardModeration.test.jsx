import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminFlashcardModeration from './V2AdminFlashcardModeration';
import FlashcardService from '../../services/FlashcardService';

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

  it('shows empty state when nothing is pending', async () => {
    FlashcardService.getPendingFlashcards.mockResolvedValue({ data: [] });
    renderPage();
    await waitFor(() => expect(screen.getByText(/No hay flashcards pendientes/i)).toBeTruthy());
  });
});
