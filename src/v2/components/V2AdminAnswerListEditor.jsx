const V2AdminAnswerListEditor = ({
  answers,
  hasInvalidLoadedKey = false,
  readOnly = false,
  radioNamePrefix,
  fieldNamePrefix,
  getAnswerIdSuffix,
  textMaxLength,
  descriptionMaxLength,
  descriptionLabel,
  addButtonLabel,
  getDeleteAriaLabel,
  onAdd,
  onRemove,
  onSetCorrect,
  onFieldChange,
}) => (
  <>
    <div className='v2-case-editor-answers'>
      {answers.map((answer, answerIndex) => {
        const idSuffix = getAnswerIdSuffix(answer, answerIndex);
        return (
          <div className='v2-case-editor-answer' key={answer.clientKey}>
            <div className='v2-case-editor-answer-header'>
              <div className='v2-admin-answer-label-group'>
                <label htmlFor={`answer-text-${idSuffix}`} className='v2-case-editor-answer-title'>
                  Respuesta {answerIndex + 1} *
                </label>
                {textMaxLength != null && (
                  <span className='v2-admin-answer-counter'>
                    {answer.text.length}/{textMaxLength}
                  </span>
                )}
              </div>
              <label className='v2-case-editor-correct-toggle' htmlFor={`answer-correct-${idSuffix}`}>
                <input
                  id={`answer-correct-${idSuffix}`}
                  type='radio'
                  name={hasInvalidLoadedKey ? `${radioNamePrefix}-${answerIndex}` : radioNamePrefix}
                  checked={Boolean(answer.is_correct)}
                  onChange={() => onSetCorrect(answerIndex)}
                  onClick={hasInvalidLoadedKey && answer.is_correct ? () => onSetCorrect(answerIndex) : undefined}
                  disabled={readOnly}
                />
                <span>¿Es la respuesta correcta?</span>
              </label>
              {!readOnly && (
                <button
                  type='button'
                  className='v2-case-editor-icon-btn v2-case-editor-answer-delete'
                  onClick={() => onRemove(answerIndex)}
                  aria-label={getDeleteAriaLabel(answerIndex)}
                  title='Eliminar respuesta'
                >
                  <i className='material-icons' aria-hidden='true'>delete_outline</i>
                </button>
              )}
            </div>

            <input
              id={`answer-text-${idSuffix}`}
              type='text'
              name={`${fieldNamePrefix}[${answerIndex}][text]`}
              className='v2-input'
              value={answer.text}
              onChange={(event) => onFieldChange(answerIndex, 'text', event.target.value)}
              placeholder={`Escribe el texto de la respuesta ${answerIndex + 1}`}
              aria-required='true'
              maxLength={textMaxLength}
              disabled={readOnly}
            />

            <div className='v2-form-group v2-m-0'>
              <label htmlFor={`answer-description-${idSuffix}`} className='v2-label-medium'>
                {descriptionLabel}
              </label>
              <textarea
                id={`answer-description-${idSuffix}`}
                name={`${fieldNamePrefix}[${answerIndex}][description]`}
                className='v2-input v2-case-editor-justification'
                value={answer.description || ''}
                onChange={(event) => onFieldChange(answerIndex, 'description', event.target.value)}
                placeholder='Explica por qué esta opción es correcta o incorrecta según las GPC vigentes'
                maxLength={descriptionMaxLength}
                disabled={readOnly}
              />
            </div>
          </div>
        );
      })}
    </div>

    {!readOnly && (
      <button type='button' className='v2-btn-tonal v2-case-editor-add-option' onClick={onAdd}>
        <i className='material-icons' aria-hidden='true'>add</i>
        {addButtonLabel}
      </button>
    )}
  </>
);

export default V2AdminAnswerListEditor;
