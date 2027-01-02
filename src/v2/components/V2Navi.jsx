import { useState, useEffect, useRef, useMemo } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import V2NavDrawer from './V2NavDrawer';
import Auth from '../../modules/Auth';
import useFeatureFlags from '../hooks/useFeatureFlags';
import { useUnreadMessages, formatUnreadBadgeCount } from '../contexts/UnreadMessagesContext';
import { matchesPrefix } from '../utils/navigation';
import '../styles/v2-theme.css';

const MOBILE_MEDIA_QUERY = '(max-width: 767px)';
const DESKTOP_FOOTER_PATHS = new Set(['/perfil', '/logout']);

const PRIMARY_NAV_ITEMS = [
  { label: 'Inicio', icon: 'home', path: '/dashboard', activePrefixes: ['/dashboard'] },
  {
    label: 'Práctica',
    icon: 'medical_services',
    path: '/practica',
    activePrefixes: ['/practica', '/caso', '/caso-estudio'],
  },
  { label: 'Simulacro', icon: 'quiz', path: '/simulacro/setup', activePrefixes: ['/simulacro'] },
  { label: 'Repaso', icon: 'style', path: '/flashcards', activePrefixes: ['/flashcards'] },
  { label: 'Errores', icon: 'error_outline', path: '/errores', activePrefixes: ['/errores'] },
];

const isNavItemActive = (item, pathname) => (
  matchesPrefix(pathname, item.activePrefixes || [item.path])
);

const buildSecondaryGroups = (isAdmin) => [
  {
    id: 'recursos',
    title: 'Recursos',
    items: [
      { label: 'Imágenes', icon: 'image', path: '/imagenes' },
      { label: 'Biblioteca', icon: 'local_library', path: '/biblioteca' },
    ],
  },
  {
    id: 'comunidad',
    title: 'Comunidad',
    items: [
      { label: 'Ranking', icon: 'leaderboard', path: '/leaderboard' },
      { label: 'Contribuir', icon: 'add_circle', path: '/contribuir' },
      { label: 'Mis Casos', icon: 'history', path: '/mis-contribuciones' },
      { label: 'Mensajes', icon: 'forum', path: '/mensajes' },
    ],
  },
  {
    id: 'cuenta',
    title: 'Cuenta',
    items: [
      { label: 'Perfil', icon: 'person', path: '/perfil' },
      { label: 'Suscripción', icon: 'card_membership', path: '/suscripcion', requiresStripe: true },
      { label: 'Cupones', icon: 'confirmation_number', path: '/cupones', requiresCoupons: true },
      ...(isAdmin ? [{ label: 'Admin', icon: 'admin_panel_settings', path: '/admin' }] : []),
      { label: 'Cerrar sesión', icon: 'logout', path: '/logout', variant: 'danger' },
    ],
  },
];

const getInitialIsMobile = () => (
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(MOBILE_MEDIA_QUERY).matches
    : false
);

