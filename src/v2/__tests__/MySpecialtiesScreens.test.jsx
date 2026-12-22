import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router';
import V2MockExamSetup from '../pages/V2MockExamSetup';
import V2FlashcardCreator from '../pages/V2FlashcardCreator';
import V2ErrorReview from '../pages/V2ErrorReview';
import V2Onboarding from '../pages/V2Onboarding';
import V2Profile from '../pages/V2Profile';
import V2PracticaLanding from '../pages/V2PracticaLanding';
import V2Login from '../pages/V2Login';
import Auth from '../../modules/Auth';
import ExamService from '../../services/ExamService';
import UserExamService from '../../services/UserExamService';
import UserService from '../../services/UserService';
import FlashcardService from '../../services/FlashcardService';
import AIService from '../../services/AIService';

vi.mock('../../modules/Auth');
vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn(), getClinicalCases: vi.fn(), getExams: vi.fn(), getErrorSummary: vi.fn() },
}));
vi.mock('../../services/UserExamService', () => ({ default: { startExam: vi.fn() } }));
vi.mock('../../services/UserService', () => ({ default: { updateUser: vi.fn(), login: vi.fn(), googleLogin: vi.fn(), createUser: vi.fn() } }));
vi.mock('../../services/FlashcardService', () => ({ default: { createFlashcard: vi.fn() } }));
vi.mock('../../services/AIService', () => ({ default: { generateFlashcards: vi.fn() } }));
vi.mock('../../services/AlertService', () => ({ alertError: vi.fn(), alertSuccess: vi.fn() }));

const categories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
  { id: 3, name: 'General' },
];

const mockExams = [
  { id: 10, name: 'Simulacro Urgencias', category_id: 1, time_limit: 30, passing_score: 60, exam_questions: [{ id: 100 }, { id: 101 }] },
  { id: 11, name: 'Simulacro Pediatria', category_id: 2, time_limit: 20, passing_score: 50, exam_questions: [{ id: 102 }] },
];

const summary = {
  mostFailedSpecialties: [
    { id: 'esp1', name: 'Cardiología', count: 2 },
    { id: 'esp2', name: 'Pediatría', count: 1 },
  ],
  recentFailedQuestions: [
    { id: 'q101', question: 'Pregunta fallida', correctAnswer: 'Correcta', userAnswer: 'Incorrecta', explanation: 'Explicación' },
  ],
};

const SessionRouteProbe = () => {
  const { id } = useParams();
  return <div data-testid='session-route'>{id}</div>;
};

const CasoRouteProbe = () => {
  const location = useLocation();
  return <div data-testid='caso-route'>{location.pathname}{location.search}</div>;
};

const renderMock = () => render(
  <MemoryRouter initialEntries={['/simulacro/setup']}>
    <Routes>
      <Route path='/simulacro/setup' element={<V2MockExamSetup />} />
      <Route path='/simulacro/sesion/:id' element={<SessionRouteProbe />} />
    </Routes>
  </MemoryRouter>
);

const renderPractica = () => render(
  <MemoryRouter initialEntries={['/practica']}>
    <Routes>
      <Route path='/practica' element={<V2PracticaLanding />} />
      <Route path='/caso/:identificador' element={<CasoRouteProbe />} />
    </Routes>
  </MemoryRouter>
);

