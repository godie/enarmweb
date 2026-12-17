import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import '../styles/v2-theme.css';

const FOCUSABLE_SELECTOR = [
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(', ');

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
    const onCancelRef = useRef(onCancel);
    onCancelRef.current = onCancel;
    const loadingRef = useRef(loading);
    loadingRef.current = loading;

    useEffect(() => {
        if (!open) return undefined;
        const previousFocus = document.activeElement;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const dialog = dialogRef.current;
        inputRef.current?.focus();

        const handleKeyDown = (event) => {
            if (event.key === 'Escape' && !loadingRef.current) {
                event.preventDefault();
                onCancelRef.current?.();
                return;
            }
            if (event.key !== 'Tab') return;
            const focusable = Array.from(dialog?.querySelectorAll(FOCUSABLE_SELECTOR) || []);
            if (focusable.length === 0) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement;
            if (!dialog.contains(active)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            } else if (event.shiftKey && active === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && active === last) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = previousOverflow;
            previousFocus?.focus?.();
        };
    }, [open]);

    if (!open) return null;

    return createPortal(
        <div className="v2-dialog-backdrop" role="presentation">
            <div
                ref={dialogRef}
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
        </div>,
        document.body
    );
};

export default V2AdminPasswordDialog;
