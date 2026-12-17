import { Route, Redirect, Switch, generatePath } from "react-router-dom";
import Auth from "../modules/Auth";
// ScrollToTop component (to be implemented in Phase 5)
// import { ScrollToTop } from "../components/custom";

// V2 Layout
import V2App from "../v2/layouts/V2App";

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
import V2AdminEspecialidades from "../v2/pages/V2AdminEspecialidades";
import V2AdminEspecialidadForm from "../v2/pages/V2AdminEspecialidadForm";
import V2AdminLogros from "../v2/pages/V2AdminLogros";
import V2AdminLogroForm from "../v2/pages/V2AdminLogroForm";

// V1 Admin (temporary — will be migrated to V2 in Phase 5)
import App from "../App";
import Dashboard from "../components/admin/Dashboard";
import Summary from "../components/admin/Summary";
import CasoTable from "../components/admin/CasoTable";
import Especialidades from "../components/admin/Especialidades";
import EspecialidadForm from "../components/admin/EspecialidadForm";
import CasoContainer from "../components/admin/CasoContainer";
import UserTable from "../components/admin/UserTable";
import UserForm from "../components/admin/UserForm";
import ExamenTable from "../components/admin/ExamenTable";
import ExamenForm from "../components/admin/ExamenForm";
import QuestionTable from "../components/admin/QuestionTable";
import QuestionDetail from "../components/admin/QuestionDetail";
import FlashcardTable from "../components/admin/FlashcardTable";
import FlashcardCreate from "../pages/Player/FlashcardCreate";
import AchievementTable from "../components/admin/AchievementTable";
import AchievementForm from "../components/admin/AchievementForm";
import { CustomButton } from "../components/custom";

// <Redirect> anidado en <Route> no interpola :params; hay que generarlos desde match
function redirectWithParams(to) {
  return function RedirectWithParams({ match }) {
    return <Redirect to={generatePath(to, match.params)} />;
  };
}

/* ── V1 Admin Dashboard Wrappers (temporary) ────────────────────── */

function DashboardCases(props) {
  return (
    <Dashboard>
      <CasoTable {...props} />
      <CustomButton
        to="/dashboard/add/caso"
        className="red"
        large
        floating
        fab
        icon="add"
        tooltip={{ text: "Agregar Caso", position: 'top' }}
        waves="light"
      />
    </Dashboard>
  );
}

function DashBoardSummary(props) {
  return (
    <Dashboard>
      <Summary {...props} />
    </Dashboard>
  );
}

function DashboardEditCaso(props) {
  return (
    <Dashboard>
      <CasoContainer {...props} />
    </Dashboard>
  );
}

function DashboardEditEspecialidades() {
  return (
    <Dashboard>
      <EspecialidadForm />
    </Dashboard>
  )
}

function DashboardEspecialidades(props) {
  return (
    <Dashboard>
      <Especialidades {...props} />
      <CustomButton
        to="/dashboard/new/especialidad"
        className="red btn-large btn-floating direction-top active"
        node="a"
        fab
        icon="add"
        tooltip={{ text: "Agregar especialidad", position: 'top' }}
        waves="light"
      />
    </Dashboard>
  );
}

function DashboardUsers(props) {
  return (
    <Dashboard>
      <UserTable {...props} />
    </Dashboard>
  );
}

function DashboardExams(props) {
  return (
    <Dashboard>
      <ExamenTable {...props} />
      <CustomButton
        to="/dashboard/new/exam"
        className="red btn-large btn-floating direction-top active"
        node="a"
        fab
        icon="add"
        tooltip={{ text: "Agregar examen", position: 'top' }}
        waves="light"
      />
    </Dashboard>
  );
}

function DashboardEditExamen(props) {
  return (
    <Dashboard>
      <ExamenForm {...props} />
    </Dashboard>
  );
}

function DashboardUserCreate(props) {
  return (
    <Dashboard>
      <UserForm {...props} />
    </Dashboard>
  );
}

function DashboardQuestions(props) {
  return (
    <Dashboard>
      <QuestionTable {...props} />
    </Dashboard>
  );
}

function DashboardQuestionView(props) {
  return (
    <Dashboard>
      <QuestionDetail mode="view" {...props} />
    </Dashboard>
  );
}

function DashboardQuestionEdit(props) {
  return (
    <Dashboard>
      <QuestionDetail mode="edit" {...props} />
    </Dashboard>
  );
}

