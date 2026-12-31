import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Router, Route, useParams } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2Examen from '../pages/V2Examen';
import { V2FeedbackProvider } from '../components/V2FeedbackProvider';
import ExamService from '../../services/ExamService';
import Auth from '../../modules/Auth';

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useParams: vi.fn((...args) => actual.useParams(...args)),
  };
});

// Mock services
vi.mock('../../services/ExamService', () => ({
  default: {
    NO_CLINICAL_CASES_MESSAGE: 'No clinical cases available',
    getCaso: vi.fn(),
    loadRandomCaso: vi.fn(),
    sendAnswers: vi.fn()
  }
}));

vi.mock('../../modules/Auth', () => ({
  default: {
    getUserInfo: vi.fn(() => ({ name: 'García', id: 1 }))
  }
}));

const mockCaso = {
  id: 1,
  name: 'Caso Clínico #100',
  description: 'Paciente masculino de 50 años con dolor torácico.',
  questions: [
    {
      id: 11,
      text: '¿Cuál es el primer paso?',
      answers: [
        { id: 101, text: 'ECG', is_correct: true, description: 'El ECG es fundamental en el dolor torácico.' },
        { id: 102, text: 'Radiografía', is_correct: false, description: '' }
      ]
    }
  ]
};

describe('V2Examen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.getCaso.mockResolvedValue({ data: mockCaso });
    ExamService.sendAnswers.mockResolvedValue({ data: { success: true } });
  });

  it('renders loading state initially', () => {
    ExamService.getCaso.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    expect(screen.getByText('Cargando caso...')).toBeDefined();
  });

  it('renders case text after loading', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Use findBy for robust async handling
    const caseHeader = await screen.findByText('Caso Clínico #100');
    expect(caseHeader).toBeDefined();
  });

  it('displays question text', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    const questionText = await screen.findByText('¿Cuál es el primer paso?');
    expect(questionText).toBeDefined();
  });

  it('displays answer options', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Find both answer options
    const ecgOption = await screen.findByText('ECG');
    const xrayOption = await screen.findByText('Radiografía');
    expect(ecgOption).toBeDefined();
    expect(xrayOption).toBeDefined();
  });

  it('allows selecting an answer', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Wait for the case to load
    await screen.findByText('ECG');
    
    // Click on the ECG option (Option A) - aria-label uses lowercase
    const ecgButton = await screen.findByRole('button', { name: /Opción A/i });
    fireEvent.click(ecgButton);
    
    // Confirm button should be enabled after selection - aria-label is 'Confirmar respuesta'
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar respuesta/i });
    expect(confirmBtn).not.toBeDisabled();
  });

  it('allows selecting an answer using keyboard shortcut', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');

    // Simulate pressing '1'
    fireEvent.keyDown(window, { key: '1' });

    // Confirm button should be enabled
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar respuesta/i });
    await waitFor(() => expect(confirmBtn).not.toBeDisabled());
  });

  it('allows selecting an answer using alpha keyboard shortcut', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');

    // Simulate pressing 'a'
    fireEvent.keyDown(window, { key: 'a' });

    // Confirm button should be enabled
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar respuesta/i });
    await waitFor(() => expect(confirmBtn).not.toBeDisabled());
  });

  it('allows submitting an answer using Enter key', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');

    // Select answer
    fireEvent.keyDown(window, { key: '1' });

    // Wait for the selection to be committed: the Enter handler reads
    // selectedAnswers from state, which React updates asynchronously.
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar respuesta/i });
    await waitFor(() => expect(confirmBtn).not.toBeDisabled());

    // Simulate pressing 'Enter'
    fireEvent.keyDown(window, { key: 'Enter' });

    // Check feedback appears
    await waitFor(() => {
      expect(screen.getAllByText('+50 XP').length).toBeGreaterThan(0);
    });
  });

  it('does not exit to dashboard when Escape key is pressed', async () => {
    const history = createMemoryHistory({ initialEntries: ['/caso/1'] });
    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Examen />
        </V2FeedbackProvider>
      </Router>
    );

    await screen.findByText('ECG');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(history.location.pathname).toBe('/caso/1');

    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(history.location.pathname).toBe('/caso/1');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ignores keyboard shortcuts when dispatched from INPUT or TEXTAREA elements', async () => {
    const history = createMemoryHistory({ initialEntries: ['/caso/1'] });
    render(
      <Router history={history}>
        <V2Examen />
      </Router>
    );

    await screen.findByText('ECG');

    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    document.body.appendChild(input);
    document.body.appendChild(textarea);

    try {
      fireEvent.keyDown(input, { key: '1' });
      fireEvent.keyDown(input, { key: 'Escape' });
      fireEvent.keyDown(textarea, { key: 'a' });
      fireEvent.keyDown(textarea, { key: 'Escape' });

      const confirmBtn = screen.getByRole('button', { name: /Confirmar respuesta/i });
      expect(confirmBtn).toBeDisabled();
      expect(history.location.pathname).toBe('/caso/1');
    } finally {
      input.remove();
      textarea.remove();
    }
  });

  it('shows feedback after submitting answer', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Wait for the case to load
    await screen.findByText('ECG');
    
    // Select answer
    const ecgButton = await screen.findByRole('button', { name: /Opción A/i });
    fireEvent.click(ecgButton);
    
    // Submit - use lowercase in aria-label
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar respuesta/i });
    fireEvent.click(confirmBtn);
    
    // Check feedback appears - XP indicator should show
    await waitFor(() => {
      expect(screen.getAllByText('+50 XP').length).toBeGreaterThan(0);
    });
    
    // Medical pearl should also appear
    const pearl = await screen.findByText('Perla Médica');
    expect(pearl).toBeDefined();
  });

  it('displays timer that starts at 00:00', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Wait for timer to appear - it starts at 00:00
    const timer = await screen.findByText('00:00');
    expect(timer).toBeDefined();
  });

  it('displays exit button without Escape shortcut hint', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    const exitBtn = await screen.findByRole('button', { name: 'Salir de la sesión' });
    expect(exitBtn).toBeDefined();
    expect(exitBtn.getAttribute('title')).toBeNull();
    expect(exitBtn.textContent).not.toContain('[Esc]');
  });

  it('exits immediately to dashboard when clicking Salir without progress in aprendizaje mode', async () => {
    const history = createMemoryHistory({ initialEntries: ['/caso/1'] });
    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Examen />
        </V2FeedbackProvider>
      </Router>
    );

    await screen.findByText('ECG');
    fireEvent.click(screen.getByRole('button', { name: 'Salir de la sesión' }));

    await waitFor(() => {
      expect(history.location.pathname).toBe('/dashboard');
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('confirms before exiting when progress exists, suppresses shortcuts while open, and navigates on confirm', async () => {
    const history = createMemoryHistory({ initialEntries: ['/caso/1'] });
    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Examen />
        </V2FeedbackProvider>
      </Router>
    );

    await screen.findByText('ECG');
    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));

    const exitBtn = screen.getByRole('button', { name: 'Salir de la sesión' });
    fireEvent.click(exitBtn);
    fireEvent.click(exitBtn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('¿Salir de la sesión?');
    expect(dialog).toHaveTextContent('Perderás el progreso del caso actual si sales ahora.');

    // Shortcuts should be suppressed while the confirmation dialog is open
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(ExamService.sendAnswers).not.toHaveBeenCalled();

    // Canceling keeps the student in the case
    fireEvent.click(screen.getByRole('button', { name: 'Seguir practicando' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(history.location.pathname).toBe('/caso/1');

    // Confirming navigates to /dashboard
    fireEvent.click(screen.getByRole('button', { name: 'Salir de la sesión' }));
    await screen.findByRole('dialog');
    const confirmExitButtons = screen.getAllByRole('button', { name: 'Salir de la sesión' });
    fireEvent.click(confirmExitButtons[confirmExitButtons.length - 1]);

    await waitFor(() => {
      expect(history.location.pathname).toBe('/dashboard');
    });
  });

  it('confirms before exiting in simulacro mode even without selecting an answer', async () => {
    const history = createMemoryHistory({ initialEntries: ['/caso/1?modo=simulacro'] });
    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Examen />
        </V2FeedbackProvider>
      </Router>
    );

    await screen.findByText('ECG');
    fireEvent.click(screen.getByRole('button', { name: 'Salir de la sesión' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('¿Salir de la sesión?');
    const confirmExitButtons = screen.getAllByRole('button', { name: 'Salir de la sesión' });
    fireEvent.click(confirmExitButtons[confirmExitButtons.length - 1]);

    await waitFor(() => {
      expect(history.location.pathname).toBe('/dashboard');
    });
  });

  it('pauses the timer while exit confirmation dialog is open and resumes on cancel', async () => {
    vi.useFakeTimers();
    try {
      const history = createMemoryHistory({ initialEntries: ['/caso/1'] });
      render(
        <Router history={history}>
          <V2FeedbackProvider>
            <V2Examen />
          </V2FeedbackProvider>
        </Router>
      );

      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByText('ECG')).toBeDefined();

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.getByText('00:02')).toBeDefined();

      fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
      fireEvent.click(screen.getByRole('button', { name: 'Salir de la sesión' }));

      expect(screen.getByRole('dialog')).toBeDefined();

      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.getByText('00:02')).toBeDefined();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Seguir practicando' }));
        await Promise.resolve();
      });
      expect(screen.queryByRole('dialog')).toBeNull();

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.getByText('00:04')).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('disables Salir and blocks exit confirmation while an answer submission is in flight in aprendizaje mode', async () => {
    vi.useFakeTimers();
    try {
      let resolveSubmit;
      ExamService.sendAnswers.mockImplementationOnce(
        () => new Promise((resolve) => {
          resolveSubmit = resolve;
        })
      );

      const history = createMemoryHistory({ initialEntries: ['/caso/1'] });
      render(
        <Router history={history}>
          <V2FeedbackProvider>
            <V2Examen />
          </V2FeedbackProvider>
        </Router>
      );

      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByText('ECG')).toBeDefined();

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.getByText('00:02')).toBeDefined();

      fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
      fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));

      const exitBtn = screen.getByRole('button', { name: 'Salir de la sesión' });
      expect(exitBtn).toBeDisabled();
      fireEvent.click(exitBtn);
      expect(screen.queryByRole('dialog')).toBeNull();

      await act(async () => {
        resolveSubmit({ data: { success: true } });
        await Promise.resolve();
      });

      expect(screen.getByText('Perla Médica')).toBeDefined();
      expect(exitBtn).not.toBeDisabled();

      // Timer should remain stopped while viewing feedback, even if exit dialog is opened and canceled
      fireEvent.click(exitBtn);
      expect(screen.getByRole('dialog')).toBeDefined();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Seguir practicando' }));
        await Promise.resolve();
      });
      expect(screen.queryByRole('dialog')).toBeNull();

      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByText('00:02')).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('disables Salir while final simulacro submission is in flight so no stale exit dialog remains after navigating to summary', async () => {
    let resolveSubmit;
    ExamService.sendAnswers.mockImplementationOnce(
      () => new Promise((resolve) => {
        resolveSubmit = resolve;
      })
    );

    const history = createMemoryHistory({ initialEntries: ['/caso/1?modo=simulacro'] });
    render(
      <Router history={history}>
        <V2FeedbackProvider>
          <V2Examen />
        </V2FeedbackProvider>
      </Router>
    );

    await screen.findByText('ECG');
    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));

    const exitBtn = screen.getByRole('button', { name: 'Salir de la sesión' });
    expect(exitBtn).toBeDisabled();
    fireEvent.click(exitBtn);
    expect(screen.queryByRole('dialog')).toBeNull();

    await act(async () => {
      resolveSubmit({ data: { success: true } });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(history.location.pathname).toBe('/simulacro/resumen');
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows error state on API failure without demo case fallback', async () => {
    ExamService.getCaso.mockRejectedValueOnce(new Error('API Error'));

    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    expect(await screen.findByText('No se pudo cargar el caso')).toBeDefined();
    expect(screen.queryByText('Caso Clínico #124')).toBeNull();
    expect(screen.queryByText('Modo de demostración')).toBeNull();
  });

  it('shows an empty state without console.error when there are no published cases', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    ExamService.loadRandomCaso.mockRejectedValueOnce(new Error(ExamService.NO_CLINICAL_CASES_MESSAGE));

    render(
      <MemoryRouter initialEntries={['/caso/random']}>
        <Route path="/caso/:identificador">
          <V2Examen />
        </Route>
      </MemoryRouter>
    );

    expect(await screen.findByText('Aún no hay casos clínicos publicados')).toBeDefined();
    expect(screen.getByRole('status')).toHaveTextContent('Aún no hay casos clínicos publicados');
    expect(screen.queryByText('No se pudo cargar el caso')).toBeNull();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  it('sends user_answers with question_id and answer_id', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');
    fireEvent.click(await screen.findByRole('button', { name: /Opción A/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar respuesta/i }));

    await waitFor(() => {
      expect(ExamService.sendAnswers).toHaveBeenCalledWith({
        user_answers: [{ question_id: 11, answer_id: 101 }],
      });
    });
  });

  it('shows neutral explanation copy when the answer has no pearl description', async () => {
    ExamService.getCaso.mockResolvedValueOnce({
      data: {
        ...mockCaso,
        questions: [
          {
            ...mockCaso.questions[0],
            answers: [
              { id: 101, text: 'ECG', is_correct: true, description: '' },
              { id: 102, text: 'Radiografía', is_correct: false, description: '' },
            ],
          },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');
    fireEvent.click(await screen.findByRole('button', { name: /Opción A/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar respuesta/i }));

    await waitFor(() => {
      expect(screen.getByText('Perla Médica')).toBeDefined();
      expect(screen.getByText('Esta pregunta aún no cuenta con explicación clínica.')).toBeDefined();
      expect(screen.queryByText(/Próximamente/i)).toBeNull();
    });
  });

  it('shows session active indicator', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    const sessionIndicator = await screen.findByText('Sesión Activa');
    expect(sessionIndicator).toBeDefined();
  });

  it('displays progress indicator', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );
    
    // Progress indicator shows 1/1 for single question case
    await waitFor(() => {
      expect(screen.getByText('1/1')).toBeDefined();
    });
  });

  it('allows copying medical pearl to clipboard', async () => {
    // Mock clipboard
    const mockClipboard = {
      writeText: vi.fn().mockResolvedValue()
    };
    global.navigator.clipboard = mockClipboard;

    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    // Wait for case to load and answer it to show feedback (where pearl is)
    await screen.findByText('ECG');
    fireEvent.click(await screen.findByRole('button', { name: /Opción A/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar respuesta/i }));

    // Find and click copy pearl button
    const copyBtn = await screen.findByRole('button', { name: /Copiar perla médica/i });
    fireEvent.click(copyBtn);

    expect(mockClipboard.writeText).toHaveBeenCalledWith(mockCaso.questions[0].answers[0].description);
  });

  it('grades and shows feedback from the server response when case answers omit is_correct and description', async () => {
    const serverGradedCase = {
      id: 2,
      name: 'Caso sin solución previa',
      description: 'Descripción del caso.',
      questions: [
        {
          id: 21,
          text: '¿Pregunta sin claves?',
          answers: [
            { id: 201, text: 'Opción correcta' },
            { id: 202, text: 'Opción incorrecta' },
          ],
        },
      ],
    };
    ExamService.getCaso.mockResolvedValue({ data: serverGradedCase });
    ExamService.sendAnswers.mockResolvedValue({
      data: {
        results: [
          {
            question_id: 21,
            answer_id: 201,
            is_correct: true,
            explanation: 'Explicación de la respuesta elegida',
            correct_answer: { id: 201, text: 'Opción correcta', explanation: 'Perla desde el servidor' },
          },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={['/caso/2']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('¿Pregunta sin claves?');
    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));

    expect(await screen.findByText('Perla desde el servidor')).toBeTruthy();
    expect(screen.getByText('Correcto')).toBeTruthy();
    expect(screen.getByText('Respuesta correcta:')).toBeTruthy();
    expect(screen.getAllByText('+50 XP').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Opción A.*- Correcta/ })).toBeTruthy();
  });

  it('marks a wrong answer and shows the server correct answer and pearl', async () => {
    const serverGradedCase = {
      id: 3,
      name: 'Caso incorrecto',
      description: 'Descripción del caso.',
      questions: [
        {
          id: 31,
          text: '¿Cuál es correcta?',
          answers: [
            { id: 301, text: 'Respuesta correcta servidor' },
            { id: 302, text: 'Respuesta elegida' },
          ],
        },
      ],
    };
    ExamService.getCaso.mockResolvedValue({ data: serverGradedCase });
    ExamService.sendAnswers.mockResolvedValue({
      data: {
        results: [
          {
            question_id: 31,
            answer_id: 302,
            is_correct: false,
            explanation: 'La opción elegida no es la correcta',
            correct_answer: { id: 301, text: 'Respuesta correcta servidor', explanation: 'Perla correcta del servidor' },
          },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={['/caso/3']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('¿Cuál es correcta?');
    fireEvent.click(screen.getByRole('button', { name: /Opción B/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));

    expect(await screen.findByText('Perla correcta del servidor')).toBeTruthy();
    expect(screen.getByText('Incorrecto')).toBeTruthy();
    expect(screen.getAllByText('+10 XP').length).toBeGreaterThan(0);
    expect(screen.getByText('Respuesta correcta:')).toBeTruthy();
    expect(screen.getByText(/La opción elegida no es la correcta/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Opción A.*- Correcta/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Opción B.*- Incorrecta/ })).toBeTruthy();
  });

  it('keeps using is_correct from the case payload when the response has no results', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');
    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));

    expect(await screen.findByText('El ECG es fundamental en el dolor torácico.')).toBeTruthy();
    expect(screen.getAllByText('+50 XP').length).toBeGreaterThan(0);
  });

  it('does not grade or add XP when sending the answer fails, then retries successfully', async () => {
    const serverGradedCase = {
      id: 4,
      name: 'Caso con reintento',
      description: 'Descripción del caso.',
      questions: [
        {
          id: 41,
          text: '¿Pregunta con reintento?',
          answers: [
            { id: 411, text: 'A' },
            { id: 412, text: 'B' },
          ],
        },
      ],
    };
    ExamService.getCaso.mockResolvedValue({ data: serverGradedCase });
    ExamService.sendAnswers
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        data: {
          results: [
            {
              question_id: 41,
              answer_id: 411,
              is_correct: true,
              explanation: '',
              correct_answer: { id: 411, text: 'A', explanation: 'Perla tras reintento' },
            },
          ],
        },
      });

    render(
      <MemoryRouter initialEntries={['/caso/4']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('¿Pregunta con reintento?');
    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));

    expect(await screen.findByText(/No se pudo registrar tu respuesta/)).toBeTruthy();
    expect(screen.queryByText('Correcto')).toBeNull();
    expect(screen.queryByText('Perla tras reintento')).toBeNull();
    expect(screen.queryByText('+50 XP')).toBeNull();
    expect(screen.getByText('Reintentar')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Perla tras reintento')).toBeTruthy();
    expect(screen.getByText('Correcto')).toBeTruthy();
    expect(screen.queryByText(/No se pudo registrar tu respuesta/)).toBeNull();
    expect(ExamService.sendAnswers).toHaveBeenCalledTimes(2);
  });

  it('sends server-graded correct answers to the session summary', async () => {
    const history = createMemoryHistory({ initialEntries: ['/caso/22'] });
    const twoQuestionCase = {
      id: 22,
      name: 'Caso dos preguntas',
      description: 'Descripción.',
      questions: [
        {
          id: 31,
          text: 'Pregunta 1',
          answers: [{ id: 311, text: 'A1' }, { id: 312, text: 'B1' }],
        },
        {
          id: 32,
          text: 'Pregunta 2',
          answers: [{ id: 321, text: 'A2' }, { id: 322, text: 'B2' }],
        },
      ],
    };
    ExamService.getCaso.mockResolvedValue({ data: twoQuestionCase });
    ExamService.sendAnswers
      .mockResolvedValueOnce({
        data: {
          results: [
            { question_id: 31, answer_id: 311, is_correct: true, explanation: '', correct_answer: { id: 311, text: 'A1', explanation: 'Perla 1' } },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          results: [
            { question_id: 32, answer_id: 321, is_correct: false, explanation: 'fallo', correct_answer: { id: 322, text: 'B2', explanation: 'Perla 2' } },
          ],
        },
      });

    render(
      <Router history={history}>
        <V2Examen />
      </Router>
    );

    await screen.findByText('Pregunta 1');
    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));
    await screen.findByText('Perla 1');
    fireEvent.click(screen.getByRole('button', { name: /Siguiente pregunta/i }));

    await screen.findByText('Pregunta 2');
    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));
    await screen.findByText('Perla 2');
    fireEvent.click(screen.getByRole('button', { name: /Ver resumen de sesión/i }));

    expect(history.location.pathname).toBe('/simulacro/resumen');
    expect(history.location.state).toMatchObject({
      casoId: 22,
      totalQuestions: 2,
      correctAnswers: 1,
      xpEarned: 60,
    });
  });

  it('defers feedback in simulacro mode and navigates directly to /simulacro/resumen after the last question', async () => {
    const history = createMemoryHistory({ initialEntries: ['/caso/22?modo=simulacro'] });
    const twoQuestionCase = {
      id: 22,
      name: 'Caso simulacro',
      description: 'Descripción.',
      questions: [
        {
          id: 31,
          text: 'Pregunta simulacro 1',
          answers: [{ id: 311, text: 'A1' }, { id: 312, text: 'B1' }],
        },
        {
          id: 32,
          text: 'Pregunta simulacro 2',
          answers: [{ id: 321, text: 'A2' }, { id: 322, text: 'B2' }],
        },
      ],
    };
    ExamService.getCaso.mockResolvedValue({ data: twoQuestionCase });
    ExamService.sendAnswers
      .mockResolvedValueOnce({
        data: {
          results: [
            { question_id: 31, answer_id: 311, is_correct: true, explanation: '', correct_answer: { id: 311, text: 'A1', explanation: 'Perla 1' } },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          results: [
            { question_id: 32, answer_id: 322, is_correct: false, explanation: 'fallo', correct_answer: { id: 321, text: 'A2', explanation: 'Perla 2' } },
          ],
        },
      });

    render(
      <Router history={history}>
        <V2Examen />
      </Router>
    );

    await screen.findByText('Pregunta simulacro 1');
    expect(screen.getByText('Simulacro (Con tiempo)')).toBeTruthy();
    expect(screen.queryByText('+0 XP')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));

    await screen.findByText('Pregunta simulacro 2');
    expect(screen.queryByText('Perla Médica')).toBeNull();
    expect(screen.queryByText('Perla 1')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Opción B/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));

    await waitFor(() => expect(history.location.pathname).toBe('/simulacro/resumen'));
    expect(history.location.state).toMatchObject({
      casoId: 22,
      totalQuestions: 2,
      correctAnswers: 1,
      xpEarned: 60,
      modo: 'simulacro',
    });
  });

  it('ignores unknown modo query parameter and keeps aprendizaje feedback', async () => {
    render(
      <MemoryRouter initialEntries={['/caso/1?modo=invalid']}>
        <V2Examen />
      </MemoryRouter>
    );

    await screen.findByText('ECG');
    expect(screen.getByText('Aprendizaje')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));
    expect(await screen.findByText('Perla Médica')).toBeTruthy();
  });

  it('retries loading the case when Reintentar is clicked after a load failure', async () => {
    ExamService.getCaso
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ data: mockCaso });

    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <Route path="/caso/:identificador" component={V2Examen} />
      </MemoryRouter>
    );

    expect(await screen.findByText('No se pudo cargar el caso')).toBeDefined();
    const retryBtn = screen.getByRole('button', { name: /Reintentar/i });
    const homeBtn = screen.getByRole('button', { name: /Volver al Inicio/i });
    expect(retryBtn).toHaveClass('v2-btn-filled');
    expect(homeBtn).toHaveClass('v2-btn-tonal');

    fireEvent.click(retryBtn);

    expect(await screen.findByText('Caso Clínico #100')).toBeDefined();
    expect(ExamService.getCaso).toHaveBeenCalledTimes(2);
  });

  it('resets session state when identificador changes to another case', async () => {
    const history = createMemoryHistory({ initialEntries: ['/caso/1'] });
    const secondCase = {
      id: 2,
      name: 'Caso Clínico #200',
      description: 'Paciente femenino de 30 años con cefalea.',
      questions: [
        {
          id: 21,
          text: '¿Cuál es el diagnóstico probable?',
          answers: [
            { id: 201, text: 'Migraña', is_correct: true, description: 'Perla caso 2' },
            { id: 202, text: 'Sinusitis', is_correct: false, description: '' },
          ],
        },
      ],
    };

    ExamService.getCaso.mockImplementation(async (id) => {
      if (id === '2') return { data: secondCase };
      return { data: mockCaso };
    });

    render(
      <Router history={history}>
        <Route path="/caso/:identificador" component={V2Examen} />
      </Router>
    );

    await screen.findByText('Caso Clínico #100');
    fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));
    await screen.findByText('Perla Médica');
    expect(screen.getAllByText('+50 XP').length).toBeGreaterThan(0);

    act(() => {
      history.push('/caso/2');
    });

    await screen.findByText('Caso Clínico #200');
    expect(screen.queryByText('Perla Médica')).toBeNull();
    expect(screen.getByText('+0 XP')).toBeDefined();
    expect(screen.getByText('00:00')).toBeDefined();
    expect(screen.getByRole('button', { name: /Confirmar respuesta/i })).toBeDisabled();
  });

  it('ignores stale responses from a previous identificador', async () => {
    const history = createMemoryHistory({ initialEntries: ['/caso/1'] });
    let resolveFirst;
    const firstPromise = new Promise((resolve) => {
      resolveFirst = resolve;
    });
    const secondCase = {
      id: 2,
      name: 'Caso Actual #2',
      description: 'Descripción actual.',
      questions: [
        {
          id: 22,
          text: 'Pregunta actual',
          answers: [{ id: 221, text: 'Opción actual', is_correct: true, description: '' }],
        },
      ],
    };

    ExamService.getCaso.mockImplementation((id) => {
      if (id === '1') return firstPromise;
      return Promise.resolve({ data: secondCase });
    });

    render(
      <Router history={history}>
        <Route path="/caso/:identificador" component={V2Examen} />
      </Router>
    );

    act(() => {
      history.push('/caso/2');
    });

    expect(await screen.findByText('Caso Actual #2')).toBeDefined();

    await act(async () => {
      resolveFirst({ data: mockCaso });
      await firstPromise;
    });

    expect(screen.getByText('Caso Actual #2')).toBeDefined();
    expect(screen.queryByText('Caso Clínico #100')).toBeNull();
  });

  it('displays diagnostic image when caso.image_url is present, opens lightbox, and ignores answer shortcuts while open', async () => {
    ExamService.getCaso.mockResolvedValueOnce({
      data: {
        ...mockCaso,
        image_url: 'https://api.example.com/rails/active_storage/blobs/ecg-torax.png',
      },
    });

    render(
      <MemoryRouter initialEntries={['/caso/1']}>
        <V2Examen />
      </MemoryRouter>
    );

    const img = await screen.findByRole('img', { name: 'Imagen clínica: Caso Clínico #100' });
    expect(img).toHaveAttribute('src', 'https://api.example.com/rails/active_storage/blobs/ecg-torax.png');

    // Open lightbox
    fireEvent.click(screen.getByRole('button', { name: /Ampliar imagen/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    // Pressing '1' while lightbox is open should NOT select an answer
    fireEvent.keyDown(window, { key: '1' });

    // Close lightbox via Esc and verify answer was not selected
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    const confirmBtn = screen.getByRole('button', { name: /Confirmar respuesta/i });
    expect(confirmBtn).toBeDisabled();
  });

  it('does not re-render V2Examen root or call Auth.getUserInfo on timer ticks over 10 seconds and passes elapsed seconds to summary', async () => {
    vi.useFakeTimers();
    try {
      const history = createMemoryHistory({ initialEntries: ['/caso/1'] });
      render(
        <Router history={history}>
          <Route path="/caso/:identificador" component={V2Examen} />
        </Router>
      );

      await act(async () => {
        await Promise.resolve();
      });

      expect(screen.getByText('00:00')).toBeInTheDocument();
      expect(Auth.getUserInfo).not.toHaveBeenCalled();

      const rootRenderCountBeforeTicks = useParams.mock.calls.length;

      for (let i = 0; i < 10; i += 1) {
        act(() => {
          vi.advanceTimersByTime(1000);
        });
      }

      expect(screen.getByText('00:10')).toBeInTheDocument();
      expect(useParams.mock.calls.length - rootRenderCountBeforeTicks).toBe(0);
      expect(Auth.getUserInfo).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: /Opción A/i }));
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Confirmar respuesta/i }));
        await Promise.resolve();
      });

      expect(screen.getByText('Perla Médica')).toBeInTheDocument();

      // Timer should remain paused while feedback is visible
      act(() => {
        vi.advanceTimersByTime(4000);
      });
      expect(screen.getByText('00:10')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Ver resumen de sesión/i }));

      expect(Auth.getUserInfo).toHaveBeenCalledTimes(1);
      expect(history.location.pathname).toBe('/simulacro/resumen');
      expect(history.location.state).toMatchObject({
        casoId: 1,
        timeElapsed: 10,
        userId: 1,
      });
    } finally {
      vi.useRealTimers();
    }
  });
});