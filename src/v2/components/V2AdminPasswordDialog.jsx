import { useRef } from 'react';
import { createPortal } from 'react-dom';
import useModalFocusTrap from '../hooks/useModalFocusTrap';
import V2AlertBanner from './V2AlertBanner';
import '../styles/v2-theme.css';

const V2AdminPasswordDialog = ({
    open,
    title = 'Confirmar contraseña de administrador',
    message = 'Ingresa tu contraseña de administrador para continuar.',
    confirmLabel = 'Confirmar',
    password,
    onPasswordChange,
    onConfirm,
    onCancel,
    error = null,
    loading = false,
}) => {
    const dialogRef = useRef(null);
    const inputRef = useRef(null);

    useModalFocusTrap({
        isOpen: open,
        containerRef: dialogRef,
        onEscape: onCancel,
        canEscape: !loading,
        initialFocusRef: inputRef,
        lockScroll: true,
    });

    if (!open) return null;

    return createPortal(
        <div className="v2-dialog-backdrop" role="presentation">
            <div
                ref={dialogRef}
                className="v2-dialog-card"
                role="dialog"
                aria-modal="true"
                aria-labelledby="v2-admin-password-dialog-title"
                tabIndex={-1}
            >
                <h2 id="v2-admin-password-dialog-title" className="v2-title-large v2-mb-8">{title}</h2>
                <p className="v2-body-medium v2-opacity-70 v2-mb-16">{message}</p>
                {error && (
                    <V2AlertBanner
                        variant="error"
                        message={error}
                        className="v2-mb-16"
                    />
                )}
                <form onSubmit={(event) => { event.preventDefault(); onConfirm?.(); }}>
                    <div className="v2-form-group">
                        <label htmlFor="v2-admin-current-password">Contraseña de administrador</label>
                        <input
                            ref={inputRef}
                            id="v2-admin-current-password"
                            className="v2-input"
                            type="password"
                            autoComplete="current-password"
                            value={password}
                            onChange={(event) => onPasswordChange?.(event.target.value)}
                            disabled={loading}
                            required
                        />
                    </div>
                    <div className="v2-flex v2-gap-12" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="v2-btn-tonal v2-btn-sm" onClick={onCancel} disabled={loading}>
                            Cancelar
                        </button>
                        <button type="submit" className="v2-btn-filled v2-btn-sm" disabled={loading}>
                            {loading ? 'Verificando…' : confirmLabel}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};

export default V2AdminPasswordDialog;
