import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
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
];

const V2AdminShell = ({ location, children }) => {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('theme', savedTheme);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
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
            <div className='v2-label-large'>ENARM V2</div>
            <div className='v2-label-small v2-opacity-70'>Administración</div>
          </div>
          <button
            type='button'
            className='v2-btn-icon v2-admin-close-btn'
            onClick={() => setMenuOpen(false)}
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
              onClick={() => setMenuOpen(false)}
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
            onClick={() => setMenuOpen(false)}
          >
            <i className='material-icons' aria-hidden='true'>arrow_back</i>
            <span className='v2-label-large'>Volver a la app</span>
          </Link>
        </div>
      </aside>

      {menuOpen && (
        <div
          className='v2-admin-backdrop'
          onClick={() => setMenuOpen(false)}
          aria-hidden='true'
        />
      )}

      <header className='v2-admin-topbar'>
        <button
          type='button'
          className='v2-btn-icon v2-admin-menu-btn'
          onClick={() => setMenuOpen(true)}
          aria-label='Abrir menú de administración'
          aria-controls='v2-admin-sidebar'
          aria-expanded={menuOpen}
        >
          <i className='material-icons' aria-hidden='true'>menu</i>
        </button>
        <span className='v2-title-medium'>Administración</span>
      </header>

      <main className='v2-content-wrapper v2-admin-content'>
        {children}
      </main>
    </div>
  );
};

const V2AdminApp = ({ children }) => {
  const location = useLocation();
  return (
    <V2AdminShell key={location.pathname} location={location}>
      {children}
    </V2AdminShell>
  );
};

export default V2AdminApp;
