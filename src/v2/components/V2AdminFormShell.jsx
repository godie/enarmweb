import { useEffect, useRef } from 'react';
import V2AlertBanner from './V2AlertBanner';
import V2Spinner from './V2Spinner';

const V2AdminFormShell = ({
  title,
  subtitle,
  variant = 'compact',
  className = '',
  onBack,
  backAriaLabel = 'Volver',
  backLabel = 'Volver',
  backDisabled = false,
  isDirty = false,
  readOnly = false,
  loading = false,
  loadingLabel = 'Cargando…',
  showHeaderWhileLoading = false,
  loadError = null,
  loadErrorDetail = null,
  onRetryLoad,
  loadErrorBackLabel,
  saveError = null,
  onDismissSaveError,
  children,
}) => {
  const saveErrorRef = useRef(null);

  useEffect(() => {
    if (!saveError || loading || loadError) return;
    const node = saveErrorRef.current;
    if (!node) return;
    if (typeof node.scrollIntoView === 'function') {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      node.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    }
    if (typeof node.focus === 'function') {
      node.focus({ preventScroll: true });
    }
  }, [saveError, loading, loadError]);

  const isWide = variant === 'wide';
  const containerClass = [
    'v2-page-container',
    isWide ? 'v2-page-wide v2-case-editor' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const showUnsavedBadge = Boolean(isDirty && !readOnly && !loading && !loadError);

  const header = (
    <header
      className={
        isWide
          ? 'v2-case-editor-header v2-admin-form-header'
          : 'v2-page-header-back v2-admin-form-header'
      }
    >
      <div className='v2-admin-form-header-main'>
        {isWide ? (
          <button
            type='button'
            className='v2-btn-tonal v2-case-editor-back'
            onClick={onBack}
            disabled={backDisabled}
          >
            <i className='material-icons' aria-hidden='true'>arrow_back</i>
            {backLabel}
          </button>
        ) : (
          <button
            type='button'
            className='v2-btn-icon'
            onClick={onBack}
            aria-label={backAriaLabel}
            disabled={backDisabled}
          >
            <i className='material-icons' aria-hidden='true'>arrow_back</i>
          </button>
        )}
        <div className='v2-admin-form-header-titles'>
          <h1 className={isWide ? 'v2-headline-large v2-m-0' : 'v2-headline-small v2-m-0'}>
            {title}
          </h1>
          {subtitle && (
            <p className='v2-body-medium v2-opacity-70 v2-m-0'>{subtitle}</p>
          )}
        </div>
      </div>

      {showUnsavedBadge && (
        <span className='v2-admin-unsaved-badge' role='status' aria-live='polite'>
          <span className='v2-admin-unsaved-dot' aria-hidden='true' />
          <span>Cambios sin guardar</span>
        </span>
      )}
    </header>
  );

  if (loading) {
    return (
      <div className={containerClass} aria-busy='true'>
        {showHeaderWhileLoading && header}
        <div className='v2-center-state v2-p-40' role='status' aria-label={loadingLabel}>
          <V2Spinner label={loadingLabel} />
          <p className='v2-body-medium v2-opacity-70 v2-m-0'>{loadingLabel}</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={containerClass} aria-live='polite'>
        {header}
        <V2AlertBanner
          variant='error'
          message={loadError}
          onRetry={onRetryLoad}
          className='v2-mb-24'
        >
          {loadErrorBackLabel && onBack && (
            <button type='button' className='v2-btn-outlined' onClick={onBack}>
              {loadErrorBackLabel}
            </button>
          )}
        </V2AlertBanner>
        {loadErrorDetail && (
          <div className='v2-card'>
            <p className='v2-body-medium v2-m-0'>{loadErrorDetail}</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={containerClass} aria-live='polite'>
      {header}
      {saveError && (
        <div ref={saveErrorRef} tabIndex={-1} className='v2-mb-24'>
          <V2AlertBanner
            variant='error'
            message={saveError}
            onDismiss={onDismissSaveError}
          />
        </div>
      )}
      {children}
    </div>
  );
};

export default V2AdminFormShell;
