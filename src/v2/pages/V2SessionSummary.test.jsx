import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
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
    ['totalQuestions cero', { totalQuestions: 0, correctAnswers: 0, xpEarned: 0, timeElapsed: 0 }]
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

  it('clears valid session state from history after reading it so a reload is honest', () => {
    const staleState = { totalQuestions: 10, correctAnswers: 8, xpEarned: 400, timeElapsed: 120 };
    window.history.replaceState({ key: 'summary-key', state: staleState }, '', '/simulacro/resumen');

    const first = render(
      <BrowserRouter>
        <V2SessionSummary />
      </BrowserRouter>
    );
    expect(screen.getAllByText(/80%/).length).toBeGreaterThan(0);
    expect(window.history.state?.state).toBeNull();
    first.unmount();

    // Even if stale state is present again before a reload, a reload navigation is rejected.
    LeaderboardService.getNationalLeaderboard.mockClear();
    window.history.replaceState({ key: 'summary-key', state: staleState }, '', '/simulacro/resumen');
    const navSpy = vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' }]);
    render(
      <BrowserRouter>
        <V2SessionSummary />
      </BrowserRouter>
    );

    expect(screen.getByText(/No hay una sesión para mostrar/i)).toBeTruthy();
    expect(screen.queryByText('Respuestas Correctas')).toBeNull();
    expect(screen.queryByText(/Buen trabajo, Dr\. García/i)).toBeNull();
    expect(LeaderboardService.getNationalLeaderboard).not.toHaveBeenCalled();
    navSpy.mockRestore();
  });

});
