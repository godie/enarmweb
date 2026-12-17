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
    expect(container.querySelector('a[href="/admin/edit/especialidad/1"]').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Eliminar especialidad Cardiología').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Editar especialidad Cardiología').title).toBe('Editar especialidad Cardiología');

    fireEvent.change(screen.getByLabelText('Buscar especialidad'), { target: { value: 'pediat' } });
    await waitFor(() => expect(screen.queryByText('Cardiología')).toBeNull(), { timeout: 1200 });
    expect(screen.getByText('Pediatría')).toBeTruthy();
    expect(screen.getByText('Mostrando 1–1 de 1 especialidades')).toBeTruthy();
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

    CategoryAdminService.deleteCategory.mockRejectedValueOnce({ response: { status: 409, data: { error: 'La especialidad tiene contenido asociado; no se puede eliminar' } } });
    fireEvent.click(screen.getByLabelText('Eliminar especialidad Pediatría'));
    fireEvent.change(screen.getByLabelText('Contraseña de administrador'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    expect(await screen.findByText('La especialidad tiene contenido asociado; no se puede eliminar')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
