import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminContribuciones from './V2AdminContribuciones';
import ExamService from '../../services/ExamService';
import CaseModerationService from '../../services/CaseModerationService';
import { confirmDialog } from '../../services/AlertService';

vi.mock('../../services/ExamService');
vi.mock('../../services/CaseModerationService');
vi.mock('../../services/AlertService', () => ({
  confirmDialog: vi.fn(),
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
}));

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminContribuciones />
  </MemoryRouter>
);

describe('V2AdminContribuciones', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    confirmDialog.mockResolvedValue(true);
    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    ExamService.getClinicalCases.mockImplementation(async (page) => {
      if (page === 1) {
        return {
          data: {
            current_page: 1,
            per_page: 2,
            total_entries: 4,
            clinical_cases: [
              {
                id: 1,
                name: 'Caso E2E Pendiente 1',
                description: 'Desc 1',
                category_id: 1,
                status: 'pending',
                created_at: '2026-12-15T12:00:00Z',
                author: { id: 5, name: 'Ana Autora', username: 'ana' },
                moderation_notes: 'Nota previa',
              },
              { id: 2, name: 'Caso publicado', description: 'Desc 2', category_id: 1, status: 'published' },
            ],
          },
        };
      }
      return {
        data: {
          current_page: 2,
          per_page: 2,
          total_entries: 4,
          clinical_cases: [
            {
              id: 3,
              name: 'Caso E2E Pendiente 2',
              description: 'Desc 3',
              category_id: 2,
              status: 'pending',
              created_at: '2026-12-16T12:00:00Z',
              author: null,
            },
            { id: 4, name: 'Caso rechazado', description: 'Desc 4', category_id: 2, status: 'rejected' },
          ],
        },
      };
    });
    CaseModerationService.moderateCase.mockResolvedValue({ data: { id: 1, status: 'published' } });
    ExamService.getCaso.mockResolvedValue({
      data: {
        id: 1,
        name: 'Caso E2E Pendiente 1',
        description: 'Desc 1 completa',
        category_id: 1,
        created_at: '2026-12-15T12:00:00Z',
        author: { id: 5, name: 'Ana Autora' },
        questions: [
          {
            id: 10,
            text: '¿Diagnóstico?',
            answers: [
              { id: 1, text: 'Opción A', is_correct: false },
              { id: 2, text: 'Opción B', is_correct: true },
            ],
          },
        ],
      },
    });
  });

  it('fetches all pages and shows pending cards with author, date, notes and flat actions', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Contribuciones' })).toBeTruthy();
    expect(screen.getByText('Casos clínicos pendientes de revisión (2)')).toBeTruthy();
    expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1);
    expect(ExamService.getClinicalCases).toHaveBeenCalledWith(2);

    const card1 = screen.getByText('Caso E2E Pendiente 1').closest('article');
    expect(card1.textContent).toContain('Ana Autora');
    expect(card1.textContent).toContain('Urgencias');
    expect(card1.textContent).toMatch(/2026/);
    expect(within(card1).getByLabelText('Notas de moderación').value).toBe('Nota previa');

    const card2 = screen.getByText('Caso E2E Pendiente 2').closest('article');
    expect(card2.textContent).toContain('Autor desconocido');

    expect(screen.queryByText('Caso publicado')).toBeNull();
    expect(screen.queryByText('Caso rechazado')).toBeNull();
    expect(screen.getByLabelText('Aprobar contribución Caso E2E Pendiente 1').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Rechazar contribución Caso E2E Pendiente 1').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Ver caso completo Caso E2E Pendiente 1').title).toBe('Ver caso completo Caso E2E Pendiente 1');
  });

  it('approves with moderator notes and removes the card', async () => {
    renderPage();
    await screen.findByText('Caso E2E Pendiente 1');
    const card = screen.getByText('Caso E2E Pendiente 1').closest('article');
    fireEvent.change(within(card).getByLabelText('Notas de moderación'), { target: { value: 'Listo para publicar' } });

    fireEvent.click(screen.getByLabelText('Aprobar contribución Caso E2E Pendiente 1'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    await waitFor(() => expect(CaseModerationService.moderateCase).toHaveBeenCalledWith(1, {
      status: 'published',
      moderation_notes: 'Listo para publicar',
    }));
    await waitFor(() => expect(screen.queryByText('Caso E2E Pendiente 1')).toBeNull());
  });

  it('requires rejection reason before rejecting and sends notes plus reason', async () => {
    renderPage();
    await screen.findByText('Caso E2E Pendiente 2');
    const card = screen.getByText('Caso E2E Pendiente 2').closest('article');
    fireEvent.change(within(card).getByLabelText('Notas de moderación'), { target: { value: 'Revisar redacción' } });

    fireEvent.click(screen.getByLabelText('Rechazar contribución Caso E2E Pendiente 2'));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Rechazar' }));
    expect(await screen.findByText('El motivo de rechazo es obligatorio.')).toBeTruthy();
    expect(CaseModerationService.moderateCase).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Motivo de rechazo *'), { target: { value: 'Respuesta incorrecta' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Rechazar' }));
    await waitFor(() => expect(CaseModerationService.moderateCase).toHaveBeenCalledWith(3, {
      status: 'rejected',
      moderation_notes: 'Revisar redacción',
      rejection_reason: 'Respuesta incorrecta',
    }));
    await waitFor(() => expect(screen.queryByText('Caso E2E Pendiente 2')).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows full case preview with questions and answers', async () => {
    renderPage();
    await screen.findByText('Caso E2E Pendiente 1');
    fireEvent.click(screen.getByLabelText('Ver caso completo Caso E2E Pendiente 1'));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Desc 1 completa')).toBeTruthy();
    expect(within(dialog).getByText(/¿Diagnóstico\?/)).toBeTruthy();
    expect(within(dialog).getByText('Opción A')).toBeTruthy();
    expect(within(dialog).getByText('Opción B')).toBeTruthy();
    expect(within(dialog).getByText('Correcta')).toBeTruthy();
    expect(ExamService.getCaso).toHaveBeenCalledWith(1);
  });

  it('shows empty pending state', async () => {
    ExamService.getClinicalCases.mockResolvedValue({
      data: { current_page: 1, per_page: 10, total_entries: 1, clinical_cases: [{ id: 9, name: 'Publicado', status: 'published' }] },
    });
    renderPage();
    expect(await screen.findByText('No hay contribuciones pendientes por revisar.')).toBeTruthy();
  });

  it('shows error with Reintentar and retries', async () => {
    ExamService.getClinicalCases.mockRejectedValueOnce(new Error('Network error'));
    renderPage();
    expect(await screen.findByText('No se pudieron cargar las contribuciones pendientes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Caso E2E Pendiente 1')).toBeTruthy();
  });
});
