import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import V2AdminFormShell from './V2AdminFormShell';

describe('V2AdminFormShell', () => {
  it('renders loading state while hiding form content', () => {
    render(
      <V2AdminFormShell
        title='Editar flashcard'
        loading
        loadingLabel='Cargando flashcard…'
        onBack={vi.fn()}
      >
        <input aria-label='Frente' />
      </V2AdminFormShell>
    );

    expect(screen.getByRole('status', { name: 'Cargando flashcard…' })).toBeTruthy();
    expect(screen.queryByLabelText('Frente')).toBeNull();
    expect(screen.queryByText('Cambios sin guardar')).toBeNull();
  });

  it('renders loadError with Reintentar and hides the editable form', () => {
    const onRetryLoad = vi.fn();
    const onBack = vi.fn();
    render(
      <V2AdminFormShell
        title='Editar especialidad'
        loadError='Ocurrió un error al cargar la especialidad.'
        loadErrorDetail='No se puede editar porque no se cargó la especialidad.'
        loadErrorBackLabel='Volver a especialidades'
        onRetryLoad={onRetryLoad}
        onBack={onBack}
      >
        <input aria-label='Especialidad' />
      </V2AdminFormShell>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Ocurrió un error al cargar la especialidad.');
    expect(screen.getByText('No se puede editar porque no se cargó la especialidad.')).toBeTruthy();
    expect(screen.queryByLabelText('Especialidad')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetryLoad).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Volver a especialidades' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('renders saveError with dismiss only (never Reintentar) while keeping form inputs visible', () => {
    const onDismissSaveError = vi.fn();
    const onRetryLoad = vi.fn();
    render(
      <V2AdminFormShell
        title='Editar flashcard'
        isDirty
        saveError='No se pudo actualizar la flashcard. Inténtalo de nuevo.'
        onDismissSaveError={onDismissSaveError}
        onRetryLoad={onRetryLoad}
        onBack={vi.fn()}
      >
        <input aria-label='Frente' defaultValue='Texto editado' />
      </V2AdminFormShell>
    );

    expect(screen.getByText('Cambios sin guardar')).toBeTruthy();
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo actualizar la flashcard. Inténtalo de nuevo.');
    expect(screen.queryByRole('button', { name: /Reintentar/i })).toBeNull();
    expect(screen.getByLabelText('Frente')).toHaveValue('Texto editado');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(onDismissSaveError).toHaveBeenCalledTimes(1);
    expect(onRetryLoad).not.toHaveBeenCalled();
  });

  it('hides unsaved badge in readOnly mode', () => {
    render(
      <V2AdminFormShell
        title='Ver pregunta #9'
        variant='wide'
        isDirty
        readOnly
        onBack={vi.fn()}
      >
        <div>Solo lectura</div>
      </V2AdminFormShell>
    );

    expect(screen.queryByText('Cambios sin guardar')).toBeNull();
    expect(screen.getByText('Solo lectura')).toBeTruthy();
  });

  it('scrolls the saveError banner into view and focuses it when a save error appears', () => {
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;

    try {
      const { rerender } = render(
        <V2AdminFormShell
          title='Editar pregunta'
          variant='wide'
          saveError={null}
          onDismissSaveError={vi.fn()}
          onBack={vi.fn()}
        >
          <input aria-label='Enunciado' />
        </V2AdminFormShell>
      );

      expect(scrollIntoView).not.toHaveBeenCalled();

      rerender(
        <V2AdminFormShell
          title='Editar pregunta'
          variant='wide'
          saveError='Corrige las respuestas antes de guardar.'
          onDismissSaveError={vi.fn()}
          onBack={vi.fn()}
        >
          <input aria-label='Enunciado' />
        </V2AdminFormShell>
      );

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });

      const alertBanner = screen.getByRole('alert');
      expect(document.activeElement).toBe(alertBanner.parentElement);
    } finally {
      if (originalScrollIntoView) {
        Element.prototype.scrollIntoView = originalScrollIntoView;
      } else {
        delete Element.prototype.scrollIntoView;
      }
    }
  });
});
