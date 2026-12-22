import { useState, useEffect } from 'react';
import { NavLink, Link, useLocation } from 'react-router';
import V2NavDrawer from './V2NavDrawer';
import Auth from '../../modules/Auth';
import '../styles/v2-theme.css';

const NAV_ITEMS = [
  { label: 'Inicio', icon: 'home', path: '/dashboard' },
  { label: 'Práctica', icon: 'medical_services', path: '/practica' },
  { label: 'Simulacro', icon: 'quiz', path: '/simulacro/setup' },
  { label: 'Ranking', icon: 'leaderboard', path: '/leaderboard' },
  { label: 'Imágenes', icon: 'image', path: '/imagenes' },
  { label: 'Repaso', icon: 'style', path: '/flashcards/repaso' },
  { label: 'Biblioteca', icon: 'menu_book', path: '/biblioteca' },
  { label: 'Errores', icon: 'error_outline', path: '/errores' },
  { label: 'Contribuir', icon: 'add_circle', path: '/contribuir' },
  { label: 'Mis Casos', icon: 'history', path: '/mis-contribuciones' },
  { label: 'Mensajes', icon: 'forum', path: '/mensajes' },
  { label: 'Suscripción', icon: 'card_membership', path: '/suscripcion' },
  { label: 'Cupones', icon: 'confirmation_number', path: '/cupones' },
  { label: 'Admin', icon: 'admin_panel_settings', path: '/admin' },
  { label: 'Perfil', icon: 'person', path: '/perfil' },
];

const FIXED_ITEMS = ['/dashboard', '/practica'];
const TOP_DYNAMIC_ITEMS = 4;

const V2Navi = () => {
  const location = useLocation();
  const [theme, setTheme] = useState(document.documentElement.getAttribute('theme') || 'light');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // El item Admin solo se muestra a admins (enarmweb#116).
  const allItems = Auth.isAdmin()
    ? NAV_ITEMS
    : NAV_ITEMS.filter((item) => item.path !== '/admin');
  const fixedItems = allItems.filter((item) => FIXED_ITEMS.includes(item.path));
  const dynamicItems = allItems.filter((item) => !FIXED_ITEMS.includes(item.path));
  const visible = [...fixedItems, ...dynamicItems.slice(0, TOP_DYNAMIC_ITEMS)];
  const drawer = dynamicItems.slice(TOP_DYNAMIC_ITEMS);
  const hasDrawerItems = drawer.length > 0;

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
          title="Ir al inicio"
        >
          <i className="material-icons" style={{ fontSize: '32px' }} aria-hidden="true">medical_services</i>
        </Link>

        <div className="v2-nav-items-container">
          {visible.map((item) => {
            const isFixed = FIXED_ITEMS.includes(item.path);
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end
                className={({ isActive }) =>
                  `v2-nav-item ${isFixed ? 'v2-nav-item-fixed' : ''}${isActive ? ' active' : ''}`
                }
                aria-current={location.pathname === item.path ? 'page' : undefined}
              >
                <div className="v2-nav-item-content">
                  <i className="material-icons" aria-hidden="true">{item.icon}</i>
                  <span className="v2-label-large v2-nav-label">{item.label}</span>
                </div>
              </NavLink>
            );
          })}

          {hasDrawerItems && (
            <button
              className="v2-nav-more-btn"
              onClick={() => setIsDrawerOpen(true)}
              aria-label="Ver todas las opciones"
              title="Ver todas las opciones"
            >
              <i className="material-icons" aria-hidden="true">more_horiz</i>
              <span className="v2-label-large v2-nav-label">Ver más</span>
            </button>
          )}
        </div>

        <div className="v2-nav-footer">
          <button
            className="v2-nav-item v2-theme-toggle"
            onClick={toggleTheme}
            aria-label={`Cambiar a modo ${theme === 'light' ? 'oscuro' : 'claro'}`}
            title={`Cambiar a modo ${theme === 'light' ? 'oscuro' : 'claro'}`}
          >
            <i className="material-icons" aria-hidden="true">
              {theme === 'light' ? 'dark_mode' : 'light_mode'}
            </i>
          </button>
        </div>
      </nav>

      <V2NavDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        items={isMobile ? allItems : drawer}
        variant={isMobile ? 'mobile' : 'desktop'}
      />
    </>
  );
};

export default V2Navi;
