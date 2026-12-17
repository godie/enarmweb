import { useEffect, useRef } from 'react';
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

    useEffect(() => {
        if (open) inputRef.current?.focus();
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape' && !loading) onCancel?.();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open, loading, onCancel]);

    if (!open) return null;

    return (
        <div className="v2-dialog-backdrop" role="presentation">
            <div
                className="v2-dialog-card"
                role="dialog"
                aria-modal="true"
                aria-labelledby="v2-admin-password-dialog-title"
            >
                <h2 id="v2-admin-password-dialog-title" className="v2-title-large v2-mb-8">{title}</h2>
                <p className="v2-body-medium v2-opacity-70 v2-mb-16">{message}</p>
                {error && (
                    <div className="v2-card v2-bg-error-container v2-mb-16" role="alert">
                        <p className="v2-body-medium v2-m-0">{error}</p>
                    </div>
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
        </div>
    );
};

export default V2AdminPasswordDialog;
