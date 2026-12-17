import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Switch } from 'react-router-dom';
import V2MockExamSetup from '../pages/V2MockExamSetup';
import ExamService from '../../services/ExamService';
import UserExamService from '../../services/UserExamService';
import Auth from '../../modules/Auth';

vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn(), getExams: vi.fn() },
}));
vi.mock('../../services/UserExamService', () => ({
  default: { startExam: vi.fn() },
}));
vi.mock('../../modules/Auth');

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
    Auth.getUserInfo.mockReturnValue(null);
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

  it('shows only my specialties in priority order and reveals all on demand', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 5,
      preferences: { specialties: [1, 2], priority_category_id: 2 },
    });
    const { container } = renderPage();

    await screen.findByRole('button', { name: 'Pediatria' });
    const buttons = [...container.querySelectorAll('.v2-btn-selectable[aria-label]')].slice(0, 2);
    expect(buttons.map((b) => b.textContent.trim())).toEqual(['Pediatria', 'Urgencias']);
    expect(screen.getByRole('link', { name: /Editar mis especialidades/i }).getAttribute('href')).toBe('/perfil');

    fireEvent.click(screen.getByRole('button', { name: /Ver todas las especialidades/i }));
    expect(await screen.findByRole('button', { name: 'Urgencias' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ver solo mis especialidades/i })).toBeTruthy();
  });

  it('hides non-selected specialties when the player has preferences', async () => {
    Auth.getUserInfo.mockReturnValue({ id: 5, preferences: { specialties: [2] } });
    renderPage();

    expect(await screen.findByRole('button', { name: 'Pediatria' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Urgencias' })).toBeNull();
    expect(screen.getByText(/Configura tus especialidades|Editar mis especialidades/i)).toBeTruthy();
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
});
