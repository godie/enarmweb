import { forwardRef } from 'react';

export const V2_BUTTON_VARIANTS = Object.freeze({
  filled: 'v2-btn-filled',
  tonal: 'v2-btn-tonal',
  outlined: 'v2-btn-outlined',
  destructive: 'v2-btn-destructive',
  'destructive-filled': 'v2-btn-destructive-filled',
  'flat-danger': 'v2-btn-flat v2-btn-flat-danger',
});

const V2Button = forwardRef(function V2Button(
  {
    as: Component = 'button',
    variant = 'filled',
    type,
    className = '',
    children,
    ...rest
  },
  ref
) {
  const variantClass = V2_BUTTON_VARIANTS[variant] || V2_BUTTON_VARIANTS.filled;
  const resolvedClassName = `${variantClass} ${className}`.trim();
  const resolvedType = Component === 'button' ? (type ?? 'button') : type;

  return (
    <Component
      ref={ref}
      type={resolvedType}
      className={resolvedClassName}
      {...rest}
    >
      {children}
    </Component>
  );
});

export default V2Button;
