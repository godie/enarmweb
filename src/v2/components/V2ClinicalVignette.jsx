import { useCallback, useId, useRef, useState } from 'react';
import V2OverlayShell from './V2OverlayShell';

const V2ClinicalVignette = ({
  title = 'Caso Clínico',
  description = '',
  imageUrl = null,
  imageAlt,
  headerAction = null,
  className = '',
  titleClassName = 'v2-title-large v2-text-primary v2-m-0',
  headingAs = 'h2',
}) => {
  const [failedUrl, setFailedUrl] = useState(null);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [lightboxUrl, setLightboxUrl] = useState(null);
  const closeButtonRef = useRef(null);
  const triggerRef = useRef(null);
  const lightboxTitleId = useId();

  // Solo se permiten URLs absolutas http(s) o rutas relativas seguras (que
  // empiezan con / y no son protocol-relative //). Evita esquemas como
  // javascript: o data: que podrían ejecutar código o filtrar información.
  const isSafeImageUrl = (url) => {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (trimmed === '') return false;
    return /^https?:\/\//i.test(trimmed) || (/^\//.test(trimmed) && !/^\/\//.test(trimmed));
  };

  const normalizedImageUrl = isSafeImageUrl(imageUrl) ? imageUrl.trim() : null;
  const imageFailed = Boolean(normalizedImageUrl) && failedUrl === normalizedImageUrl;
  const isLightboxOpen = Boolean(normalizedImageUrl)
    && !imageFailed
    && lightboxUrl === normalizedImageUrl;

  const resolvedTitle = title || 'Caso Clínico';
  const resolvedAlt = imageAlt || (title ? `Imagen clínica: ${title}` : 'Imagen clínica del caso');
  const HeadingTag = headingAs;

  const openLightbox = useCallback(() => {
    if (!normalizedImageUrl || imageFailed) return;
    setLightboxUrl(normalizedImageUrl);
  }, [imageFailed, normalizedImageUrl]);

  const closeLightbox = useCallback(() => {
    setLightboxUrl(null);
  }, []);

  const handleRetry = useCallback(() => {
    setFailedUrl(null);
    setRetryAttempt((prev) => prev + 1);
  }, []);

  const cardClassName = ['v2-card', 'v2-vignette-card', className].filter(Boolean).join(' ');

  return (
    <section className={cardClassName}>
      {(title || headerAction) && (
        <div className='v2-vignette-header'>
          {title ? (
            <HeadingTag className={titleClassName}>
              {resolvedTitle}
            </HeadingTag>
          ) : <div />}
          {headerAction}
        </div>
      )}

      {description && (
        <p className='v2-body-large v2-vignette-description'>
          {description}
        </p>
      )}

      {normalizedImageUrl && (
        <div className='v2-vignette-media-frame'>
          {imageFailed ? (
            <div className='v2-vignette-image-fallback' role='status'>
              <i className='material-icons' aria-hidden='true'>broken_image</i>
              <p className='v2-body-medium v2-m-0'>No se pudo cargar la imagen clínica.</p>
              <button
                type='button'
                className='v2-btn-tonal v2-vignette-retry-btn'
                onClick={handleRetry}
              >
                Reintentar
              </button>
            </div>
          ) : (
            <button
              ref={triggerRef}
              type='button'
              className='v2-vignette-image-trigger'
              onClick={openLightbox}
              aria-label={`Ampliar imagen: ${resolvedAlt}`}
            >
              <img
                key={`${normalizedImageUrl}-${retryAttempt}`}
                src={normalizedImageUrl}
                alt={resolvedAlt}
                className='v2-vignette-image'
                onError={() => {
                  setFailedUrl(normalizedImageUrl);
                  setLightboxUrl(null);
                }}
              />
              <span className='v2-vignette-zoom-pill' aria-hidden='true'>
                <i className='material-icons'>zoom_in</i>
                <span>Ampliar imagen</span>
              </span>
            </button>
          )}
        </div>
      )}

      {isLightboxOpen && (
        <V2OverlayShell
          isOpen
          onClose={closeLightbox}
          mode='portal'
          ariaLabelledBy={lightboxTitleId}
          backdropAsContainer
          backdropClassName='v2-nav-drawer-backdrop visible v2-vignette-lightbox-backdrop'
          className='v2-card v2-vignette-lightbox-dialog'
          initialFocusRef={closeButtonRef}
          returnFocusRef={triggerRef}
        >
          <div className='v2-vignette-lightbox-header'>
            <h2 id={lightboxTitleId} className='v2-title-large v2-m-0'>
              {resolvedTitle}
            </h2>
            <button
              ref={closeButtonRef}
              type='button'
              className='v2-btn-icon'
              onClick={closeLightbox}
              aria-label='Cerrar imagen ampliada'
              title='Cerrar [Esc]'
            >
              <i className='material-icons' aria-hidden='true'>close</i>
            </button>
          </div>
          <div className='v2-vignette-lightbox-body'>
            <img
              src={normalizedImageUrl}
              alt={resolvedAlt}
              className='v2-vignette-lightbox-image'
              onError={() => {
                setFailedUrl(normalizedImageUrl);
                setLightboxUrl(null);
              }}
            />
          </div>
        </V2OverlayShell>
      )}
    </section>
  );
};

export default V2ClinicalVignette;