describe('My specialties screens', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Auth.getUserInfo.mockReturnValue(null);
    Auth.getToken.mockReturnValue('test-token');
    ExamService.loadCategories.mockResolvedValue({ data: categories });
    ExamService.getClinicalCases.mockResolvedValue({ data: { clinical_cases: [{ id: 1 }] } });
    ExamService.getExams.mockResolvedValue({ data: mockExams });
    ExamService.getErrorSummary.mockResolvedValue({ data: summary });
    UserExamService.startExam.mockResolvedValue({ data: { id: 55 } });
    UserService.updateUser.mockResolvedValue({ data: {} });
    FlashcardService.createFlashcard.mockResolvedValue({ data: { id: 1 } });
    AIService.generateFlashcards.mockResolvedValue({ data: { front: 'F', back: 'B' } });
  });

  it('Practice shows only my specialties with priority first and reveals all via disclosure toggle', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 5,
      preferences: { specialties: [3, 1], priority_category_id: 1 },
    });
    const { container } = renderPractica();

    await screen.findByText('Urgencias');
    expect(screen.queryByText('Pediatria')).toBeNull();
    const order = [...container.querySelectorAll('.v2-selectable-card')].map((el) => el.querySelector('span')?.textContent.trim());
    expect(order).toEqual(['Urgencias', 'General']);

    const disclosure = screen.getByRole('button', { name: /Ver todas las especialidades/i });
    expect(disclosure.getAttribute('aria-expanded')).toBe('false');
    expect(disclosure.className).toContain('v2-btn-ghost');
    expect(disclosure.className).not.toContain('v2-btn-flat');
    expect(document.getElementById(disclosure.getAttribute('aria-controls'))).toBeTruthy();
    expect(screen.getByRole('link', { name: /Editar mis especialidades/i }).className).toContain('v2-btn-ghost');
    fireEvent.click(disclosure);
    expect(await screen.findByText('Pediatria')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ver solo mis especialidades/i }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Ver solo mis especialidades/i }));
    await waitFor(() => expect(screen.queryByText('Pediatria')).toBeNull());
  });

  it('Practice falls back to all specialties with hint and link when no preferences exist', async () => {
    Auth.getUserInfo.mockReturnValue(null);
    renderPractica();

    await screen.findByText('Urgencias');
    expect(screen.getByText(/Configura tus especialidades en tu perfil/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ver todas las especialidades/i })).toBeNull();
    expect(screen.getByRole('link', { name: /Editar mis especialidades/i }).getAttribute('href')).toBe('/perfil');
  });

  it('Practice clears a hidden selection before starting', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 5,
      preferences: { specialties: [1], priority_category_id: 1 },
    });
    renderPractica();

    await screen.findByText('Urgencias');
    fireEvent.click(screen.getByRole('button', { name: /Ver todas las especialidades/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Pediatria/i }));
    fireEvent.click(screen.getByRole('button', { name: /Ver solo mis especialidades/i }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Pediatria/i })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: /Comenzar/i }));
    const route = await screen.findByTestId('caso-route');
    expect(route.textContent).toBe('/caso/random');
  });

  it('MockExamSetup clears hidden category/exam on collapse and exposes disclosure state', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 1, preferences: { specialties: [1], priority_category_id: 1 } });
    renderMock();

    await screen.findByRole('button', { name: 'Urgencias' });
    expect(screen.queryByRole('button', { name: 'Pediatria' })).toBeNull();
    expect(screen.queryByText('Simulacro Pediatria')).toBeNull();
    const toggle = screen.getByRole('button', { name: /Ver todas las especialidades/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.className).toContain('v2-btn-ghost');
    expect(toggle.className).not.toContain('v2-btn-flat');
    expect(document.getElementById(toggle.getAttribute('aria-controls'))).toBeTruthy();
    expect(screen.getByRole('link', { name: /Editar mis especialidades/i }).className).toContain('v2-btn-ghost');

    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: /Ver solo mis especialidades/i }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(await screen.findByRole('button', { name: 'Pediatria' }));
    fireEvent.click(await screen.findByText('Simulacro Pediatria'));

    fireEvent.click(screen.getByRole('button', { name: /Ver solo mis especialidades/i }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Pediatria' })).toBeNull());
    await waitFor(() => expect(screen.queryByText('Simulacro Pediatria')).toBeNull());
    expect(screen.getByRole('button', { name: /Comenzar Simulacro/i })).toBeDisabled();
    expect(UserExamService.startExam).not.toHaveBeenCalled();
  });

  it('FlashcardCreator clears a hidden specialty and refuses save after collapse', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 1, preferences: { specialties: [1], priority_category_id: 1 } });
    render(<MemoryRouter><V2FlashcardCreator /></MemoryRouter>);

    const select = await screen.findByRole('combobox');
    await waitFor(() => expect([...select.options].map((o) => o.value)).toEqual(['', '1']));
    const toggle = screen.getByRole('button', { name: /Ver todas las especialidades/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.className).toContain('v2-btn-ghost');
    expect(toggle.className).not.toContain('v2-btn-flat');
    expect(toggle.getAttribute('aria-controls')).toBe('specialty-select');
    expect(screen.getByRole('link', { name: /Editar mis especialidades/i }).className).toContain('v2-btn-ghost');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: /Ver solo mis especialidades/i }).getAttribute('aria-expanded')).toBe('true');

    await waitFor(() => expect([...select.options].map((o) => o.value)).toEqual(['', '1', '2', '3']));
    fireEvent.change(select, { target: { value: '2' } });
    expect(select.value).toBe('2');
    fireEvent.click(screen.getByRole('button', { name: /Ver solo mis especialidades/i }));
    await waitFor(() => expect(select.value).toBe(''));
    await waitFor(() => expect([...select.options].map((o) => o.value)).toEqual(['', '1']));

    fireEvent.change(screen.getByLabelText(/Anverso/i), { target: { value: 'Frente' } });
    fireEvent.change(screen.getByLabelText(/Reverso/i), { target: { value: 'Reverso' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar Flashcard/i }));
    expect(FlashcardService.createFlashcard).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Generar con IA/i }));
    fireEvent.change(screen.getByPlaceholderText(/Tríada de Virchow/i), { target: { value: 'IAMCEST' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar/i }));
    expect(AIService.generateFlashcards).not.toHaveBeenCalled();
  });

  it('ErrorReview keeps the global summary, marks my specialty and computes weakest/max by count', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 1, preferences: { specialties: [2], priority_category_id: 2 } });
    const { container } = render(<MemoryRouter><V2ErrorReview /></MemoryRouter>);

    expect(await screen.findByText('Debilidades por Especialidad')).toBeTruthy();
    expect(screen.getAllByText('Cardiología').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Pediatría').length).toBeGreaterThan(0);
    expect(screen.getByText('Tu especialidad')).toBeTruthy();
    expect(screen.getByText('Área más débil').parentElement.textContent).toContain('Cardiología');

    const bars = [...container.querySelectorAll('.v2-linear-progress-bar')];
    expect(bars[0].style.width).toBe('50%');
    expect(bars[1].style.width).toBe('100%');
    expect(screen.queryByText(/Sin errores registrados en tus especialidades/i)).toBeNull();
  });

  it('ErrorReview prioritizes session ids without fetching categories or inferring stale ids', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 1, preferences: { specialties: [3], priority_category_id: 3 } });
    const first = render(<MemoryRouter><V2ErrorReview /></MemoryRouter>);
    expect((await screen.findAllByText('Cardiología')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Pediatría').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Sin errores registrados en tus especialidades/i)).toBeNull();
    expect(screen.queryByText(/Configura tus especialidades/i)).toBeNull();
    expect(ExamService.loadCategories).not.toHaveBeenCalled();
    first.unmount();

    Auth.getUserInfo.mockReturnValue({ id: 1, preferences: { specialties: [999], priority_category_id: 999 } });
    render(<MemoryRouter><V2ErrorReview /></MemoryRouter>);
    expect((await screen.findAllByText('Cardiología')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Pediatría').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Sin errores registrados en tus especialidades/i)).toBeNull();
    expect(screen.queryByText(/Configura tus especialidades/i)).toBeNull();
    expect(ExamService.loadCategories).not.toHaveBeenCalled();
  });

  it('Onboarding prefill keeps priority order, intersects catalog and filters with search', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      preferences: { specialties: [3, 1, 2], priority_category_id: 2 },
    });
    render(<MemoryRouter><V2Onboarding /></MemoryRouter>);
    await screen.findByText('Urgencias');
    const year = new Date().getFullYear();
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));
    fireEvent.click(screen.getByRole('button', { name: String(year) }));
    fireEvent.click(screen.getByRole('button', { name: /Empezar ahora/i }));
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(7, {
      preferences: { specialties: [2, 3, 1], priority_category_id: 2, exam_year: year },
    }));
  });

  it('Onboarding supports legacy priority alone and blocks stale-only selections', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 7, preferences: { priority_category_id: 2 } });
    const first = render(<MemoryRouter><V2Onboarding /></MemoryRouter>);
    await screen.findByText('Urgencias');
    expect(screen.getByRole('button', { name: /Pediatria/i }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /Continuar/i }).disabled).toBe(false);
    first.unmount();

    Auth.getUserInfo.mockReturnValue({ id: 7, preferences: { specialties: [999], priority_category_id: 999 } });
    render(<MemoryRouter><V2Onboarding /></MemoryRouter>);
    await screen.findByText('Urgencias');
    expect(screen.getByRole('button', { name: /Continuar/i }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Buscar especialidad'), { target: { value: 'ped' } });
    expect(screen.queryByText('Urgencias')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    expect(screen.getByRole('button', { name: /Continuar/i }).disabled).toBe(false);
  });

  it('Profile filters specialties with search while keeping multi-select', async () => {
    Auth.getUserInfo.mockReturnValue({ name: 'Doc', email: 'doc@test.com', id: 3, preferences: { specialties: [2], priority_category_id: 2 } });
    render(<MemoryRouter><V2Profile /></MemoryRouter>);
    await screen.findByText('General');
    fireEvent.change(screen.getByLabelText('Buscar especialidad'), { target: { value: 'eral' } });
    expect(screen.queryByText('Urgencias')).toBeNull();
    expect(screen.getByRole('button', { name: /General/i }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('button', { name: /Pediatria/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /General/i }));
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(3, {
      preferences: { specialties: [2, 3], priority_category_id: 2 },
    }));
  });

  it('hydrates saved preferences from the Google login response', async () => {
    global.window.google = { accounts: { id: { initialize: vi.fn(), prompt: vi.fn() } } };
    const payload = btoa(JSON.stringify({ sub: 'g-1', email: 'google@example.com', name: 'Google User' }));
    const credential = `header.${payload}.sig`;
    UserService.googleLogin.mockResolvedValueOnce({
      data: {
        token: 'google-token',
        id: 44,
        role: 'player',
        preferences: { specialties: [2, 3], priority_category_id: 3, theme: 'dark' },
      },
    });
    let script;
    try {
      render(<MemoryRouter><V2Login /></MemoryRouter>);
      script = document.querySelector('script[src*="gsi/client"]');
      script?.onload?.();
      await waitFor(() => expect(window.google.accounts.id.initialize).toHaveBeenCalled());
      const { callback } = window.google.accounts.id.initialize.mock.calls.at(-1)[0];
      await act(async () => { callback({ credential }); });
      await waitFor(() => expect(UserService.googleLogin).toHaveBeenCalled());
      expect(Auth.authenticateUser).toHaveBeenCalledWith('google-token');
      expect(Auth.saveUserInfo).toHaveBeenCalledWith(expect.objectContaining({
        id: 44,
        role: 'player',
        preferences: { specialties: [2, 3], priority_category_id: 3, theme: 'dark' },
      }));
    } finally {
      delete global.window.google;
      script?.remove();
    }
  });
});
