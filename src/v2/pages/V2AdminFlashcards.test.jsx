import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminFlashcards from './V2AdminFlashcards';
import FlashcardService from '../../services/FlashcardService';
import ExamService from '../../services/ExamService';
import { confirmDialog } from '../../services/AlertService';

vi.mock('../../services/FlashcardService');
vi.mock('../../services/ExamService');
vi.mock('../../services/AlertService', () => ({
  confirmDialog: vi.fn(),
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
}));

const mockCards = [
  { id: 1, front: '¿Frente E2E 1?', back: 'Reverso E2E 1', category_id: 1, status: 'published' },
  { id: 2, front: '¿Frente E2E 2?', back: 'Reverso E2E 2', category_id: 2, status: 'waiting_approval' },
];

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminFlashcards />
  </MemoryRouter>
);

describe('V2AdminFlashcards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FlashcardService.getFlashcards.mockResolvedValue({ data: mockCards });
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    FlashcardService.deleteFlashcard.mockResolvedValue({ status: 204 });
  });

  it('renders real front/back and active edit/delete links', async () => {
    const { container } = renderPage();

    expect(await screen.findByText('Flashcards del Sistema (2)')).toBeTruthy();
    const rows = container.querySelectorAll('table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('¿Frente E2E 1?');
    expect(rows[0].textContent).toContain('Reverso E2E 1');
    expect(rows[0].textContent).toContain('Urgencias');
    expect(rows[0].textContent).toContain('Publicada');
    expect(screen.queryByText('Sin pregunta')).toBeNull();
    const editLink = container.querySelector('a[href="/admin/flashcards/1/edit"]');
    expect(editLink).toBeTruthy();
    expect(editLink.className).toContain('v2-btn-flat');
    const deleteButton = screen.getByLabelText('Eliminar flashcard ¿Frente E2E 1?');
    expect(deleteButton.disabled).toBe(false);
    expect(deleteButton.className).toContain('v2-btn-flat');
    expect(screen.getByRole('link', { name: /Nueva flashcard/i }).getAttribute('href')).toBe('/admin/flashcards/new');
    expect(screen.getByRole('link', { name: /Moderar pendientes/i }).getAttribute('href')).toBe('/admin/contribuciones?tab=flashcards');
  });

  it('deletes a flashcard after confirmation', async () => {
    confirmDialog.mockResolvedValue(true);
    renderPage();
    await screen.findByText('¿Frente E2E 1?');

    fireEvent.click(screen.getByLabelText('Eliminar flashcard ¿Frente E2E 1?'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    await waitFor(() => expect(FlashcardService.deleteFlashcard).toHaveBeenCalledWith(1));
    await waitFor(() => expect(screen.queryByText('¿Frente E2E 1?')).toBeNull());
  });

  it('shows No disponible aún when delete returns 404/405 without breaking', async () => {
    confirmDialog.mockResolvedValue(true);
    FlashcardService.deleteFlashcard.mockRejectedValueOnce({ response: { status: 404 } });
    renderPage();
    await screen.findByText('¿Frente E2E 1?');

    fireEvent.click(screen.getByLabelText('Eliminar flashcard ¿Frente E2E 1?'));
    expect(await screen.findByText('No disponible aún.')).toBeTruthy();
    expect(screen.getByText('¿Frente E2E 1?')).toBeTruthy();
  });

  it('does not delete when confirmation is cancelled', async () => {
    confirmDialog.mockResolvedValue(false);
    renderPage();
    await screen.findByText('¿Frente E2E 1?');
    fireEvent.click(screen.getByLabelText('Eliminar flashcard ¿Frente E2E 1?'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    expect(FlashcardService.deleteFlashcard).not.toHaveBeenCalled();
  });

  it('filters by text and category', async () => {
    const { container } = renderPage();
    await screen.findByText('Flashcards del Sistema (2)');

    fireEvent.change(screen.getByLabelText('Buscar en frente/reverso'), { target: { value: 'E2E 2' } });
    await waitFor(() => expect(container.querySelectorAll('table tbody tr').length).toBe(1), { timeout: 1200 });
    expect(container.querySelector('table tbody tr').textContent).toContain('¿Frente E2E 2?');

    fireEvent.change(screen.getByLabelText('Buscar en frente/reverso'), { target: { value: '' } });
    await waitFor(() => expect(screen.getByText('Mostrando 1–2 de 2 flashcards')).toBeTruthy(), { timeout: 1200 });
    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: '1' } });
    expect(container.querySelectorAll('table tbody tr').length).toBe(1);
    expect(container.querySelector('table tbody tr').textContent).toContain('¿Frente E2E 1?');
  });

  it('paginates past record 50, resets on filter/pageSize change, and clamps on last-page delete', async () => {
    const manyCards = Array.from({ length: 51 }, (_, index) => ({
      id: index + 1,
      front: `¿Flashcard ${index + 1}?`,
      back: `Reverso ${index + 1}`,
      category_id: index % 2 === 0 ? 1 : 2,
      status: 'published',
    }));
    FlashcardService.getFlashcards.mockResolvedValue({ data: manyCards });
    confirmDialog.mockResolvedValue(true);

    renderPage();
    expect(await screen.findByText('Mostrando 1–10 de 51 flashcards')).toBeTruthy();
    expect(screen.getByText('Página 1 de 6')).toBeTruthy();
    expect(screen.getByLabelText('Página anterior').disabled).toBe(true);

    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(screen.getByText('Mostrando 11–20 de 51 flashcards')).toBeTruthy();
    expect(screen.getByText('Página 2 de 6')).toBeTruthy();

    // Changing pageSize resets to page 1
    fireEvent.change(screen.getByLabelText('Mostrar'), { target: { value: '50' } });
    expect(screen.getByText('Mostrando 1–50 de 51 flashcards')).toBeTruthy();
    expect(screen.getByText('Página 1 de 2')).toBeTruthy();

    // Navigate to record 51 on page 2
    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(screen.getByText('Mostrando 51–51 de 51 flashcards')).toBeTruthy();
    expect(screen.getByText('Página 2 de 2')).toBeTruthy();
    expect(screen.getByText('¿Flashcard 51?')).toBeTruthy();
    expect(screen.getByLabelText('Página siguiente').disabled).toBe(true);

    // Deleting the last item on page 2 clamps back to page 1
    fireEvent.click(screen.getByLabelText('Eliminar flashcard ¿Flashcard 51?'));
    await waitFor(() => expect(FlashcardService.deleteFlashcard).toHaveBeenCalledWith(51));
    expect(await screen.findByText('Mostrando 1–50 de 50 flashcards')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
    expect(screen.getByText('¿Flashcard 1?')).toBeTruthy();
  });

  it('shows empty state and error with Reintentar', async () => {
    FlashcardService.getFlashcards.mockResolvedValueOnce({ data: [] });
    renderPage();
    expect(await screen.findByText(/No se encontraron flashcards/i)).toBeTruthy();

    FlashcardService.getFlashcards.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    expect(await screen.findByText('No se pudieron cargar las flashcards.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => expect(FlashcardService.getFlashcards).toHaveBeenCalledTimes(3));
  });

  it('filters by all four moderation statuses, clears filters, and shows success banner on delete', async () => {
    const allStatusCards = [
      { id: 1, front: 'Card Published', back: 'Back 1', category_id: 1, status: 'published' },
      { id: 2, front: 'Card Pending', back: 'Back 2', category_id: 1, status: 'pending' },
      { id: 3, front: 'Card Waiting', back: 'Back 3', category_id: 2, status: 'waiting_approval' },
      { id: 4, front: 'Card Rejected', back: 'Back 4', category_id: 2, status: 'not_approved' },
    ];
    FlashcardService.getFlashcards.mockResolvedValue({ data: allStatusCards });
    confirmDialog.mockResolvedValue(true);

    renderPage();
    expect(await screen.findByText('Card Published')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'not_approved' } });
    expect(screen.getByText('Card Rejected')).toBeTruthy();
    expect(screen.queryByText('Card Published')).toBeNull();

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'pending' } });
    expect(screen.getByText('Card Pending')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Buscar en frente/reverso'), { target: { value: 'no-match' } });
    expect(await screen.findByText('No se encontraron flashcards con los filtros actuales.', {}, { timeout: 1200 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getByLabelText('Buscar en frente/reverso').value).toBe('');
    expect(screen.getByLabelText('Estado').value).toBe('');
    expect(screen.getByText('Card Published')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Eliminar flashcard Card Rejected'));
    expect(await screen.findByText('Flashcard eliminada correctamente.')).toBeTruthy();
  });
});
