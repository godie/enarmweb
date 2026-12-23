import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Redirect, Switch } from 'react-router-dom';
import V2PracticaLanding from '../pages/V2PracticaLanding';
import ExamService from '../../services/ExamService';
import Auth from '../../modules/Auth';

vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn(), getClinicalCases: vi.fn() },
}));
vi.mock('../../modules/Auth', () => ({
  default: { getUserInfo: vi.fn(() => null) },
}));

const mockCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
  { id: 3, name: 'General' },
];

const renderPage = (initialEntry = '/practica') => render(
  <MemoryRouter initialEntries={[initialEntry]}>
    <Switch>
      <Route path='/especialidad/:id' render={({ match }) => <Redirect to={`/practica?especialidad=${match.params.id}`} />} />
      <Route path='/practica' component={V2PracticaLanding} />
      <Route
        path='/caso/:identificador'
        render={({ location }) => <div data-testid='caso-route'>{location.pathname}{location.search}</div>}
      />
    </Switch>
  </MemoryRouter>
);

describe('V2PracticaLanding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Auth.getUserInfo.mockReturnValue(null);
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    ExamService.getClinicalCases.mockResolvedValue({ data: { clinical_cases: [{ id: 1 }] } });
  });

  it('loads real specialties from /categories', async () => {
    renderPage();

    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByText('Pediatria')).toBeTruthy();
    expect(screen.getByText('General')).toBeTruthy();
    expect(screen.queryByText('Medicina Interna')).toBeNull();
    expect(screen.queryByText('Ginecología y Obstetricia')).toBeNull();
  });

  it('starts random case filtered by selected category_id and default aprendizaje mode', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Urgencias/i }));
    fireEvent.click(screen.getByRole('button', { name: /Comenzar/i }));

    const route = await screen.findByTestId('caso-route');
    expect(route.textContent).toBe('/caso/random?category_id=1&modo=aprendizaje');
  });

  it('starts unfiltered random case when no specialty selected', async () => {
    renderPage();
    await screen.findByText('Urgencias');

    fireEvent.click(screen.getByRole('button', { name: /Comenzar/i }));
    const route = await screen.findByTestId('caso-route');
    expect(route.textContent).toBe('/caso/random?modo=aprendizaje');
  });

  it('redirects /especialidad/3 to /practica?especialidad=3 and preselects specialty 3', async () => {
    renderPage('/especialidad/3');

    const generalBtn = await screen.findByRole('button', { name: /General/i });
    await waitFor(() => expect(generalBtn.getAttribute('aria-pressed')).toBe('true'));
    const handoff = screen.getByText(/Especialidad preseleccionada:/i).closest('.v2-practica-handoff');
    expect(handoff).not.toBeNull();
    expect(handoff.className).toContain('v2-card-tonal');

    fireEvent.click(screen.getByRole('button', { name: /Comenzar/i }));
    const route = await screen.findByTestId('caso-route');
    expect(route.textContent).toBe('/caso/random?category_id=3&modo=aprendizaje');
  });

  it('auto-expands specialty list when ?especialidad is outside mySpecialties', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 5,
      preferences: { specialties: [1], priority_category_id: 1 },
    });
    renderPage('/practica?especialidad=2');

    const pediatriaBtn = await screen.findByRole('button', { name: /Pediatria/i });
    await waitFor(() => expect(pediatriaBtn.getAttribute('aria-pressed')).toBe('true'));
    expect(screen.getByRole('button', { name: /Ver solo mis especialidades/i }).getAttribute('aria-expanded')).toBe('true');
  });

  it('safely ignores unknown or non-numeric especialidad and modo query params', async () => {
    renderPage('/practica?especialidad=abc&modo=desconocido');

    const urgenciasBtn = await screen.findByRole('button', { name: /Urgencias/i });
    expect(urgenciasBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: /Aprendizaje/i }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /Simulacro/i }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByText(/Especialidad preseleccionada/i)).toBeNull();
  });

  it('toggles study mode buttons with aria-pressed and passes modo=simulacro on Comenzar', async () => {
    renderPage('/practica?especialidad=1');

    await screen.findByRole('button', { name: /Urgencias/i });
    const aprendizajeBtn = screen.getByRole('button', { name: /Aprendizaje/i });
    const simulacroBtn = screen.getByRole('button', { name: /Simulacro/i });

    expect(aprendizajeBtn.getAttribute('aria-pressed')).toBe('true');
    expect(simulacroBtn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(simulacroBtn);
    expect(aprendizajeBtn.getAttribute('aria-pressed')).toBe('false');
    expect(simulacroBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: /Comenzar/i }));
    const route = await screen.findByTestId('caso-route');
    expect(route.textContent).toBe('/caso/random?category_id=1&modo=simulacro');
  });

  it('shows error state when categories fail and retries', async () => {
    ExamService.loadCategories.mockRejectedValueOnce(new Error('Network error'));
    renderPage();

    expect(await screen.findByText('No se pudieron cargar las especialidades.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => expect(ExamService.loadCategories).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Urgencias')).toBeTruthy();
  });
  it('shows the honest empty state with real alternatives when there are no published cases', async () => {
    ExamService.getClinicalCases.mockResolvedValueOnce({ data: { clinical_cases: [] } });
    renderPage();

    expect(await screen.findByText('Todavía no hay casos clínicos publicados')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Práctica' })).toBeTruthy();
    expect(ExamService.getClinicalCases).toHaveBeenCalledWith(1);
    expect(screen.queryByRole('button', { name: /Comenzar/i })).toBeNull();

    const flashcardLinks = screen.getAllByRole('link', { name: /Repasar flashcards/i });
    expect(flashcardLinks.length).toBeGreaterThan(0);
    flashcardLinks.forEach((link) => expect(link.getAttribute('href')).toBe('/flashcards/repaso'));
    expect(screen.getByRole('link', { name: /Explorar la biblioteca/i }).getAttribute('href')).toBe('/biblioteca');
    expect(screen.getByRole('link', { name: /Revisar la biblioteca/i }).getAttribute('href')).toBe('/biblioteca');
    expect(screen.getByRole('link', { name: /Completar tu perfil de estudio/i }).getAttribute('href')).toBe('/perfil');
    expect(screen.getByRole('link', { name: /Editar mis especialidades/i }).getAttribute('href')).toBe('/perfil');
  });

  it('shows loading state before availability resolves and keeps Comenzar out of the DOM', async () => {
    let resolveCases;
    ExamService.getClinicalCases.mockReturnValueOnce(new Promise((resolve) => {
      resolveCases = resolve;
    }));
    renderPage();

    expect(screen.getByRole('heading', { name: 'Práctica' })).toBeTruthy();
    expect(screen.getByText('Cargando casos clínicos…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Comenzar/i })).toBeNull();

    await act(async () => {
      resolveCases({ data: { clinical_cases: [{ id: 1 }] } });
    });
    expect(await screen.findByText('Urgencias')).toBeTruthy();
  });

  it('does not claim there are no cases when the availability request fails and retries', async () => {
    ExamService.getClinicalCases.mockRejectedValueOnce(new Error('Network error'));
    renderPage();

    expect(await screen.findByText('No pudimos verificar los casos clínicos')).toBeTruthy();
    expect(screen.queryByText('Todavía no hay casos clínicos publicados')).toBeNull();
    expect(screen.queryByRole('button', { name: /Comenzar/i })).toBeNull();
    expect(ExamService.getClinicalCases).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(ExamService.getClinicalCases).toHaveBeenCalledTimes(2);
  });
});
