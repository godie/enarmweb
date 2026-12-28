import { useRef } from 'react';
import { createPortal } from 'react-dom';
import useModalFocusTrap from '../hooks/useModalFocusTrap';

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  zIndex: 2000,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '16px',
  background: 'rgba(0, 0, 0, 0.5)',
};

const cardStyle = {
  width: '100%',
  maxWidth: '560px',
  maxHeight: '85vh',
  overflowY: 'auto',
  padding: '24px',
  borderRadius: '20px',
  background: 'var(--md-sys-color-surface, #ffffff)',
  color: 'var(--md-sys-color-on-surface, #1a1c1b)',
  boxShadow: '0 8px 32px rgba(0, 0, 0, 0.24)',
  outline: 'none',
};

const V2AdminDialog = ({ labelledBy, onClose, maxWidth = '560px', children }) => {
    const dialogRef = useRef(null);

    useModalFocusTrap({
        isOpen: true,
        containerRef: dialogRef,
        onEscape: onClose,
        lockScroll: true,
    });

    return createPortal(
        <div
            style={overlayStyle}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose?.();
            }}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelledBy}
                tabIndex={-1}
                style={{ ...cardStyle, maxWidth }}
            >
                {children}
            </div>
        </div>,
        document.body
    );
};

export default V2AdminDialog;
