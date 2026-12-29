import { Route, Redirect, Switch, generatePath } from "react-router-dom";
import Auth from "../modules/Auth";

// V2 Layouts
import V2App from "../v2/layouts/V2App";
import V2AdminApp from "../v2/layouts/V2AdminApp";

// Auth & Route Guards
import PrivateRoute from "./PrivateRoute";
import PlayerRoute from "../components/PlayerRoute";
import RouteScrollReset from "./RouteScrollReset";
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
import V2FlashcardsHub from "../v2/pages/V2FlashcardsHub";
import V2KnowledgeBase from "../v2/pages/V2KnowledgeBase";
import V2ErrorReview from "../v2/pages/V2ErrorReview";
import V2PublicProfile from "../v2/pages/V2PublicProfile";
import V2Checkout from "../v2/pages/V2Checkout";
import V2CaseStudy from "../v2/pages/V2CaseStudy";
import V2DirectMessaging from "../v2/pages/V2DirectMessaging";
import V2SubscriptionManagement from "../v2/pages/V2SubscriptionManagement";
import V2CouponCenter from "../v2/pages/V2CouponCenter";
import V2FlashcardCreator from "../v2/pages/V2FlashcardCreator";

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
import V2AdminRevisionClinica from "../v2/pages/V2AdminRevisionClinica";
import V2AdminCasoForm from "../v2/pages/V2AdminCasoForm";
import V2AdminQuestionForm from "../v2/pages/V2AdminQuestionForm";
import V2AdminAISettings from "../v2/pages/V2AdminAISettings";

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
    </>
  );
}
