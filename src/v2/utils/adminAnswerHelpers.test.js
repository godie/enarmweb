import { describe, it, expect } from 'vitest';
import {
  QUESTION_MAX_LENGTH,
  ERROR_VALIDATION,
  createClientKey,
  createEmptyAnswer,
  createInitialAnswers,
  mapLoadedAnswers,
  getCorrectAnswerCount,
  addAnswerItem,
  removeAnswerItem,
  setCorrectAnswerItem,
  updateAnswerItemField,
  buildAnswersAttributes,
} from './adminAnswerHelpers';

describe('adminAnswerHelpers', () => {
  it('exports shared validation and max length constants', () => {
    expect(QUESTION_MAX_LENGTH).toBe(1000);
    expect(ERROR_VALIDATION).toBe(
      'Completa los campos obligatorios marcados con * y selecciona una respuesta correcta antes de guardar.'
    );
  });

  it('creates monotonically increasing unique client keys with prefix', () => {
    const first = createClientKey('answer');
    const second = createClientKey('question');
    expect(first).toMatch(/^answer-new-\d+$/);
    expect(second).toMatch(/^question-new-\d+$/);
    expect(first).not.toBe(second);
  });

  it('creates empty answers and initial answer lists with unique clientKeys', () => {
    const empty = createEmptyAnswer();
    expect(empty).toMatchObject({
      id: 0,
      text: '',
      is_correct: false,
      description: '',
    });
    expect(empty.clientKey).toMatch(/^answer-new-\d+$/);

    const initial = createInitialAnswers();
    expect(initial).toHaveLength(4);
    expect(new Set(initial.map((item) => item.clientKey)).size).toBe(4);

    expect(createInitialAnswers(2)).toHaveLength(2);
  });

  it('normalizes loaded answers and preserves stable keys for persisted records', () => {
    const mapped = mapLoadedAnswers([
      { id: 101, text: 'Opción A', is_correct: 1, description: 'GPC' },
      { id: '202', text: null, is_correct: false, description: undefined },
      { id: 0, text: 'Nueva', is_correct: true },
    ]);

    expect(mapped[0]).toEqual({
      id: 101,
      clientKey: 'answer-101',
      text: 'Opción A',
      is_correct: true,
      description: 'GPC',
    });
    expect(mapped[1]).toEqual({
      id: 202,
      clientKey: 'answer-202',
      text: '',
      is_correct: false,
      description: '',
    });
    expect(mapped[2]).toMatchObject({
      id: 0,
      text: 'Nueva',
      is_correct: true,
      description: '',
    });
    expect(mapped[2].clientKey).toMatch(/^answer-new-\d+$/);
    expect(mapLoadedAnswers(null)).toEqual([]);
  });

  it('counts correct answers safely', () => {
    expect(getCorrectAnswerCount([])).toBe(0);
    expect(getCorrectAnswerCount(null)).toBe(0);
    expect(getCorrectAnswerCount([
      { is_correct: true },
      { is_correct: false },
      { is_correct: true },
    ])).toBe(2);
  });

  it('adds, updates, marks correct, and removes answers while deduplicating removedAnswerIds', () => {
    const initial = {
      id: 5,
      answers: [
        { id: 10, clientKey: 'answer-10', text: 'A', is_correct: false, description: '' },
        { id: 0, clientKey: 'answer-new-x', text: 'B', is_correct: false, description: '' },
      ],
      removedAnswerIds: [],
    };

    const withAdded = addAnswerItem(initial);
    expect(withAdded.answers).toHaveLength(3);
    expect(initial.answers).toHaveLength(2);

    const updated = updateAnswerItemField(withAdded, 2, 'text', 'C');
    expect(updated.answers[2].text).toBe('C');

    const withCorrect = setCorrectAnswerItem(updated, 1);
    expect(withCorrect.answers.map((answer) => answer.is_correct)).toEqual([false, true, false]);

    // Removing a persisted answer tracks its ID
    const afterRemovePersisted = removeAnswerItem(withCorrect, 0);
    expect(afterRemovePersisted.answers).toHaveLength(2);
    expect(afterRemovePersisted.removedAnswerIds).toEqual([10]);

    // Removing an unsaved answer (id: 0) does not add to removedAnswerIds
    const afterRemoveUnsaved = removeAnswerItem(afterRemovePersisted, 0);
    expect(afterRemoveUnsaved.answers).toHaveLength(1);
    expect(afterRemoveUnsaved.removedAnswerIds).toEqual([10]);

    // Deduplicates removedAnswerIds if the same ID is already present
    const duplicateContainer = {
      answers: [{ id: 10, clientKey: 'answer-10', text: 'A', is_correct: false, description: '' }],
      removedAnswerIds: [10],
    };
    const afterDuplicateRemove = removeAnswerItem(duplicateContainer, 0);
    expect(afterDuplicateRemove.answers).toEqual([]);
    expect(afterDuplicateRemove.removedAnswerIds).toEqual([10]);
  });

  it('serializes active answers and _destroy entries for removed IDs', () => {
    const payload = buildAnswersAttributes(
      [
        { id: 101, text: '  Opción A  ', is_correct: true, description: '  Justificación  ' },
        { id: 0, text: '  Opción B ', is_correct: false, description: null },
      ],
      [102, 103]
    );

    expect(payload).toEqual([
      { id: 101, text: 'Opción A', is_correct: true, description: 'Justificación' },
      { text: 'Opción B', is_correct: false, description: '' },
      { id: 102, _destroy: true },
      { id: 103, _destroy: true },
    ]);
  });
});
