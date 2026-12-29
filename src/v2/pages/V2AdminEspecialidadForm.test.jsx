import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminEspecialidadForm from './V2AdminEspecialidadForm';
import ExamService from '../../services/ExamService';
import CategoryAdminService from '../../services/CategoryAdminService';
import { alertSuccess, confirmDialog } from '../../services/AlertService';

const mockPush = vi.fn();
const mockHistory = {
  push: mockPush,
  block: vi.fn(),
};
let mockParams = {};
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => mockHistory,
    useParams: () => mockParams,
  };
});

vi.mock('../../services/ExamService');
vi.mock('../../services/CategoryAdminService');
vi.mock('../../services/AlertService', () => ({
  alertSuccess: vi.fn(),
  confirmDialog: vi.fn(),
}));

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminEspecialidadForm />
  </MemoryRouter>
);

describe('V2AdminEspecialidadForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = {};
    mockHistory.block.mockReturnValue(vi.fn());
    alertSuccess.mockResolvedValue({ isConfirmed: true });
    confirmDialog.mockResolvedValue(true);
    CategoryAdminService.createCategory.mockResolvedValue({ data: { id: 3 } });
    CategoryAdminService.updateCategory.mockResolvedValue({ data: { id: 1 } });
    ExamService.getCategory.mockResolvedValue({ data: { id: 1, name: 'Cardiología', description: 'Corazón' } });
  });

  it('creates a specialty after confirming admin password, fires alertSuccess, and uses rounded textarea', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Nueva especialidad' })).toBeTruthy();
    expect(screen.getByLabelText('Descripción').className).toContain('v2-textarea');

    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: 'Nefrología' } });
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Riñones' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar especialidad' }));

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(CategoryAdminService.createCategory).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(CategoryAdminService.createCategory).toHaveBeenCalledWith(
      { id: 0, name: 'Nefrología', description: 'Riñones' },
      'secret123'
    ));
    expect(alertSuccess).toHaveBeenCalledWith('Especialidades', 'Especialidad creada correctamente.');
    expect(mockPush).toHaveBeenCalledWith('/admin/especialidades');
  });

  it('loads existing specialty, updates via PUT and keeps dialog open on wrong password', async () => {
    mockParams = { identificador: '1' };
    CategoryAdminService.updateCategory.mockRejectedValueOnce({ response: { status: 403 } });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Editar especialidad' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('Especialidad').value).toBe('Cardiología'));

    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Corazón y vasos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar especialidad' }));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Contraseña de administrador incorrecta.')).toBeTruthy();
    expect(CategoryAdminService.updateCategory).toHaveBeenCalledWith(
      '1',
      { id: 1, name: 'Cardiología', description: 'Corazón y vasos' },
      'bad'
    );
    expect(CategoryAdminService.createCategory).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('blocks editing when GET fails and retries cleanly with Reintentar', async () => {
    mockParams = { identificador: '1' };
    ExamService.getCategory.mockRejectedValueOnce(new Error('GET down'));
    renderPage();

    expect(await screen.findByText('Ocurrió un error al cargar la especialidad.')).toBeTruthy();
    expect(screen.getByText('No se puede editar porque no se cargó la especialidad.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Guardar especialidad' })).toBeNull();
    expect(screen.queryByLabelText('Especialidad')).toBeNull();
    expect(CategoryAdminService.createCategory).not.toHaveBeenCalled();
    expect(CategoryAdminService.updateCategory).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.getByLabelText('Especialidad')).toHaveValue('Cardiología'));
  });

  it('does not log sensitive axios config when saving fails', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sensitiveError = {
      message: 'Request failed with status code 409',
      response: { status: 409, data: { error: 'Datos inválidos' } },
      config: {
        data: JSON.stringify({ category: { name: 'X' }, current_password: 'super-secret-password' }),
        headers: { Authorization: 'bearer secret-token-value' },
      },
    };
    CategoryAdminService.createCategory.mockRejectedValueOnce(sensitiveError);
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva especialidad' });
    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar especialidad' }));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'super-secret-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('No se pudo completar la acción por un conflicto con los datos existentes.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(screen.queryByText('Datos inválidos')).toBeNull();
    const serialized = JSON.stringify(consoleSpy.mock.calls);
    expect(serialized).not.toContain('super-secret-password');
    expect(serialized).not.toContain('secret-token-value');
    expect(consoleSpy.mock.calls.flat()).not.toContain(sensitiveError);
    consoleSpy.mockRestore();
  });

  it('shows dismissible page error and closes dialog on non-auth save failure', async () => {
    CategoryAdminService.createCategory.mockRejectedValueOnce({ response: { status: 422, data: { error: 'Datos inválidos' } } });
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva especialidad' });
    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar especialidad' }));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Ocurrió un error al guardar la especialidad.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(screen.queryByText('Datos inválidos')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('guards unsaved changes on back button, Cancelar, and history block', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva especialidad' });
    const blockCallback = mockHistory.block.mock.calls[0][0];
    expect(blockCallback({ pathname: '/admin/especialidades' }, 'PUSH')).toBeUndefined();

    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: 'Dermatología' } });
    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(blockCallback({ pathname: '/admin/especialidades' }, 'PUSH')).toBeTruthy();

    confirmDialog.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(mockPush).not.toHaveBeenCalled();

    confirmDialog.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Volver a especialidades' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin/especialidades'));
  });
});
