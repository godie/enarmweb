import { vi, describe, beforeEach, afterEach, it, expect } from 'vitest';
import React from 'react';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import { MemoryRouter, Router, Route } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import AppRoutes from './AppRoutes';

// --- Mock Control Variables ---
let mockIsAuthenticated = true;
const { v2AppMounts, v2AdminAppMounts } = vi.hoisted(() => ({
  v2AppMounts: vi.fn(),
  v2AdminAppMounts: vi.fn(),
}));

// --- Helper function ---
const mockRenderComponentOrElement = (ComponentOrElement, props) => {
  if (React.isValidElement(ComponentOrElement)) {
    return ComponentOrElement;
  }
  if (typeof ComponentOrElement === 'function' || (typeof ComponentOrElement === 'object' && ComponentOrElement !== null && ComponentOrElement.$$typeof === Symbol.for('react.lazy'))) {
    return <ComponentOrElement {...props} />;
  }
  console.warn('Invalid component prop passed to mocked route guard:', ComponentOrElement);
  return <div data-testid="invalid-component-prop-mock">Invalid Prop</div>;
};

// --- Mock Auth Module ---
vi.mock('../modules/Auth', () => ({
  default: {
    isUserAuthenticated: vi.fn(() => mockIsAuthenticated),
    getToken: vi.fn().mockReturnValue('fake-token'),
    authenticateUser: vi.fn(),
    deauthenticateUser: vi.fn(),
    getUserInfo: vi.fn().mockReturnValue(null),
    isAdmin: vi.fn().mockReturnValue(false),
  }
}));

// --- Mock V2 Public Pages ---
vi.mock('../v2/pages/V2Landing', () => ({ default: () => <div data-testid="v2-landing-mock">V2Landing</div> }));
vi.mock('../v2/pages/V2Login', () => ({ default: () => <div data-testid="v2-login-mock">V2Login</div> }));
vi.mock('../v2/pages/V2Signup', () => ({ default: () => <div data-testid="v2-signup-mock">V2Signup</div> }));
vi.mock('../v2/pages/V2ForgotPassword', () => ({ default: () => <div data-testid="v2-forgot-password-mock">V2ForgotPassword</div> }));

// --- Mock V2 Player Pages ---
vi.mock('../v2/pages/V2PlayerDashboard', () => ({ default: () => <div data-testid="v2-dashboard-mock">V2PlayerDashboard</div> }));
vi.mock('../v2/pages/V2Examen', () => ({ default: () => <div data-testid="v2-examen-mock">V2Examen</div> }));
vi.mock('../v2/pages/V2Profile', () => ({ default: () => <div data-testid="v2-profile-mock">V2Profile</div> }));
vi.mock('../v2/pages/V2PracticaLanding', () => ({ default: () => <div data-testid="v2-practica-mock">V2PracticaLanding</div> }));
vi.mock('../v2/pages/V2Contribuir', () => ({ default: () => <div data-testid="v2-contribuir-mock">V2Contribuir</div> }));
vi.mock('../v2/pages/V2MisContribuciones', () => ({ default: () => <div data-testid="v2-mis-contribuciones-mock">V2MisContribuciones</div> }));
vi.mock('../v2/pages/V2Onboarding', () => ({ default: () => <div data-testid="v2-onboarding-mock">V2Onboarding</div> }));
vi.mock('../v2/pages/V2MockExamSetup', () => ({ default: () => <div data-testid="v2-simulacro-mock">V2MockExamSetup</div> }));
vi.mock('../v2/pages/V2SessionSummary', () => ({ default: () => <div data-testid="v2-session-mock">V2SessionSummary</div> }));
vi.mock('../v2/pages/V2NationalLeaderboard', () => ({ default: () => <div data-testid="v2-leaderboard-mock">V2NationalLeaderboard</div> }));
vi.mock('../v2/pages/V2ImageBank', () => ({ default: () => <div data-testid="v2-imagenes-mock">V2ImageBank</div> }));
vi.mock('../v2/pages/V2FlashcardStudy', () => ({ default: () => <div data-testid="v2-flashcards-repaso-mock">V2FlashcardStudy</div> }));
vi.mock('../v2/pages/V2FlashcardsHub', () => ({ default: () => <div data-testid="v2-flashcards-hub-mock">V2FlashcardsHub</div> }));
vi.mock('../v2/pages/V2KnowledgeBase', () => ({ default: () => <div data-testid="v2-biblioteca-mock">V2KnowledgeBase</div> }));
vi.mock('../v2/pages/V2ErrorReview', () => ({ default: () => <div data-testid="v2-errores-mock">V2ErrorReview</div> }));
vi.mock('../v2/pages/V2PublicProfile', () => ({ default: () => <div data-testid="v2-public-profile-mock">V2PublicProfile</div> }));
vi.mock('../v2/pages/V2Checkout', () => ({ default: () => <div data-testid="v2-checkout-mock">V2Checkout</div> }));
vi.mock('../v2/pages/V2CaseStudy', () => ({ default: ({ adminMode }) => <div data-testid="v2-caso-estudio-mock">{adminMode ? 'admin' : 'player'}</div> }));
vi.mock('../v2/pages/V2DirectMessaging', () => ({ default: () => <div data-testid="v2-mensajes-mock">V2DirectMessaging</div> }));
vi.mock('../v2/pages/V2SubscriptionManagement', () => ({ default: () => <div data-testid="v2-suscripcion-mock">V2SubscriptionManagement</div> }));
vi.mock('../v2/pages/V2CouponCenter', () => ({ default: () => <div data-testid="v2-cupones-mock">V2CouponCenter</div> }));
vi.mock('../v2/pages/V2FlashcardCreator', () => ({ default: () => <div data-testid="v2-flashcards-crear-mock">V2FlashcardCreator</div> }));

