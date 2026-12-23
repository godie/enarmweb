import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import V2ErrorBoundary from '../components/V2ErrorBoundary';
import V2PixcompBadge from '../components/V2PixcompBadge';
import '../styles/v2-theme.css';

const matchesPrefix = (pathname, prefixes) => prefixes.some(
  (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
);

// eslint-disable-next-line react-refresh/only-export-components -- shared with dashboard and tests
export const ADMIN_SECTIONS = [
  {
    label: 'Resumen',
    icon: 'dashboard',
    to: '/admin',
    isActive: (pathname) => pathname === '/admin' || pathname === '/admin/resumen',
  },
  {
    label: 'Casos',
    icon: 'assignment',
    to: '/admin/casos/1',
    isActive: (pathname) => matchesPrefix(pathname, [
      '/admin/casos',
      '/admin/edit/caso',
      '/admin/new/caso',
      '/admin/add/caso',
    ]),
  },
  {
    label: 'Preguntas',
    icon: 'help',
    to: '/admin/questions',
    isActive: (pathname) => matchesPrefix(pathname, ['/admin/questions']),
  },
  {
    label: 'Exámenes',
    icon: 'library_books',
    to: '/admin/examenes',
    isActive: (pathname) => matchesPrefix(pathname, ['/admin/examenes', '/admin/edit/exam', '/admin/new/exam']),
  },
  {
    label: 'Especialidades',
    icon: 'local_hospital',
    to: '/admin/especialidades',
    isActive: (pathname) => matchesPrefix(pathname, [
      '/admin/especialidades',
      '/admin/edit/especialidad',
      '/admin/new/especialidad',
    ]),
  },
  {
    label: 'Usuarios',
    icon: 'group',
    to: '/admin/usuarios',
    isActive: (pathname) => matchesPrefix(pathname, ['/admin/usuarios', '/admin/players']),
  },
  {
    label: 'Flashcards',
    icon: 'style',
    to: '/admin/flashcards',
    isActive: (pathname) => matchesPrefix(pathname, ['/admin/flashcards']),
  },
  {
    label: 'Logros',
    icon: 'emoji_events',
    to: '/admin/logros',
    isActive: (pathname) => matchesPrefix(pathname, ['/admin/logros']),
  },
  {
    label: 'Contribuciones',
    icon: 'volunteer_activism',
    to: '/admin/contribuciones',
    isActive: (pathname) => matchesPrefix(pathname, ['/admin/contribuciones']),
  },
  {
    label: 'Revisión clínica',
    icon: 'fact_check',
    to: '/admin/revision-clinica',
    isActive: (pathname) => matchesPrefix(pathname, ['/admin/revision-clinica']),
  },
  {
    label: 'Inteligencia artificial',
    icon: 'auto_awesome',
    to: '/admin/ia',
    isActive: (pathname) => matchesPrefix(pathname, ['/admin/ia']),
  },
];

const V2AdminApp = ({ children }) => {
  const location = useLocation();
  const locationKey = `${location.pathname}${location.search}`;
  const [menuState, setMenuState] = useState({ open: false, key: locationKey });
  if (menuState.key !== locationKey) {
    setMenuState({ open: false, key: locationKey });
  }
  const menuOpen = menuState.open && menuState.key === locationKey;
  const menuButtonRef = useRef(null);
  const menuWasOpenRef = useRef(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('theme', savedTheme);
  }, []);

  const openMenu = () => setMenuState({ open: true, key: locationKey });
  const closeMenu = () => setMenuState({ open: false, key: locationKey });

  useEffect(() => {
    if (!menuOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuState((prev) => ({ ...prev, open: false }));
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  useEffect(() => {
    if (menuWasOpenRef.current && !menuOpen) {
      menuButtonRef.current?.focus();
    }
    menuWasOpenRef.current = menuOpen;
  }, [menuOpen]);

  return (
    <div className='v2-app-container v2-admin-shell'>
      <aside
        id='v2-admin-sidebar'
        className={`v2-admin-sidebar ${menuOpen ? 'open' : ''}`}
        aria-label='Menú de administración'
      >
        <div className='v2-admin-sidebar-header'>
          <div className='v2-admin-brand-icon' aria-hidden='true'>
            <i className='material-icons'>admin_panel_settings</i>
          </div>
          <div>
            <div className='v2-label-large'>ENARM</div>
            <div className='v2-label-small v2-opacity-70'>Administración</div>
          </div>
          <button
            type='button'
            className='v2-btn-icon v2-admin-close-btn'
            onClick={closeMenu}
            aria-label='Cerrar menú de administración'
          >
            <i className='material-icons' aria-hidden='true'>close</i>
          </button>
        </div>

        <nav className='v2-admin-nav' aria-label='Secciones de administración'>
          {ADMIN_SECTIONS.map((section) => (
            <NavLink
              key={section.to}
              to={section.to}
              className='v2-admin-nav-item'
              activeClassName='active'
              isActive={() => section.isActive(location.pathname)}
              aria-current={section.isActive(location.pathname) ? 'page' : undefined}
              onClick={closeMenu}
            >
              <i className='material-icons' aria-hidden='true'>{section.icon}</i>
              <span className='v2-label-large'>{section.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className='v2-admin-sidebar-footer'>
          <Link
            to='/dashboard'
            className='v2-admin-back-link'
            onClick={closeMenu}
          >
            <i className='material-icons' aria-hidden='true'>arrow_back</i>
            <span className='v2-label-large'>Volver a la app</span>
          </Link>
          <div className='v2-admin-sidebar-badge'>
            <V2PixcompBadge />
          </div>
        </div>
      </aside>

      {menuOpen && (
        <div
          className='v2-admin-backdrop'
          onClick={closeMenu}
          aria-hidden='true'
        />
      )}

      <header className='v2-admin-topbar'>
        <button
          ref={menuButtonRef}
          type='button'
          className='v2-btn-icon v2-admin-menu-btn'
          onClick={openMenu}
          aria-label='Abrir menú de administración'
          aria-controls='v2-admin-sidebar'
          aria-expanded={menuOpen}
        >
          <i className='material-icons' aria-hidden='true'>menu</i>
        </button>
        <span className='v2-title-medium'>Administración</span>
      </header>

      <main className='v2-content-wrapper v2-admin-content'>
        <V2ErrorBoundary homePath='/dashboard'>
          {children}
        </V2ErrorBoundary>
      </main>
    </div>
  );
};

export default V2AdminApp;
