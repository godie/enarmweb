import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Switch } from 'react-router-dom';
import V2PracticaLanding from '../pages/V2PracticaLanding';
import ExamService from '../../services/ExamService';
import Auth from '../../modules/Auth';

vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn() },
}));
vi.mock('../../modules/Auth');

const mockCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
  { id: 3, name: 'General' },
];

const renderPage = () => render(
  <MemoryRouter initialEntries={['/practica']}>
    <Switch>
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
  });

  it('loads real specialties from /categories', async () => {
    renderPage();

    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByText('Pediatria')).toBeTruthy();
    expect(screen.getByText('General')).toBeTruthy();
    expect(screen.queryByText('Medicina Interna')).toBeNull();
    expect(screen.queryByText('Ginecología y Obstetricia')).toBeNull();
  });

  it('starts random case filtered by selected category_id', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Urgencias/i }));
    fireEvent.click(screen.getByRole('button', { name: /Comenzar/i }));

    const route = await screen.findByTestId('caso-route');
    expect(route.textContent).toBe('/caso/random?category_id=1');
  });

  it('starts unfiltered random case when no specialty selected', async () => {
    renderPage();
    await screen.findByText('Urgencias');

    fireEvent.click(screen.getByRole('button', { name: /Comenzar/i }));
    const route = await screen.findByTestId('caso-route');
    expect(route.textContent).toBe('/caso/random');
  });

  it('shows fallback hint and all specialties when the player has no configured preferences', async () => {
    renderPage();

    await screen.findByText('Urgencias');
    expect(screen.getByText(/Configura tus especialidades en tu perfil/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ver todas las especialidades/i })).toBeNull();
    expect(screen.getByRole('link', { name: /Editar mis especialidades/i }).getAttribute('href')).toBe('/perfil');
  });

  it('shows only my specialties with priority first and reveals all via Ver todas', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 5,
      preferences: { specialties: [3, 1], priority_category_id: 1 },
    });
    const { container } = renderPage();

    await screen.findByText('Urgencias');
    expect(screen.queryByText('Pediatria')).toBeNull();
    const order = [...container.querySelectorAll('.v2-selectable-card')].map((el) => el.querySelector('span')?.textContent.trim());
    expect(order).toEqual(['Urgencias', 'General']);
    expect(screen.getByText('Urgencias').closest('button').className).not.toContain('v2-selected');

    const disclosure = screen.getByRole('button', { name: /Ver todas las especialidades/i });
    expect(disclosure.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById(disclosure.getAttribute('aria-controls'))).toBeTruthy();
    fireEvent.click(disclosure);
    expect(await screen.findByText('Pediatria')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ver solo mis especialidades/i }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Ver solo mis especialidades/i }));
    await waitFor(() => expect(screen.queryByText('Pediatria')).toBeNull());
  });

  it('clears a selection that disappears when the list collapses before starting', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 5,
      preferences: { specialties: [1], priority_category_id: 1 },
    });
    renderPage();

    await screen.findByText('Urgencias');
    fireEvent.click(screen.getByRole('button', { name: /Ver todas las especialidades/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Pediatria/i }));
    expect(screen.getByRole('button', { name: /Pediatria/i }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: /Ver solo mis especialidades/i }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Pediatria/i })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: /Comenzar/i }));
    const route = await screen.findByTestId('caso-route');
    expect(route.textContent).toBe('/caso/random');
  });

  it('shows error state when categories fail and retries', async () => {
    ExamService.loadCategories.mockRejectedValueOnce(new Error('Network error'));
    renderPage();

    expect(await screen.findByText('No se pudieron cargar las especialidades.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => expect(ExamService.loadCategories).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Urgencias')).toBeTruthy();
  });
});