// --- Mock V2 Admin Pages ---
vi.mock('../v2/pages/V2AdminDashboard', () => ({ default: () => <div data-testid="v2-admin-mock">V2AdminDashboard</div> }));
vi.mock('../v2/pages/V2AdminUsers', () => ({ default: () => <div data-testid="v2-admin-users-mock">V2AdminUsers</div> }));
vi.mock('../v2/pages/V2AdminEspecialidades', () => ({ default: () => <div data-testid="v2-admin-especialidades-mock">V2AdminEspecialidades</div> }));
vi.mock('../v2/pages/V2AdminEspecialidadForm', () => ({ default: () => <div data-testid="v2-admin-especialidad-form-mock">V2AdminEspecialidadForm</div> }));
vi.mock('../v2/pages/V2AdminLogros', () => ({ default: () => <div data-testid="v2-admin-logros-mock">V2AdminLogros</div> }));
vi.mock('../v2/pages/V2AdminLogroForm', () => ({ default: () => <div data-testid="v2-admin-logro-form-mock">V2AdminLogroForm</div> }));
vi.mock('../v2/pages/V2AdminFlashcardModeration', () => ({ default: () => <div data-testid="v2-admin-moderation-mock">V2AdminFlashcardModeration</div> }));
vi.mock('../v2/pages/V2AdminFlashcards', () => ({ default: () => <div data-testid="v2-admin-flashcards-mock">V2AdminFlashcards</div> }));
vi.mock('../v2/pages/V2AdminFlashcardForm', () => ({ default: () => <div data-testid="v2-admin-flashcard-form-mock">V2AdminFlashcardForm</div> }));
vi.mock('../v2/pages/V2AdminCasos', () => ({ default: () => <div data-testid="v2-admin-casos-mock">V2AdminCasos</div> }));
vi.mock('../v2/pages/V2AdminPreguntas', () => ({ default: () => <div data-testid="v2-admin-preguntas-mock">V2AdminPreguntas</div> }));
vi.mock('../v2/pages/V2AdminExamenes', () => ({ default: () => <div data-testid="v2-admin-examenes-mock">V2AdminExamenes</div> }));
vi.mock('../v2/pages/V2AdminExamenForm', () => ({ default: () => <div data-testid="v2-admin-examen-form-mock">V2AdminExamenForm</div> }));
vi.mock('../v2/pages/V2AdminContribuciones', () => ({ default: () => <div data-testid="v2-admin-contribuciones-mock">V2AdminContribuciones</div> }));
vi.mock('../v2/pages/V2AdminRevisionClinica', () => ({ default: () => <div data-testid="v2-admin-revision-clinica-mock">V2AdminRevisionClinica</div> }));
vi.mock('../v2/pages/V2AdminAISettings', () => ({ default: () => <div data-testid="v2-admin-ai-settings-mock">V2AdminAISettings</div> }));
vi.mock('../v2/pages/V2AdminCasoForm', () => ({ default: () => <div data-testid="v2-admin-caso-form-mock">V2AdminCasoForm</div> }));
vi.mock('../v2/pages/V2AdminQuestionForm', () => ({ default: ({ readOnly }) => <div data-testid="v2-admin-question-form-mock">{readOnly ? 'view' : 'edit'}</div> }));

