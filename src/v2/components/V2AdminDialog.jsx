import V2OverlayShell from './V2OverlayShell';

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

const V2AdminDialog = ({ labelledBy, onClose, maxWidth = '560px', children }) => (
  <V2OverlayShell
    isOpen
    onClose={onClose}
    mode="portal"
    ariaLabelledBy={labelledBy}
    style={{ ...cardStyle, maxWidth }}
    backdropAsContainer
    backdropStyle={overlayStyle}
    lockScroll
  >
    {children}
  </V2OverlayShell>
);

export default V2AdminDialog;
