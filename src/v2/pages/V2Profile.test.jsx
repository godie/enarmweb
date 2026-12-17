import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2Profile from './V2Profile';
import Auth from '../../modules/Auth';
import Util from '../../commons/Util';
import ExamService from '../../services/ExamService';
import UserService from '../../services/UserService';

vi.mock('../../modules/Auth');
vi.mock('../../commons/Util');
vi.mock('../../services/ExamService', () => ({
  default: { loadCategories: vi.fn() },
}));
vi.mock('../../services/UserService', () => ({
  default: { updateUser: vi.fn() },
}));

const mockCategories = [
  { id: 1, name: 'Urgencias' },
  { id: 2, name: 'Pediatria' },
  { id: 3, name: 'General' },
];

const renderPage = () => render(
  <MemoryRouter>
    <V2Profile />
  </MemoryRouter>
);

describe('V2Profile', () => {
  const mockUser = {
    name: 'Test Doctor',
    email: 'test@doctor.com',
    id: 123,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    Auth.getUserInfo.mockReturnValue(mockUser);
    ExamService.loadCategories.mockResolvedValue({ data: mockCategories });
    UserService.updateUser.mockResolvedValue({ data: mockUser });

    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockImplementation(() => Promise.resolve()),
      },
    });
  });

  it('renders profile information and real categories from API', async () => {
    renderPage();

    expect(screen.getByText('Dr. Test Doctor')).toBeTruthy();
    expect(await screen.findByText('Urgencias')).toBeTruthy();
    expect(screen.getByText('Pediatria')).toBeTruthy();
    expect(screen.getByText('General')).toBeTruthy();
    expect(screen.queryByText('Aspirante: Pediatría')).toBeNull();
  });

  it('handles copy email to clipboard', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Urgencias')).toBeDefined());

    const copyButtons = screen.getAllByLabelText('Copiar correo');
    expect(copyButtons.length).toBe(2);

    fireEvent.click(copyButtons[0]);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('test@doctor.com');
    expect(Util.showToast).toHaveBeenCalledWith('Correo copiado al portapapeles');
    await waitFor(() => {});
  });

  it('does not show copy buttons if email is missing', async () => {
    Auth.getUserInfo.mockReturnValue({ name: 'No Email Doctor', email: '' });

    renderPage();
    await waitFor(() => expect(screen.getByText('Urgencias')).toBeDefined());

    expect(screen.queryByLabelText('Copiar correo')).toBeNull();
    expect(screen.getByText('Correo no asignado')).toBeTruthy();
    expect(screen.getByText('Asignar Correo')).toBeTruthy();
  });

  it('toggles a specialty and saves preferences with updateUser (PATCH)', async () => {
    renderPage();
    const button = await screen.findByRole('button', { name: 'Pediatria' });
    expect(button.className).not.toContain('v2-selected');

    fireEvent.click(button);

    await waitFor(() => {
      expect(UserService.updateUser).toHaveBeenCalledWith(123, {
        preferences: { specialties: [2], priority_category_id: 2 },
      });
    });
    expect(button.className).toContain('v2-selected');
    expect(Auth.saveUserInfo).toHaveBeenCalledWith({
      ...mockUser,
      preferences: { specialties: [2], priority_category_id: 2 },
    });
  });

  it('shows real priority specialty from saved preferences when present', async () => {
    Auth.getUserInfo.mockReturnValue({
      ...mockUser,
      preferences: { priority_category_id: 2, specialties: [2] },
    });
    renderPage();

    expect(await screen.findByText('Aspirante: Pediatria')).toBeTruthy();
    expect(screen.queryByText('Aspirante: Pediatría')).toBeNull();
  });

  it('derives displayed priority from valid selected ids, not legacy priority alone', async () => {
    Auth.getUserInfo.mockReturnValue({
      ...mockUser,
      preferences: { priority_category_id: 2, specialties: [] },
    });
    const first = renderPage();
    await screen.findByText('General');
    expect(screen.queryByText(/Aspirante:/)).toBeNull();
    first.unmount();

    Auth.getUserInfo.mockReturnValue({
      ...mockUser,
      preferences: { priority_category_id: 2, specialties: [1] },
    });
    renderPage();
    expect(await screen.findByText('Aspirante: Urgencias')).toBeTruthy();
    expect(screen.queryByText('Aspirante: Pediatria')).toBeNull();
  });

  it('clears priority_category_id when removing the priority or clearing the list', async () => {
    Auth.getUserInfo.mockReturnValue({
      ...mockUser,
      preferences: { priority_category_id: 2, specialties: [2, 3] },
    });
    const first = renderPage();
    await screen.findByText('Aspirante: Pediatria');
    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(123, {
      preferences: { specialties: [3], priority_category_id: null },
    }));
    expect(screen.queryByText('Aspirante: Pediatria')).toBeNull();
    first.unmount();

    UserService.updateUser.mockClear();
    Auth.getUserInfo.mockReturnValue({
      ...mockUser,
      preferences: { priority_category_id: 2, specialties: [2] },
    });
    renderPage();
    await screen.findByText('Aspirante: Pediatria');
    fireEvent.click(screen.getByRole('button', { name: /Pediatria/i }));
    await waitFor(() => expect(UserService.updateUser).toHaveBeenCalledWith(123, {
      preferences: { specialties: [], priority_category_id: null },
    }));
    expect(screen.queryByText(/Aspirante:/)).toBeNull();
  });
});
