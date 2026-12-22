import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import V2PracticaLanding from '../pages/V2PracticaLanding';
import ExamService from '../../services/ExamService';

vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn(), getClinicalCases: vi.fn() },
}));

const mockCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
  { id: 3, name: 'General' },
];

const CasoRouteProbe = () => {
  const location = useLocation();
  return <div data-testid='caso-route'>{location.pathname}{location.search}</div>;
};

const renderPage = () => render(
  <MemoryRouter initialEntries={['/practica']}>
    <Routes>
      <Route path='/practica' element={<V2PracticaLanding />} />
      <Route path='/caso/:identificador' element={<CasoRouteProbe />} />
    </Routes>
  </MemoryRouter>
);

describe('V2PracticaLanding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
