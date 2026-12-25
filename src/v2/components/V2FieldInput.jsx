import { forwardRef, useId } from 'react';

const V2FieldInput = forwardRef(function V2FieldInput(
  {
    id,
    label,
    helperText,
    error,
    className = '',
    inputClassName = '',
    required = false,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
    ...rest
  },
  ref
) {
  const generatedId = useId();
  const inputId = id || `v2-field-${generatedId}`;
  const helperId = helperText ? `${inputId}-helper` : undefined;
  const hasErrorMessage = typeof error === 'string' && error.trim().length > 0;
  const errorId = hasErrorMessage ? `${inputId}-error` : undefined;
  const isInvalid = Boolean(error) || ariaInvalid === true || ariaInvalid === 'true';

  const describedByIds = [ariaDescribedBy, helperId, errorId]
    .filter(Boolean)
    .join(' ');

  const resolvedInputClass = [
    'v2-input',
    isInvalid ? 'v2-input--error' : '',
    inputClassName,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`v2-field-input ${className}`.trim()}>
      {label && (
        <label
          htmlFor={inputId}
          className={`v2-field-label ${isInvalid ? 'v2-field-label--error' : ''}`.trim()}
        >
          {label}
          {required && (
            <span className='v2-text-error' aria-hidden='true'>
              *
            </span>
          )}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        required={required}
        className={resolvedInputClass}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedByIds || undefined}
        {...rest}
      />
      {helperText && (
        <p id={helperId} className='v2-field-helper'>
          {helperText}
        </p>
      )}
      {hasErrorMessage && (
        <p id={errorId} className='v2-input-helper-error' role='alert'>
          {error}
        </p>
      )}
    </div>
  );
});

export default V2FieldInput;
