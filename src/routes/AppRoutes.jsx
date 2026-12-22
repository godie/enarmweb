import { Navigate, Outlet, generatePath, useParams, useRoutes } from "react-router";
import Auth from "../modules/Auth";
// ScrollToTop component (to be implemented in Phase 5)
// import { ScrollToTop } from "../components/custom";

// V2 Layouts
import V2App from "../v2/layouts/V2App";
import V2AdminApp from "../v2/layouts/V2AdminApp";

// Auth & Route Guards
import PrivateRoute from "./PrivateRoute";
import PlayerRoute from "../components/PlayerRoute";
import Logout, { AdminLogout } from "../components/Logout";

// V2 Public Pages
import V2Landing from "../v2/pages/V2Landing";
import V2Login from "../v2/pages/V2Login";
import V2Signup from "../v2/pages/V2Signup";
import V2ForgotPassword from "../v2/pages/V2ForgotPassword";
import V2ResetPassword from "../v2/pages/V2ResetPassword";

// V2 Player Pages
import V2PlayerDashboard from "../v2/pages/V2PlayerDashboard";
import V2Examen from "../v2/pages/V2Examen";
import V2Profile from "../v2/pages/V2Profile";
import V2PracticaLanding from "../v2/pages/V2PracticaLanding";
import V2Contribuir from "../v2/pages/V2Contribuir";
import V2MisContribuciones from "../v2/pages/V2MisContribuciones";
import V2Onboarding from "../v2/pages/V2Onboarding";
import V2MockExamSetup from "../v2/pages/V2MockExamSetup";
import V2MockExamSession from "../v2/pages/V2MockExamSession";
import V2SessionSummary from "../v2/pages/V2SessionSummary";
import V2NationalLeaderboard from "../v2/pages/V2NationalLeaderboard";
import V2ImageBank from "../v2/pages/V2ImageBank";
import V2FlashcardStudy from "../v2/pages/V2FlashcardStudy";
import V2KnowledgeBase from "../v2/pages/V2KnowledgeBase";
import V2ErrorReview from "../v2/pages/V2ErrorReview";
import V2PublicProfile from "../v2/pages/V2PublicProfile";
import V2Checkout from "../v2/pages/V2Checkout";
import V2CaseStudy from "../v2/pages/V2CaseStudy";
import V2DirectMessaging from "../v2/pages/V2DirectMessaging";
import V2SubscriptionManagement from "../v2/pages/V2SubscriptionManagement";
import V2CouponCenter from "../v2/pages/V2CouponCenter";
import V2FlashcardCreator from "../v2/pages/V2FlashcardCreator";
import V2AIFlashcardGenerator from "../v2/pages/V2AIFlashcardGenerator";

// V2 Admin Pages
import V2AdminDashboard from "../v2/pages/V2AdminDashboard";
import V2AdminUsers from "../v2/pages/V2AdminUsers";
import V2AdminFlashcardModeration from "../v2/pages/V2AdminFlashcardModeration";
import V2AdminFlashcards from "../v2/pages/V2AdminFlashcards";
import V2AdminFlashcardForm from "../v2/pages/V2AdminFlashcardForm";
import V2AdminEspecialidades from "../v2/pages/V2AdminEspecialidades";
import V2AdminEspecialidadForm from "../v2/pages/V2AdminEspecialidadForm";
import V2AdminLogros from "../v2/pages/V2AdminLogros";
import V2AdminLogroForm from "../v2/pages/V2AdminLogroForm";
import V2AdminCasos from "../v2/pages/V2AdminCasos";
import V2AdminPreguntas from "../v2/pages/V2AdminPreguntas";
import V2AdminExamenes from "../v2/pages/V2AdminExamenes";
import V2AdminExamenForm from "../v2/pages/V2AdminExamenForm";
import V2AdminContribuciones from "../v2/pages/V2AdminContribuciones";
import V2AdminCasoForm from "../v2/pages/V2AdminCasoForm";
import V2AdminQuestionForm from "../v2/pages/V2AdminQuestionForm";

