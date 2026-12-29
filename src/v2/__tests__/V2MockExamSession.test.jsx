import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Switch } from 'react-router-dom';
import V2MockExamSession from '../pages/V2MockExamSession';
import UserExamService from '../../services/UserExamService';

vi.mock('../../services/UserExamService', () => ({
  default: { getUserExam: vi.fn(), completeExam: vi.fn() },
}));
vi.mock('../../modules/Auth', () => ({
  default: { getUserInfo: vi.fn(() => ({ id: 7, name: 'E2E Player' })) },
}));

const mockUserExam = {
  id: 55,
  status: 'in_progress',
  exam: {
    id: 10,
    name: 'Simulacro Urgencias',
    time_limit: 30,
    exam_questions: [
      { id: 101, position: 1, points: 1, question: { id: 1, text: '¿Pregunta 1?', answers: [{ id: 11, text: 'Respuesta A' }, { id: 12, text: 'Respuesta B' }] } },
      { id: 102, position: 2, points: 2, question: { id: 2, text: '¿Pregunta 2?', answers: [{ id: 21, text: 'Respuesta C' }, { id: 22, text: 'Respuesta D' }] } },
    ],
  },
};

const renderPage = () => render(
  <MemoryRouter initialEntries={['/simulacro/sesion/55']}>
    <Switch>
      <Route path='/simulacro/sesion/:id' component={V2MockExamSession} />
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
    UserExamService.completeExam.mockResolvedValue({ data: { score: 3, user_exam: { score: 3 } } });
  });

  it('loads and displays the exam questions from the API', async () => {
    renderPage();

    expect(await screen.findByText('¿Pregunta 1?')).toBeTruthy();
    expect(screen.getByText('Respuesta A')).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
    expect(screen.getByText('Límite: 30 min')).toBeTruthy();
  });

  it('answers all questions, completes the user_exam and navigates to summary', async () => {
    renderPage();
    await screen.findByText('¿Pregunta 1?');

    const nextButton = screen.getByRole('button', { name: /Siguiente/i });
    expect(nextButton).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Opción A: Respuesta A/i }));
    expect(nextButton).not.toBeDisabled();
    fireEvent.click(nextButton);

    expect(await screen.findByText('¿Pregunta 2?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Opción B: Respuesta D/i }));
    fireEvent.click(screen.getByRole('button', { name: /Finalizar Simulacro/i }));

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
  });

  it('shows completed state for an already completed exam', async () => {
    UserExamService.getUserExam.mockResolvedValueOnce({ data: { ...mockUserExam, status: 'completed' } });
    renderPage();

    expect(await screen.findByText('Este simulacro ya fue completado')).toBeTruthy();
  });

  it('shows error state and retries', async () => {
    UserExamService.getUserExam.mockRejectedValueOnce(new Error('Network error'));
    renderPage();

    expect(await screen.findByText('No se pudo cargar el simulacro')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('¿Pregunta 1?')).toBeTruthy();
    await waitFor(() => expect(UserExamService.getUserExam).toHaveBeenCalledTimes(2));
  });

  it('shows neutral empty state when the exam has no questions', async () => {
    UserExamService.getUserExam.mockResolvedValueOnce({
      data: { ...mockUserExam, exam: { ...mockUserExam.exam, exam_questions: [] } },
    });
    renderPage();

    expect(await screen.findByText('Este simulacro aún no tiene preguntas disponibles.')).toBeTruthy();
    expect(screen.queryByText(/Próximamente/i)).toBeNull();
  });
});
