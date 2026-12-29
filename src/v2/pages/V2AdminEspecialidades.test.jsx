import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import V2AdminEspecialidades from './V2AdminEspecialidades';
import ExamService from '../../services/ExamService';
import CategoryAdminService from '../../services/CategoryAdminService';

vi.mock('../../services/ExamService');
vi.mock('../../services/CategoryAdminService');

const cats = [
  { id: 1, name: 'Cardiología', description: 'Corazón' },
  { id: 2, name: 'Pediatría', description: 'Niños' },
];

const renderPage = () => render(<MemoryRouter><V2AdminEspecialidades /></MemoryRouter>);

describe('V2AdminEspecialidades', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ExamService.loadCategories.mockResolvedValue({ data: cats });
  });

  it('lists especialidades with flat actions and search', async () => {
    const { container } = renderPage();
    await waitFor(() => expect(screen.getByText('Cardiología')).toBeTruthy());
    expect(screen.getByRole('button', { name: /Nueva especialidad/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Limpiar caché/i })).toBeNull();
    expect(container.querySelector('a[href="/admin/edit/especialidad/1"]').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Eliminar especialidad Cardiología').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Editar especialidad Cardiología').title).toBe('Editar especialidad Cardiología');

    fireEvent.change(screen.getByLabelText('Buscar especialidad'), { target: { value: 'pediat' } });
    await waitFor(() => expect(screen.queryByText('Cardiología')).toBeNull(), { timeout: 1200 });
    expect(screen.getByText('Pediatría')).toBeTruthy();
    expect(screen.getByText('Mostrando 1–1 de 1 especialidades')).toBeTruthy();
  });

  it('renders a V2 table without Materialize classes', async () => {
    const { container } = renderPage();
    await waitFor(() => expect(screen.getByText('Cardiología')).toBeTruthy());

    const table = container.querySelector('table');
    expect(table.className).toContain('v2-table');
    expect(table.className).not.toContain('highlight');
    expect(table.className).not.toContain('responsive-table');
    expect(table.parentElement.className).toContain('v2-table-wrap');
  });

  it('shows empty state', async () => {
    ExamService.loadCategories.mockResolvedValue({ data: [] });
    renderPage();
    await waitFor(() => expect(screen.getByText(/No hay especialidades registradas/i)).toBeTruthy());
  });

  it('requires admin password dialog before deleting and calls DELETE with current_password', async () => {
    CategoryAdminService.deleteCategory.mockResolvedValue({});
    const { container } = renderPage();
    await waitFor(() => expect(screen.getByText('Cardiología')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Eliminar especialidad Cardiología'));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Para eliminar "Cardiología"/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(CategoryAdminService.deleteCategory).toHaveBeenCalledWith(1, 'secret123'));
    await waitFor(() => expect(screen.queryByText('Cardiología')).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(container.querySelectorAll('table tbody tr').length).toBe(1);
  });

  it('does not log sensitive axios config when delete fails', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sensitiveError = {
      message: 'Request failed with status code 409',
      response: { status: 409, data: { error_code: 'category_in_use', error: 'Raw conflict message' } },
      config: {
        data: JSON.stringify({ current_password: 'super-secret-password' }),
        headers: { Authorization: 'bearer secret-token-value' },
      },
    };
    CategoryAdminService.deleteCategory.mockRejectedValueOnce(sensitiveError);
    renderPage();
    await waitFor(() => expect(screen.getByText('Cardiología')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Eliminar especialidad Cardiología'));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'super-secret-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    expect(await screen.findByText('La especialidad tiene contenido asociado y no se puede eliminar.')).toBeTruthy();
    const serialized = JSON.stringify(consoleSpy.mock.calls);
    expect(serialized).not.toContain('super-secret-password');
    expect(serialized).not.toContain('secret-token-value');
    expect(consoleSpy.mock.calls.flat()).not.toContain(sensitiveError);
    consoleSpy.mockRestore();
  });

  it('paginates past record 50, resets on pageSize/search change, and clamps on last-page delete', async () => {
    const manyCats = Array.from({ length: 51 }, (_, idx) => ({
      id: idx + 1,
      name: `Especialidad ${idx + 1}`,
      description: `Descripción ${idx + 1}`,
    }));
    ExamService.loadCategories.mockResolvedValue({ data: manyCats });
    CategoryAdminService.deleteCategory.mockResolvedValue({});

    renderPage();
    expect(await screen.findByText('Mostrando 1–10 de 51 especialidades')).toBeTruthy();
    expect(screen.getByText('Página 1 de 6')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Mostrar'), { target: { value: '50' } });
    expect(screen.getByText('Mostrando 1–50 de 51 especialidades')).toBeTruthy();
    expect(screen.getByText('Página 1 de 2')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(screen.getByText('Mostrando 51–51 de 51 especialidades')).toBeTruthy();
    expect(screen.getByText('Especialidad 51')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Eliminar especialidad Especialidad 51'));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(CategoryAdminService.deleteCategory).toHaveBeenCalledWith(51, 'secret123'));
    expect(await screen.findByText('Mostrando 1–50 de 50 especialidades')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
    expect(screen.getByText('Especialidad 1')).toBeTruthy();
  });

  it('keeps dialog open with error on 403 and page error on 409', async () => {
    CategoryAdminService.deleteCategory.mockRejectedValueOnce({ response: { status: 403 } });
    renderPage();
    await waitFor(() => expect(screen.getByText('Cardiología')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Eliminar especialidad Cardiología'));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    expect(await screen.findByText('Contraseña de administrador incorrecta.')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    CategoryAdminService.deleteCategory.mockRejectedValueOnce({ response: { status: 409, data: { error_code: 'category_in_use', error: 'Raw conflict message' } } });
    fireEvent.click(screen.getByLabelText('Eliminar especialidad Pediatría'));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    expect(await screen.findByText('La especialidad tiene contenido asociado y no se puede eliminar.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reloads categories via Actualizar with confirmation banner, clears filters, and shows success banner on delete', async () => {
    ExamService.loadCategories
      .mockResolvedValueOnce({ data: cats })
      .mockResolvedValueOnce({
        data: [...cats, { id: 3, name: 'Neurología', description: 'Sistema nervioso' }],
      });
    CategoryAdminService.deleteCategory.mockResolvedValue({});

    renderPage();
    expect(await screen.findByText('Cardiología')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Limpiar caché/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Actualizar/i }));
    expect(await screen.findByText('Neurología')).toBeTruthy();
    expect(screen.getByText('Especialidades actualizadas correctamente.')).toBeTruthy();
    expect(ExamService.loadCategories).toHaveBeenCalledTimes(2);

    fireEvent.change(screen.getByLabelText('Buscar especialidad'), { target: { value: 'ninguna' } });
    expect(await screen.findByText('No se encontraron especialidades.', {}, { timeout: 1200 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getByLabelText('Buscar especialidad').value).toBe('');
    expect(screen.getByText('Cardiología')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Eliminar especialidad Cardiología'));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    expect(await screen.findByText('Especialidad eliminada correctamente.')).toBeTruthy();
  });
});
