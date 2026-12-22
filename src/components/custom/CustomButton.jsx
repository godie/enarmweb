import { useEffect, useRef, Children } from 'react';
import { Link } from 'react-router-dom';
import { Tooltip, FloatingActionButton } from '@materializecss/materialize';
import CustomPreloader from './CustomPreloader';

const CustomButton = ({
  children,
  className = '',
  disabled = false,
  node = 'button',
  href,
  to, // React Router path: in-app navigation without hash or full reload
  tooltip,
  waves = 'light',
  type = 'button',
  icon,
  iconPosition = 'left',
  floating,
  large,
  small,
  medium,
  flat,
  onClick,
  fab,
  isPending = false,
  isPendingText = '',
  pendingColor = 'green',
  ...props // Cualquier otra prop que SI debe pasar al DOM
}) => {
  const elementRef = useRef(null);
  const fabRef = useRef(null);
  const fabButtonRef = useRef(null);


  // Tooltip initialization
  useEffect(() => {
    let tooltipInstance = null;
    if (tooltip && elementRef.current && Tooltip) {
      const tooltipOptions = typeof tooltip === 'object'
        ? { ...tooltip, text: tooltip.text || tooltip.html }
        : { text: tooltip };
      tooltipInstance = Tooltip.init(elementRef.current, tooltipOptions);
    }
    return () => {
      if (tooltipInstance) {
        tooltipInstance.destroy();
      }
    };
  }, [tooltip]);

  // FAB initialization
  useEffect(() => {
    if (fab && fabRef.current && FloatingActionButton) {
      const fabOptions = typeof fab === 'object' ? fab : {};
      const instance = FloatingActionButton.init(fabRef.current, fabOptions);
      return () => {
        if (instance) {
          instance.destroy();
        }
      };
    }
  }, [fab]);

  // FAB tooltip initialization
  useEffect(() => {
    let tooltipInstance = null;
    if (fab && tooltip && fabButtonRef.current && Tooltip) {
      const tooltipOptions = typeof tooltip === 'object'
        ? { ...tooltip, text: tooltip.text || tooltip.html }
        : { text: tooltip };
      tooltipInstance = Tooltip.init(fabButtonRef.current, tooltipOptions);
    }
    return () => {
      if (tooltipInstance) {
        tooltipInstance.destroy();
      }
    };
  }, [fab, tooltip]);

  // Construir clases dinámicamente
  let combinedClassName = `btn waves-effect waves-${waves} ${className}`;

  if (disabled || isPending) {
    combinedClassName = `btn disabled ${className}`;
  }

  // Aplicar modificadores de estilo
  if (floating) combinedClassName += ' btn-floating';
  if (large) combinedClassName += ' btn-large';
  if (medium) combinedClassName += ' btn-medium';
  if (small) combinedClassName += ' btn-small';
  if (flat) combinedClassName = `btn-flat waves-effect waves-${waves} ${className}`;

  if (tooltip) {
    combinedClassName += ' tooltipped';
  }

  // Renderizar icono si existe
  const iconElement = icon ? (
    <i className={`material-icons ${iconPosition}`} aria-hidden="true">{icon}</i>
  ) : null;

  // Render FAB if enabled
  const renderFab = (classes) => {
    const fabToolbar = typeof fab === 'object' && fab.toolbarEnabled;

    const fabButtonProps = {
      className: classes,
      ...(to != null ? { to } : { href: href || '#!' })
    };

    if (tooltip) {
      if (typeof tooltip === 'string') {
        fabButtonProps['data-tooltip'] = tooltip;
        fabButtonProps['data-position'] = 'top';
      } else {
        fabButtonProps['data-tooltip'] = tooltip.text || tooltip.html || '';
        fabButtonProps['data-position'] = tooltip.position || 'top';
      }
    }

    const FabTag = to != null ? Link : 'a';
    return (
      <div
        ref={fabRef}
        className={`fixed-action-btn${fabToolbar ? ' toolbar' : ''}`}
        {...props}
      >
        <FabTag {...fabButtonProps} ref={fabButtonRef}>
          {iconElement || <i className="material-icons" aria-hidden="true">edit</i>}
        </FabTag>
        <ul>
          {Children.map(children, (child, index) => (
            <li key={child.props?.id || `fab-item-${index}`}>{child}</li>
          ))}
        </ul>
      </div>
    );
  };

  // Si es FAB, renderizar el componente FAB
  if (fab) {
    return renderFab(combinedClassName);
  }

  // Contenido normal del botón
  const content = isPending ? (
    <span className="valign-wrapper" style={{ display: 'inline-flex', justifyContent: 'center', width: '100%' }}>
      <CustomPreloader size="small" color={pendingColor} />
      {isPendingText && <span style={{ marginLeft: '10px' }}>{isPendingText}</span>}
    </span>
  ) : (
    <>
      {iconPosition === 'left' && iconElement}
      {children}
      {iconPosition === 'right' && iconElement}
    </>
  );

  // Elegir el componente a renderizar
  const Component = node;

  // Props comunes para ambos elementos
  const commonProps = {
    className: combinedClassName,
    disabled: disabled || isPending,
    onClick: isPending ? (e) => e.preventDefault() : onClick,
    ...props // Solo las props restantes que no hemos destructurado
  };

  // Accessibility: if icon-only button, use tooltip as aria-label if not provided
  if (!children && icon && !props['aria-label'] && tooltip) {
    commonProps['aria-label'] = typeof tooltip === 'string' ? tooltip : (tooltip.text || tooltip.html || '');
  }

  if (tooltip) {
    if (typeof tooltip === 'string') {
      commonProps['data-tooltip'] = tooltip;
      commonProps['data-position'] = 'bottom';
    } else {
      commonProps['data-tooltip'] = tooltip.text || tooltip.html || '';
      commonProps['data-position'] = tooltip.position || 'bottom';
    }
  }

  if (Component === 'a' || to != null) {
    if (to != null) {
      return (
        <Link
          {...commonProps}
          ref={elementRef}
          to={to}
        >
          {content}
        </Link>
      );
    }
    return (
      <Component
        {...commonProps}
        ref={elementRef}
        href={href || '#!'}
      >
        {content}
      </Component>
    );
  }

  return (
    <Component
      ref={elementRef}
      {...commonProps}
      type={type}
    >
      {content}
    </Component>
  );
};

export default CustomButton;