const V2Navi = () => {
  const location = useLocation();
  const { features } = useFeatureFlags();
  const { totalUnread } = useUnreadMessages();
  const unreadBadgeLabel = formatUnreadBadgeCount(totalUnread);
  const stripeEnabled = features.stripeEnabled === true;
  const couponsEnabled = features.couponsEnabled === true;
  const [theme, setTheme] = useState(document.documentElement.getAttribute('theme') || 'light');
  const [drawerState, setDrawerState] = useState({ open: false, pathname: location.pathname });
  if (drawerState.pathname !== location.pathname) {
    setDrawerState({ open: false, pathname: location.pathname });
  }
  const isDrawerOpen = drawerState.open && drawerState.pathname === location.pathname;
  const closeDrawer = () => setDrawerState({ open: false, pathname: location.pathname });
  const toggleDrawer = () => setDrawerState((prev) => ({
    open: !(prev.open && prev.pathname === location.pathname),
    pathname: location.pathname,
  }));
  const [isMobile, setIsMobile] = useState(getInitialIsMobile);
  const moreButtonRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia(MOBILE_MEDIA_QUERY);
    const handleChange = (event) => {
      setIsMobile(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  // El item Admin solo se muestra a admins (enarmweb#116).
  const isAdmin = Auth.isAdmin();
  const baseSecondaryGroups = useMemo(() => buildSecondaryGroups(isAdmin), [isAdmin]);
  const secondaryGroups = useMemo(() => baseSecondaryGroups.map((group) => ({
    ...group,
    items: group.items.map((item) => {
      if (item.requiresStripe) {
        return {
          ...item,
          disabled: !stripeEnabled,
          badge: stripeEnabled ? item.badge : 'Próximamente',
        };
      }
      if (item.requiresCoupons) {
        return {
          ...item,
          disabled: !couponsEnabled,
          badge: couponsEnabled ? item.badge : 'Próximamente',
        };
      }
      if (item.path === '/mensajes' && unreadBadgeLabel) {
        return {
          ...item,
          badge: unreadBadgeLabel,
          badgeVariant: 'unread',
        };
      }
      return item;
    }),
  })), [baseSecondaryGroups, stripeEnabled, couponsEnabled, unreadBadgeLabel]);
  const visibleSecondaryGroups = useMemo(() => {
    if (isMobile) {
      return secondaryGroups;
    }

    return secondaryGroups.map((group) => (
      group.id === 'cuenta'
        ? { ...group, items: group.items.filter((item) => !DESKTOP_FOOTER_PATHS.has(item.path)) }
        : group
    ));
  }, [isMobile, secondaryGroups]);
  const isSecondaryRouteActive = visibleSecondaryGroups.some((group) => (
    group.items.some((item) => (
      !item.disabled && item.path !== '/logout' && isNavItemActive(item, location.pathname)
    ))
  ));

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('theme', newTheme);
    localStorage.setItem('theme', newTheme);
    setTheme(newTheme);
  };

  return (
    <>
      <nav className="v2-nav-rail" aria-label="Navegación principal">
        <Link
          to="/dashboard"
          className="v2-nav-logo"
          aria-label="Ir al inicio"
          title="ENARM — Ir al inicio"
          onClick={closeDrawer}
        >
          <svg
            className="v2-nav-brand-mark"
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M14 2.5L4.5 6.5V13.3C4.5 19.3 8.55 24.7 14 26C19.45 24.7 23.5 19.3 23.5 13.3V6.5L14 2.5Z"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M14 9V18M9.5 13.5H18.5"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </Link>

        <div className="v2-nav-items-container">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive = isNavItemActive(item, location.pathname);
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className="v2-nav-item"
                activeClassName="active"
                isActive={(_match, currentLocation) => isNavItemActive(item, currentLocation.pathname)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                onClick={closeDrawer}
              >
                <div className="v2-nav-item-content">
                  <i className="material-icons" aria-hidden="true">{item.icon}</i>
                  <span className="v2-label-large v2-nav-label">{item.label}</span>
                </div>
              </NavLink>
            );
          })}

          <button
            ref={moreButtonRef}
            type="button"
            className={`v2-nav-more-btn ${isDrawerOpen || isSecondaryRouteActive ? 'active' : ''}`}
            onClick={toggleDrawer}
            aria-label={
              totalUnread > 0
                ? `Más opciones (${totalUnread} ${totalUnread === 1 ? 'mensaje sin leer' : 'mensajes sin leer'})`
                : 'Más opciones'
            }
            aria-expanded={isDrawerOpen}
            aria-controls="v2-nav-drawer"
            title="Más opciones"
          >
            <span className="v2-nav-icon-wrap">
              <i className="material-icons" aria-hidden="true">more_horiz</i>
              {unreadBadgeLabel && (
                <span className="v2-nav-unread-badge" aria-hidden="true">
                  {unreadBadgeLabel}
                </span>
              )}
            </span>
            <span className="v2-label-large v2-nav-label">Más</span>
          </button>
        </div>

        <div className="v2-nav-footer">
          <NavLink
            to="/perfil"
            exact
            className="v2-nav-item v2-nav-footer-item"
            activeClassName="active"
            aria-label="Perfil"
            aria-current={location.pathname === '/perfil' ? 'page' : undefined}
            title="Perfil"
          >
            <div className="v2-nav-item-content">
              <i className="material-icons" aria-hidden="true">person</i>
              <span className="v2-label-large v2-nav-label">Perfil</span>
            </div>
          </NavLink>

          <Link
            to="/logout"
            className="v2-nav-item v2-nav-footer-item v2-nav-logout"
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <div className="v2-nav-item-content">
              <i className="material-icons" aria-hidden="true">logout</i>
              <span className="v2-label-large v2-nav-label">Cerrar sesión</span>
            </div>
          </Link>

          <button
            type="button"
            className="v2-nav-item v2-theme-toggle"
            onClick={toggleTheme}
            aria-label={`Cambiar a modo ${theme === 'light' ? 'oscuro' : 'claro'}`}
            title={`Cambiar a modo ${theme === 'light' ? 'oscuro' : 'claro'}`}
          >
            <i className="material-icons" aria-hidden="true">
              {theme === 'light' ? 'dark_mode' : 'light_mode'}
            </i>
            <span className="v2-label-large v2-nav-label">
              {theme === 'light' ? 'Oscuro' : 'Claro'}
            </span>
          </button>
        </div>
      </nav>

      <V2NavDrawer
        isOpen={isDrawerOpen}
        onClose={closeDrawer}
        groups={visibleSecondaryGroups}
        variant={isMobile ? 'mobile' : 'desktop'}
        returnFocusRef={moreButtonRef}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    </>
  );
};

export default V2Navi;
