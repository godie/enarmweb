import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Switch } from 'react-router-dom';
import V2MockExamSetup from '../pages/V2MockExamSetup';
import ExamService from '../../services/ExamService';
import UserExamService from '../../services/UserExamService';

vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn(), getExams: vi.fn() },
}));
vi.mock('../../services/UserExamService', () => ({
  default: { startExam: vi.fn() },
}));

const mockCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
];

const mockExams = [
  { id: 10, name: 'Simulacro Urgencias', category_id: 1, time_limit: 30, passing_score: 60, exam_questions: [{ id: 100 }, { id: 101 }] },
  { id: 11, name: 'Simulacro Pediatria', category_id: 2, time_limit: 20, passing_score: 50, exam_questions: [{ id: 102 }] },
];

const renderPage = () => render(
  <MemoryRouter initialEntries={['/simulacro/setup']}>
    <Switch>
      <Route path='/simulacro/setup' component={V2MockExamSetup} />
      <Route
        path='/simulacro/sesion/:id'
        render={({ match }) => <div data-testid='session-route'>{match.params.id}</div>}
      />
    </Switch>
  </MemoryRouter>
);

describe('V2MockExamSetup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    ExamService.getExams.mockResolvedValue({ data: mockExams });
    UserExamService.startExam.mockResolvedValue({ data: { id: 55 } });
  });

  it('renders real categories and available exams from the API', async () => {
    renderPage();

    expect(await screen.findByRole('button', { name: 'Urgencias' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pediatria' })).toBeTruthy();
    expect(await screen.findByText('Simulacro Urgencias')).toBeTruthy();
    expect(screen.getByText('Simulacro Pediatria')).toBeTruthy();
    expect(ExamService.getExams).toHaveBeenCalled();
  });

  it('filters exams by selected specialty and shows exam config from API', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Urgencias' }));
    await waitFor(() => expect(screen.queryByText('Simulacro Pediatria')).toBeNull());
    fireEvent.click(screen.getByText('Simulacro Urgencias'));

    expect(await screen.findByText('2 preguntas')).toBeTruthy();
    expect(screen.getAllByText('30 min').length).toBeGreaterThan(0);
    expect(screen.getByText('60')).toBeTruthy();
  });

  it('starts a user_exam and navigates to the exam session', async () => {
    renderPage();

    fireEvent.click(await screen.findByText('Simulacro Urgencias'));
    fireEvent.click(screen.getByRole('button', { name: /Comenzar Simulacro/i }));

    await waitFor(() => expect(UserExamService.startExam).toHaveBeenCalledWith(10));
    expect(await screen.findByTestId('session-route')).toHaveTextContent('55');
  });

  it('shows upcoming/empty state when there are no exams', async () => {
    ExamService.getExams.mockResolvedValueOnce({ data: [] });
    renderPage();

    expect(await screen.findByText('No hay simulacros disponibles. Próximamente.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).toBeDisabled();
  });

  it('shows error state when exams fail and no mock exams', async () => {
    ExamService.getExams.mockRejectedValueOnce(new Error('403'));
    renderPage();

    expect(await screen.findByText('No se pudieron cargar los simulacros disponibles.')).toBeTruthy();
    expect(screen.queryByText('Simulacro Urgencias')).toBeNull();
    expect(screen.queryByText('Simulacro Pediatria')).toBeNull();
  });
  it('disables exams without questions and never selects or starts them', async () => {
    const emptyExam = { id: 12, name: 'Simulacro Vacío', category_id: 1, time_limit: 30, passing_score: 60, exam_questions: [] };
    ExamService.getExams.mockResolvedValueOnce({ data: [...mockExams, emptyExam] });
    renderPage();

    const emptyName = await screen.findByText('Simulacro Vacío');
    const emptyButton = emptyName.closest('button');
    expect(emptyButton).toBeTruthy();
    expect(emptyButton.disabled).toBe(true);
    expect(emptyButton.textContent).toContain('0 preguntas');
    expect(emptyButton.textContent).toMatch(/En preparación|sin preguntas/i);
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).toBeDisabled();

    fireEvent.click(emptyButton);
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).toBeDisabled();
    expect(UserExamService.startExam).not.toHaveBeenCalled();
  });

  it.each([
    ['solo questions_count positivo', { id: 20, name: 'Solo conteo 3', category_id: 1, questions_count: 3 }, '3 preguntas'],
    ['exam_questions null con questions_count positivo', { id: 21, name: 'Array null con conteo 2', category_id: 1, exam_questions: null, questions_count: 2 }, '2 preguntas'],
    ['sin datos de conteo', { id: 22, name: 'Sin conteo', category_id: 1 }, /por confirmar/i],
    ['questions_count NaN', { id: 23, name: 'Conteo NaN', category_id: 1, questions_count: Number.NaN }, /por confirmar/i],
    ['questions_count negativo', { id: 24, name: 'Conteo negativo', category_id: 1, questions_count: -1 }, /por confirmar/i],
  ])('keeps %s selectable and does not treat unknown counts as empty', async (_label, exam, expectedText) => {
    ExamService.getExams.mockResolvedValueOnce({ data: [exam] });
    renderPage();

    const examButton = (await screen.findByText(exam.name)).closest('button');
    expect(examButton).toBeTruthy();
    expect(examButton.disabled).toBe(false);
    expect(examButton.textContent).toMatch(expectedText);

    fireEvent.click(examButton);
    expect(examButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).not.toBeDisabled();
  });

  it('prevents starting an unknown-count exam client-side and lets the server decide', async () => {
    ExamService.getExams.mockResolvedValueOnce({
      data: [{ id: 30, name: 'Examen con conteo externo', category_id: 1, questions_count: 3 }],
    });
    renderPage();

    fireEvent.click(await screen.findByText('Examen con conteo externo'));
    const start = screen.getByRole('button', { name: /Comenzar Simulacro/i });
    expect(start).not.toBeDisabled();
    fireEvent.click(start);
    await waitFor(() => expect(UserExamService.startExam).toHaveBeenCalledWith(30));
  });

  it.each([
    ['array vacío prevalece sobre questions_count', { id: 25, name: 'Vacío explícito', category_id: 1, exam_questions: [], questions_count: 3 }],
    ['questions_count cero sin array', { id: 26, name: 'Cero explícito', category_id: 1, questions_count: 0 }],
  ])('disables explicitly empty exam: %s', async (_label, exam) => {
    ExamService.getExams.mockResolvedValueOnce({ data: [exam] });
    renderPage();

    const examButton = (await screen.findByText(exam.name)).closest('button');
    expect(examButton.disabled).toBe(true);
    expect(examButton.textContent).toContain('0 preguntas');
    expect(examButton.textContent).toMatch(/En preparación|sin preguntas/i);
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).toBeDisabled();
  });

  it('clears selection, pressed state and summary when a refresh makes the selected exam explicitly empty', async () => {
    ExamService.getExams.mockResolvedValueOnce({ data: [mockExams[0]] });
    renderPage();

    const examName = await screen.findByText('Simulacro Urgencias');
    fireEvent.click(examName);
    expect(examName.closest('button')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).not.toBeDisabled();

    ExamService.getExams.mockResolvedValueOnce({
      data: [{ ...mockExams[0], exam_questions: [], questions_count: 0 }],
    });
    fireEvent.click(screen.getByRole('button', { name: /Actualizar simulacros/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).toBeDisabled();
    });
    const refreshedExam = screen.getByText('Simulacro Urgencias').closest('button');
    expect(refreshedExam).toBeDisabled();
    expect(refreshedExam).toHaveAttribute('aria-pressed', 'false');
    expect(refreshedExam.textContent).toMatch(/En preparación|sin preguntas/i);
    expect(screen.getByText('Elige un simulacro disponible para comenzar')).toBeTruthy();
    expect(UserExamService.startExam).not.toHaveBeenCalled();
  });

  it('does not start an exam while a manual refresh is still loading', async () => {
    ExamService.getExams.mockResolvedValueOnce({ data: [mockExams[0]] });
    renderPage();

    fireEvent.click(await screen.findByText('Simulacro Urgencias'));
    const start = screen.getByRole('button', { name: /Comenzar Simulacro/i });
    expect(start).not.toBeDisabled();

    let resolveRefresh;
    const pendingRefresh = new Promise((resolve) => {
      resolveRefresh = resolve;
    });
    ExamService.getExams.mockReturnValueOnce(pendingRefresh);
    fireEvent.click(screen.getByRole('button', { name: /Actualizar simulacros/i }));

    expect(await screen.findByText('Cargando simulacros…')).toBeTruthy();
    const startWhileLoading = screen.getByRole('button', { name: /Comenzar Simulacro/i });
    expect(startWhileLoading).toBeDisabled();
    fireEvent.click(startWhileLoading);
    expect(UserExamService.startExam).not.toHaveBeenCalled();

    resolveRefresh({ data: [mockExams[0]] });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).not.toBeDisabled();
    });
    expect(UserExamService.startExam).not.toHaveBeenCalled();
  });

  it('shows the approved empty state for an exam without questions with a real alternative', async () => {
    const emptyExam = { id: 12, name: 'Examen perron', category_id: 1, exam_questions: [], questions_count: 0 };
    ExamService.getExams.mockResolvedValueOnce({ data: [emptyExam] });
    renderPage();

    const emptyExamName = await screen.findByText('Examen perron');
    const emptyExamCard = emptyExamName.closest('button');
    expect(emptyExamCard).toBeTruthy();
    expect(emptyExamCard).toBeDisabled();
    expect(emptyExamCard.textContent).toContain('0 preguntas');
    expect(emptyExamCard.textContent).toContain('En preparación');
    expect(emptyExamCard.textContent).toContain('Este examen aún no tiene preguntas cargadas.');

    expect(screen.getByText('Elige un simulacro disponible para comenzar')).toBeTruthy();
    expect(screen.getByText('Se habilitará cuando el examen tenga preguntas')).toBeTruthy();
    expect(screen.queryByText('Configuración del Simulacro')).toBeNull();
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).toBeDisabled();
    expect(screen.getByRole('link', { name: /Mientras tanto, repasa flashcards/i }).getAttribute('href')).toBe('/flashcards/repaso');
    expect(UserExamService.startExam).not.toHaveBeenCalled();
  });

  it('shows Todas as the default specialty chip and restores all exams when clicked', async () => {
    ExamService.getExams.mockResolvedValueOnce({ data: [mockExams[0]] });
    renderPage();

    const allChip = await screen.findByRole('button', { name: 'Todas' });
    expect(allChip).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(await screen.findByRole('button', { name: 'Urgencias' }));
    expect(screen.getByRole('button', { name: 'Urgencias' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByText('Simulacro Urgencias'));
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Todas' }));
    expect(screen.getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).toBeDisabled();
  });

  it('shows a selectable exam with questions in the Resumen card and keeps passing score', async () => {
    ExamService.getExams.mockResolvedValueOnce({ data: [mockExams[0]] });
    renderPage();

    fireEvent.click(await screen.findByText('Simulacro Urgencias'));
    expect(screen.getByText('Puntaje mínimo')).toBeTruthy();
    expect(screen.getByText('60')).toBeTruthy();
    expect(screen.queryByText('Elige un simulacro disponible para comenzar')).toBeNull();
    expect(screen.getByText('Simulacro')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).not.toBeDisabled();
  });

});
