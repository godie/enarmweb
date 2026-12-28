import { useRef } from 'react';
import V2AlertBanner from './V2AlertBanner';
import V2OverlayShell from './V2OverlayShell';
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
    const inputRef = useRef(null);

    return (
        <V2OverlayShell
            isOpen={open}
            onClose={onCancel}
            mode="portal"
            ariaLabelledBy="v2-admin-password-dialog-title"
            className="v2-dialog-card"
            backdropAsContainer
            backdropClassName="v2-dialog-backdrop"
            closeOnBackdrop={false}
            canEscape={!loading}
            initialFocusRef={inputRef}
            lockScroll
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
        </V2OverlayShell>
    );
};

export default V2AdminPasswordDialog;