// --- Mock V2 Layout ---
vi.mock('../v2/layouts/V2App', () => ({
  default: function MockV2App({ children }) {
    React.useEffect(() => {
      v2AppMounts();
    }, []);
    return <div data-testid="v2-app-mock">{children}</div>;
  },
}));
vi.mock('../v2/layouts/V2AdminApp', () => ({
  default: function MockV2AdminApp({ children }) {
    React.useEffect(() => {
      v2AdminAppMounts();
    }, []);
    return <div data-testid="v2-admin-app-mock">{children}</div>;
  },
}));


// --- Mock Other Components ---
vi.mock('../components/Logout', () => ({
  default: () => <div data-testid="logout-mock">Logout</div>,
  AdminLogout: () => <div data-testid="admin-logout-mock">AdminLogout</div>,
}));

// --- Mock Route Guards ---
vi.mock('./PrivateRoute', () => ({
  default: (props) => {
    const { component, render: renderProp, children, ...rest } = props;
    if (mockIsAuthenticated) {
      if (typeof renderProp === 'function') return renderProp(rest);
      if (typeof children === 'function') return children(rest);
      if (children) return children;
      return mockRenderComponentOrElement(component, rest);
    }
    return <div data-testid="private-route-redirect">Redirected by PrivateRoute</div>;
  }
}));

vi.mock('../components/PlayerRoute', () => ({
  default: (props) => {
    const { component, render: renderProp, children, ...rest } = props;
    if (mockIsAuthenticated) {
      if (typeof renderProp === 'function') return renderProp(rest);
      if (typeof children === 'function') return children(rest);
      if (children) return children;
      return mockRenderComponentOrElement(component, rest);
    }
    return <div data-testid="player-route-redirect">Redirected by PlayerRoute</div>;
  }
}));

