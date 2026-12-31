import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Switch, useParams } from 'react-router-dom';
import V2MockExamSession from '../pages/V2MockExamSession';
import UserExamService from '../../services/UserExamService';

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useParams: vi.fn((...args) => actual.useParams(...args)),
  };
});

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

  it('renders clinical vignette and zoomable image when clinical_case is present and omits it for standalone questions', async () => {
    const examWithCases = {
      ...mockUserExam,
      exam: {
        ...mockUserExam.exam,
        exam_questions: [
          {
            id: 201,
            position: 1,
            points: 1,
            question: {
              id: 11,
              text: '¿Cuál es el diagnóstico más probable?',
              clinical_case: {
                id: 99,
                name: 'Neumonía adquirida en la comunidad',
                description: 'Paciente masculino de 64 años con fiebre y tos productiva.',
                image_url: 'https://api.example.com/rails/active_storage/blobs/rx-torax.png',
              },
              answers: [
                { id: 111, text: 'Bronquitis aguda viral' },
                { id: 112, text: 'Neumonía por S. pneumoniae' },
              ],
            },
          },
          {
            id: 202,
            position: 2,
            points: 1,
            question: {
              id: 12,
              text: '¿Pregunta independiente sin caso?',
              clinical_case: null,
              answers: [
                { id: 211, text: 'Opción 1' },
                { id: 212, text: 'Opción 2' },
              ],
            },
          },
        ],
      },
    };
    UserExamService.getUserExam.mockResolvedValueOnce({ data: examWithCases });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Neumonía adquirida en la comunidad' })).toBeTruthy();
    expect(screen.getByText('Paciente masculino de 64 años con fiebre y tos productiva.')).toBeTruthy();
    const img = screen.getByRole('img', { name: 'Imagen clínica: Neumonía adquirida en la comunidad' });
    expect(img).toHaveAttribute('src', 'https://api.example.com/rails/active_storage/blobs/rx-torax.png');

    // Open and close zoom lightbox
    fireEvent.click(screen.getByRole('button', { name: /Ampliar imagen/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    // Advance to standalone question without clinical_case
    fireEvent.click(screen.getByRole('button', { name: /Opción B: Neumonía por S\. pneumoniae/i }));
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));

    expect(await screen.findByText('¿Pregunta independiente sin caso?')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Neumonía adquirida en la comunidad' })).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('button', { name: /Salir/i })).toBeTruthy();
  });

  it('keeps timer stopped during loading and completed states, ticks without root re-renders when active, and sends elapsed seconds to summary', async () => {
    vi.useFakeTimers();
    try {
      let resolveExam;
      UserExamService.getUserExam.mockImplementationOnce(
        () => new Promise((resolve) => {
          resolveExam = resolve;
        })
      );

      renderPage();
      expect(screen.getByText('Cargando simulacro...')).toBeInTheDocument();

      // Advance 5s while loading: no timer should run or accumulate time
      const rendersWhileLoadingBefore = useParams.mock.calls.length;
      for (let i = 0; i < 5; i += 1) {
        act(() => {
          vi.advanceTimersByTime(1000);
        });
      }
      expect(useParams.mock.calls.length - rendersWhileLoadingBefore).toBe(0);

      await act(async () => {
        resolveExam({ data: mockUserExam });
        await Promise.resolve();
      });

      expect(screen.getByText('¿Pregunta 1?')).toBeInTheDocument();
      expect(screen.getByText('00:00')).toBeInTheDocument();

      // Advance 10s while active: timer displays 00:10 with 0 root re-renders
      const rendersBeforeTicks = useParams.mock.calls.length;
      for (let i = 0; i < 10; i += 1) {
        act(() => {
          vi.advanceTimersByTime(1000);
        });
      }

      expect(screen.getByText('00:10')).toBeInTheDocument();
      expect(useParams.mock.calls.length - rendersBeforeTicks).toBe(0);

      // Complete all questions and finish
      fireEvent.click(screen.getByRole('button', { name: /Opción A: Respuesta A/i }));
      fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));
      fireEvent.click(screen.getByRole('button', { name: /Opción B: Respuesta D/i }));

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Finalizar Simulacro/i }));
        await Promise.resolve();
      });

      const summary = screen.getByTestId('summary-route');
      const summaryState = JSON.parse(summary.textContent);
      expect(summaryState).toMatchObject({
        totalQuestions: 2,
        score: 3,
        maxScore: 3,
        timeElapsed: 10,
        userId: 7,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not run a timer interval or re-render when the mock exam is already completed', async () => {
    vi.useFakeTimers();
    try {
      UserExamService.getUserExam.mockResolvedValueOnce({
        data: { ...mockUserExam, status: 'completed' },
      });
      renderPage();

      await act(async () => {
        await Promise.resolve();
      });

      expect(screen.getByText('Este simulacro ya fue completado')).toBeInTheDocument();
      const rendersBeforeTicks = useParams.mock.calls.length;

      for (let i = 0; i < 10; i += 1) {
        act(() => {
          vi.advanceTimersByTime(1000);
        });
      }

      expect(useParams.mock.calls.length - rendersBeforeTicks).toBe(0);
      expect(screen.queryByText('00:10')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