function DashboardQuestionCreate(props) {
  return (
    <Dashboard>
      <QuestionDetail mode="create" {...props} />
    </Dashboard>
  );
}

function DashboardFlashcards(props) {
  return (
    <Dashboard>
      <FlashcardTable {...props} />
    </Dashboard>
  );
}

function DashboardFlashcardsCreate(props) {
  return (
    <Dashboard>
      <FlashcardCreate {...props} />
    </Dashboard>
  );
}

function DashboardAchievements(props) {
  return (
    <Dashboard>
      <AchievementTable {...props} />
    </Dashboard>
  );
}

function DashboardAchievementCreate(props) {
  return (
    <Dashboard>
      <AchievementForm {...props} />
    </Dashboard>
  );
}

function DashboardAchievementEdit(props) {
  return (
    <Dashboard>
      <AchievementForm {...props} />
    </Dashboard>
  );
}

/* ── Main Routes ────────────────────────────────────────────────── */

export default function AppRoutes() {
  return (
    <>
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
      <Route path="/v2/flashcards/generar"><Redirect to="/flashcards/generar" /></Route>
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
      <Route path="/flashcards" exact><Redirect to="/flashcards/repaso" /></Route>
      <Route path="/especialidad/:id" render={({ match }) => <Redirect to={`/practica?especialidad=${match.params.id}`} />} />

      {/* ── Public Routes ── */}
      <Route path="/" exact render={() => Auth.isPlayerAuthenticated() ? <Redirect to="/dashboard" /> : <V2Landing />} />
      <Route path="/login" exact component={V2Login} />
      <Route path="/signup" exact component={V2Signup} />
      <Route path="/forgot-password" exact component={V2ForgotPassword} />
      <Route path="/reset-password" exact component={V2ResetPassword} />
      <Route path="/logout" exact component={Logout} />

      {/* ── Player Protected Routes ── */}
      <PlayerRoute exact path="/dashboard" component={() => (<V2App><V2PlayerDashboard /></V2App>)} />
      <PlayerRoute path="/leaderboard" component={() => (<V2App><V2NationalLeaderboard /></V2App>)} />
      <PlayerRoute path="/imagenes" component={() => (<V2App><V2ImageBank /></V2App>)} />
      <PlayerRoute path="/flashcards/repaso" component={() => (<V2App><V2FlashcardStudy /></V2App>)} />
      <PlayerRoute path="/biblioteca" component={() => (<V2App><V2KnowledgeBase /></V2App>)} />
      <PlayerRoute path="/errores" component={() => (<V2App><V2ErrorReview /></V2App>)} />
      <PlayerRoute path="/caso/:identificador" component={() => (<V2App><V2Examen /></V2App>)} />
      <PlayerRoute exact path="/perfil" component={() => (<V2App><V2Profile /></V2App>)} />
      <PlayerRoute path="/practica" component={() => (<V2App><V2PracticaLanding /></V2App>)} />
      <PlayerRoute path="/contribuir" component={() => (<V2App><V2Contribuir /></V2App>)} />
      <PlayerRoute path="/mis-contribuciones" component={() => (<V2App><V2MisContribuciones /></V2App>)} />
      <PlayerRoute path="/onboarding" component={() => (<V2App><V2Onboarding /></V2App>)} />
      <PlayerRoute path="/simulacro/setup" component={() => (<V2App><V2MockExamSetup /></V2App>)} />
      <PlayerRoute path="/simulacro/sesion/:id" component={() => (<V2App><V2MockExamSession /></V2App>)} />
      <PlayerRoute path="/simulacro/resumen" component={() => (<V2App><V2SessionSummary /></V2App>)} />
      <PlayerRoute path="/perfil/publico/:userId" component={() => (<V2App><V2PublicProfile /></V2App>)} />
      <PlayerRoute path="/checkout" component={() => (<V2App><V2Checkout /></V2App>)} />
      <PlayerRoute path="/caso-estudio/:id" component={() => (<V2App><V2CaseStudy /></V2App>)} />
      <PlayerRoute path="/mensajes" component={() => (<V2App><V2DirectMessaging /></V2App>)} />
      <PlayerRoute path="/suscripcion" component={() => (<V2App><V2SubscriptionManagement /></V2App>)} />
      <PlayerRoute path="/cupones" component={() => (<V2App><V2CouponCenter /></V2App>)} />
      <PlayerRoute path="/flashcards/crear" component={() => (<V2App><V2FlashcardCreator /></V2App>)} />
      <PlayerRoute path="/flashcards/generar" component={() => (<V2App><V2AIFlashcardGenerator /></V2App>)} />

      {/* ── Admin Protected Routes (V2) ── */}
      <PrivateRoute path="/admin" exact component={() => (<V2App><V2AdminDashboard /></V2App>)} />
      <PrivateRoute path="/admin/usuarios" component={() => (<V2App><V2AdminUsers /></V2App>)} />
      <PrivateRoute path="/admin/flashcards/moderacion" component={() => (<V2App><V2AdminFlashcardModeration /></V2App>)} />
      {/* V2 admin CRUD (antes del bloque V1: el Switch usa la primera coincidencia).
          Las rutas V1 equivalentes quedan inalcanzables y se borran en la limpieza. */}
      <PrivateRoute path="/admin/especialidades" exact component={() => (<V2App><V2AdminEspecialidades /></V2App>)} />
      <PrivateRoute path="/admin/new/especialidad" component={() => (<V2App><V2AdminEspecialidadForm /></V2App>)} />
      <PrivateRoute path="/admin/edit/especialidad/:identificador" component={() => (<V2App><V2AdminEspecialidadForm /></V2App>)} />
      <PrivateRoute path="/admin/logros/new" component={() => (<V2App><V2AdminLogroForm /></V2App>)} />
      <PrivateRoute path="/admin/logros/edit/:id" component={() => (<V2App><V2AdminLogroForm /></V2App>)} />
      <PrivateRoute path="/admin/logros" exact component={() => (<V2App><V2AdminLogros /></V2App>)} />
      <Route path="/admin/logout" exact component={AdminLogout} />
      <Route path="/dashboard/logout" exact component={AdminLogout} />

      {/* ── Admin CRUD (V1 — temporary until Phase 5) ──
          Movido de /dashboard/* a /admin/*: /dashboard lo usa el jugador y
          ambos en el mismo <Switch> hacian que la ruta V1 fuera inalcanzable.
          Ver enarmweb#116. */}
      <PrivateRoute path="/admin/resumen" exact component={DashBoardSummary} />
      <PrivateRoute path="/admin/casos/:page" exact component={DashboardCases} />
      <PrivateRoute path="/admin/edit/caso/:identificador" component={DashboardEditCaso} />
      <PrivateRoute path="/admin/new/caso" component={DashboardEditCaso} />
      <PrivateRoute path="/admin/add/caso" component={DashboardEditCaso} />
      <PrivateRoute path="/admin/especialidades" component={DashboardEspecialidades} />
      <PrivateRoute path="/admin/new/especialidad" component={DashboardEditEspecialidades} />
      <PrivateRoute path="/admin/edit/especialidad/:identificador" component={DashboardEditEspecialidades} />
      <PrivateRoute path="/admin/players" exact component={DashboardUsers} />
      <PrivateRoute path="/admin/players/new" component={DashboardUserCreate} />
      <PrivateRoute path="/admin/questions" exact component={DashboardQuestions} />
      <PrivateRoute path="/admin/questions/new" component={DashboardQuestionCreate} />
      <PrivateRoute path="/admin/questions/:id/edit" component={DashboardQuestionEdit} />
      <PrivateRoute path="/admin/questions/:id" component={DashboardQuestionView} />
      <PrivateRoute path="/admin/flashcards" exact component={DashboardFlashcards} />
      <PrivateRoute path="/admin/flashcards/new" component={DashboardFlashcardsCreate} />
      <PrivateRoute path="/admin/examenes" component={DashboardExams} />
      <PrivateRoute path="/admin/logros" exact component={DashboardAchievements} />
      <PrivateRoute path="/admin/logros/new" component={DashboardAchievementCreate} />
      <PrivateRoute path="/admin/logros/edit/:id" component={DashboardAchievementEdit} />
      <PrivateRoute path="/admin/new/exam" component={DashboardEditExamen} />
      <PrivateRoute path="/admin/edit/exam/:identificador" component={DashboardEditExamen} />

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
      <Route path="/dashboard/players/new"><Redirect to="/admin/players/new" /></Route>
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
    {/* <ScrollToTop /> - TODO: Add back when component is ready */}
    </>
  );
}
