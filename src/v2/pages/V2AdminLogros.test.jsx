import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router-dom';
import V2AdminLogros from './V2AdminLogros';
import V2AdminLogroForm from './V2AdminLogroForm';
import AchievementService from '../../services/AchievementService';
import { confirmDialog } from '../../services/AlertService';

vi.mock('../../services/AchievementService');
vi.mock('../../services/AlertService', () => ({
  confirmDialog: vi.fn(),
  alertSuccess: vi.fn(),
  alertError: vi.fn(),
}));

const logros = [
  { id: 7, name: 'Primera sangre', description: 'Primer examen', points: 30, icon_url: '' },
  { id: 8, name: 'Maestro', description: 'Completó todo', points: 100, icon_url: 'https://cdn/icon.png' },
];

const renderList = () => render(<MemoryRouter><V2AdminLogros /></MemoryRouter>);

describe('V2AdminLogros', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    AchievementService.getAchievements.mockResolvedValue({ data: logros });
    confirmDialog.mockResolvedValue(true);
  });

  it('lists logros with flat actions, search and icon filter', async () => {
    const { container } = renderList();
    await waitFor(() => expect(screen.getByText('Primera sangre')).toBeTruthy());
    expect(container.querySelector('a[href="/admin/logros/edit/7"]').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Eliminar logro Primera sangre').className).toContain('v2-btn-flat');
    expect(screen.getByLabelText('Editar logro Primera sangre').title).toBe('Editar logro Primera sangre');

    fireEvent.change(screen.getByLabelText('Icono'), { target: { value: 'with' } });
    expect(await screen.findByText('Maestro')).toBeTruthy();
    expect(screen.queryByText('Primera sangre')).toBeNull();

    fireEvent.change(screen.getByLabelText('Icono'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Buscar logro'), { target: { value: 'sangre' } });
    await waitFor(() => expect(screen.queryByText('Maestro')).toBeNull(), { timeout: 1200 });
    expect(screen.getByText('Primera sangre')).toBeTruthy();
    expect(screen.getByText('Mostrando 1–1 de 1 logros')).toBeTruthy();
  });

  it('renders a V2 table without Materialize classes', async () => {
    const { container } = renderList();
    await waitFor(() => expect(screen.getByText('Primera sangre')).toBeTruthy());

    const table = container.querySelector('table');
    expect(table.className).toContain('v2-table');
    expect(table.className).not.toContain('highlight');
    expect(table.className).not.toContain('responsive-table');
    expect(table.parentElement.className).toContain('v2-table-wrap');
  });

  it('deletes a row after confirmation', async () => {
    AchievementService.deleteAchievement.mockResolvedValue({ data: {} });
    renderList();
    await waitFor(() => expect(screen.getByText('Primera sangre')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Eliminar logro Primera sangre'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    await waitFor(() => {
      expect(AchievementService.deleteAchievement).toHaveBeenCalledWith(7);
      expect(screen.queryByText('Primera sangre')).toBeNull();
    });
  });

  it('does not delete when cancelled', async () => {
    confirmDialog.mockResolvedValue(false);
    renderList();
    await waitFor(() => expect(screen.getByText('Primera sangre')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Eliminar logro Primera sangre'));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalled());
    expect(AchievementService.deleteAchievement).not.toHaveBeenCalled();
  });

  it('paginates past record 50, resets on filter/pageSize change, and clamps on last-page delete', async () => {
    const manyLogros = Array.from({ length: 51 }, (_, idx) => ({
      id: idx + 1,
      name: `Logro ${idx + 1}`,
      description: `Meta ${idx + 1}`,
      points: 10,
      icon_url: idx % 2 === 0 ? 'https://cdn/icon.png' : '',
    }));
    AchievementService.getAchievements.mockResolvedValue({ data: manyLogros });
    AchievementService.deleteAchievement.mockResolvedValue({ data: {} });

    renderList();
    expect(await screen.findByText('Mostrando 1–10 de 51 logros')).toBeTruthy();
    expect(screen.getByText('Página 1 de 6')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Mostrar'), { target: { value: '50' } });
    expect(screen.getByText('Mostrando 1–50 de 51 logros')).toBeTruthy();
    expect(screen.getByText('Página 1 de 2')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Página siguiente'));
    expect(screen.getByText('Mostrando 51–51 de 51 logros')).toBeTruthy();
    expect(screen.getByText('Logro 51')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Eliminar logro Logro 51'));
    await waitFor(() => expect(AchievementService.deleteAchievement).toHaveBeenCalledWith(51));
    expect(await screen.findByText('Mostrando 1–50 de 50 logros')).toBeTruthy();
    expect(screen.queryByLabelText('Página siguiente')).toBeNull();
    expect(screen.getByText('Logro 1')).toBeTruthy();
  });

  it('auto-retries once on load failure and renders data on retry success', async () => {
    AchievementService.getAchievements
      .mockRejectedValueOnce(new Error('cold start'))
      .mockResolvedValueOnce({ data: logros });
    renderList();
    await waitFor(() => expect(AchievementService.getAchievements).toHaveBeenCalledTimes(2), { timeout: 2500 });
    expect(await screen.findByText('Primera sangre')).toBeTruthy();
    expect(screen.queryByText('No se pudieron cargar los logros.')).toBeNull();
  });

  it('shows error after the single retry also fails', async () => {
    AchievementService.getAchievements.mockRejectedValue(new Error('down'));
    renderList();
    expect(await screen.findByText('No se pudieron cargar los logros.', {}, { timeout: 2500 })).toBeTruthy();
    expect(AchievementService.getAchievements).toHaveBeenCalledTimes(2);
  });

  it('create form saves a new logro with rounded textarea', async () => {
    AchievementService.createAchievement.mockResolvedValue({ data: { id: 9 } });
    render(<MemoryRouter><V2AdminLogroForm /></MemoryRouter>);
    expect(screen.getByLabelText(/Descripción/i).className).toContain('v2-textarea');
    expect(screen.getByLabelText(/Descripción/i).className).toContain('v2-input');

    fireEvent.change(screen.getByLabelText(/Nombre/i), { target: { value: 'Nuevo logro' } });
    fireEvent.change(screen.getByLabelText(/Descripción/i), { target: { value: 'Desc' } });
    fireEvent.change(screen.getByLabelText(/Puntos/i), { target: { value: '50' } });
    fireEvent.click(screen.getByText('Guardar logro'));

    await waitFor(() => {
      expect(AchievementService.createAchievement).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Nuevo logro', points: 50, criteria: { type: 'exams_completed', count: 1 } })
      );
    });
  });

  it('sends supported exams_completed criteria by default and shows error without logging sensitive axios config', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sensitiveError = {
      message: 'Request failed with status code 422',
      response: { status: 422, data: { errors: ['Criteria can\'t be blank'] } },
      config: {
        data: JSON.stringify({ achievement: { name: 'E2E T5 Logro', criteria: { type: 'exams_completed', count: 1 } }, token: 'secret-logro-token' }),
        headers: { Authorization: 'bearer secret-logro-auth' },
      },
    };
    AchievementService.createAchievement.mockRejectedValueOnce(sensitiveError);
    render(<MemoryRouter><V2AdminLogroForm /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/Nombre/i), { target: { value: 'E2E T5 Logro' } });
    fireEvent.change(screen.getByLabelText(/Descripción/i), { target: { value: 'E2E T5 Descripción' } });
    fireEvent.change(screen.getByLabelText(/Puntos/i), { target: { value: '25' } });
    fireEvent.click(screen.getByText('Guardar logro'));

    expect(await screen.findByText('No se pudo guardar el logro.')).toBeTruthy();
    expect(AchievementService.createAchievement).toHaveBeenCalledWith(expect.objectContaining({ criteria: { type: 'exams_completed', count: 1 } }));
    const serialized = JSON.stringify(consoleSpy.mock.calls);
    expect(serialized).not.toContain('secret-logro-token');
    expect(serialized).not.toContain('secret-logro-auth');
    expect(consoleSpy.mock.calls.flat()).not.toContain(sensitiveError);
    consoleSpy.mockRestore();
  });

  it('preserves supported criteria on PUT when editing a logro', async () => {
    AchievementService.getAchievements.mockResolvedValue({
      data: [{ id: 7, name: 'Logro real', description: 'Desc', icon_url: '', points: 10, criteria: { type: 'exams_completed', count: 5 } }],
    });
    AchievementService.updateAchievement.mockResolvedValue({ data: { id: 7 } });
    render(
      <MemoryRouter initialEntries={['/admin/logros/edit/7']}>
        <Route path="/admin/logros/edit/:id"><V2AdminLogroForm /></Route>
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByLabelText(/Nombre/i).value).toBe('Logro real'));
    fireEvent.change(screen.getByLabelText(/Descripción/i), { target: { value: 'Desc editada' } });
    fireEvent.click(screen.getByText('Guardar logro'));
    await waitFor(() => expect(AchievementService.updateAchievement).toHaveBeenCalledWith(
      '7',
      { name: 'Logro real', description: 'Desc editada', icon_url: '', points: 10, criteria: { type: 'exams_completed', count: 5 } }
    ));
  });

  it('blocks edit form when GET fails and allows retry without mutating', async () => {
    AchievementService.getAchievements.mockRejectedValue(new Error('down'));
    AchievementService.updateAchievement.mockResolvedValue({ data: { id: 7 } });
    render(
      <MemoryRouter initialEntries={['/admin/logros/edit/7']}>
        <Route path="/admin/logros/edit/:id"><V2AdminLogroForm /></Route>
      </MemoryRouter>
    );

    expect(await screen.findByText('No se pudo cargar el logro.', {}, { timeout: 2500 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Guardar logro' })).toBeNull();
    expect(screen.queryByLabelText(/Nombre/i)).toBeNull();
    expect(AchievementService.updateAchievement).not.toHaveBeenCalled();

    AchievementService.getAchievements.mockResolvedValue({
      data: [{ id: 7, name: 'Logro real', description: 'Desc', icon_url: '', points: 10 }],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.getByLabelText(/Nombre/i).value).toBe('Logro real'));
    expect(screen.getByRole('button', { name: 'Guardar logro' })).toBeTruthy();
    expect(AchievementService.updateAchievement).not.toHaveBeenCalled();
  });

  it('shows dismissible success banner on delete and clears empty filtered state', async () => {
    AchievementService.deleteAchievement.mockResolvedValue({ data: {} });
    renderList();
    await waitFor(() => expect(screen.getByText('Primera sangre')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Eliminar logro Primera sangre'));
    expect(await screen.findByText('Logro eliminado correctamente.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByText('Logro eliminado correctamente.')).toBeNull();

    fireEvent.change(screen.getByLabelText('Buscar logro'), { target: { value: 'inexistente' } });
    expect(await screen.findByText('No se encontraron logros.', {}, { timeout: 1200 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getByLabelText('Buscar logro').value).toBe('');
    expect(screen.getByText('Maestro')).toBeTruthy();
  });

});