function RedirectWithParams({ to }) {
  const params = useParams();
  return <Navigate to={generatePath(to, params)} replace />;
}

function RedirectEspecialidad() {
  const { id } = useParams();
  return <Navigate to={`/practica?especialidad=${id}`} replace />;
}

function HomeRoute() {
  return Auth.isPlayerAuthenticated() ? <Navigate to="/dashboard" replace /> : <V2Landing />;
}

function PlayerShellLayout() {
  return (
    <V2App>
      <Outlet />
    </V2App>
  );
}

function AdminShellLayout() {
  return (
    <V2AdminApp>
      <Outlet />
    </V2AdminApp>
  );
}

/* ── Main Routes ────────────────────────────────────────────────── */

// eslint-disable-next-line react-refresh/only-export-components -- shared with router bootstrap and tests
export const appRoutes = [
  // ── Redirects from old /v2/ paths ──
  { path: "/v2", element: <Navigate to="/dashboard" replace /> },
  { path: "/v2/dashboard", element: <Navigate to="/dashboard" replace /> },
  { path: "/v2/leaderboard", element: <Navigate to="/leaderboard" replace /> },
  { path: "/v2/imagenes", element: <Navigate to="/imagenes" replace /> },
  { path: "/v2/flashcards/repaso", element: <Navigate to="/flashcards/repaso" replace /> },
  { path: "/v2/biblioteca", element: <Navigate to="/biblioteca" replace /> },
  { path: "/v2/errores", element: <Navigate to="/errores" replace /> },
  { path: "/v2/caso/:identificador", element: <RedirectWithParams to="/caso/:identificador" /> },
  { path: "/v2/perfil", element: <Navigate to="/perfil" replace /> },
  { path: "/v2/practica", element: <Navigate to="/practica" replace /> },
  { path: "/v2/contribuir", element: <Navigate to="/contribuir" replace /> },
  { path: "/v2/mis-contribuciones", element: <Navigate to="/mis-contribuciones" replace /> },
  { path: "/v2/onboarding", element: <Navigate to="/onboarding" replace /> },
  { path: "/v2/simulacro/setup", element: <Navigate to="/simulacro/setup" replace /> },
  { path: "/v2/simulacro/resumen", element: <Navigate to="/simulacro/resumen" replace /> },
  { path: "/v2/perfil/publico/:userId", element: <RedirectWithParams to="/perfil/publico/:userId" /> },
  { path: "/v2/checkout", element: <Navigate to="/checkout" replace /> },
  { path: "/v2/caso-estudio/:id", element: <RedirectWithParams to="/caso-estudio/:id" /> },
  { path: "/v2/mensajes", element: <Navigate to="/mensajes" replace /> },
  { path: "/v2/suscripcion", element: <Navigate to="/suscripcion" replace /> },
  { path: "/v2/cupones", element: <Navigate to="/cupones" replace /> },
  { path: "/v2/flashcards/crear", element: <Navigate to="/flashcards/crear" replace /> },
  { path: "/v2/flashcards/generar", element: <Navigate to="/flashcards/generar" replace /> },
  { path: "/v2/admin", element: <Navigate to="/admin" replace /> },
  { path: "/v2/admin/usuarios", element: <Navigate to="/admin/usuarios" replace /> },
  { path: "/v2/landing", element: <Navigate to="/" replace /> },
  { path: "/v2/login", element: <Navigate to="/login" replace /> },
  { path: "/v2/signup", element: <Navigate to="/signup" replace /> },
  { path: "/v2/forgot-password", element: <Navigate to="/forgot-password" replace /> },
  { path: "/v2/reset-password", element: <Navigate to="/reset-password" replace /> },

  // ── Redirects from old V1 paths ──
  { path: "/loginfb", element: <Navigate to="/login" replace /> },
  { path: "/flashcards/nueva", element: <Navigate to="/flashcards/crear" replace /> },
  { path: "/flashcards", element: <Navigate to="/flashcards/repaso" replace /> },
  { path: "/especialidad/:id", element: <RedirectEspecialidad /> },

  // ── Public Routes ──
  { path: "/", element: <HomeRoute /> },
  { path: "/login", element: <V2Login /> },
  { path: "/signup", element: <V2Signup /> },
  { path: "/forgot-password", element: <V2ForgotPassword /> },
  { path: "/reset-password", element: <V2ResetPassword /> },
  { path: "/logout", element: <Logout /> },
  { path: "/admin/logout", element: <AdminLogout /> },
  { path: "/dashboard/logout", element: <AdminLogout /> },

  // ── Player Protected Routes ──
  {
    element: <PlayerRoute />,
    children: [
      {
        element: <PlayerShellLayout />,
        children: [
          { path: "/dashboard", element: <V2PlayerDashboard /> },
          { path: "/leaderboard", element: <V2NationalLeaderboard /> },
          { path: "/imagenes", element: <V2ImageBank /> },
          { path: "/flashcards/repaso", element: <V2FlashcardStudy /> },
          { path: "/biblioteca", element: <V2KnowledgeBase /> },
          { path: "/errores", element: <V2ErrorReview /> },
          { path: "/caso/:identificador", element: <V2Examen /> },
          { path: "/perfil", element: <V2Profile /> },
          { path: "/practica", element: <V2PracticaLanding /> },
          { path: "/contribuir", element: <V2Contribuir /> },
          { path: "/mis-contribuciones", element: <V2MisContribuciones /> },
          { path: "/onboarding", element: <V2Onboarding /> },
          { path: "/simulacro/setup", element: <V2MockExamSetup /> },
          { path: "/simulacro/sesion/:id", element: <V2MockExamSession /> },
          { path: "/simulacro/resumen", element: <V2SessionSummary /> },
          { path: "/perfil/publico/:userId", element: <V2PublicProfile /> },
          { path: "/checkout", element: <V2Checkout /> },
          { path: "/caso-estudio/:id", element: <V2CaseStudy /> },
          { path: "/mensajes", element: <V2DirectMessaging /> },
          { path: "/suscripcion", element: <V2SubscriptionManagement /> },
          { path: "/cupones", element: <V2CouponCenter /> },
          { path: "/flashcards/crear", element: <V2FlashcardCreator /> },
          { path: "/flashcards/generar", element: <V2AIFlashcardGenerator /> },
        ],
      },
    ],
  },

  // ── Admin Protected Routes (shell V2AdminApp) ──
  {
    element: <PrivateRoute />,
    children: [
      { path: "/admin/resumen", element: <Navigate to="/admin" replace /> },
      { path: "/admin/players", element: <Navigate to="/admin/usuarios" replace /> },
      { path: "/admin/players/new", element: <Navigate to="/admin/usuarios" replace /> },
      { path: "/admin/casos", element: <Navigate to="/admin/casos/1" replace /> },
      {
        element: <AdminShellLayout />,
        children: [
          { path: "/admin", element: <V2AdminDashboard /> },
          { path: "/admin/usuarios", element: <V2AdminUsers /> },
          { path: "/admin/flashcards/moderacion", element: <V2AdminFlashcardModeration /> },
          { path: "/admin/flashcards", element: <V2AdminFlashcards /> },
          { path: "/admin/flashcards/new", element: <V2AdminFlashcardForm /> },
          { path: "/admin/flashcards/:id/edit", element: <V2AdminFlashcardForm /> },
          { path: "/admin/especialidades", element: <V2AdminEspecialidades /> },
          { path: "/admin/new/especialidad", element: <V2AdminEspecialidadForm /> },
          { path: "/admin/edit/especialidad/:identificador", element: <V2AdminEspecialidadForm /> },
          { path: "/admin/logros/new", element: <V2AdminLogroForm /> },
          { path: "/admin/logros/edit/:id", element: <V2AdminLogroForm /> },
          { path: "/admin/logros", element: <V2AdminLogros /> },
          { path: "/admin/contribuciones", element: <V2AdminContribuciones /> },
          { path: "/admin/questions", element: <V2AdminPreguntas /> },
          { path: "/admin/questions/new", element: <V2AdminQuestionForm /> },
          { path: "/admin/questions/:id/edit", element: <V2AdminQuestionForm /> },
          { path: "/admin/questions/:id", element: <V2AdminQuestionForm readOnly /> },
          { path: "/admin/casos/:page", element: <V2AdminCasos /> },
          { path: "/admin/edit/caso/:identificador", element: <V2AdminCasoForm /> },
          { path: "/admin/new/caso", element: <V2AdminCasoForm /> },
          { path: "/admin/add/caso", element: <V2AdminCasoForm /> },
          { path: "/admin/examenes", element: <V2AdminExamenes /> },
          { path: "/admin/new/exam", element: <V2AdminExamenForm /> },
          { path: "/admin/edit/exam/:identificador", element: <V2AdminExamenForm /> },
        ],
      },
    ],
  },

  // ── Rutas V1 viejas de admin: se redirigen al path nuevo ──
  { path: "/dashboard/casos/:page", element: <RedirectWithParams to="/admin/casos/:page" /> },
  { path: "/dashboard/especialidades", element: <Navigate to="/admin/especialidades" replace /> },
  { path: "/dashboard/examenes", element: <Navigate to="/admin/examenes" replace /> },
  { path: "/dashboard/players", element: <Navigate to="/admin/players" replace /> },
  { path: "/dashboard/questions", element: <Navigate to="/admin/questions" replace /> },
  { path: "/dashboard/flashcards", element: <Navigate to="/admin/flashcards" replace /> },
  { path: "/dashboard/logros", element: <Navigate to="/admin/logros" replace /> },
  { path: "/dashboard/edit/caso/:identificador", element: <RedirectWithParams to="/admin/edit/caso/:identificador" /> },
  { path: "/dashboard/edit/especialidad/:identificador", element: <RedirectWithParams to="/admin/edit/especialidad/:identificador" /> },
  { path: "/dashboard/edit/exam/:identificador", element: <RedirectWithParams to="/admin/edit/exam/:identificador" /> },
  { path: "/dashboard/new/caso", element: <Navigate to="/admin/new/caso" replace /> },
  { path: "/dashboard/add/caso", element: <Navigate to="/admin/add/caso" replace /> },
  { path: "/dashboard/new/especialidad", element: <Navigate to="/admin/new/especialidad" replace /> },
  { path: "/dashboard/new/exam", element: <Navigate to="/admin/new/exam" replace /> },
  { path: "/dashboard/players/new", element: <Navigate to="/admin/usuarios" replace /> },
  { path: "/dashboard/questions/new", element: <Navigate to="/admin/questions/new" replace /> },
  { path: "/dashboard/questions/:id/edit", element: <RedirectWithParams to="/admin/questions/:id/edit" /> },
  { path: "/dashboard/questions/:id", element: <RedirectWithParams to="/admin/questions/:id" /> },
  { path: "/dashboard/flashcards/new", element: <Navigate to="/admin/flashcards/new" replace /> },
  { path: "/dashboard/logros/new", element: <Navigate to="/admin/logros/new" replace /> },
  { path: "/dashboard/logros/edit/:id", element: <RedirectWithParams to="/admin/logros/edit/:id" /> },

  // ── Catch-all ──
  { path: "*", element: <Navigate to="/" replace /> },
];

export default function AppRoutes() {
  return useRoutes(appRoutes);
}
