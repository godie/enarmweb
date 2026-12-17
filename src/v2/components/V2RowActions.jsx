import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import '../styles/v2-theme.css';

export const ROW_ACTIONS_VARIANT_KEY = 'v2_row_actions_variant';

const getStoredVariant = () => {
    try {
        const stored = window.localStorage.getItem(ROW_ACTIONS_VARIANT_KEY);
        return stored === 'flat' || stored === 'menu' ? stored : null;
    } catch {
        return null;
    }
};

/**
 * Acciones de fila del admin V2.
 * Variante por defecto: flat (iconos sin borde con tooltip/aria-label).
 * Variante alternativa: menu (⋮ con lista de acciones).
 * La bandera de localStorage `v2_row_actions_variant` ('flat' | 'menu') permite
 * hacer la prueba A/B y tiene prioridad sobre la variante por defecto.
 */
const V2RowActions = ({ actions = [], variant = 'flat', menuLabel = 'Más acciones', className = '' }) => {
    const [open, setOpen] = useState(false);
    const [menuStyle, setMenuStyle] = useState({});
    const triggerRef = useRef(null);
    const menuRef = useRef(null);
    const resolvedVariant = getStoredVariant() || variant;

    useEffect(() => {
        if (!open) return undefined;
        const close = (event) => {
            if (menuRef.current?.contains(event.target) || triggerRef.current?.contains(event.target)) return;
            setOpen(false);
        };
        const onKeyDown = (event) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', onKeyDown);
        const onResize = () => setOpen(false);
        window.addEventListener('resize', onResize);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('resize', onResize);
        };
    }, [open]);

    const renderFlatAction = (action) => {
        const classes = `v2-btn-flat ${action.danger ? 'v2-btn-flat-danger' : ''}`.trim();
        const icon = <i className="material-icons" aria-hidden="true">{action.icon}</i>;
        if (action.to) {
            return (
                <Link
                    key={action.key || action.label}
                    to={action.to}
                    className={classes}
                    title={action.label}
                    aria-label={action.label}
                    onClick={action.onClick}
                >
                    {icon}
                </Link>
            );
        }
        return (
            <button
                key={action.key || action.label}
                type="button"
                className={classes}
                title={action.label}
                aria-label={action.label}
                onClick={action.onClick}
                disabled={action.disabled}
            >
                {icon}
            </button>
        );
    };

    const toggleMenu = () => {
        if (!open && triggerRef.current) {
            const rect = triggerRef.current.getBoundingClientRect();
            const width = 220;
            const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
            const top = Math.min(rect.bottom + 4, window.innerHeight - 8);
            setMenuStyle({ top, left, width });
        }
        setOpen((prev) => !prev);
    };

    const renderMenuItem = (action) => {
        const classes = `v2-row-actions-menu-item ${action.danger ? 'danger' : ''}`.trim();
        const content = (
            <>
                <i className="material-icons" aria-hidden="true">{action.icon}</i>
                <span>{action.label}</span>
            </>
        );
        const handleClick = () => {
            setOpen(false);
            action.onClick?.();
        };
        if (action.to) {
            return (
                <Link
                    key={action.key || action.label}
                    to={action.to}
                    role="menuitem"
                    className={classes}
                    onClick={handleClick}
                >
                    {content}
                </Link>
            );
        }
        return (
            <button
                key={action.key || action.label}
                type="button"
                role="menuitem"
                className={classes}
                onClick={handleClick}
                disabled={action.disabled}
            >
                {content}
            </button>
        );
    };

    if (resolvedVariant === 'menu') {
        return (
            <div className={`v2-row-actions v2-row-actions--menu ${className}`.trim()}>
                <button
                    ref={triggerRef}
                    type="button"
                    className="v2-btn-flat v2-row-actions-trigger"
                    onClick={toggleMenu}
                    aria-label={menuLabel}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    title={menuLabel}
                >
                    <i className="material-icons" aria-hidden="true">more_vert</i>
                </button>
                {open && typeof document !== 'undefined' && createPortal(
                    <div
                        ref={menuRef}
                        className="v2-row-actions-menu"
                        role="menu"
                        style={{ position: 'fixed', ...menuStyle }}
                    >
                        {actions.map(renderMenuItem)}
                    </div>,
                    document.body
                )}
            </div>
        );
    }

    return (
        <div className={`v2-row-actions v2-row-actions--flat ${className}`.trim()}>
            {actions.map(renderFlatAction)}
        </div>
    );
};

export default V2RowActions;
