import { useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { matchesPrefix } from '../utils/navigation';
import V2OverlayShell from './V2OverlayShell';
import '../styles/v2-theme.css';

/**
 * V2NavDrawer - Grouped side drawer / mobile bottom sheet for secondary navigation items
 * @param {boolean} isOpen - Whether drawer is open
 * @param {function} onClose - Callback to close drawer
 * @param {Array} groups - Grouped navigation sections ({ id, title, items })
 * @param {string} variant - 'desktop' (side drawer) or 'mobile' (bottom sheet)
 * @param {object} returnFocusRef - Ref to restore focus to when drawer closes
 * @param {string} theme - Current theme ('light' or 'dark')
 * @param {function} onToggleTheme - Optional theme toggle callback for mobile sheet
 */
const V2NavDrawer = ({
  isOpen,
  onClose,
  groups = [],
  variant = 'desktop',
  returnFocusRef,
  theme = 'light',
  onToggleTheme,
}) => {
  const location = useLocation();
  const closeButtonRef = useRef(null);
  const isMobile = variant === 'mobile';

  return (
    <V2OverlayShell
      isOpen={isOpen}
      onClose={onClose}
      mode="portal"
      id="v2-nav-drawer"
      ariaLabelledBy="v2-nav-drawer-title"
      className={`v2-nav-drawer open ${isMobile ? 'v2-nav-bottom-sheet' : ''}`}
      backdropClassName="v2-nav-drawer-backdrop visible"
      initialFocusRef={closeButtonRef}
      returnFocusRef={returnFocusRef}
    >
        {isMobile && <div className="v2-nav-bottom-sheet-handle" aria-hidden="true" />}

        {/* Header */}
        <div className="v2-nav-drawer-header">
          <h2 id="v2-nav-drawer-title" className="v2-title-large">Más opciones</h2>
          <button
            ref={closeButtonRef}
            type="button"
            className="v2-btn-icon"
            onClick={onClose}
            aria-label="Cerrar menú"
          >
            <i className="material-icons" aria-hidden="true">close</i>
          </button>
        </div>

        {/* Grouped Sections */}
        <div className="v2-nav-drawer-content">
          {groups.map((group) => {
            const headingId = `v2-nav-group-${group.id}`;
            return (
              <section
                key={group.id}
                className="v2-nav-drawer-section"
                aria-labelledby={headingId}
              >
                <h3 id={headingId} className="v2-nav-drawer-section-title">
                  {group.title}
                </h3>
                <div className="v2-nav-drawer-list">
                  {group.items.map((item) => {
                    const isActive = (
                      item.path !== '/logout'
                      && matchesPrefix(location.pathname, item.activePrefixes || [item.path])
                    );
                    const isDanger = item.variant === 'danger';
                    if (item.disabled) {
                      return (
                        <span
                          key={item.path}
                          className="v2-nav-drawer-item"
                          aria-disabled="true"
                          title="Próximamente"
                          style={{ opacity: 0.6, cursor: 'not-allowed' }}
                        >
                          <span className="v2-nav-drawer-item-main">
                            <i className="material-icons" aria-hidden="true">{item.icon}</i>
                            <span className="v2-label-large">{item.label}</span>
                          </span>
                          {item.badge && (
                            <span className="v2-nav-drawer-badge">{item.badge}</span>
                          )}
                        </span>
                      );
                    }
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        className={`v2-nav-drawer-item ${isActive ? 'active' : ''} ${isDanger ? 'v2-nav-drawer-item-danger' : ''}`}
                        onClick={onClose}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <span className="v2-nav-drawer-item-main">
                          <i className="material-icons" aria-hidden="true">{item.icon}</i>
                          <span className="v2-label-large">{item.label}</span>
                        </span>
                        {item.badge && (
                          <span
                            className={`v2-nav-drawer-badge ${item.badgeVariant === 'unread' ? 'v2-nav-drawer-badge-unread' : ''}`.trim()}
                          >
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {isMobile && typeof onToggleTheme === 'function' && (
          <div className="v2-nav-drawer-footer">
            <button
              type="button"
              className="v2-nav-drawer-theme-btn"
              onClick={onToggleTheme}
              aria-label={`Cambiar a modo ${theme === 'light' ? 'oscuro' : 'claro'}`}
            >
              <i className="material-icons" aria-hidden="true">
                {theme === 'light' ? 'dark_mode' : 'light_mode'}
              </i>
              <span className="v2-label-large">
                {theme === 'light' ? 'Modo oscuro' : 'Modo claro'}
              </span>
            </button>
          </div>
        )}
    </V2OverlayShell>
  );
};

export default V2NavDrawer;