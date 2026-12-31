import { lazy, Suspense } from "react";
import { Route, Redirect, Switch, generatePath } from "react-router-dom";
import Auth from "../modules/Auth";

// V2 Layouts & Fallbacks
import V2App from "../v2/layouts/V2App";
import V2RouteFallback from "../v2/components/V2RouteFallback";
const V2AdminApp = lazy(() => import("../v2/layouts/V2AdminApp"));

// Auth & Route Guards
import PrivateRoute from "./PrivateRoute";
import PlayerRoute from "../components/PlayerRoute";
import RouteScrollReset from "./RouteScrollReset";
import Logout, { AdminLogout } from "../components/Logout";

// V2 Public Pages
const V2Landing = lazy(() => import("../v2/pages/V2Landing"));
const V2Login = lazy(() => import("../v2/pages/V2Login"));
const V2Signup = lazy(() => import("../v2/pages/V2Signup"));
const V2ForgotPassword = lazy(() => import("../v2/pages/V2ForgotPassword"));
const V2ResetPassword = lazy(() => import("../v2/pages/V2ResetPassword"));

// V2 Player Pages
const V2PlayerDashboard = lazy(() => import("../v2/pages/V2PlayerDashboard"));
const V2Examen = lazy(() => import("../v2/pages/V2Examen"));
const V2Profile = lazy(() => import("../v2/pages/V2Profile"));
const V2PracticaLanding = lazy(() => import("../v2/pages/V2PracticaLanding"));
const V2Contribuir = lazy(() => import("../v2/pages/V2Contribuir"));
const V2MisContribuciones = lazy(() => import("../v2/pages/V2MisContribuciones"));
const V2Onboarding = lazy(() => import("../v2/pages/V2Onboarding"));
const V2MockExamSetup = lazy(() => import("../v2/pages/V2MockExamSetup"));
const V2MockExamSession = lazy(() => import("../v2/pages/V2MockExamSession"));
const V2SessionSummary = lazy(() => import("../v2/pages/V2SessionSummary"));
const V2NationalLeaderboard = lazy(() => import("../v2/pages/V2NationalLeaderboard"));
const V2ImageBank = lazy(() => import("../v2/pages/V2ImageBank"));
const V2FlashcardStudy = lazy(() => import("../v2/pages/V2FlashcardStudy"));
const V2FlashcardsHub = lazy(() => import("../v2/pages/V2FlashcardsHub"));
const V2KnowledgeBase = lazy(() => import("../v2/pages/V2KnowledgeBase"));
const V2ErrorReview = lazy(() => import("../v2/pages/V2ErrorReview"));
const V2PublicProfile = lazy(() => import("../v2/pages/V2PublicProfile"));
const V2Checkout = lazy(() => import("../v2/pages/V2Checkout"));
const V2CaseStudy = lazy(() => import("../v2/pages/V2CaseStudy"));
const V2DirectMessaging = lazy(() => import("../v2/pages/V2DirectMessaging"));
const V2SubscriptionManagement = lazy(() => import("../v2/pages/V2SubscriptionManagement"));
const V2CouponCenter = lazy(() => import("../v2/pages/V2CouponCenter"));
const V2FlashcardCreator = lazy(() => import("../v2/pages/V2FlashcardCreator"));

// V2 Admin Pages
const V2AdminDashboard = lazy(() => import("../v2/pages/V2AdminDashboard"));
const V2AdminUsers = lazy(() => import("../v2/pages/V2AdminUsers"));
const V2AdminFlashcardModeration = lazy(() => import("../v2/pages/V2AdminFlashcardModeration"));
const V2AdminFlashcards = lazy(() => import("../v2/pages/V2AdminFlashcards"));
const V2AdminFlashcardForm = lazy(() => import("../v2/pages/V2AdminFlashcardForm"));
const V2AdminEspecialidades = lazy(() => import("../v2/pages/V2AdminEspecialidades"));
const V2AdminEspecialidadForm = lazy(() => import("../v2/pages/V2AdminEspecialidadForm"));
const V2AdminLogros = lazy(() => import("../v2/pages/V2AdminLogros"));
const V2AdminLogroForm = lazy(() => import("../v2/pages/V2AdminLogroForm"));
const V2AdminCasos = lazy(() => import("../v2/pages/V2AdminCasos"));
const V2AdminPreguntas = lazy(() => import("../v2/pages/V2AdminPreguntas"));
const V2AdminExamenes = lazy(() => import("../v2/pages/V2AdminExamenes"));
const V2AdminExamenForm = lazy(() => import("../v2/pages/V2AdminExamenForm"));
const V2AdminContribuciones = lazy(() => import("../v2/pages/V2AdminContribuciones"));
const V2AdminRevisionClinica = lazy(() => import("../v2/pages/V2AdminRevisionClinica"));
const V2AdminCasoForm = lazy(() => import("../v2/pages/V2AdminCasoForm"));
const V2AdminQuestionForm = lazy(() => import("../v2/pages/V2AdminQuestionForm"));
const V2AdminAISettings = lazy(() => import("../v2/pages/V2AdminAISettings"));