describe('AppRoutes', () => {
  const renderWithRouter = (initialEntries = ['/']) => {
    return render(
      <MemoryRouter initialEntries={initialEntries}>
        <AppRoutes />
      </MemoryRouter>
    );
  };

  beforeEach(async () => {
    mockIsAuthenticated = true;
    v2AppMounts.mockClear();
    v2AdminAppMounts.mockClear();

    const { default: AuthMock } = await import('../modules/Auth');
    vi.mocked(AuthMock.isUserAuthenticated).mockImplementation(() => mockIsAuthenticated);
    vi.mocked(AuthMock.isAdmin).mockImplementation(() => false);

    const methodsToClear = [
      AuthMock.getToken, AuthMock.authenticateUser, AuthMock.deauthenticateUser,
    ];
    methodsToClear.forEach(mockFn => { if (mockFn && mockFn.mockClear) mockFn.mockClear(); });

    delete window.location;
    window.location = { reload: vi.fn(), assign: vi.fn(), replace: vi.fn(), href: '' };
    window.scrollTo = vi.fn();
  });

  afterEach(() => {});

  it.each([
    ['/dashboard/casos/2', '/admin/casos/2'],
    ['/dashboard/edit/caso/55', '/admin/edit/caso/55'],
    ['/dashboard/logros/edit/7', '/admin/logros/edit/7'],
    ['/dashboard/logros/new', '/admin/logros/new'],
  ])('redirects %s to %s keeping params', async (from, to) => {
    let pathname;
    render(
      <MemoryRouter initialEntries={[from]}>
        <AppRoutes />
        <Route path="*" render={({ location }) => { pathname = location.pathname; return null; }} />
      </MemoryRouter>
    );
    await waitFor(() => expect(pathname).toBe(to));
  });

  // ── Public Routes ──
  describe('Public Routes', () => {
    it('renders V2Landing for / when not authenticated', async () => {
      mockIsAuthenticated = false;
      renderWithRouter(['/']);
      await waitFor(() => expect(screen.getByTestId('v2-landing-mock')).toBeInTheDocument());
    });

    it('redirects authenticated users from / to /dashboard', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/']);
      await waitFor(() => expect(screen.getByTestId('v2-dashboard-mock')).toBeInTheDocument());
    });

    it('renders V2Login for /login', async () => {
      renderWithRouter(['/login']);
      await waitFor(() => expect(screen.getByTestId('v2-login-mock')).toBeInTheDocument());
    });

    it('renders V2Signup for /signup', async () => {
      renderWithRouter(['/signup']);
      await waitFor(() => expect(screen.getByTestId('v2-signup-mock')).toBeInTheDocument());
    });

    it('renders V2ForgotPassword for /forgot-password', async () => {
      renderWithRouter(['/forgot-password']);
      await waitFor(() => expect(screen.getByTestId('v2-forgot-password-mock')).toBeInTheDocument());
    });

    it('renders Logout for /logout', async () => {
      renderWithRouter(['/logout']);
      await waitFor(() => expect(screen.getByTestId('logout-mock')).toBeInTheDocument());
    });

    it('renders AdminLogout for /dashboard/logout', async () => {
      renderWithRouter(['/dashboard/logout']);
      await waitFor(() => expect(screen.getByTestId('admin-logout-mock')).toBeInTheDocument());
    });
  });

  // ── Player Protected Routes ──
  describe('Player Protected Routes', () => {
    it('renders V2PlayerDashboard for /dashboard when authenticated', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/dashboard']);
      await waitFor(() => expect(screen.getByTestId('v2-dashboard-mock')).toBeInTheDocument());
    });

    it('shows redirect for /dashboard when not authenticated', async () => {
      mockIsAuthenticated = false;
      renderWithRouter(['/dashboard']);
      await waitFor(() => expect(screen.getByTestId('player-route-redirect')).toBeInTheDocument());
    });

    it('renders V2Examen for /caso/:identificador when authenticated', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/caso/some-case-id']);
      await waitFor(() => expect(screen.getByTestId('v2-examen-mock')).toBeInTheDocument());
    });

    it('renders V2Profile for /perfil when authenticated', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/perfil']);
      await waitFor(() => expect(screen.getByTestId('v2-profile-mock')).toBeInTheDocument());
    });

    it('renders V2PracticaLanding for /practica when authenticated', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/practica']);
      await waitFor(() => expect(screen.getByTestId('v2-practica-mock')).toBeInTheDocument());
    });

    it('renders V2FlashcardsHub for /flashcards without redirecting to /flashcards/repaso', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/flashcards']);
      await waitFor(() => expect(screen.getByTestId('v2-flashcards-hub-mock')).toBeInTheDocument());
      expect(screen.queryByTestId('v2-flashcards-repaso-mock')).not.toBeInTheDocument();
    });

    it('redirects /flashcards/generar to /flashcards/crear?mode=ai', async () => {
      mockIsAuthenticated = true;
      const history = createMemoryHistory({ initialEntries: ['/flashcards/generar'] });
      render(
        <Router history={history}>
          <AppRoutes />
        </Router>
      );
      await waitFor(() => expect(screen.getByTestId('v2-flashcards-crear-mock')).toBeInTheDocument());
      expect(history.location.pathname).toBe('/flashcards/crear');
      expect(history.location.search).toBe('?mode=ai');
    });
  });

  // ── V1 Admin Routes (temporary) ──
  describe('V1 Admin Protected Routes (PrivateRoute)', () => {
    it('renders V2AdminCasos inside V2AdminApp for /dashboard/casos/:page when authenticated', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/dashboard/casos/2']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-casos-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument();
    });

    it('renders V2AdminCasoForm for /dashboard/edit/caso/:identificador when authenticated', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/dashboard/edit/caso/case123']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-caso-form-mock')).toBeInTheDocument());
    });

    it('renders V2AdminCasoForm for /dashboard/new/caso when authenticated', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/dashboard/new/caso']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-caso-form-mock')).toBeInTheDocument());
    });

    // Especialidades migró a V2 (lista y form); las rutas V1 quedan sombreadas.
    it('renders V2AdminEspecialidades for /dashboard/especialidades when authenticated', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/dashboard/especialidades']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-especialidades-mock')).toBeInTheDocument());
    });

    it('renders V2AdminEspecialidadForm for /dashboard/new/especialidad when authenticated', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/dashboard/new/especialidad']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-especialidad-form-mock')).toBeInTheDocument());
    });

    it('renders V2AdminEspecialidadForm for /dashboard/edit/especialidad/:identificador when authenticated', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/dashboard/edit/especialidad/esp123']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-especialidad-form-mock')).toBeInTheDocument());
    });
  });

  // ── V2 Admin Shell Routes ──
  describe('V2 Admin Shell Routes', () => {
    it('wraps V2AdminDashboard in V2AdminApp for /admin', async () => {
      renderWithRouter(['/admin']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-mock')).toBeInTheDocument();
    });

    it('redirects /admin/resumen to /admin', async () => {
      renderWithRouter(['/admin/resumen']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-mock')).toBeInTheDocument());
    });

    it('redirects /admin/players to /admin/usuarios', async () => {
      renderWithRouter(['/admin/players']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-users-mock')).toBeInTheDocument());
    });

    it('redirects /admin/players/new to /admin/usuarios', async () => {
      renderWithRouter(['/admin/players/new']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-users-mock')).toBeInTheDocument());
    });

    it('redirects /dashboard/players/new to /admin/usuarios', async () => {
      renderWithRouter(['/dashboard/players/new']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-users-mock')).toBeInTheDocument());
    });

    it('renders V2AdminPreguntas inside V2AdminApp for /admin/questions', async () => {
      renderWithRouter(['/admin/questions']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-preguntas-mock')).toBeInTheDocument();
    });

    it('renders V2AdminQuestionForm inside V2AdminApp for /admin/questions/new', async () => {
      renderWithRouter(['/admin/questions/new']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-question-form-mock').textContent).toBe('edit');
    });

    it('renders V2AdminQuestionForm view inside V2AdminApp for /admin/questions/42', async () => {
      renderWithRouter(['/admin/questions/42']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-question-form-mock').textContent).toBe('view');
    });

    it('renders V2AdminQuestionForm inside V2AdminApp for /admin/questions/42/edit', async () => {
      renderWithRouter(['/admin/questions/42/edit']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-question-form-mock').textContent).toBe('edit');
    });

    it('renders V2AdminContribuciones inside V2AdminApp for /admin/contribuciones', async () => {
      renderWithRouter(['/admin/contribuciones']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-contribuciones-mock')).toBeInTheDocument();
    });

    it('redirects /admin/revision-clinica to /admin/contribuciones?tab=casos', async () => {
      let currentLocation = '';
      render(
        <MemoryRouter initialEntries={['/admin/revision-clinica']}>
          <AppRoutes />
          <Route path="*" render={({ location }) => { currentLocation = `${location.pathname}${location.search}`; return null; }} />
        </MemoryRouter>
      );
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-contribuciones-mock')).toBeInTheDocument();
      expect(currentLocation).toBe('/admin/contribuciones?tab=casos');
    });

    it('renders V2AdminAISettings inside V2AdminApp for /admin/ia', async () => {
      renderWithRouter(['/admin/ia']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-ai-settings-mock')).toBeInTheDocument();
    });

    it('renders V2AdminCasos inside V2AdminApp for /admin/casos/1', async () => {
      renderWithRouter(['/admin/casos/1']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-casos-mock')).toBeInTheDocument();
    });

    it('renders V2CaseStudy in adminMode inside V2AdminApp for /admin/casos/ver/:id', async () => {
      renderWithRouter(['/admin/casos/ver/42']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-caso-estudio-mock')).toHaveTextContent('admin');
      expect(screen.queryByTestId('v2-app-mock')).not.toBeInTheDocument();
    });

    it('keeps /caso-estudio/:id in V2App without adminMode', async () => {
      renderWithRouter(['/caso-estudio/42']);
      await waitFor(() => expect(screen.getByTestId('v2-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-caso-estudio-mock')).toHaveTextContent('player');
      expect(screen.queryByTestId('v2-admin-app-mock')).not.toBeInTheDocument();
    });

    it('renders V2AdminCasoForm inside V2AdminApp for /admin/edit/caso/55', async () => {
      renderWithRouter(['/admin/edit/caso/55']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-caso-form-mock')).toBeInTheDocument();
    });

    it('renders V2AdminCasoForm inside V2AdminApp for /admin/new/caso', async () => {
      renderWithRouter(['/admin/new/caso']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-caso-form-mock')).toBeInTheDocument();
    });

    it('renders V2AdminCasoForm inside V2AdminApp for /admin/add/caso', async () => {
      renderWithRouter(['/admin/add/caso']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-caso-form-mock')).toBeInTheDocument();
    });

    it('renders V2AdminExamenes inside V2AdminApp for /admin/examenes', async () => {
      renderWithRouter(['/admin/examenes']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-examenes-mock')).toBeInTheDocument();
    });

    it('renders V2AdminExamenForm inside V2AdminApp for /admin/new/exam', async () => {
      renderWithRouter(['/admin/new/exam']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-examen-form-mock')).toBeInTheDocument();
    });

    it('renders V2AdminExamenForm inside V2AdminApp for /admin/edit/exam/7', async () => {
      renderWithRouter(['/admin/edit/exam/7']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-examen-form-mock')).toBeInTheDocument();
    });

    it('redirects /admin/flashcards/moderacion to /admin/contribuciones?tab=flashcards', async () => {
      let currentLocation = '';
      render(
        <MemoryRouter initialEntries={['/admin/flashcards/moderacion']}>
          <AppRoutes />
          <Route path="*" render={({ location }) => { currentLocation = `${location.pathname}${location.search}`; return null; }} />
        </MemoryRouter>
      );
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-contribuciones-mock')).toBeInTheDocument();
      expect(currentLocation).toBe('/admin/contribuciones?tab=flashcards');
    });

    it('renders V2AdminFlashcards inside V2AdminApp for /admin/flashcards', async () => {
      renderWithRouter(['/admin/flashcards']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-flashcards-mock')).toBeInTheDocument();
    });

    it('renders V2AdminFlashcardForm inside V2AdminApp for /admin/flashcards/new', async () => {
      renderWithRouter(['/admin/flashcards/new']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-flashcard-form-mock')).toBeInTheDocument();
    });

    it('renders V2AdminFlashcardForm inside V2AdminApp for /admin/flashcards/5/edit', async () => {
      renderWithRouter(['/admin/flashcards/5/edit']);
      await waitFor(() => expect(screen.getByTestId('v2-admin-app-mock')).toBeInTheDocument());
      expect(screen.getByTestId('v2-admin-flashcard-form-mock')).toBeInTheDocument();
    });
  });

  // ── Redirects from old paths ──
  describe('Old Path Redirects', () => {
    it('redirects /v2/login to /login', async () => {
      renderWithRouter(['/v2/login']);
      await waitFor(() => expect(screen.getByTestId('v2-login-mock')).toBeInTheDocument());
    });

    it('redirects /v2/dashboard to /dashboard', async () => {
      mockIsAuthenticated = true;
      renderWithRouter(['/v2/dashboard']);
      await waitFor(() => expect(screen.getByTestId('v2-dashboard-mock')).toBeInTheDocument());
    });

    it('redirects /v2/signup to /signup', async () => {
      renderWithRouter(['/v2/signup']);
      await waitFor(() => expect(screen.getByTestId('v2-signup-mock')).toBeInTheDocument());
    });

    it('redirects /loginfb to /login', async () => {
      renderWithRouter(['/loginfb']);
      await waitFor(() => expect(screen.getByTestId('v2-login-mock')).toBeInTheDocument());
    });
  });

  // ── Catch-all ──
  it('redirects unknown routes to / (V2Landing for unauthenticated)', async () => {
    mockIsAuthenticated = false;
    renderWithRouter(['/some/unknown/route']);
    await waitFor(() => expect(screen.getByTestId('v2-landing-mock')).toBeInTheDocument());
  });

  it.each([
    '/practica/subruta',
    '/admin/contribuciones/subruta',
    '/admin/edit/caso/55/subruta',
    '/admin/new/caso/subruta',
    '/admin/add/caso/subruta',
  ])('redirects unknown subroute %s to / due to exact matching on grouped routes', async (subroute) => {
    mockIsAuthenticated = true;
    const history = createMemoryHistory({ initialEntries: [subroute] });
    render(
      <Router history={history}>
        <AppRoutes />
      </Router>
    );
    await waitFor(() => expect(screen.getByTestId('v2-dashboard-mock')).toBeInTheDocument());
    expect(history.location.pathname).toBe('/dashboard');
  });

  it('renders V2PracticaLanding for /practica with query params under exact matching', async () => {
    mockIsAuthenticated = true;
    const history = createMemoryHistory({ initialEntries: ['/practica?especialidad=3'] });
    render(
      <Router history={history}>
        <AppRoutes />
      </Router>
    );
    await waitFor(() => expect(screen.getByTestId('v2-practica-mock')).toBeInTheDocument());
    expect(history.location.pathname).toBe('/practica');
    expect(history.location.search).toBe('?especialidad=3');
  });

  // ── Route scroll reset ──
  describe('RouteScrollReset', () => {
    it('calls window.scrollTo(0, 0) on mount and whenever pathname changes', async () => {
      const history = createMemoryHistory({ initialEntries: ['/dashboard'] });
      render(
        <Router history={history}>
          <AppRoutes />
        </Router>
      );

      await waitFor(() => expect(screen.getByTestId('v2-dashboard-mock')).toBeInTheDocument());
      expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
      const initialCalls = window.scrollTo.mock.calls.length;

      act(() => {
        history.push('/perfil');
      });

      await waitFor(() => expect(screen.getByTestId('v2-profile-mock')).toBeInTheDocument());
      expect(window.scrollTo).toHaveBeenCalledTimes(initialCalls + 1);
      expect(window.scrollTo).toHaveBeenLastCalledWith(0, 0);
    });
  });

  // ── Protected Route Stability ──
  describe('Protected Route Stability', () => {
    it('does not remount wrapped components across parent re-renders when using PlayerRoute and PrivateRoute with render', async () => {
      const { default: RealPlayerRoute } = await vi.importActual('../components/PlayerRoute');
      const { default: RealPrivateRoute } = await vi.importActual('./PrivateRoute');
      const { default: AuthMock } = await import('../modules/Auth');
      vi.mocked(AuthMock.isUserAuthenticated).mockReturnValue(true);
      vi.mocked(AuthMock.isAdmin).mockReturnValue(true);

      const playerMounts = vi.fn();
      const adminMounts = vi.fn();

      const StablePlayerChild = () => {
        React.useEffect(() => {
          playerMounts();
        }, []);
        return <div data-testid="stable-player-child">Player</div>;
      };

      const StableAdminChild = () => {
        React.useEffect(() => {
          adminMounts();
        }, []);
        return <div data-testid="stable-admin-child">Admin</div>;
      };

      const playerHistory = createMemoryHistory({ initialEntries: ['/dashboard'] });
      const { rerender: rerenderPlayer } = render(
        <Router history={playerHistory}>
          <RealPlayerRoute path="/dashboard" render={() => <StablePlayerChild />} />
        </Router>
      );
      expect(screen.getByTestId('stable-player-child')).toBeInTheDocument();
      expect(playerMounts).toHaveBeenCalledTimes(1);

      rerenderPlayer(
        <Router history={playerHistory}>
          <RealPlayerRoute path="/dashboard" render={() => <StablePlayerChild />} />
        </Router>
      );
      expect(playerMounts).toHaveBeenCalledTimes(1);

      const adminHistory = createMemoryHistory({ initialEntries: ['/admin'] });
      const { rerender: rerenderAdmin } = render(
        <Router history={adminHistory}>
          <RealPrivateRoute path="/admin" render={() => <StableAdminChild />} />
        </Router>
      );
      expect(screen.getByTestId('stable-admin-child')).toBeInTheDocument();
      expect(adminMounts).toHaveBeenCalledTimes(1);

      rerenderAdmin(
        <Router history={adminHistory}>
          <RealPrivateRoute path="/admin" render={() => <StableAdminChild />} />
        </Router>
      );
      expect(adminMounts).toHaveBeenCalledTimes(1);
    });

    it('keeps a single V2App instance mounted when navigating from /dashboard to /checkout and /practica', async () => {
      mockIsAuthenticated = true;
      const history = createMemoryHistory({ initialEntries: ['/dashboard'] });
      render(
        <Router history={history}>
          <AppRoutes />
        </Router>
      );

      await waitFor(() => expect(screen.getByTestId('v2-dashboard-mock')).toBeInTheDocument());
      expect(v2AppMounts).toHaveBeenCalledTimes(1);

      act(() => {
        history.push('/checkout');
      });
      await waitFor(() => expect(screen.getByTestId('v2-checkout-mock')).toBeInTheDocument());
      expect(v2AppMounts).toHaveBeenCalledTimes(1);

      act(() => {
        history.push('/practica');
      });
      await waitFor(() => expect(screen.getByTestId('v2-practica-mock')).toBeInTheDocument());
      expect(v2AppMounts).toHaveBeenCalledTimes(1);
    });

    it('keeps a single V2AdminApp instance mounted when navigating from /admin to /admin/casos/1 and /admin/especialidades', async () => {
      mockIsAuthenticated = true;
      const history = createMemoryHistory({ initialEntries: ['/admin'] });
      render(
        <Router history={history}>
          <AppRoutes />
        </Router>
      );

      await waitFor(() => expect(screen.getByTestId('v2-admin-mock')).toBeInTheDocument());
      expect(v2AdminAppMounts).toHaveBeenCalledTimes(1);

      act(() => {
        history.push('/admin/casos/1');
      });
      await waitFor(() => expect(screen.getByTestId('v2-admin-casos-mock')).toBeInTheDocument());
      expect(v2AdminAppMounts).toHaveBeenCalledTimes(1);

      act(() => {
        history.push('/admin/especialidades');
      });
      await waitFor(() => expect(screen.getByTestId('v2-admin-especialidades-mock')).toBeInTheDocument());
      expect(v2AdminAppMounts).toHaveBeenCalledTimes(1);
    });

    it('renders /admin/logout and /dashboard/logout outside V2AdminApp', async () => {
      renderWithRouter(['/admin/logout']);
      await waitFor(() => expect(screen.getByTestId('admin-logout-mock')).toBeInTheDocument());
      expect(screen.queryByTestId('v2-admin-app-mock')).not.toBeInTheDocument();
      expect(v2AdminAppMounts).not.toHaveBeenCalled();
    });
  });

  // ── Lazy Route Loading & Error Recovery ──
  describe('Lazy Route Loading & Error Recovery', () => {
    afterEach(() => {
      vi.doUnmock('../v2/pages/V2ResetPassword');
      vi.resetModules();
    });

    it('renders accessible Suspense fallback while a lazy route loads and resolves to the page', async () => {
      let resolveModule;
      const pendingModule = new Promise((resolve) => {
        resolveModule = resolve;
      });
      vi.resetModules();
      vi.doMock('../v2/pages/V2ResetPassword', () => pendingModule);
      const { default: FreshAppRoutes } = await import('./AppRoutes');

      render(
        <MemoryRouter initialEntries={['/reset-password']}>
          <FreshAppRoutes />
        </MemoryRouter>
      );

      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(screen.getByRole('progressbar', { name: 'Cargando página' })).toBeInTheDocument();

      await act(async () => {
        resolveModule({
          default: () => <div data-testid="v2-reset-password-resolved">Reset Password Ready</div>,
        });
        await pendingModule;
      });

      expect(await screen.findByTestId('v2-reset-password-resolved')).toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('keeps V2AdminApp navigation chrome mounted while a lazy child suspends', async () => {
      const { default: RealV2AdminApp } = await vi.importActual('../v2/layouts/V2AdminApp');
      let resolveChild;
      const LazyAdminChild = React.lazy(
        () => new Promise((resolve) => {
          resolveChild = resolve;
        })
      );

      render(
        <MemoryRouter initialEntries={['/admin/usuarios']}>
          <RealV2AdminApp>
            <LazyAdminChild />
          </RealV2AdminApp>
        </MemoryRouter>
      );

      expect(screen.getByRole('navigation', { name: 'Secciones de administración' })).toBeInTheDocument();
      expect(screen.getByRole('progressbar', { name: 'Cargando página' })).toBeInTheDocument();

      await act(async () => {
        resolveChild({
          default: () => <div data-testid="lazy-admin-child-loaded">Usuarios cargados</div>,
        });
      });

      expect(await screen.findByTestId('lazy-admin-child-loaded')).toBeInTheDocument();
      expect(screen.getByRole('navigation', { name: 'Secciones de administración' })).toBeInTheDocument();
      expect(screen.queryByRole('progressbar', { name: 'Cargando página' })).not.toBeInTheDocument();
    });

    it('reloads the page when clicking Reintentar after a lazy route chunk load failure', async () => {
      const { default: RealV2ErrorBoundary } = await vi.importActual('../v2/components/V2ErrorBoundary');
      vi.resetModules();
      vi.doMock('../v2/pages/V2ResetPassword', () =>
        Promise.reject(new TypeError('Failed to fetch dynamically imported module: /assets/V2ResetPassword-old.js'))
      );
      const { default: FreshAppRoutes } = await import('./AppRoutes');

      render(
        <MemoryRouter initialEntries={['/reset-password']}>
          <RealV2ErrorBoundary homePath="/">
            <FreshAppRoutes />
          </RealV2ErrorBoundary>
        </MemoryRouter>
      );

      expect(await screen.findByRole('alert')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));

      expect(window.location.reload).toHaveBeenCalledTimes(1);
    });

    it('catches lazy route load failures in V2ErrorBoundary and recovers via navigation home', async () => {
      const { default: RealV2ErrorBoundary } = await vi.importActual('../v2/components/V2ErrorBoundary');
      vi.resetModules();
      vi.doMock('../v2/pages/V2ResetPassword', () => Promise.reject(new Error('ChunkLoadError: failed to fetch')));
      const { default: FreshAppRoutes } = await import('./AppRoutes');

      mockIsAuthenticated = false;
      const history = createMemoryHistory({ initialEntries: ['/reset-password'] });
      render(
        <Router history={history}>
          <RealV2ErrorBoundary homePath="/">
            <FreshAppRoutes />
          </RealV2ErrorBoundary>
        </Router>
      );

      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('Algo salió mal')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Reintentar/i })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Volver al inicio/i }));

      await waitFor(() => {
        expect(history.location.pathname).toBe('/');
        expect(screen.getByTestId('v2-landing-mock')).toBeInTheDocument();
      });
      expect(screen.queryByText('Algo salió mal')).not.toBeInTheDocument();
    });
  });
});
