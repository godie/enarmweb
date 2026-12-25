import { createRef } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import V2FieldInput from './V2FieldInput';

describe('V2FieldInput', () => {
  it('renders an associated label, .v2-input without inline border/radius overrides, and helper text', () => {
    render(
      <V2FieldInput
        id='search-student'
        label='Buscar estudiante'
        helperText='Filtra por nombre o especialidad'
        placeholder='Nombre o especialidad...'
        value='Dra. Camila'
        onChange={() => {}}
      />
    );

    const input = screen.getByLabelText('Buscar estudiante');
    expect(input).toHaveClass('v2-input');
    expect(input).not.toHaveClass('v2-input--error');
    expect(input.style.border).toBe('');
    expect(input.style.borderRadius).toBe('');
    expect(input).toHaveAttribute('aria-describedby', 'search-student-helper');
    expect(screen.getByText('Filtra por nombre o especialidad')).toHaveAttribute('id', 'search-student-helper');
  });

  it('renders error state with aria-invalid, role="alert", and combined aria-describedby', () => {
    render(
      <V2FieldInput
        id='topic-input'
        label='Tema clínico'
        helperText='Usa términos médicos claros'
        error='Ingresa un tema antes de generar'
        required
      />
    );

    const input = screen.getByLabelText(/Tema clínico/);
    expect(input).toHaveClass('v2-input', 'v2-input--error');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'topic-input-helper topic-input-error');
    expect(input).toBeRequired();

    const errorEl = screen.getByRole('alert');
    expect(errorEl).toHaveTextContent('Ingresa un tema antes de generar');
    expect(errorEl).toHaveAttribute('id', 'topic-input-error');
  });

  it('forwards ref, disabled, focus, change events, and aria-* props cleanly', () => {
    const ref = createRef();
    const onChange = vi.fn();
    const onFocus = vi.fn();

    render(
      <V2FieldInput
        ref={ref}
        label='Correo'
        type='email'
        aria-label='Correo electrónico'
        disabled={false}
        onChange={onChange}
        onFocus={onFocus}
      />
    );

    const input = screen.getByRole('textbox', { name: 'Correo electrónico' });
    expect(ref.current).toBe(input);
    expect(input).toHaveAttribute('type', 'email');

    input.focus();
    expect(document.activeElement).toBe(input);
    expect(onFocus).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: 'doc@enarm.mx' } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('forwards disabled state cleanly', () => {
    render(<V2FieldInput label='Código' disabled />);
    expect(screen.getByLabelText('Código')).toBeDisabled();
  });
});
