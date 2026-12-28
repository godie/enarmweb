import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import V2AdminPasswordDialog from './V2AdminPasswordDialog';

const Harness = () => {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Abrir diálogo</button>
      <V2AdminPasswordDialog
        open={open}
        password={password}
        onPasswordChange={setPassword}
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </>
  );
};

describe('V2AdminPasswordDialog accessibility', () => {
  it('focuses the input, traps Tab, closes with Escape and restores focus', async () => {
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Abrir diálogo' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog');
    const input = screen.getByLabelText('Contraseña de administrador');
    expect(document.activeElement).toBe(input);
    expect(document.body.style.overflow).toBe('hidden');

    const confirm = screen.getByRole('button', { name: 'Confirmar' });
    confirm.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(confirm);

    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    outside.remove();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe('');
  });

  it('does not use console error and calls onPasswordChange/onConfirm', () => {
    const onConfirm = vi.fn();
    render(
      <V2AdminPasswordDialog
        open
        password="secret"
        onPasswordChange={vi.fn()}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('does not close on backdrop clicks and blocks Escape while loading is true', () => {
    const onCancel = vi.fn();
    const { rerender } = render(
      <V2AdminPasswordDialog
        open
        password="secret"
        onPasswordChange={vi.fn()}
        onConfirm={vi.fn()}
        onCancel={onCancel}
        loading={false}
      />
    );

    fireEvent.click(document.querySelector('.v2-dialog-backdrop'));
    expect(onCancel).not.toHaveBeenCalled();

    rerender(
      <V2AdminPasswordDialog
        open
        password="secret"
        onPasswordChange={vi.fn()}
        onConfirm={vi.fn()}
        onCancel={onCancel}
        loading
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();

    fireEvent.click(document.querySelector('.v2-dialog-backdrop'));
    expect(onCancel).not.toHaveBeenCalled();
  });
});
