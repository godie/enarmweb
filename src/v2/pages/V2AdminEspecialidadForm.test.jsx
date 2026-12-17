import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminEspecialidadForm from './V2AdminEspecialidadForm';
import ExamService from '../../services/ExamService';
import CategoryAdminService from '../../services/CategoryAdminService';

const mockPush = vi.fn();
let mockParams = {};
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useHistory: () => ({ push: mockPush }),
    useParams: () => mockParams,
  };
});

vi.mock('../../services/ExamService');
vi.mock('../../services/CategoryAdminService');

const renderPage = () => render(
  <MemoryRouter>
    <V2AdminEspecialidadForm />
  </MemoryRouter>
);

describe('V2AdminEspecialidadForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParams = {};
    CategoryAdminService.saveCategory.mockResolvedValue({ data: { id: 3 } });
    ExamService.getCategory.mockResolvedValue({ data: { id: 1, name: 'Cardiología', description: 'Corazón' } });
  });

  it('creates a specialty after confirming admin password and uses rounded textarea', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Nueva especialidad' })).toBeTruthy();
    expect(screen.getByLabelText('Descripción').className).toContain('v2-textarea');

    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: 'Nefrología' } });
    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Riñones' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar especialidad' }));

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(CategoryAdminService.saveCategory).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(CategoryAdminService.saveCategory).toHaveBeenCalledWith(
      { id: 0, name: 'Nefrología', description: 'Riñones' },
      'secret123'
    ));
    expect(mockPush).toHaveBeenCalledWith('/admin/especialidades');
  });

  it('loads existing specialty and keeps dialog open on wrong password', async () => {
    mockParams = { identificador: '1' };
    CategoryAdminService.saveCategory.mockRejectedValueOnce({ response: { status: 403 } });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Editar especialidad' })).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('Especialidad').value).toBe('Cardiología'));

    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Corazón y vasos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar especialidad' }));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Contraseña de administrador incorrecta.')).toBeTruthy();
    expect(CategoryAdminService.saveCategory).toHaveBeenCalledWith(
      { id: 1, name: 'Cardiología', description: 'Corazón y vasos' },
      'bad'
    );
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('shows page error and closes dialog on non-auth save failure', async () => {
    CategoryAdminService.saveCategory.mockRejectedValueOnce({ response: { status: 422, data: { error: 'Datos inválidos' } } });
    renderPage();
    await screen.findByRole('heading', { name: 'Nueva especialidad' });
    fireEvent.change(screen.getByLabelText('Especialidad'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar especialidad' }));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Datos inválidos')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
