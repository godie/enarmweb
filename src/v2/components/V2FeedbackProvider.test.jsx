import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import V2FeedbackProvider from './V2FeedbackProvider';
import V2AlertBanner from './V2AlertBanner';
import { confirmAction, showSnackbar } from '../services/feedbackBus';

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
});
