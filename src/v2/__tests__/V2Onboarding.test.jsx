import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2Onboarding from '../pages/V2Onboarding';
import ExamService from '../../services/ExamService';
import UserService from '../../services/UserService';
import Auth from '../../modules/Auth';

vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn() },
}));
vi.mock('../../services/UserService', () => ({
  default: { updateUser: vi.fn() },
}));
vi.mock('../../modules/Auth', () => ({
  default: { getUserInfo: vi.fn(), saveUserInfo: vi.fn() },
}));

const mockCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
  { id: 3, name: 'General' },
];

const renderPage = (history = createMemoryHistory({ initialEntries: ['/onboarding'] })) => ({
  history,
  ...render(
    <Router history={history}>
      <V2Onboarding />
    </Router>
  ),
});

describe('V2Onboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    Auth.getUserInfo.mockReturnValue({ id: 7, name: 'E2E Player', preferences: { theme: 'dark' } });
    UserService.updateUser.mockResolvedValue({
      data: { preferences: { theme: 'dark', priority_category_id: 1, exam_year: new Date().getFullYear(), specialties: [1] } },
    });
  });

  it('shows real categories from API, not hardcoded specialties', async () => {
    renderPage();

    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByText('Pediatria')).toBeTruthy();
    expect(screen.getByText('General')).toBeTruthy();
    expect(screen.queryByText('Medicina Interna')).toBeNull();
    expect(screen.queryByText('Cirugía General')).toBeNull();
    expect(screen.getByRole('link', { name: /Saltar por ahora/i }).getAttribute('href')).toBe('/dashboard');
  });

  it('persists selected priority specialty and exam year and launches first practice case', async () => {
    const { history } = renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Urgencias/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));
    const year = new Date().getFullYear();
    const yearButton = screen.getByRole('button', { name: String(year) });
    expect(yearButton.className).toContain('v2-onboarding-year-btn');
    fireEvent.click(yearButton);
    fireEvent.click(screen.getByRole('button', { name: /Practicar primer caso/i }));

    await waitFor(() => {
      expect(UserService.updateUser).toHaveBeenCalledWith(7, {
        preferences: {
          theme: 'dark',
          priority_category_id: 1,
          exam_year: year,
          specialties: [1],
        },
      });
    });
    expect(Auth.saveUserInfo).toHaveBeenCalled();
    expect(history.location.pathname).toBe('/caso/random');
    expect(history.location.search).toBe('?category_id=1');
  });

  it('saves preferences and navigates to /dashboard when clicking Ir al inicio', async () => {
    const { history } = renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Urgencias/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));
    const year = new Date().getFullYear();
    fireEvent.click(screen.getByRole('button', { name: String(year) }));
    fireEvent.click(screen.getByRole('button', { name: /Ir al inicio/i }));

    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalled());
    expect(history.location.pathname).toBe('/dashboard');
  });

  it('shows error state if categories fail to load and retries', async () => {
    ExamService.loadCategories.mockRejectedValueOnce(new Error('Network error'));
    renderPage();

    expect(await screen.findByText('No se pudieron cargar las especialidades.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Urgencias')).toBeTruthy();
  });

  it('persists Step 1 specialties and preserves existing exam_year when skipping Step 2', async () => {
    Auth.getUserInfo.mockReturnValue({
      id: 7,
      name: 'E2E Player',
      preferences: { theme: 'dark', exam_year: 2027 },
    });
    const { history } = renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Urgencias/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));

    expect(screen.getByText(/Opcional:/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Practicar primer caso/i })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /Ir al inicio/i })).not.toBeDisabled();
    expect(screen.queryByRole('link', { name: /Saltar por ahora/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Saltar por ahora/i }));

    await waitFor(() => {
      expect(UserService.updateUser).toHaveBeenCalledWith(7, {
        preferences: {
          theme: 'dark',
          priority_category_id: 1,
          exam_year: 2027,
          specialties: [1, 2],
        },
      });
    });
    expect(Auth.saveUserInfo).toHaveBeenCalled();
    expect(history.location.pathname).toBe('/dashboard');
  });

  it('allows continuing to practice from Step 2 without selecting an exam year', async () => {
    const { history } = renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Urgencias/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));

    const practiceBtn = screen.getByRole('button', { name: /Practicar primer caso/i });
    expect(practiceBtn).not.toBeDisabled();
    fireEvent.click(practiceBtn);

    await waitFor(() => {
      expect(UserService.updateUser).toHaveBeenCalledWith(7, {
        preferences: {
          theme: 'dark',
          priority_category_id: 1,
          exam_year: null,
          specialties: [1],
        },
      });
    });
    expect(history.location.pathname).toBe('/caso/random');
    expect(history.location.search).toBe('?category_id=1');
  });

  it('shows error banner and stays on Step 2 if saving fails during Step 2 skip', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    UserService.updateUser.mockRejectedValueOnce(new Error('Server error'));
    const { history } = renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Urgencias/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));
    fireEvent.click(screen.getByRole('button', { name: /Saltar por ahora/i }));

    expect(await screen.findByText('No se pudieron guardar tus preferencias. Intenta de nuevo.')).toBeTruthy();
    expect(screen.getByText('¿Cuándo es tu examen?')).toBeTruthy();
    expect(history.location.pathname).toBe('/onboarding');
    consoleErrorSpy.mockRestore();
  });

  it('uses saved from deep link on Step 1 skip link and Step 2 skip action', async () => {
    const history = createMemoryHistory({
      initialEntries: [{
        pathname: '/onboarding',
        state: { from: '/caso/42?mode=review#q2' },
      }],
    });
    renderPage(history);

    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Saltar por ahora/i }).getAttribute('href')).toBe('/caso/42?mode=review#q2');

    fireEvent.click(screen.getByRole('button', { name: /Urgencias/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));
    fireEvent.click(screen.getByRole('button', { name: /Saltar por ahora/i }));

    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalled());
    expect(history.location.pathname).toBe('/caso/42');
    expect(history.location.search).toBe('?mode=review');
    expect(history.location.hash).toBe('#q2');
  });

  it('falls back to /dashboard when onboarding receives an unsafe or unauthorized from target', async () => {
    const history = createMemoryHistory({
      initialEntries: [{
        pathname: '/onboarding',
        state: { from: '/admin/usuarios' },
      }],
    });
    renderPage(history);

    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Saltar por ahora/i }).getAttribute('href')).toBe('/dashboard');
  });
});
