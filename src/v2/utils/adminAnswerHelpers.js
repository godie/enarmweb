export const QUESTION_MAX_LENGTH = 1000;
export const ANSWER_MAX_LENGTH = 255;
export const ERROR_VALIDATION = 'Completa los campos obligatorios marcados con * y selecciona una respuesta correcta antes de guardar.';

let clientKeyCounter = 0;

export const createClientKey = (prefix) => {
  clientKeyCounter += 1;
  return `${prefix}-new-${clientKeyCounter}`;
};

export const createEmptyAnswer = () => ({
  id: 0,
  clientKey: createClientKey('answer'),
  text: '',
  is_correct: false,
  description: '',
});

export const createInitialAnswers = (count = 4) => (
  Array.from({ length: count }, () => createEmptyAnswer())
);

export const mapLoadedAnswers = (answers) => (Array.isArray(answers) ? answers : []).map((answer) => {
  const id = Number(answer?.id) > 0 ? Number(answer.id) : 0;
  return {
    id,
    clientKey: id > 0 ? `answer-${id}` : createClientKey('answer'),
    text: answer?.text || '',
    is_correct: Boolean(answer?.is_correct),
    description: answer?.description || '',
  };
});

export const getCorrectAnswerCount = (answers) => (
  (Array.isArray(answers) ? answers : []).filter((answer) => Boolean(answer?.is_correct)).length
);

export const addAnswerItem = (container) => ({
  ...container,
  answers: [...(container.answers || []), createEmptyAnswer()],
});

export const removeAnswerItem = (container, answerIndex) => {
  const answers = container.answers || [];
  const target = answers[answerIndex];
  const removedAnswerIds = container.removedAnswerIds || [];
  return {
    ...container,
    answers: answers.filter((_, index) => index !== answerIndex),
    removedAnswerIds: target?.id > 0 && !removedAnswerIds.includes(target.id)
      ? [...removedAnswerIds, target.id]
      : removedAnswerIds,
  };
};

export const setCorrectAnswerItem = (container, answerIndex) => ({
  ...container,
  answers: (container.answers || []).map((answer, index) => ({
    ...answer,
    is_correct: index === answerIndex,
  })),
});

export const updateAnswerItemField = (container, answerIndex, field, value) => ({
  ...container,
  answers: (container.answers || []).map((answer, index) => (
    index === answerIndex ? { ...answer, [field]: value } : answer
  )),
});

export const buildAnswersAttributes = (answers, removedAnswerIds = []) => [
  ...(Array.isArray(answers) ? answers : []).map((answer) => ({
    ...(answer.id > 0 ? { id: answer.id } : {}),
    text: (answer.text || '').trim(),
    is_correct: Boolean(answer.is_correct),
    description: (answer.description || '').trim(),
  })),
  ...(Array.isArray(removedAnswerIds) ? removedAnswerIds : []).map((id) => ({ id, _destroy: true })),
];
