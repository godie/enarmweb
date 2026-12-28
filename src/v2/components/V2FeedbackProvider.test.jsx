import { StrictMode } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import V2FeedbackProvider from './V2FeedbackProvider';
import V2AlertBanner from './V2AlertBanner';
import V2AdminDialog from './V2AdminDialog';
import { confirmAction, showSnackbar, subscribeConfirm } from '../../services/feedbackBus';

vi.mock('../../services/feedbackBus', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    subscribeConfirm: vi.fn((listener) => actual.subscribeConfirm(listener)),
  };
});

describe('V2AlertBanner', () => {
  it('renders with role="alert" for errors and supports Escape dismissal and retry', () => {
    const onDismiss = vi.fn();
    const onRetry = vi.fn();

    render(
      <V2AlertBanner
        variant='error'
        message='No se pudo guardar.'
        onDismiss={onDismiss}
        onRetry={onRetry}
      />
    );

    const banner = screen.getByRole('alert');
    expect(banner).toHaveTextContent('No se pudo guardar.');

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders with role="status" for info banners', () => {
    render(<V2AlertBanner variant='info' message='Información actualizada.' />);
    expect(screen.getByRole('status')).toHaveTextContent('Información actualizada.');
  });

  it('disables the retry button when retryDisabled is true', () => {
    const onRetry = vi.fn();
    render(
      <V2AlertBanner
        variant='error'
        message='Error al enviar.'
        onRetry={onRetry}
        retryDisabled
      />
    );
    const retryBtn = screen.getByRole('button', { name: 'Reintentar' });
    expect(retryBtn).toBeDisabled();
    fireEvent.click(retryBtn);
    expect(onRetry).not.toHaveBeenCalled();
  });
});

describe('V2FeedbackProvider', () => {
  it('renders a non-blocking snackbar and dismisses via button or Escape', async () => {
    render(
      <V2FeedbackProvider>
        <div>Contenido</div>
      </V2FeedbackProvider>
    );

    act(() => {
      showSnackbar('Código copiado', { variant: 'success', duration: 0 });
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Código copiado');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('status')).toBeNull();

    act(() => {
      showSnackbar('Error al guardar', { variant: 'error', duration: 0 });
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Error al guardar');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders a theme-aware confirmation dialog and resolves confirm/cancel', async () => {
    render(
      <V2FeedbackProvider>
        <div>Contenido</div>
      </V2FeedbackProvider>
    );

    let confirmPromise;
    act(() => {
      confirmPromise = confirmAction({
        title: 'Eliminar usuario',
        text: 'Esta acción no se puede deshacer.',
      });
    });

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Eliminar usuario');
    fireEvent.click(screen.getByRole('button', { name: 'Sí, continuar' }));

    await expect(confirmPromise).resolves.toBe(true);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    let cancelPromise;
    act(() => {
      cancelPromise = confirmAction({
        title: 'Eliminar examen',
        text: '¿Continuar?',
      });
    });
    await screen.findByRole('dialog');
    fireEvent.keyDown(window, { key: 'Escape' });

    await expect(cancelPromise).resolves.toBe(false);
  });

  it('traps Tab, closes with Escape and restores focus to the trigger', async () => {
    render(
      <V2FeedbackProvider>
        <div>Contenido</div>
      </V2FeedbackProvider>
    );
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.textContent = 'Abrir confirmación';
    document.body.appendChild(trigger);
    let confirmPromise;
    trigger.addEventListener('click', () => {
      confirmPromise = confirmAction({
        title: 'Eliminar usuario',
        text: 'Esta acción no se puede deshacer.',
        cancelText: 'Cancelar',
        confirmText: 'Sí, continuar',
      });
    });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeTruthy();
    const cancelButton = screen.getByRole('button', { name: 'Cancelar' });
    const confirmButton = screen.getByRole('button', { name: 'Sí, continuar' });
    expect(document.activeElement).toBe(cancelButton);

    confirmButton.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(cancelButton);

    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(confirmButton);

    fireEvent.keyDown(window, { key: 'Escape' });
    await expect(confirmPromise).resolves.toBe(false);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('resolves a dialog promise exactly once in StrictMode', async () => {
    const activeListeners = [];
    vi.mocked(subscribeConfirm).mockClear();
    render(
      <StrictMode>
        <V2FeedbackProvider>
          <div>Contenido</div>
        </V2FeedbackProvider>
      </StrictMode>
    );
    const providerListener = vi.mocked(subscribeConfirm).mock.calls.at(-1)[0];
    expect(typeof providerListener).toBe('function');
    activeListeners.push(providerListener);

    const resolve = vi.fn();
    act(() => {
      providerListener({
        title: 'Confirmar',
        text: '¿Seguro?',
        confirmText: 'Sí, continuar',
        cancelText: 'Cancelar',
        destructive: true,
        resolve,
      });
    });
    const confirmButton = await screen.findByRole('button', { name: 'Sí, continuar' });
    expect(confirmButton.className).toBe('v2-btn-destructive-filled');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      confirmButton.click();
    });

    expect(resolve).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledWith(false);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(activeListeners).toHaveLength(1);
  });

  it('sets aria-describedby only when dialog.text is present and only closes topmost dialog on Escape', async () => {
    const onCloseAdmin = vi.fn();
    render(
      <V2FeedbackProvider>
        <V2AdminDialog labelledBy='stacked-admin-title' onClose={onCloseAdmin}>
          <h2 id='stacked-admin-title'>Diálogo base</h2>
          <button type='button'>Acción base</button>
        </V2AdminDialog>
      </V2FeedbackProvider>
    );

    expect(screen.getByRole('dialog', { name: 'Diálogo base' })).toBeInTheDocument();

    let withTextPromise;
    act(() => {
      withTextPromise = confirmAction({
        title: 'Confirmar con texto',
        text: 'Detalle de confirmación.',
      });
    });

    const topDialog = await screen.findByRole('dialog', { name: 'Confirmar con texto' });
    expect(topDialog).toHaveAttribute('aria-describedby', 'v2-confirm-dialog-desc');

    // Escape closes only the topmost confirmation dialog, not the underlying V2AdminDialog
    fireEvent.keyDown(window, { key: 'Escape' });
    await expect(withTextPromise).resolves.toBe(false);
    expect(onCloseAdmin).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Diálogo base' })).toBeInTheDocument();

    let withoutTextPromise;
    act(() => {
      withoutTextPromise = confirmAction({
        title: 'Confirmar sin texto',
        text: '',
      });
    });

    const dialogWithoutDesc = await screen.findByRole('dialog', { name: 'Confirmar sin texto' });
    expect(dialogWithoutDesc).not.toHaveAttribute('aria-describedby');

    fireEvent.keyDown(window, { key: 'Escape' });
    await expect(withoutTextPromise).resolves.toBe(false);
    expect(onCloseAdmin).not.toHaveBeenCalled();
  });
});
