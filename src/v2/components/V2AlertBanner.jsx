import { useEffect } from 'react';

const ICON_BY_VARIANT = {
  error: 'error',
  warning: 'warning',
  info: 'info',
  success: 'check_circle',
};

const V2AlertBanner = ({
  variant = 'error',
  title,
  message,
  onDismiss,
  onRetry,
  retryLabel = 'Reintentar',
  retryDisabled = false,
  className = '',
  children,
}) => {
  useEffect(() => {
    if (!onDismiss || !message) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onDismiss, message]);

  if (!message) return null;

  const isAssertive = variant === 'error' || variant === 'warning';
  const role = isAssertive ? 'alert' : 'status';
  const icon = ICON_BY_VARIANT[variant] || ICON_BY_VARIANT.error;

  return (
    <div
      className={`v2-alert-banner v2-alert-banner--${variant} ${className}`.trim()}
      role={role}
      aria-live={isAssertive ? 'assertive' : 'polite'}
    >
      <i className='material-icons v2-alert-banner-icon' aria-hidden='true'>
        {icon}
      </i>
      <div className='v2-alert-banner-body'>
        {title && <div className='v2-alert-banner-title'>{title}</div>}
        <p className='v2-alert-banner-message'>{message}</p>
        {(onRetry || children) && (
          <div className='v2-alert-banner-actions v2-flex v2-gap-8 v2-flex-wrap'>
            {onRetry && (
              <button
                type='button'
                className='v2-btn-tonal v2-alert-banner-retry'
                onClick={onRetry}
                disabled={retryDisabled}
              >
                {retryLabel}
              </button>
            )}
            {children}
          </div>
        )}
      </div>
      {onDismiss && (
        <button
          type='button'
          className='v2-alert-banner-dismiss'
          onClick={onDismiss}
          aria-label='Cerrar mensaje'
        >
          <i className='material-icons' aria-hidden='true'>close</i>
        </button>
      )}
    </div>
  );
};

export default V2AlertBanner;
