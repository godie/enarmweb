import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import V2ClinicalVignette from './V2ClinicalVignette';
import { resetOverlayManager } from '../utils/overlayManager';

describe('V2ClinicalVignette', () => {
  afterEach(() => {
    resetOverlayManager();
  });

  it('renders title, description, and headerAction without an image frame when imageUrl is omitted', () => {
    render(
      <V2ClinicalVignette
        title='Neumonía adquirida en la comunidad'
        description='Paciente masculino de 64 años con fiebre y tos productiva.'
        headerAction={<button type='button'>Salir</button>}
      />
    );

    expect(screen.getByRole('heading', { name: 'Neumonía adquirida en la comunidad' })).toBeTruthy();
    expect(screen.getByText('Paciente masculino de 64 años con fiebre y tos productiva.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Salir' })).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('button', { name: /Ampliar imagen/i })).toBeNull();
  });

  it('renders diagnostic image with descriptive alt text and opens/closes zoom lightbox via button and Esc', () => {
    render(
      <V2ClinicalVignette
        title='Neumonía adquirida en la comunidad'
        description='Cuadro clínico respiratorio.'
        imageUrl='https://api.example.com/rails/active_storage/blobs/rx-torax.png'
      />
    );

    const img = screen.getByRole('img', { name: 'Imagen clínica: Neumonía adquirida en la comunidad' });
    expect(img).toHaveAttribute('src', 'https://api.example.com/rails/active_storage/blobs/rx-torax.png');

    const trigger = screen.getByRole('button', { name: /Ampliar imagen: Imagen clínica: Neumonía adquirida en la comunidad/i });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();
    expect(within(dialog).getByRole('img', { name: 'Imagen clínica: Neumonía adquirida en la comunidad' })).toHaveAttribute(
      'src',
      'https://api.example.com/rails/active_storage/blobs/rx-torax.png'
    );

    // Close via Esc and verify focus returns to trigger
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Open by clicking the image directly and close via close button
    fireEvent.click(img);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar imagen ampliada' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes lightbox on backdrop click without closing on dialog clicks and restores focus to trigger', () => {
    render(
      <V2ClinicalVignette
        title='Neumonía adquirida en la comunidad'
        description='Cuadro clínico respiratorio.'
        imageUrl='https://api.example.com/rails/active_storage/blobs/rx-torax.png'
      />
    );

    const trigger = screen.getByRole('button', { name: /Ampliar imagen: Imagen clínica: Neumonía adquirida en la comunidad/i });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    const closeButton = screen.getByRole('button', { name: 'Cerrar imagen ampliada' });
    expect(document.activeElement).toBe(closeButton);

    // Clicking inside the dialog does not close it
    fireEvent.click(dialog);
    expect(screen.getByRole('dialog')).toBeTruthy();

    // Clicking the backdrop closes the lightbox and restores focus to trigger
    const backdrop = dialog.parentElement;
    expect(backdrop).toHaveClass('v2-vignette-lightbox-backdrop');
    fireEvent.click(backdrop);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('renders a clear fallback with Reintentar when image fails to load and recovers on retry', () => {
    render(
      <V2ClinicalVignette
        title='Caso con imagen rota'
        description='Descripción clínica.'
        imageUrl='https://api.example.com/broken.png'
      />
    );

    const img = screen.getByRole('img', { name: 'Imagen clínica: Caso con imagen rota' });
    fireEvent.error(img);

    expect(screen.getByText('No se pudo cargar la imagen clínica.')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('button', { name: /Ampliar imagen/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(screen.getByRole('img', { name: 'Imagen clínica: Caso con imagen rota' })).toBeTruthy();
  });

  it('resets error state when imageUrl changes to a new case image', () => {
    const { rerender } = render(
      <V2ClinicalVignette
        title='Caso 1'
        description='Desc 1'
        imageUrl='https://api.example.com/first.png'
      />
    );

    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByText('No se pudo cargar la imagen clínica.')).toBeTruthy();

    rerender(
      <V2ClinicalVignette
        title='Caso 2'
        description='Desc 2'
        imageUrl='https://api.example.com/second.png'
      />
    );

    expect(screen.queryByText('No se pudo cargar la imagen clínica.')).toBeNull();
    const secondImg = screen.getByRole('img', { name: 'Imagen clínica: Caso 2' });
    expect(secondImg).toHaveAttribute('src', 'https://api.example.com/second.png');
  });

  it('does not render an image for unsafe URL schemes', () => {
    ['javascript:alert(1)', 'data:text/html,<svg>', '//api.example.com/evil.png', '  javascript:alert(2)  '].forEach((url) => {
      const { unmount } = render(<V2ClinicalVignette title='Caso' imageUrl={url} />);
      expect(screen.queryByRole('img')).toBeNull();
      expect(screen.queryByRole('button', { name: /Ampliar imagen/i })).toBeNull();
      unmount();
    });
  });

  it('renders https and safe relative paths', () => {
    const { unmount: u1 } = render(
      <V2ClinicalVignette title='Caso' imageUrl='https://api.example.com/img.png' />
    );
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://api.example.com/img.png');
    u1();

    const { unmount: u2 } = render(<V2ClinicalVignette title='Caso' imageUrl='/uploads/clinical.png' />);
    expect(screen.getByRole('img')).toHaveAttribute('src', '/uploads/clinical.png');
    u2();
  });
});
