import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2AdminContribuciones from './V2AdminContribuciones';
import ExamService from '../../services/ExamService';
import CaseModerationService from '../../services/CaseModerationService';
import ClinicalReviewService from '../../services/ClinicalReviewService';
import FlashcardService from '../../services/FlashcardService';
import Auth from '../../modules/Auth';

vi.mock('../../services/ExamService');
vi.mock('../../services/CaseModerationService');
vi.mock('../../services/ClinicalReviewService');
vi.mock('../../services/FlashcardService');
vi.mock('../../modules/Auth', () => ({
  default: { getUserInfo: vi.fn() },
}));

const pendingCases = [
  { id: 1, name: 'Dolor torácico agudo', category_id: 1, status: 'pending' },
  { id: 2, name: 'Fiebre persistente en lactante', category_id: 2, status: 'pending' },
];

const caseDetails = {
  1: {
    id: 1,
    name: 'Dolor torácico agudo',
    description: 'Paciente masculino de 58 años con dolor retroesternal.',
    category_id: 1,
    status: 'pending',
    questions: [
      {
        id: 101,
        text: '¿Cuál es la conducta terapéutica inicial prioritaria?',
        answers: [
          { id: 1001, text: 'Nitroglicerina sublingual y observación', is_correct: false },
          { id: 1002, text: 'Angioplastia coronaria primaria', is_correct: false },
        ],
      },
    ],
  },
  2: {
    id: 2,
    name: 'Fiebre persistente en lactante',
    description: 'Lactante con fiebre de 5 días y exantema.',
    category_id: 2,
    status: 'pending',
    questions: [
      {
        id: 201,
        text: '¿Diagnóstico más probable?',
        answers: [
          { id: 2001, text: 'Enfermedad de Kawasaki', is_correct: false },
          { id: 2002, text: 'Escarlatina', is_correct: false },
        ],
      },
    ],
  },
};

const renderPage = (initialEntry = '/admin/contribuciones') => {
  const history = createMemoryHistory({ initialEntries: [initialEntry] });
  const utils = render(
    <Router history={history}>
      <V2AdminContribuciones />
    </Router>
  );
  return { ...utils, history };
};