// <Redirect> anidado en <Route> no interpola :params; hay que generarlos desde match
function redirectWithParams(to) {
  return function RedirectWithParams({ match }) {
    return <Redirect to={generatePath(to, match.params)} />;
  };
}

/* ── Main Routes ────────────────────────────────────────────────── */

export default function AppRoutes() {
  return (
    <>
    <RouteScrollReset />
    <Suspense fallback={<V2RouteFallback />}>
    <Switch>
      {/* ── Redirects from old /v2/ paths ── */}
      <Route path="/v2" exact><Redirect to="/dashboard" /></Route>
      <Route path="/v2/dashboard"><Redirect to="/dashboard" /></Route>
      <Route path="/v2/leaderboard"><Redirect to="/leaderboard" /></Route>
      <Route path="/v2/imagenes"><Redirect to="/imagenes" /></Route>
      <Route path="/v2/flashcards/repaso"><Redirect to="/flashcards/repaso" /></Route>
      <Route path="/v2/biblioteca"><Redirect to="/biblioteca" /></Route>
      <Route path="/v2/errores"><Redirect to="/errores" /></Route>
      <Route path="/v2/caso/:identificador" render={({ match }) => <Redirect to={`/caso/${match.params.identificador}`} />} />
      <Route path="/v2/perfil" exact><Redirect to="/perfil" /></Route>
      <Route path="/v2/practica"><Redirect to="/practica" /></Route>
      <Route path="/v2/contribuir"><Redirect to="/contribuir" /></Route>
      <Route path="/v2/mis-contribuciones"><Redirect to="/mis-contribuciones" /></Route>
      <Route path="/v2/onboarding"><Redirect to="/onboarding" /></Route>
      <Route path="/v2/simulacro/setup"><Redirect to="/simulacro/setup" /></Route>
      <Route path="/v2/simulacro/resumen"><Redirect to="/simulacro/resumen" /></Route>
      <Route path="/v2/perfil/publico/:userId" render={({ match }) => <Redirect to={`/perfil/publico/${match.params.userId}`} />} />
      <Route path="/v2/checkout"><Redirect to="/checkout" /></Route>
      <Route path="/v2/caso-estudio/:id" render={({ match }) => <Redirect to={`/caso-estudio/${match.params.id}`} />} />
      <Route path="/v2/mensajes"><Redirect to="/mensajes" /></Route>
      <Route path="/v2/suscripcion"><Redirect to="/suscripcion" /></Route>
      <Route path="/v2/cupones"><Redirect to="/cupones" /></Route>
      <Route path="/v2/flashcards/crear"><Redirect to="/flashcards/crear" /></Route>
      <Route path="/v2/flashcards/generar"><Redirect to="/flashcards/crear?mode=ai" /></Route>
      <Route path="/v2/admin" exact><Redirect to="/admin" /></Route>
      <Route path="/v2/admin/usuarios"><Redirect to="/admin/usuarios" /></Route>
      <Route path="/v2/landing"><Redirect to="/" /></Route>
      <Route path="/v2/login"><Redirect to="/login" /></Route>
      <Route path="/v2/signup"><Redirect to="/signup" /></Route>
      <Route path="/v2/forgot-password"><Redirect to="/forgot-password" /></Route>
      <Route path="/v2/reset-password"><Redirect to="/reset-password" /></Route>

      {/* ── Redirects from old V1 paths ── */}
      <Route path="/loginfb" exact><Redirect to="/login" /></Route>
      <Route path="/flashcards/nueva" exact><Redirect to="/flashcards/crear" /></Route>
      <Route path="/especialidad/:id" render={({ match }) => <Redirect to={`/practica?especialidad=${match.params.id}`} />} />

      {/* ── Public Routes ── */}
      <Route path="/" exact render={() => Auth.isUserAuthenticated() ? <Redirect to="/dashboard" /> : <V2Landing />} />
      <Route path="/login" exact component={V2Login} />
      <Route path="/signup" exact component={V2Signup} />
      <Route path="/forgot-password" exact component={V2ForgotPassword} />
      <Route path="/reset-password" exact component={V2ResetPassword} />
      <Route path="/logout" exact component={Logout} />

      {/* ── Player Protected Routes ── */}
      <PlayerRoute exact path="/dashboard" render={() => (<V2App><V2PlayerDashboard /></V2App>)} />
      <PlayerRoute path="/leaderboard" render={() => (<V2App><V2NationalLeaderboard /></V2App>)} />
      <PlayerRoute path="/imagenes" render={() => (<V2App><V2ImageBank /></V2App>)} />
      <PlayerRoute exact path="/flashcards" render={() => (<V2App><V2FlashcardsHub /></V2App>)} />
      <PlayerRoute path="/flashcards/repaso" render={() => (<V2App><V2FlashcardStudy /></V2App>)} />
      <PlayerRoute path="/biblioteca" render={() => (<V2App><V2KnowledgeBase /></V2App>)} />
      <PlayerRoute path="/errores" render={() => (<V2App><V2ErrorReview /></V2App>)} />
      <PlayerRoute path="/caso/:identificador" render={() => (<V2App><V2Examen /></V2App>)} />
      <PlayerRoute exact path="/perfil" render={() => (<V2App><V2Profile /></V2App>)} />
      <PlayerRoute path="/practica" render={() => (<V2App><V2PracticaLanding /></V2App>)} />
      <PlayerRoute path="/contribuir" render={() => (<V2App><V2Contribuir /></V2App>)} />
      <PlayerRoute path="/mis-contribuciones" render={() => (<V2App><V2MisContribuciones /></V2App>)} />
      <PlayerRoute path="/onboarding" render={() => (<V2App><V2Onboarding /></V2App>)} />
      <PlayerRoute path="/simulacro/setup" render={() => (<V2App><V2MockExamSetup /></V2App>)} />
      <PlayerRoute path="/simulacro/sesion/:id" render={() => (<V2App><V2MockExamSession /></V2App>)} />
      <PlayerRoute path="/simulacro/resumen" render={() => (<V2App><V2SessionSummary /></V2App>)} />
      <PlayerRoute path="/perfil/publico/:userId" render={() => (<V2App><V2PublicProfile /></V2App>)} />
      <PlayerRoute path="/checkout" render={() => (<V2App><V2Checkout /></V2App>)} />
      <PlayerRoute path="/caso-estudio/:id" render={() => (<V2App><V2CaseStudy /></V2App>)} />
      <PlayerRoute path="/mensajes" render={() => (<V2App><V2DirectMessaging /></V2App>)} />
      <PlayerRoute path="/suscripcion" render={() => (<V2App><V2SubscriptionManagement /></V2App>)} />
      <PlayerRoute path="/cupones" render={() => (<V2App><V2CouponCenter /></V2App>)} />
      <PlayerRoute path="/flashcards/crear" render={() => (<V2App><V2FlashcardCreator /></V2App>)} />
      <Route path="/flashcards/generar" exact><Redirect to="/flashcards/crear?mode=ai" /></Route>

      {/* ── Admin Protected Routes (shell V2AdminApp) ── */}
      <PrivateRoute path="/admin" exact render={() => (<V2AdminApp><V2AdminDashboard /></V2AdminApp>)} />
      <PrivateRoute path="/admin/resumen" exact render={() => <Redirect to="/admin" />} />
      <PrivateRoute path="/admin/usuarios" exact render={() => (<V2AdminApp><V2AdminUsers /></V2AdminApp>)} />
      <PrivateRoute path="/admin/players" exact render={() => <Redirect to="/admin/usuarios" />} />
      <PrivateRoute path="/admin/players/new" exact render={() => <Redirect to="/admin/usuarios" />} />
      <PrivateRoute path="/admin/flashcards/moderacion" exact render={() => (<V2AdminApp><V2AdminFlashcardModeration /></V2AdminApp>)} />
      <PrivateRoute path="/admin/flashcards" exact render={() => (<V2AdminApp><V2AdminFlashcards /></V2AdminApp>)} />
      <PrivateRoute path="/admin/flashcards/new" exact render={() => (<V2AdminApp><V2AdminFlashcardForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/flashcards/:id/edit" exact render={() => (<V2AdminApp><V2AdminFlashcardForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/especialidades" exact render={() => (<V2AdminApp><V2AdminEspecialidades /></V2AdminApp>)} />
      <PrivateRoute path="/admin/new/especialidad" render={() => (<V2AdminApp><V2AdminEspecialidadForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/edit/especialidad/:identificador" render={() => (<V2AdminApp><V2AdminEspecialidadForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/logros/new" render={() => (<V2AdminApp><V2AdminLogroForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/logros/edit/:id" render={() => (<V2AdminApp><V2AdminLogroForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/logros" exact render={() => (<V2AdminApp><V2AdminLogros /></V2AdminApp>)} />
      <PrivateRoute path="/admin/contribuciones" render={() => (<V2AdminApp><V2AdminContribuciones /></V2AdminApp>)} />
      <PrivateRoute path="/admin/revision-clinica" exact render={() => (<V2AdminApp><V2AdminRevisionClinica /></V2AdminApp>)} />
      <PrivateRoute path="/admin/ia" exact render={() => (<V2AdminApp><V2AdminAISettings /></V2AdminApp>)} />
      <PrivateRoute path="/admin/questions" exact render={() => (<V2AdminApp><V2AdminPreguntas /></V2AdminApp>)} />
      <PrivateRoute path="/admin/questions/new" exact render={() => (<V2AdminApp><V2AdminQuestionForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/questions/:id/edit" exact render={() => (<V2AdminApp><V2AdminQuestionForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/questions/:id" exact render={() => (<V2AdminApp><V2AdminQuestionForm readOnly /></V2AdminApp>)} />

      {/* Casos y exámenes: listas y editores actuales dentro del shell V2 mientras llega su pantalla V2 */}
      <PrivateRoute path="/admin/casos" exact render={() => <Redirect to="/admin/casos/1" />} />
      <PrivateRoute path="/admin/casos/ver/:id" exact render={() => (<V2AdminApp><V2CaseStudy adminMode /></V2AdminApp>)} />
      <PrivateRoute path="/admin/casos/:page" exact render={() => (<V2AdminApp><V2AdminCasos /></V2AdminApp>)} />
      <PrivateRoute path="/admin/edit/caso/:identificador" render={() => (<V2AdminApp><V2AdminCasoForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/new/caso" render={() => (<V2AdminApp><V2AdminCasoForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/add/caso" render={() => (<V2AdminApp><V2AdminCasoForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/examenes" exact render={() => (<V2AdminApp><V2AdminExamenes /></V2AdminApp>)} />
      <PrivateRoute path="/admin/new/exam" exact render={() => (<V2AdminApp><V2AdminExamenForm /></V2AdminApp>)} />
      <PrivateRoute path="/admin/edit/exam/:identificador" exact render={() => (<V2AdminApp><V2AdminExamenForm /></V2AdminApp>)} />
      <Route path="/admin/logout" exact component={AdminLogout} />
      <Route path="/dashboard/logout" exact component={AdminLogout} />

      {/* Rutas V1 viejas de admin: se redirigen al path nuevo */}
      <Route path="/dashboard/casos/:page" exact render={redirectWithParams("/admin/casos/:page")} />
      <Route path="/dashboard/especialidades"><Redirect to="/admin/especialidades" /></Route>
      <Route path="/dashboard/examenes"><Redirect to="/admin/examenes" /></Route>
      <Route path="/dashboard/players" exact><Redirect to="/admin/players" /></Route>
      <Route path="/dashboard/questions" exact><Redirect to="/admin/questions" /></Route>
      <Route path="/dashboard/flashcards" exact><Redirect to="/admin/flashcards" /></Route>
      <Route path="/dashboard/logros" exact><Redirect to="/admin/logros" /></Route>
      <Route path="/dashboard/edit/caso/:identificador" render={redirectWithParams("/admin/edit/caso/:identificador")} />
      <Route path="/dashboard/edit/especialidad/:identificador" render={redirectWithParams("/admin/edit/especialidad/:identificador")} />
      <Route path="/dashboard/edit/exam/:identificador" render={redirectWithParams("/admin/edit/exam/:identificador")} />
      <Route path="/dashboard/new/caso"><Redirect to="/admin/new/caso" /></Route>
      <Route path="/dashboard/add/caso"><Redirect to="/admin/add/caso" /></Route>
      <Route path="/dashboard/new/especialidad"><Redirect to="/admin/new/especialidad" /></Route>
      <Route path="/dashboard/new/exam"><Redirect to="/admin/new/exam" /></Route>
      <Route path="/dashboard/players/new"><Redirect to="/admin/usuarios" /></Route>
      <Route path="/dashboard/questions/new"><Redirect to="/admin/questions/new" /></Route>
      <Route path="/dashboard/questions/:id/edit" render={redirectWithParams("/admin/questions/:id/edit")} />
      <Route path="/dashboard/questions/:id" render={redirectWithParams("/admin/questions/:id")} />
      <Route path="/dashboard/flashcards/new"><Redirect to="/admin/flashcards/new" /></Route>
      <Route path="/dashboard/logros/new"><Redirect to="/admin/logros/new" /></Route>
      <Route path="/dashboard/logros/edit/:id" render={redirectWithParams("/admin/logros/edit/:id")} />

      {/* ── Catch-all ── */}
      <Route path="*">
        <Redirect to="/" />
      </Route>
    </Switch>
    </Suspense>
    </>
  );
}
