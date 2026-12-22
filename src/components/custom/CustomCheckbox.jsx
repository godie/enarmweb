import { useEffect, useRef } from 'react';

const CustomCheckbox = ({
  id,
  label,
  checked = false,
  onChange,
  disabled = false,
  className = '', // Applied to the input element
  labelClassName = '', // Applied to the label element
  indeterminate = false,
  value, // HTML value attribute, not for checked state
  s,
  m,
  l,
  xl,
  offset,
  required = false,
  helperText,
  wrapperClassName = '',
  ...props // Contains style and other custom props
}) => {
  const inputRef = useRef(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  let inputClasses = className;
  if (indeterminate) {
    inputClasses += ' indeterminate-checkbox';
  }

  // Construct grid and wrapper classes
  const hasGrid = s || m || l || xl || offset;
  let finalWrapperClasses = wrapperClassName;
  if (hasGrid || wrapperClassName) {
    if (!finalWrapperClasses.includes('col')) {
      finalWrapperClasses += ' col';
    }
    if (s) finalWrapperClasses += ` s${s}`;
    if (m) finalWrapperClasses += ` m${m}`;
    if (l) finalWrapperClasses += ` l${l}`;
    if (xl) finalWrapperClasses += ` xl${xl}`;
    if (offset) {
      offset.split(' ').forEach(off => {
        if (off) finalWrapperClasses += ` offset-${off}`;
      });
    }
  }

  const helperTextId = helperText ? `${id}-helper` : undefined;

  const checkboxContent = (
    <>
      <label
        htmlFor={id}
        className={labelClassName}
        {...(!hasGrid && !wrapperClassName ? props : {})} // Apply style/custom props to label if NOT wrapped in div
      >
        <input
          ref={inputRef}
          type="checkbox"
          id={id}
          checked={checked}
          onChange={onChange}
          disabled={disabled}
          className={inputClasses.trim()}
          value={value}
          required={required}
          aria-required={required ? 'true' : undefined}
          aria-describedby={helperTextId}
        />
        <span>
          {label}
          {required && (
            <span
              className="red-text"
              style={{ marginLeft: '4px', fontWeight: 'bold' }}
              aria-hidden="true"
              title="Obligatorio"
            >
              *
            </span>
          )}
        </span>
      </label>
      {helperText && <span id={helperTextId} className="helper-text">{helperText}</span>}
    </>
  );

  if (hasGrid || wrapperClassName) {
    return (
      <div
        className={finalWrapperClasses.trim()}
        {...props} // Apply style/custom props to wrapper div if present
      >
        {checkboxContent}
      </div>
    );
  }

  return checkboxContent;
};

export default CustomCheckbox;
