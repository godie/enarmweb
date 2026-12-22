import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, Route, Router, Switch } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2SessionSummary from './V2SessionSummary';
import LeaderboardService from '../../services/LeaderboardService';
import Auth from '../../modules/Auth';

// Mock services
vi.mock('../../services/LeaderboardService', () => ({
  default: {
    getNationalLeaderboard: vi.fn()
  }
}));

vi.mock('../../modules/Auth', () => ({
  default: {
    getUserInfo: vi.fn()
  }
}));

const mockHistoryPush = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({
      push: mockHistoryPush
    })
  };
});

describe('V2SessionSummary', () => {
  const sessionState = {
    totalQuestions: 10,
    correctAnswers: 8,
    xpEarned: 400,
    timeElapsed: 120
  };

  beforeEach(() => {
    vi.clearAllMocks();
    Auth.getUserInfo.mockReturnValue({ id: '123', name: 'García' });
    // Make service return a never-resolving promise to avoid act() warnings during initial render tests
    LeaderboardService.getNationalLeaderboard.mockReturnValue(new Promise(() => {}));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('renders correctly with session data', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/simulacro/resumen', state: sessionState }]}>
        <V2SessionSummary />
      </MemoryRouter>
    );

    // Using getAllByText as 80% might appear in stats and performance bar
    expect(screen.getAllByText(/80%/).length).toBeGreaterThan(0);
    expect(screen.getByText(/\+400/)).toBeTruthy();
    expect(screen.getByText(/02:00/)).toBeTruthy();
    // Using regex as text might be split across nodes
    expect(screen.getByText(/Buen trabajo, Dr\. García\./)).toBeTruthy();
  });

  it('navigates to practice on "Nueva Sesión" click', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/simulacro/resumen', state: sessionState }]}>
        <V2SessionSummary />
      </MemoryRouter>
    );

    const newSessionBtn = screen.getByLabelText(/Nueva sesión de práctica/);
    fireEvent.click(newSessionBtn);

    expect(mockHistoryPush).toHaveBeenCalledWith('/practica');
    await waitFor(() => {}); // flush act()
  });

  it('navigates to dashboard on "Inicio" click', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/simulacro/resumen', state: sessionState }]}>
        <V2SessionSummary />
      </MemoryRouter>
    );

    const inicioBtn = screen.getByLabelText(/Volver al inicio/);
    fireEvent.click(inicioBtn);

    expect(mockHistoryPush).toHaveBeenCalledWith('/dashboard');
    await waitFor(() => {}); // flush act()
  });

  it('triggers "Nueva Sesión" with Enter key', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/simulacro/resumen', state: sessionState }]}>
        <V2SessionSummary />
      </MemoryRouter>
    );

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(mockHistoryPush).toHaveBeenCalledWith('/practica');
    await waitFor(() => {}); // flush act()
  });

  it('triggers "Inicio" with "i" key', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/simulacro/resumen', state: sessionState }]}>
        <V2SessionSummary />
      </MemoryRouter>
    );

    fireEvent.keyDown(window, { key: 'i' });
    expect(mockHistoryPush).toHaveBeenCalledWith('/dashboard');
    await waitFor(() => {}); // flush act()
  });

  it('triggers "Revisar Errores" with "r" key when there are errors', async () => {
    const stateWithErrors = { ...sessionState, correctAnswers: 5 }; // 5 errors
    render(
      <MemoryRouter initialEntries={[{ pathname: '/simulacro/resumen', state: stateWithErrors }]}>
        <V2SessionSummary />
      </MemoryRouter>
    );

    fireEvent.keyDown(window, { key: 'r' });
    expect(mockHistoryPush).toHaveBeenCalledWith('/errores');
    await waitFor(() => {}); // flush act()
  });

  it('does not trigger "Revisar Errores" with "r" key when there are no errors', async () => {
    const stateNoErrors = { ...sessionState, correctAnswers: 10 }; // 0 errors
    render(
      <MemoryRouter initialEntries={[{ pathname: '/simulacro/resumen', state: stateNoErrors }]}>
        <V2SessionSummary />
      </MemoryRouter>
    );

    fireEvent.keyDown(window, { key: 'r' });
    expect(mockHistoryPush).not.toHaveBeenCalledWith('/errores');
    await waitFor(() => {}); // flush act()
  });
  it('shows an honest no-session state on direct entry without invented stats', () => {
    render(
      <MemoryRouter initialEntries={['/simulacro/resumen']}>
        <V2SessionSummary />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Resumen de la Sesión' })).toBeTruthy();
    expect(screen.getByText(/No hay una sesión para mostrar/i)).toBeTruthy();
    expect(screen.queryByText('Respuestas Correctas')).toBeNull();
    expect(screen.queryByText('Puntaje Obtenido')).toBeNull();
    expect(screen.queryByText('0/5')).toBeNull();
    expect(screen.queryByText('5/5')).toBeNull();
    expect(screen.queryByText('#1')).toBeNull();
    expect(LeaderboardService.getNationalLeaderboard).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Ir a Práctica/i }));
    expect(mockHistoryPush).toHaveBeenCalledWith('/practica');
    fireEvent.click(screen.getByRole('button', { name: /Volver al Inicio/i }));
    expect(mockHistoryPush).toHaveBeenCalledWith('/dashboard');
  });

  it.each([
    ['solo totalQuestions', { totalQuestions: 5 }],
    ['práctica sin xpEarned', { totalQuestions: 5, correctAnswers: 2, timeElapsed: 10 }],
    ['solo score', { score: 2 }],
    ['práctica con correctAnswers > totalQuestions', { totalQuestions: 5, correctAnswers: 6, xpEarned: 10, timeElapsed: 10 }],
    ['simulacro con score > maxScore', { totalQuestions: 5, score: 8, maxScore: 5, timeElapsed: 10 }],
    ['tiempo negativo', { totalQuestions: 5, correctAnswers: 2, xpEarned: 10, timeElapsed: -1 }],
    ['totalQuestions cero', { totalQuestions: 0, correctAnswers: 0, xpEarned: 0, timeElapsed: 0 }],
    ['totalQuestions no entero', { totalQuestions: 5.5, correctAnswers: 2, xpEarned: 10, timeElapsed: 10 }],
    ['correctAnswers no entero', { totalQuestions: 5, correctAnswers: 2.5, xpEarned: 10, timeElapsed: 10 }],
    ['score no entero', { totalQuestions: 5, score: 1.5, maxScore: 5, timeElapsed: 10 }],
    ['tiempo no entero', { totalQuestions: 5, correctAnswers: 2, xpEarned: 10, timeElapsed: 1.5 }]
  ])('rejects partial or inconsistent session payload (%s) as no-session', (_, state) => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/simulacro/resumen', state }]}>
        <V2SessionSummary />
      </MemoryRouter>
    );

    expect(screen.getByText(/No hay una sesión para mostrar/i)).toBeTruthy();
    expect(screen.queryByText('Respuestas Correctas')).toBeNull();
    expect(screen.queryByText('Puntaje Obtenido')).toBeNull();
    expect(LeaderboardService.getNationalLeaderboard).not.toHaveBeenCalled();
  });

  it('shows the same valid state again after a reload with the persisted history state', () => {
    const staleState = { totalQuestions: 10, correctAnswers: 8, xpEarned: 400, timeElapsed: 120 };
    window.history.replaceState({ key: 'summary-key', state: staleState }, '', '/simulacro/resumen');

    const first = render(
      <BrowserRouter>
        <V2SessionSummary />
      </BrowserRouter>
    );
    expect(screen.getAllByText(/80%/).length).toBeGreaterThan(0);
    expect(screen.getByText(/\+400/)).toBeTruthy();
    expect(screen.getByText(/02:00/)).toBeTruthy();
    first.unmount();

    // Same session state survives reload: showing that same session's summary is correct.
    const second = render(
      <BrowserRouter>
        <V2SessionSummary />
      </BrowserRouter>
    );
    expect(screen.getAllByText(/80%/).length).toBeGreaterThan(0);
    expect(screen.getByText(/\+400/)).toBeTruthy();
    expect(screen.getByText(/02:00/)).toBeTruthy();
    second.unmount();

    // A later session after reload replaces the previous state and shows the NEW summary.
    const freshState = { totalQuestions: 5, correctAnswers: 5, xpEarned: 120, timeElapsed: 30 };
    window.history.replaceState({ key: 'summary-new-key', state: freshState }, '', '/simulacro/resumen');
    render(
      <BrowserRouter>
        <V2SessionSummary />
      </BrowserRouter>
    );
    expect(screen.getAllByText(/100%/).length).toBeGreaterThan(0);
    expect(screen.getByText(/\+120/)).toBeTruthy();
    expect(screen.getByText(/00:30/)).toBeTruthy();
    expect(screen.queryByText(/\+400/)).toBeNull();
  });

  it('still shows the session summary after Back returns to its history entry', () => {
    const history = createMemoryHistory({
      initialEntries: [
        { pathname: '/simulacro/resumen', state: sessionState },
        { pathname: '/dashboard' },
      ],
      initialIndex: 0,
    });

    render(
      <Router history={history}>
        <Switch>
          <Route path='/simulacro/resumen' component={V2SessionSummary} />
          <Route path='/dashboard' render={() => <div data-testid='dash'>Dashboard</div>} />
        </Switch>
      </Router>
    );
    expect(screen.getAllByText(/80%/).length).toBeGreaterThan(0);

    act(() => {
      history.push('/dashboard');
    });
    expect(screen.getByTestId('dash')).toBeTruthy();

    act(() => {
      history.go(-1);
    });
    expect(screen.getAllByText(/80%/).length).toBeGreaterThan(0);
    expect(screen.getByText(/\+400/)).toBeTruthy();
  });

  it('enables Revisar Errores for scored mock exams with errors and routes to completed exam review', async () => {
    const mockExamSummaryState = {
      userExamId: 88,
      examName: 'Simulacro Nacional',
      totalQuestions: 10,
      score: 14,
      maxScore: 20,
      correctAnswers: 7,
      timeElapsed: 420,
    };

    render(
      <MemoryRouter initialEntries={[{ pathname: '/simulacro/resumen', state: mockExamSummaryState }]}>
        <V2SessionSummary />
      </MemoryRouter>
    );

    expect(screen.getByText('Puntaje Obtenido')).toBeTruthy();
    expect(screen.getByText('14/20')).toBeTruthy();
    expect(screen.getByText('Respuestas Correctas')).toBeTruthy();
    expect(screen.getByText('7/10')).toBeTruthy();
    expect(screen.getByText('Respuestas Incorrectas')).toBeTruthy();
    expect(screen.getByText('3/10')).toBeTruthy();

    const reviewBtn = screen.getByRole('button', { name: /Revisar errores/i });
    fireEvent.click(reviewBtn);
    expect(mockHistoryPush).toHaveBeenCalledWith({
      pathname: '/simulacro/sesion/88',
      state: { initialFilter: 'errors' },
    });
    await waitFor(() => {});
  });

});
