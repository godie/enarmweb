import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import V2AdminAnswerListEditor from './V2AdminAnswerListEditor';

const sampleAnswers = [
  { id: 101, clientKey: 'answer-101', text: 'Opción A', is_correct: true, description: 'Justificación A' },
  { id: 102, clientKey: 'answer-102', text: 'Opción B', is_correct: false, description: '' },
];

const renderEditor = (overrides = {}) => {
  const props = {
    answers: sampleAnswers,
    hasInvalidLoadedKey: false,
    readOnly: false,
    radioNamePrefix: 'question-correct',
    fieldNamePrefix: 'answers',
    getAnswerIdSuffix: (answer) => answer.clientKey,
    textMaxLength: 500,
    descriptionMaxLength: 500,
    descriptionLabel: 'Explicación académica',
    addButtonLabel: 'Agregar respuesta',
    getDeleteAriaLabel: (answerIndex) => `Eliminar respuesta ${answerIndex + 1}`,
    onAdd: vi.fn(),
    onRemove: vi.fn(),
    onSetCorrect: vi.fn(),
    onFieldChange: vi.fn(),
    ...overrides,
  };
  return { ...render(<V2AdminAnswerListEditor {...props} />), props };
};

describe('V2AdminAnswerListEditor', () => {
  it('renders answer cards with custom labels, limits, names, and fires callbacks', () => {
    const { props } = renderEditor({
      radioNamePrefix: 'question-0-correct',
      fieldNamePrefix: 'questions[0][answers]',
      getAnswerIdSuffix: (_answer, answerIndex) => `0-${answerIndex}`,
      textMaxLength: 255,
      descriptionMaxLength: undefined,
      descriptionLabel: 'Justificación académica',
      addButtonLabel: 'Agregar opción',
      getDeleteAriaLabel: (answerIndex) => `Eliminar respuesta ${answerIndex + 1} de pregunta 1`,
    });

    const textInputs = screen.getAllByLabelText(/^Respuesta \d+ \*$/);
    expect(textInputs).toHaveLength(2);
    expect(textInputs[0]).toHaveAttribute('id', 'answer-text-0-0');
    expect(textInputs[0]).toHaveAttribute('name', 'questions[0][answers][0][text]');
    expect(textInputs[0]).toHaveAttribute('maxlength', '255');
    expect(screen.getAllByText('8/255')).toHaveLength(2);

    const descriptions = screen.getAllByLabelText('Justificación académica');
    expect(descriptions).toHaveLength(2);
    expect(descriptions[0]).toHaveAttribute('name', 'questions[0][answers][0][description]');
    expect(descriptions[0]).not.toHaveAttribute('maxlength');

    fireEvent.change(textInputs[1], { target: { value: 'Editada' } });
    expect(props.onFieldChange).toHaveBeenCalledWith(1, 'text', 'Editada');

    fireEvent.change(descriptions[1], { target: { value: 'Motivo' } });
    expect(props.onFieldChange).toHaveBeenCalledWith(1, 'description', 'Motivo');

    const radios = screen.getAllByLabelText('¿Es la respuesta correcta?');
    expect(radios[0]).toHaveAttribute('name', 'question-0-correct');
    expect(radios[1]).toHaveAttribute('name', 'question-0-correct');
    fireEvent.click(radios[1]);
    expect(props.onSetCorrect).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar respuesta 2 de pregunta 1' }));
    expect(props.onRemove).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: /Agregar opción/i }));
    expect(props.onAdd).toHaveBeenCalledTimes(1);
  });

  it('disables all inputs and hides delete and add buttons in readOnly mode', () => {
    renderEditor({ readOnly: true });

    screen.getAllByLabelText(/^Respuesta \d+ \*$/).forEach((input) => {
      expect(input).toBeDisabled();
    });
    screen.getAllByLabelText('Explicación académica').forEach((textarea) => {
      expect(textarea).toBeDisabled();
      expect(textarea).toHaveAttribute('maxlength', '500');
    });
    screen.getAllByLabelText('¿Es la respuesta correcta?').forEach((radio) => {
      expect(radio).toBeDisabled();
    });

    expect(screen.queryByRole('button', { name: /Eliminar respuesta/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Agregar respuesta/i })).toBeNull();
  });

  it('separates radio names and invokes onSetCorrect when clicking an already-checked radio with invalid loaded key', () => {
    const { props } = renderEditor({
      answers: [
        { id: 101, clientKey: 'answer-101', text: 'A', is_correct: true, description: '' },
        { id: 102, clientKey: 'answer-102', text: 'B', is_correct: true, description: '' },
      ],
      hasInvalidLoadedKey: true,
    });

    const radios = screen.getAllByLabelText('¿Es la respuesta correcta?');
    expect(radios[0]).toHaveAttribute('name', 'question-correct-0');
    expect(radios[1]).toHaveAttribute('name', 'question-correct-1');
    expect(radios[0].checked).toBe(true);
    expect(radios[1].checked).toBe(true);

    fireEvent.click(radios[0]);
    expect(props.onSetCorrect).toHaveBeenCalledWith(0);
  });
});
