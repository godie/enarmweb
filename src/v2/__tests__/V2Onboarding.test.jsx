import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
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

const renderPage = () => render(
  <MemoryRouter>
    <V2Onboarding />
  </MemoryRouter>
);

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
  });

  it('persists selected priority specialty and exam year with updateUser', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Urgencias/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));
    const year = new Date().getFullYear();
    fireEvent.click(screen.getByRole('button', { name: String(year) }));
    fireEvent.click(screen.getByRole('button', { name: /Empezar ahora/i }));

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
  });

  it('allows selecting multiple specialties with search and saves priority first', async () => {
    renderPage();
    await screen.findByText('Urgencias');

    const search = screen.getByLabelText('Buscar especialidad');
    fireEvent.change(search, { target: { value: 'ped' } });
    expect(screen.queryByText('Urgencias')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    fireEvent.change(search, { target: { value: 'gen' } });
    fireEvent.click(screen.getByRole('button', { name: /General/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));

    const year = new Date().getFullYear();
    fireEvent.click(screen.getByRole('button', { name: String(year) }));
    fireEvent.click(screen.getByRole('button', { name: /Empezar ahora/i }));

    await waitFor(() => {
      expect(UserService.updateUser).toHaveBeenCalledWith(7, {
        preferences: {
          theme: 'dark',
          priority_category_id: 2,
          exam_year: year,
          specialties: [2, 3],
        },
      });
    });
  });

  it('shows error state if categories fail to load and retries', async () => {
    ExamService.loadCategories.mockRejectedValueOnce(new Error('Network error'));
    renderPage();

    expect(await screen.findByText('No se pudieron cargar las especialidades.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(await screen.findByText('Urgencias')).toBeTruthy();
  });
});
