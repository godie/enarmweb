import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Switch } from 'react-router-dom';
import V2PracticaLanding from '../pages/V2PracticaLanding';
import ExamService from '../../services/ExamService';

vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn() },
}));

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

  it('shows error state when categories fail and retries', async () => {
    ExamService.loadCategories.mockRejectedValueOnce(new Error('Network error'));
    renderPage();

    expect(await screen.findByText('No se pudieron cargar las especialidades.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => expect(ExamService.loadCategories).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Urgencias')).toBeTruthy();
  });
});
