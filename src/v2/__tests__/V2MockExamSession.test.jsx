import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Switch } from 'react-router-dom';
import V2MockExamSession from '../pages/V2MockExamSession';
import UserExamService from '../../services/UserExamService';

vi.mock('../../services/UserExamService', () => ({
  default: {
    getUserExam: vi.fn(),
    saveProgress: vi.fn(),
    completeExam: vi.fn(),
  },
}));
vi.mock('../../modules/Auth', () => ({
  default: { getUserInfo: vi.fn(() => ({ id: 7, name: 'E2E Player' })) },
}));

const mockUserExam = {
  id: 55,
  status: 'in_progress',
  remaining_seconds: 1800,
  draft_answers: {},
  flagged_question_ids: [],
  current_question_index: 0,
  elapsed_seconds: 0,
  exam: {
    id: 10,
    name: 'Simulacro Urgencias',
    time_limit: 30,
    category: { id: 1, name: 'Urgencias' },
    exam_questions: [
      { id: 101, position: 1, points: 1, question: { id: 1, text: '¿Pregunta 1?', answers: [{ id: 11, text: 'Respuesta A' }, { id: 12, text: 'Respuesta B' }] } },
      { id: 102, position: 2, points: 2, question: { id: 2, text: '¿Pregunta 2?', answers: [{ id: 21, text: 'Respuesta C' }, { id: 22, text: 'Respuesta D' }] } },
    ],
  },
};

const renderPage = (initialEntry = '/simulacro/sesion/55') => render(
  <MemoryRouter initialEntries={[initialEntry]}>
    <Switch>
      <Route path='/simulacro/sesion/:id' component={V2MockExamSession} />
      <Route path='/dashboard' render={() => <div data-testid='dashboard-route'>Dashboard</div>} />
      <Route
        path='/simulacro/resumen'
        render={({ location }) => <div data-testid='summary-route'>{JSON.stringify(location.state)}</div>}
      />
    </Switch>
  </MemoryRouter>
);

