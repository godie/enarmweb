import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import V2AdminAISettings from './V2AdminAISettings';
import AIService from '../../services/AIService';
import { confirmDialog } from '../../services/AlertService';

const mockPush = vi.fn();
const mockHistory = { push: mockPush, block: vi.fn() };

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useHistory: () => mockHistory };
});
vi.mock('../../services/AIService');
vi.mock('../../services/AlertService', () => ({ confirmDialog: vi.fn() }));

const baseSettings = {
  provider: 'openai_compatible',
  base_url: 'https://openrouter.ai/api/v1',
  model: 'openai/gpt-4o-mini',
  api_key_configured: true,
  source: 'database',
  updated_at: '2026-12-22T16:00:00Z',
  updated_by: { id: 1, username: 'admin_user', email: 'admin@example.com', name: 'Admin Real' },
};
const serviceUnavailable = 'El servicio de IA no está disponible en este momento. Intenta de nuevo más tarde.';

const renderPage = () => render(<V2AdminAISettings />);
const loadPage = async () => {
  renderPage();
  await screen.findByLabelText('Proveedor');
};
const configSection = () => screen.getByText('Configuración del proveedor').closest('section');

describe('V2AdminAISettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    AIService.getAdminAISettings.mockResolvedValue({ data: baseSettings });
    AIService.updateAdminAISettings.mockImplementation(async (payload) => ({
      data: {
        ...baseSettings,
        ...payload,
        api_key: undefined,
        api_key_configured: payload.clear_api_key ? false : true,
      },
    }));
    AIService.testAdminAIConnection.mockResolvedValue({
      data: { ok: true, message: 'Conexión con el proveedor de IA verificada' },
    });
    confirmDialog.mockResolvedValue(true);
    mockHistory.block.mockReset();
    mockHistory.block.mockReturnValue(vi.fn());
  });

  it('shows the loading state while fetching settings', () => {
    AIService.getAdminAISettings.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole('heading', { name: 'Inteligencia artificial' })).toBeTruthy();
    expect(screen.getByText('Cargando configuración…')).toBeTruthy();
  });

  it('loads settings with mapped source, username and write-only password field', async () => {
    await loadPage();
    expect(screen.getByLabelText('Proveedor')).toHaveValue('openai_compatible');
    expect(screen.getByLabelText('URL base')).toHaveValue('https://openrouter.ai/api/v1');
    expect(screen.getByLabelText('Modelo')).toHaveValue('openai/gpt-4o-mini');
    const keyInput = screen.getByLabelText('Reemplazar clave');
    expect(keyInput).toHaveAttribute('type', 'password');
    expect(keyInput).toHaveValue('');
    expect(keyInput).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByText('Clave configurada')).toBeTruthy();
    expect(screen.getByText('Base de datos')).toBeTruthy();
    expect(screen.getByText(/admin_user/)).toBeTruthy();
    expect(screen.getByText(/2026/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/database/i);
    expect(document.body.textContent).not.toContain('admin@example.com');
    expect(document.body.textContent).not.toContain('Admin Real');
    expect(screen.getByRole('button', { name: /Quitar clave/i })).not.toBeDisabled();
    expect(within(configSection()).getByRole('button', { name: /Probar conexión/i })).toBeTruthy();
    const saveButton = screen.getByRole('button', { name: /Guardar configuración/i });
    expect(saveButton).toBeTruthy();
    expect(saveButton.closest('.v2-case-editor-actions').style.position).toBe('static');
  });

  it.each([
    ['database', 'Base de datos'],
    ['environment', 'Variable de entorno'],
    ['none', 'Sin configurar'],
  ])('maps source %s to the friendly label without the raw token', async (source, label) => {
    AIService.getAdminAISettings.mockResolvedValueOnce({
      data: {
        ...baseSettings,
        source,
        api_key_configured: false,
        base_url: null,
        model: null,
        updated_at: null,
        updated_by: null,
      },
    });
    await loadPage();
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText(new RegExp(source, 'i'))).toBeNull();
    expect(screen.getByText('Sin clave')).toBeTruthy();
    expect(screen.getByText('Sin actualizaciones registradas.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Quitar clave/i })).toBeDisabled();
  });

  it('updates provider presets as placeholders', async () => {
    AIService.getAdminAISettings.mockResolvedValueOnce({
      data: { ...baseSettings, provider: 'google', base_url: null, model: null, source: 'none', api_key_configured: false },
    });
    await loadPage();
    expect(screen.getByLabelText('URL base')).toHaveAttribute('placeholder', 'No aplica para Google');
    expect(screen.getByLabelText('Modelo')).toHaveAttribute('placeholder', 'gemini-1.5-flash');

    fireEvent.change(screen.getByLabelText('Proveedor'), { target: { value: 'openai_compatible' } });
    expect(screen.getByLabelText('URL base')).toHaveAttribute('placeholder', 'https://openrouter.ai/api/v1');
    expect(screen.getByLabelText('Modelo')).toHaveAttribute('placeholder', 'openai/gpt-4o-mini');

    fireEvent.change(screen.getByLabelText('Proveedor'), { target: { value: 'anthropic_compatible' } });
    expect(screen.getByLabelText('URL base')).toHaveAttribute('placeholder', 'https://api.anthropic.com');
    expect(screen.getByLabelText('Modelo')).toHaveAttribute('placeholder', 'claude-3-5-haiku-latest');
    expect(screen.getByText('Para Anthropic usa https://api.anthropic.com.')).toBeTruthy();
  });

  it('disables base URL for Google and omits base_url from the PUT payload', async () => {
    await loadPage();
    expect(screen.getByLabelText('URL base')).not.toBeDisabled();
    fireEvent.change(screen.getByLabelText('Proveedor'), { target: { value: 'google' } });
    expect(screen.getByLabelText('URL base')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Guardar configuración/i }));

    await waitFor(() => expect(AIService.updateAdminAISettings).toHaveBeenCalledTimes(1));
    const payload = AIService.updateAdminAISettings.mock.calls[0][0];
    expect(payload).toEqual({ provider: 'google', model: 'openai/gpt-4o-mini' });
    expect(payload).not.toHaveProperty('base_url');
  });

  it('loads Google settings with base URL disabled and omits base_url on clear-key', async () => {
    AIService.getAdminAISettings.mockResolvedValueOnce({
      data: { ...baseSettings, provider: 'google', base_url: null, model: 'gemini-1.5-flash' },
    });
    AIService.updateAdminAISettings.mockResolvedValueOnce({
      data: { ...baseSettings, provider: 'google', base_url: null, model: 'gemini-1.5-flash', api_key_configured: false },
    });
    await loadPage();
    expect(screen.getByLabelText('URL base')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Quitar clave/i }));
    await waitFor(() => expect(AIService.updateAdminAISettings).toHaveBeenCalledWith({
      provider: 'google',
      model: 'gemini-1.5-flash',
      clear_api_key: true,
    }));
  });

  it('saves the typed API key, clears the field after success and never leaks it', async () => {
    await loadPage();
    fireEvent.change(screen.getByLabelText('Reemplazar clave'), { target: { value: 'sk-secret-123' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar configuración/i }));

    await waitFor(() => expect(AIService.updateAdminAISettings).toHaveBeenCalledWith({
      provider: 'openai_compatible',
      base_url: 'https://openrouter.ai/api/v1',
      model: 'openai/gpt-4o-mini',
      api_key: 'sk-secret-123',
    }));
    expect(await screen.findByText('Configuración guardada.')).toBeTruthy();
    expect(screen.getByLabelText('Reemplazar clave')).toHaveValue('');
    expect(document.body.textContent).not.toContain('sk-secret-123');
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('sk-secret-123');
    expect(console.error).not.toHaveBeenCalled();
  });

  it('omits api_key when the field is left blank and preserves the saved key', async () => {
    await loadPage();
    fireEvent.change(screen.getByLabelText('Modelo'), { target: { value: '  nuevo-modelo  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar configuración/i }));

    await waitFor(() => expect(AIService.updateAdminAISettings).toHaveBeenCalledTimes(1));
    const payload = AIService.updateAdminAISettings.mock.calls[0][0];
    expect(payload).toEqual({
      provider: 'openai_compatible',
      base_url: 'https://openrouter.ai/api/v1',
      model: 'nuevo-modelo',
    });
    expect(payload).not.toHaveProperty('api_key');
    expect(payload).not.toHaveProperty('clear_api_key');
    expect(screen.getByText('Clave configurada')).toBeTruthy();
  });

  it('shows mapped 422 endpoint-change error inside the main card, clears the key and never echoes it', async () => {
    AIService.updateAdminAISettings.mockRejectedValueOnce({
      response: {
        status: 422,
        data: { error_code: 'ai_api_key_required_on_endpoint_change', error: 'Raw backend AI error' },
      },
    });
    await loadPage();
    fireEvent.change(screen.getByLabelText('Reemplazar clave'), { target: { value: 'sk-secret-422' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar configuración/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Debes ingresar una clave de API al cambiar el proveedor o la URL base.');
    expect(configSection()).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(alert).not.toHaveTextContent('Raw backend AI error');
    expect(screen.getByLabelText('Reemplazar clave')).toHaveValue('');
    expect(document.body.textContent).not.toContain('sk-secret-422');
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('sk-secret-422');
    expect(console.error).toHaveBeenCalledWith('Error saving AI settings:', 422);
  });

  it.each([
    [503, {}, serviceUnavailable],
    [429, { headers: { 'Retry-After': '12' } }, 'Demasiados intentos, espera un momento e intenta de nuevo en 12 segundos.'],
    [401, {}, 'Tu sesión expiró. Inicia sesión de nuevo.'],
  ])('shows clear save errors for HTTP %s inside the main screen', async (status, extra, expected) => {
    AIService.updateAdminAISettings.mockRejectedValueOnce({ response: { status, ...extra, data: { error: 'raw error' } } });
    await loadPage();
    fireEvent.change(screen.getByLabelText('Reemplazar clave'), { target: { value: 'sk-secret-error' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar configuración/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(expected);
    expect(configSection()).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(alert).not.toHaveTextContent('raw error');
    expect(screen.getByLabelText('Reemplazar clave')).toHaveValue('');
    expect(JSON.stringify(console.error.mock.calls)).not.toContain('sk-secret-error');
  });

  it.each([
    [401, 'Tu sesión expiró. Inicia sesión de nuevo.'],
    [503, serviceUnavailable],
  ])('shows load error %s with retry and recovers', async (status, expected) => {
    AIService.getAdminAISettings.mockRejectedValueOnce({ response: { status, data: { error: 'raw' } } });
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(expected);
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByLabelText('Proveedor')).toHaveValue('openai_compatible');
  });

  it('tests the connection and shows success, API error and 503 inside the main card', async () => {
    await loadPage();
    const testButton = within(configSection()).getByRole('button', { name: /Probar conexión/i });
    fireEvent.click(testButton);
    expect(await screen.findByText('Conexión con el proveedor de IA verificada')).toBeTruthy();
    expect(AIService.testAdminAIConnection).toHaveBeenCalledTimes(1);

    AIService.testAdminAIConnection.mockResolvedValueOnce({ data: { ok: false, message: 'No se pudo verificar el proveedor de IA' } });
    fireEvent.click(testButton);
    expect(await screen.findByText('No se pudo verificar el proveedor de IA')).toBeTruthy();
    expect(within(configSection()).getByText('No se pudo verificar el proveedor de IA')).toBeTruthy();

    AIService.testAdminAIConnection.mockRejectedValueOnce({
      response: { status: 503, data: { message: 'Proveedor caído con detalle interno' } },
    });
    fireEvent.click(testButton);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(serviceUnavailable);
    expect(alert).not.toHaveTextContent('Proveedor caído con detalle interno');
    expect(within(configSection()).getByText(serviceUnavailable)).toBeTruthy();
  });

  it('confirms before clearing the key and updates the badge', async () => {
    await loadPage();
    confirmDialog.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: /Quitar clave/i }));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(AIService.updateAdminAISettings).not.toHaveBeenCalled();

    confirmDialog.mockResolvedValueOnce(true);
    AIService.updateAdminAISettings.mockResolvedValueOnce({
      data: { ...baseSettings, api_key_configured: false },
    });
    fireEvent.click(screen.getByRole('button', { name: /Quitar clave/i }));

    await waitFor(() => expect(AIService.updateAdminAISettings).toHaveBeenCalledWith({
      provider: 'openai_compatible',
      base_url: 'https://openrouter.ai/api/v1',
      model: 'openai/gpt-4o-mini',
      clear_api_key: true,
    }));
    expect(await screen.findByText('Clave de API eliminada.')).toBeTruthy();
    expect(screen.getByText('Sin clave')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Quitar clave/i })).toBeDisabled();
    expect(screen.getByLabelText('Reemplazar clave')).toHaveValue('');
  });

  it('clearing the key keeps unsaved form edits and does not persist them', async () => {
    await loadPage();
    const blockCallback = mockHistory.block.mock.calls[0][0];
    fireEvent.change(screen.getByLabelText('Modelo'), { target: { value: 'modelo-sin-guardar' } });
    AIService.updateAdminAISettings.mockResolvedValueOnce({
      data: { ...baseSettings, api_key_configured: false },
    });

    fireEvent.click(screen.getByRole('button', { name: /Quitar clave/i }));

    await waitFor(() => expect(AIService.updateAdminAISettings).toHaveBeenCalledWith({
      provider: 'openai_compatible',
      base_url: 'https://openrouter.ai/api/v1',
      model: 'openai/gpt-4o-mini',
      clear_api_key: true,
    }));
    expect(await screen.findByText('Clave de API eliminada.')).toBeTruthy();
    expect(screen.getByLabelText('Modelo')).toHaveValue('modelo-sin-guardar');
    expect(blockCallback({ pathname: '/admin' }, 'PUSH')).toBeTruthy();
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  it('guards unsaved changes on beforeunload, Volver and Cancelar, and clears after save', async () => {
    await loadPage();
    const blockCallback = mockHistory.block.mock.calls[0][0];
    expect(blockCallback({ pathname: '/admin' }, 'PUSH')).toBeUndefined();
    const cleanUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanUnload);
    expect(cleanUnload.defaultPrevented).toBe(false);

    fireEvent.change(screen.getByLabelText('Modelo'), { target: { value: 'otro-modelo' } });
    const dirtyUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyUnload);
    expect(dirtyUnload.defaultPrevented).toBe(true);
    expect(blockCallback({ pathname: '/admin' }, 'PUSH')).toBeTruthy();

    confirmDialog.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(mockPush).not.toHaveBeenCalled();

    confirmDialog.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/admin'));

    mockPush.mockClear();
    fireEvent.change(screen.getByLabelText('Modelo'), { target: { value: 'modelo-guardado' } });
    fireEvent.change(screen.getByLabelText('Reemplazar clave'), { target: { value: 'sk-save-clear' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar configuración/i }));
    await screen.findByText('Configuración guardada.');
    expect(blockCallback({ pathname: '/admin' }, 'PUSH')).toBeUndefined();
    const finalUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(finalUnload);
    expect(finalUnload.defaultPrevented).toBe(false);
    expect(screen.getByLabelText('Reemplazar clave')).toHaveValue('');
  });
});