describe('V2AdminContribuciones', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    Auth.getUserInfo.mockReturnValue({ id: 7, username: 'admin' });

    ExamService.loadCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    ClinicalReviewService.getCategories.mockResolvedValue({
      data: [{ id: 1, name: 'Urgencias' }, { id: 2, name: 'Pediatría' }],
    });
    ClinicalReviewService.getReviewSummary.mockResolvedValue({
      data: { pending: 2, published: 10, rejected: 1 },
    });
    ClinicalReviewService.listAllCases.mockResolvedValue(pendingCases);
    ClinicalReviewService.getCase.mockImplementation(async (id) => ({
      data: caseDetails[id],
    }));
    ClinicalReviewService.saveCorrectAnswers.mockResolvedValue({ data: {} });
    ClinicalReviewService.saveModerationNotes.mockResolvedValue({ data: {} });
    ClinicalReviewService.approveCase.mockResolvedValue({ data: { id: 1, status: 'published' } });
    ClinicalReviewService.rejectCase.mockResolvedValue({ data: { id: 1, status: 'rejected' } });

    CaseModerationService.getPendingQuestionContributions.mockResolvedValue({
      data: [
        {
          id: 418,
          text: '¿Cuál es el manejo inicial prioritario en IAMCEST?',
          status: 'pending',
          created_at: '2026-12-18T12:00:00Z',
          clinical_case_id: 1,
          clinical_case_name: 'Síndrome coronario agudo',
          category_id: 1,
          category_name: 'Urgencias',
          author: { id: 9, name: 'Dra. Valeria Mendoza', username: 'valeria' },
          answers: [
            { id: 901, text: 'Trombólisis inmediata siempre', is_correct: false },
            { id: 902, text: 'Angioplastia primaria en < 90 min', is_correct: false },
          ],
        },
        {
          id: 419,
          text: '¿Agente etiológico más frecuente de bronquiolitis?',
          status: 'pending',
          created_at: '2026-12-19T12:00:00Z',
          clinical_case_id: null,
          clinical_case_name: null,
          category_id: 2,
          category_name: 'Pediatría',
          author: { id: 10, name: 'Dr. Carlos Ruiz', username: 'cruiz' },
          answers: [
            { id: 903, text: 'Virus sincitial respiratorio', is_correct: false },
            { id: 904, text: 'Adenovirus', is_correct: false },
          ],
        },
      ],
    });
    CaseModerationService.approveQuestionContribution.mockResolvedValue({ data: { id: 418, status: 'published' } });
    CaseModerationService.rejectQuestionContribution.mockResolvedValue({ data: { id: 418, status: 'rejected' } });

    FlashcardService.getPendingFlashcards.mockResolvedValue({
      data: [
        {
          id: 51,
          front: 'Criterios de Light para derrame pleural',
          back: 'Relación proteínas > 0.5 o LDH > 0.6',
          status: 'waiting_approval',
          category_id: 1,
          category_name: 'Urgencias',
          author: { id: 5, name: 'Dra. Sofía', username: 'sofia' },
          tags: 'neumo,urgencias',
          created_at: '2026-12-18T12:00:00Z',
        },
        {
          id: 52,
          front: 'Dosis inicial de adrenalina en anafilaxia',
          back: '0.3 a 0.5 mg IM en cara anterolateral del muslo',
          status: 'waiting_approval',
          category_id: 2,
          category_name: 'Pediatría',
          author: { id: 6, name: 'Dr. Mateo', username: 'mateo' },
          tags: 'alergia',
          created_at: '2026-12-19T12:00:00Z',
        },
      ],
    });
    FlashcardService.approveFlashcard.mockResolvedValue({ data: { id: 51, status: 'published' } });
    FlashcardService.rejectFlashcard.mockResolvedValue({ data: { id: 52, status: 'not_approved' } });

    ExamService.getCaso.mockResolvedValue({
      data: {
        id: 1,
        name: 'Síndrome coronario agudo',
        description: 'Desc 1 completa',
        category_id: 1,
        created_at: '2026-12-15T12:00:00Z',
        author: { id: 5, name: 'Ana Autora' },
        questions: [],
      },
    });
  });

  it('renders three URL-synced tabs with live pending counts and updates the tab query param on click', async () => {
    const { history } = renderPage('/admin/contribuciones');

    expect(await screen.findByRole('heading', { name: 'Contribuciones' })).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Casos clínicos (2)' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Preguntas (2)' })).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByRole('tab', { name: 'Flashcards (2)' })).toHaveAttribute('aria-selected', 'false');
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Flashcards (2)' }));
    expect(history.location.search).toBe('?tab=flashcards');
    expect(await screen.findByText('Criterios de Light para derrame pleural')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Preguntas (2)' }));
    expect(history.location.search).toBe('?tab=preguntas');
    expect(await screen.findByRole('heading', { name: 'Pregunta #418' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Casos clínicos (2)' }));
    expect(history.location.search).toBe('?tab=casos');
    expect(await screen.findByRole('heading', { name: 'Dolor torácico agudo' })).toBeTruthy();
  });

  it('activates the matching tab when opened with ?tab=flashcards or ?tab=preguntas', async () => {
    renderPage('/admin/contribuciones?tab=flashcards');
    expect(await screen.findByText('Criterios de Light para derrame pleural')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Flashcards (2)' })).toHaveAttribute('aria-selected', 'true');
  });

  it('confirms answer keys and publishes clinical cases via ClinicalReviewService without calling moderateCase', async () => {
    ClinicalReviewService.getReviewSummary
      .mockResolvedValueOnce({ data: { pending: 2, published: 10, rejected: 1 } })
      .mockResolvedValueOnce({ data: { pending: 2, published: 10, rejected: 1 } })
      .mockResolvedValue({ data: { pending: 1, published: 11, rejected: 1 } });

    renderPage('/admin/contribuciones?tab=casos');
    await screen.findByRole('heading', { name: 'Dolor torácico agudo' });

    const publishBtn = screen.getByRole('button', { name: /Publicar caso/i });
    expect(publishBtn).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/Angioplastia coronaria primaria/i));
    expect(publishBtn).not.toBeDisabled();
    fireEvent.click(publishBtn);

    await waitFor(() => {
      expect(ClinicalReviewService.saveCorrectAnswers).toHaveBeenCalledWith(
        1,
        caseDetails[1].questions,
        { '101': '1002' }
      );
      expect(ClinicalReviewService.approveCase).toHaveBeenCalledWith(1);
    });
    expect(CaseModerationService.moderateCase).not.toHaveBeenCalled();
    expect(await screen.findByText('Contribución aprobada y publicada correctamente.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Casos clínicos (1)' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Fiebre persistente en lactante' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByText('Contribución aprobada y publicada correctamente.')).toBeNull();
  });

  it('preserves Alt+ArrowRight / Alt+ArrowLeft keyboard navigation in the Casos clínicos tab', async () => {
    renderPage('/admin/contribuciones?tab=casos');
    await screen.findByRole('heading', { name: 'Dolor torácico agudo' });

    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true });
    expect(await screen.findByRole('heading', { name: 'Fiebre persistente en lactante' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true });
    expect(await screen.findByRole('heading', { name: 'Dolor torácico agudo' })).toBeTruthy();
  });

  it('switches to Preguntas tab, approves with answer key, and rejects with required reason', async () => {
    renderPage('/admin/contribuciones?tab=preguntas');
    expect(await screen.findByRole('heading', { name: 'Pregunta #418' })).toBeTruthy();

    const approveBtn = screen.getByRole('button', { name: /Aprobar y publicar/i });
    expect(approveBtn).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/Angioplastia primaria en < 90 min/i));
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(CaseModerationService.approveQuestionContribution).toHaveBeenCalledWith(418, 902);
    });
    expect(await screen.findByText('Pregunta aprobada y publicada correctamente.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Preguntas (1)' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Rechazar…' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));
    expect(await within(dialog).findByText('El motivo de rechazo es obligatorio.')).toBeTruthy();
    expect(CaseModerationService.rejectQuestionContribution).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText('Motivo de rechazo *'), { target: { value: 'Enunciado ambiguo' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));

    await waitFor(() => {
      expect(CaseModerationService.rejectQuestionContribution).toHaveBeenCalledWith(419, 'Enunciado ambiguo');
    });
    expect(await screen.findByText('Pregunta rechazada correctamente.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Preguntas (0)' })).toBeTruthy();
  });

  it('moderates pending flashcards in the Flashcards tab with required rejection reason and success banners', async () => {
    renderPage('/admin/contribuciones?tab=flashcards');
    await screen.findByText('Criterios de Light para derrame pleural');
    expect(screen.getByRole('tab', { name: 'Flashcards (2)' })).toBeTruthy();

    // Edit link preserved
    const editLink = screen.getByLabelText('Editar flashcard Criterios de Light para derrame pleural');
    expect(editLink.getAttribute('href')).toBe('/admin/flashcards/51/edit');

    // Approve first flashcard
    fireEvent.click(screen.getByLabelText('Aprobar flashcard Criterios de Light para derrame pleural'));
    await waitFor(() => {
      expect(FlashcardService.approveFlashcard).toHaveBeenCalledWith(51);
      expect(screen.queryByText('Criterios de Light para derrame pleural')).toBeNull();
    });
    expect(await screen.findByText('Flashcard aprobada y publicada correctamente.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Flashcards (1)' })).toBeTruthy();

    // Reject second flashcard with required reason
    fireEvent.click(screen.getByLabelText('Rechazar flashcard Dosis inicial de adrenalina en anafilaxia'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));
    expect(await within(dialog).findByText('El motivo de rechazo es obligatorio.')).toBeTruthy();
    expect(FlashcardService.rejectFlashcard).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText('Motivo de rechazo *'), {
      target: { value: 'Falta dosis pediátrica' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));

    await waitFor(() => {
      expect(FlashcardService.rejectFlashcard).toHaveBeenCalledWith(52, 'Falta dosis pediátrica');
      expect(screen.queryByText('Dosis inicial de adrenalina en anafilaxia')).toBeNull();
    });
    expect(await screen.findByText('Flashcard rechazada correctamente.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Flashcards (0)' })).toBeTruthy();
  });
});
