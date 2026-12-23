const CustomSelect = ({
  id,
  label,
  value, // Can be string for single select, or array for multiple
  onChange, // Should be called with the new value (string or array)
  children, // <option> and <optgroup> elements
  disabled = false,
  multiple = false,
  className = '', // For the wrapping div.input-field
  selectClassName = '', // For the <select> element itself
  s,
  m,
  l,
  xl,
  icon,
  iconClassName = '',
  options = [], // Optional array of {value, label}
  placeholder, // Placeholder text for the first disabled option
  offset,
  helperText,
  noMargin,
  ...props
}) => {
  const selectData = Array.isArray(options) ? options : [];

  const handleChange = (event) => {
    if (onChange) {
      onChange(event); // Pass the event to the parent for Consistency
    }
  };

  let wrapperClasses = `${noMargin ? '' : 'input-field'} ${className}`.trim();
  if (s) wrapperClasses += ` col s${s}`;
  if (m) wrapperClasses += ` col m${m}`;
  if (l) wrapperClasses += ` col l${l}`;
  if (xl) wrapperClasses += ` col xl${xl}`;
  if (offset) {
    offset.split(' ').forEach(off => {
      if (off) wrapperClasses += ` offset-${off}`;
    });
  }

  const finalSelectClassName = `${selectClassName}`.trim();

  // Add a placeholder option if a placeholder is provided and it's not a multiple select
  const placeholderOption = placeholder && !multiple ? (
    <option value="" disabled={value !== ""}>{placeholder}</option>
  ) : null;

  // label active if value exists or placeholder is present (other than space)
  const isLabelActive = (value !== undefined && value !== '') || (props.defaultValue !== undefined && props.defaultValue !== '') || (placeholder && placeholder !== ' ');

  return (
    <div className={wrapperClasses.trim()}>
      {icon && <i className={`material-icons prefix ${iconClassName}`.trim()} aria-hidden="true">{icon}</i>}
      <select
        id={id}
        value={value} // Use value directly from props
        onChange={handleChange}
        disabled={disabled}
        multiple={multiple}
        className={finalSelectClassName}
        {...props} // Other props like 'name'
        aria-required={props.required ? 'true' : undefined}
      >
        {placeholderOption}
        {selectData.map(opt => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
        {children}
      </select>
      {label && (
        <label htmlFor={id} className={isLabelActive ? 'active' : ''}>
          {label}
          {props.required && (
            <span
              className="red-text"
              style={{ marginLeft: '4px', fontWeight: 'bold' }}
              aria-hidden="true"
              title="Obligatorio"
            >
              *
            </span>
          )}
        </label>
      )}
      {helperText && <span className="helper-text">{helperText}</span>}
    </div>
  );
};

export default CustomSelect;
