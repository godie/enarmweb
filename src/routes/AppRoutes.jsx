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

const PLAYER_ROUTE_PATHS = [
  "/dashboard",
  "/leaderboard",
  "/imagenes",
  "/flashcards",
  "/flashcards/repaso",
  "/biblioteca",
  "/errores",
  "/caso/:identificador",
  "/perfil",
  "/practica",
  "/contribuir",
  "/mis-contribuciones",
  "/onboarding",
  "/simulacro/setup",
  "/simulacro/sesion/:id",
  "/simulacro/resumen",
  "/perfil/publico/:userId",
  "/checkout",
  "/caso-estudio/:id",
  "/mensajes",
  "/suscripcion",
  "/cupones",
  "/flashcards/crear",
];

const ADMIN_ROUTE_PATHS = [
  "/admin",
  "/admin/resumen",
  "/admin/usuarios",
  "/admin/players",
  "/admin/players/new",
  "/admin/flashcards/moderacion",
  "/admin/flashcards",
  "/admin/flashcards/new",
  "/admin/flashcards/:id/edit",
  "/admin/especialidades",
  "/admin/new/especialidad",
  "/admin/edit/especialidad/:identificador",
  "/admin/logros/new",
  "/admin/logros/edit/:id",
  "/admin/logros",
  "/admin/contribuciones",
  "/admin/revision-clinica",
  "/admin/ia",
  "/admin/questions",
  "/admin/questions/new",
  "/admin/questions/:id/edit",
  "/admin/questions/:id",
  "/admin/casos",
  "/admin/casos/ver/:id",
  "/admin/casos/:page",
  "/admin/edit/caso/:identificador",
  "/admin/new/caso",
  "/admin/add/caso",
  "/admin/examenes",
  "/admin/new/exam",
  "/admin/edit/exam/:identificador",
];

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
      <Route path="/flashcards/generar" exact><Redirect to="/flashcards/crear?mode=ai" /></Route>
      <Route path="/especialidad/:id" render={({ match }) => <Redirect to={`/practica?especialidad=${match.params.id}`} />} />

      {/* ── Public Routes ── */}
      <Route path="/" exact render={() => Auth.isUserAuthenticated() ? <Redirect to="/dashboard" /> : <V2Landing />} />
      <Route path="/login" exact component={V2Login} />
      <Route path="/signup" exact component={V2Signup} />
      <Route path="/forgot-password" exact component={V2ForgotPassword} />
      <Route path="/reset-password" exact component={V2ResetPassword} />
      <Route path="/logout" exact component={Logout} />
      <Route path="/admin/logout" exact component={AdminLogout} />
      <Route path="/dashboard/logout" exact component={AdminLogout} />

      {/* ── Player Protected Routes (persistent V2App shell) ── */}
      <PlayerRoute
        exact
        path={PLAYER_ROUTE_PATHS}
        render={() => (
          <V2App>
            <Switch>
              <Route exact path="/dashboard" render={() => <V2PlayerDashboard />} />
              <Route exact path="/leaderboard" render={() => <V2NationalLeaderboard />} />
              <Route exact path="/imagenes" render={() => <V2ImageBank />} />
              <Route exact path="/flashcards" render={() => <V2FlashcardsHub />} />
              <Route exact path="/flashcards/repaso" render={() => <V2FlashcardStudy />} />
              <Route exact path="/biblioteca" render={() => <V2KnowledgeBase />} />
              <Route exact path="/errores" render={() => <V2ErrorReview />} />
              <Route exact path="/caso/:identificador" render={() => <V2Examen />} />
              <Route exact path="/perfil" render={() => <V2Profile />} />
              <Route exact path="/practica" render={() => <V2PracticaLanding />} />
              <Route exact path="/contribuir" render={() => <V2Contribuir />} />
              <Route exact path="/mis-contribuciones" render={() => <V2MisContribuciones />} />
              <Route exact path="/onboarding" render={() => <V2Onboarding />} />
              <Route exact path="/simulacro/setup" render={() => <V2MockExamSetup />} />
              <Route exact path="/simulacro/sesion/:id" render={() => <V2MockExamSession />} />
              <Route exact path="/simulacro/resumen" render={() => <V2SessionSummary />} />
              <Route exact path="/perfil/publico/:userId" render={() => <V2PublicProfile />} />
              <Route exact path="/checkout" render={() => <V2Checkout />} />
              <Route exact path="/caso-estudio/:id" render={() => <V2CaseStudy />} />
              <Route exact path="/mensajes" render={() => <V2DirectMessaging />} />
              <Route exact path="/suscripcion" render={() => <V2SubscriptionManagement />} />
              <Route exact path="/cupones" render={() => <V2CouponCenter />} />
              <Route exact path="/flashcards/crear" render={() => <V2FlashcardCreator />} />
            </Switch>
          </V2App>
        )}
      />

      {/* ── Admin Protected Routes (persistent V2AdminApp shell) ── */}
      <PrivateRoute
        exact
        path={ADMIN_ROUTE_PATHS}
        render={() => (
          <V2AdminApp>
            <Switch>
              <Route path="/admin" exact render={() => <V2AdminDashboard />} />
              <Route path="/admin/resumen" exact render={() => <Redirect to="/admin" />} />
              <Route path="/admin/usuarios" exact render={() => <V2AdminUsers />} />
              <Route path="/admin/players" exact render={() => <Redirect to="/admin/usuarios" />} />
              <Route path="/admin/players/new" exact render={() => <Redirect to="/admin/usuarios" />} />
              <Route path="/admin/flashcards/moderacion" exact render={() => <V2AdminFlashcardModeration />} />
              <Route path="/admin/flashcards" exact render={() => <V2AdminFlashcards />} />
              <Route path="/admin/flashcards/new" exact render={() => <V2AdminFlashcardForm />} />
              <Route path="/admin/flashcards/:id/edit" exact render={() => <V2AdminFlashcardForm />} />
              <Route path="/admin/especialidades" exact render={() => <V2AdminEspecialidades />} />
              <Route path="/admin/new/especialidad" exact render={() => <V2AdminEspecialidadForm />} />
              <Route path="/admin/edit/especialidad/:identificador" exact render={() => <V2AdminEspecialidadForm />} />
              <Route path="/admin/logros/new" exact render={() => <V2AdminLogroForm />} />
              <Route path="/admin/logros/edit/:id" exact render={() => <V2AdminLogroForm />} />
              <Route path="/admin/logros" exact render={() => <V2AdminLogros />} />
              <Route path="/admin/contribuciones" exact render={() => <V2AdminContribuciones />} />
              <Route path="/admin/revision-clinica" exact render={() => <V2AdminRevisionClinica />} />
              <Route path="/admin/ia" exact render={() => <V2AdminAISettings />} />
              <Route path="/admin/questions" exact render={() => <V2AdminPreguntas />} />
              <Route path="/admin/questions/new" exact render={() => <V2AdminQuestionForm />} />
              <Route path="/admin/questions/:id/edit" exact render={() => <V2AdminQuestionForm />} />
              <Route path="/admin/questions/:id" exact render={() => <V2AdminQuestionForm readOnly />} />
              <Route path="/admin/casos" exact render={() => <Redirect to="/admin/casos/1" />} />
              <Route path="/admin/casos/ver/:id" exact render={() => <V2CaseStudy adminMode />} />
              <Route path="/admin/casos/:page" exact render={() => <V2AdminCasos />} />
              <Route path="/admin/edit/caso/:identificador" exact render={() => <V2AdminCasoForm />} />
              <Route path="/admin/new/caso" exact render={() => <V2AdminCasoForm />} />
              <Route path="/admin/add/caso" exact render={() => <V2AdminCasoForm />} />
              <Route path="/admin/examenes" exact render={() => <V2AdminExamenes />} />
              <Route path="/admin/new/exam" exact render={() => <V2AdminExamenForm />} />
              <Route path="/admin/edit/exam/:identificador" exact render={() => <V2AdminExamenForm />} />
            </Switch>
          </V2AdminApp>
        )}
      />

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