describe('V2MockExamSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    UserExamService.getUserExam.mockResolvedValue({ data: mockUserExam });
    UserExamService.saveProgress.mockResolvedValue({ data: { remaining_seconds: 1795 } });
    UserExamService.completeExam.mockResolvedValue({
      data: {
        score: 3,
        max_score: 3,
        correct_answers_count: 2,
        incorrect_answers_count: 0,
        user_exam: { id: 55, score: 3, elapsed_seconds: 25 },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads and displays the exam questions, countdown timer, and navigator from the API', async () => {
    renderPage();

    expect(await screen.findByText('¿Pregunta 1?')).toBeTruthy();
    expect(screen.getByText('Respuesta A')).toBeTruthy();
    expect(screen.getByTestId('mock-exam-timer')).toHaveTextContent('30:00');
    expect(screen.getByText(/Navegador de preguntas/i)).toBeTruthy();
  });

  it('hydrates saved answers, flags, current index, and remaining time from server on reload', async () => {
    UserExamService.getUserExam.mockResolvedValueOnce({
      data: {
        ...mockUserExam,
        draft_answers: { '101': 11 },
        flagged_question_ids: [102],
        current_question_index: 1,
        remaining_seconds: 245,
      },
    });

    renderPage();

    expect(await screen.findByText('¿Pregunta 2?')).toBeTruthy();
    expect(screen.getByTestId('mock-exam-timer')).toHaveTextContent('04:05');
    expect(screen.getByRole('button', { name: /Marcar para revisar/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Guardado en servidor/i)).toBeTruthy();
  });

  it('allows skipping unanswered questions, flagging, filtering in navigator, and auto-saving progress', async () => {
    renderPage();
    await screen.findByText('¿Pregunta 1?');

    // Siguiente is enabled even without selecting an answer
    const nextButton = screen.getByRole('button', { name: /Siguiente/i });
    expect(nextButton).not.toBeDisabled();

    // Flag question 1
    fireEvent.click(screen.getByRole('button', { name: /Marcar para revisar/i }));
    await waitFor(() => {
      expect(UserExamService.saveProgress).toHaveBeenCalledWith('55', expect.objectContaining({
        flagged_question_ids: [101],
        current_question_index: 0,
      }));
    });

    // Skip to question 2 without answering question 1
    fireEvent.click(nextButton);
    expect(await screen.findByText('¿Pregunta 2?')).toBeTruthy();

    // Filter navigator to "Marcadas" -> only question 1 appears
    fireEvent.click(screen.getByRole('tab', { name: 'Marcadas' }));
    const flaggedJumpBtn = screen.getByRole('button', { name: /Ir a pregunta 1/i });
    expect(flaggedJumpBtn).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ir a pregunta 2/i })).toBeNull();

    // Jump back to question 1
    fireEvent.click(flaggedJumpBtn);
    expect(await screen.findByText('¿Pregunta 1?')).toBeTruthy();
  });

  it('answers all questions, completes the user_exam and navigates to summary with correctAnswers and userExamId', async () => {
    renderPage();
    await screen.findByText('¿Pregunta 1?');

    fireEvent.click(screen.getByRole('radio', { name: /Opción A: Respuesta A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));

    expect(await screen.findByText('¿Pregunta 2?')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Opción B: Respuesta D/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Finalizar Simulacro/i })[0]);

    await waitFor(() => {
      expect(UserExamService.completeExam).toHaveBeenCalledWith('55', [
        { exam_question_id: 101, answer_id: 11 },
        { exam_question_id: 102, answer_id: 22 },
      ]);
    });
    const summary = await screen.findByTestId('summary-route');
    expect(summary.textContent).toContain('"score":3');
    expect(summary.textContent).toContain('"maxScore":3');
    expect(summary.textContent).toContain('"totalQuestions":2');
    expect(summary.textContent).toContain('"correctAnswers":2');
    expect(summary.textContent).toContain('"userExamId":55');
  });

  it('shows warning dialog when finishing with unanswered questions and submits on confirmation', async () => {
    renderPage();
    await screen.findByText('¿Pregunta 1?');

    fireEvent.click(screen.getByRole('radio', { name: /Opción A: Respuesta A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Finalizar Simulacro/i }));

    expect(await screen.findByText(/¿Finalizar simulacro con preguntas pendientes\?/i)).toBeTruthy();
    expect(UserExamService.completeExam).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Finalizar de todas formas/i }));
    await waitFor(() => {
      expect(UserExamService.completeExam).toHaveBeenCalledWith('55', [
        { exam_question_id: 101, answer_id: 11 },
      ]);
    });
  });

  it('guards Salir with a confirmation dialog before leaving', async () => {
    renderPage();
    await screen.findByText('¿Pregunta 1?');

    fireEvent.click(screen.getByRole('button', { name: /Salir/i }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByText('¿Salir del simulacro?')).toBeTruthy();

    // Continuing keeps the student in the exam
    fireEvent.click(screen.getByRole('button', { name: /Continuar simulacro/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('¿Pregunta 1?')).toBeTruthy();

    // Confirming exits safely to dashboard
    fireEvent.click(screen.getByRole('button', { name: /Salir/i }));
    fireEvent.click(screen.getByRole('button', { name: /Salir al inicio/i }));
    expect(await screen.findByTestId('dashboard-route')).toBeTruthy();
  });

  it('supports keyboard shortcuts for selecting options, navigating, flagging, and exiting', async () => {
    renderPage();
    await screen.findByText('¿Pregunta 1?');

    fireEvent.keyDown(window, { key: '1' });
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /Opción A: Respuesta A/i })).toHaveAttribute('aria-checked', 'true');
    });

    fireEvent.keyDown(window, { key: 'm' });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Marcar para revisar/i })).toHaveAttribute('aria-pressed', 'true');
    });

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(await screen.findByText('¿Pregunta 2?')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(await screen.findByText('¿Pregunta 1?')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(await screen.findByText('¿Salir del simulacro?')).toBeTruthy();
  });

  it('auto-submits when countdown reaches zero', async () => {
    vi.useFakeTimers();
    UserExamService.getUserExam.mockResolvedValueOnce({
      data: { ...mockUserExam, remaining_seconds: 2 },
    });

    renderPage();

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('¿Pregunta 1?')).toBeTruthy();
    expect(screen.getByTestId('mock-exam-timer')).toHaveTextContent('00:02');

    await act(async () => {
      vi.advanceTimersByTime(3000);
      await Promise.resolve();
    });

    expect(UserExamService.completeExam).toHaveBeenCalledTimes(1);
  });

  it('shows completed score summary and question-by-question error review for a completed exam', async () => {
    UserExamService.getUserExam.mockResolvedValueOnce({
      data: {
        ...mockUserExam,
        status: 'completed',
        score: 1,
        max_score: 3,
        correct_answers_count: 1,
        incorrect_answers_count: 1,
        results: [
          {
            exam_question_id: 101,
            position: 1,
            question_text: '¿Pregunta 1?',
            selected_answer_text: 'Respuesta A',
            correct_answer_text: 'Respuesta A',
            is_correct: true,
            unanswered: false,
            points: 1,
            explanation: 'Explicación 1',
          },
          {
            exam_question_id: 102,
            position: 2,
            question_text: '¿Pregunta 2?',
            selected_answer_text: 'Respuesta C',
            correct_answer_text: 'Respuesta D',
            is_correct: false,
            unanswered: false,
            points: 2,
            explanation: 'Explicación médica de la pregunta 2',
          },
        ],
      },
    });
    renderPage();

    expect(await screen.findByText(/Simulacro completado/i)).toBeTruthy();
    expect(screen.getByText('1/3')).toBeTruthy();
    // Defaults to "Solo errores" so missed question 2 is shown with explanation
    expect(screen.getByText('¿Pregunta 2?')).toBeTruthy();
    expect(screen.getByText('Respuesta D')).toBeTruthy();
    expect(screen.getByText('Explicación médica de la pregunta 2')).toBeTruthy();
    expect(screen.queryByText('¿Pregunta 1?')).toBeNull();

    // Switching to "Todas" reveals all questions
    fireEvent.click(screen.getByRole('tab', { name: /Todas \(2\)/i }));
    expect(screen.getByText('¿Pregunta 1?')).toBeTruthy();
  });

  it('shows error state and retries', async () => {
    UserExamService.getUserExam.mockRejectedValueOnce(new Error('Network error'));
    renderPage();

    expect(await screen.findByText('No se pudo cargar el simulacro')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('¿Pregunta 1?')).toBeTruthy();
    await waitFor(() => expect(UserExamService.getUserExam).toHaveBeenCalledTimes(2));
  });

  it('shows upcoming state when the exam has no questions', async () => {
    UserExamService.getUserExam.mockResolvedValueOnce({
      data: { ...mockUserExam, exam: { ...mockUserExam.exam, exam_questions: [] } },
    });
    renderPage();

    expect(await screen.findByText('Este simulacro no tiene preguntas. Próximamente.')).toBeTruthy();
  });
});
