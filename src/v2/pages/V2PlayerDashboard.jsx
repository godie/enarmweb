import { useState, useEffect, useMemo, useCallback } from 'react';
import { useHistory, useLocation, Link } from 'react-router-dom';
import UserService from '../../services/UserService';
import Auth from '../../modules/Auth';
import V2AlertBanner from '../components/V2AlertBanner';
import { useUnreadMessages } from '../contexts/UnreadMessagesContext';
import { getDisplayName } from '../utils/displayName';
import '../styles/v2-theme.css';

const V2PlayerDashboard = () => {
  const history = useHistory();
  const location = useLocation();
  const { totalUnread, unreadConversationsCount } = useUnreadMessages();
  const [loading, setLoading] = useState(true);
  const [paymentReturnPending, setPaymentReturnPending] = useState(false);
  const [stats, setStats] = useState({
    accuracy: 0,
    questionsAnswered: 0,
    totalPoints: 0
  });
  const [specialtyProgress, setSpecialtyProgress] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [error, setError] = useState(null);

  // Get user from Auth
  const user = useMemo(() => {
    try {
      return Auth.getUserInfo() || null;
    } catch {
      return null;
    }
  }, []);
  const displayName = getDisplayName(user);

  // Fetch dashboard data
  const fetchDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [statsRes, achievementsRes] = await Promise.all([
        UserService.getUserStats(),
        user?.id ? UserService.getAchievements(user.id) : Promise.resolve({ data: [] })
      ]);

      // Process stats from /users/me/stats
      const statsData = statsRes.data || {};
      setStats({
        accuracy: Number(statsData.accuracy_percentage ?? 0),
        questionsAnswered: Number(statsData.questions_answered ?? 0),
        totalPoints: Number(statsData.total_points ?? 0)
      });

      // Process real per-specialty progress
      const progressData = Array.isArray(statsData.progress_by_specialty) ? statsData.progress_by_specialty : [];
      setSpecialtyProgress(progressData);

      // Process user's unlocked achievements
      const achievementsData = Array.isArray(achievementsRes.data) ? achievementsRes.data : [];
      setAchievements(achievementsData);
    } catch (err) {
      console.error('Error loading dashboard:', err);
      setStats({ accuracy: 0, questionsAnswered: 0, totalPoints: 0 });
      setSpecialtyProgress([]);
      setAchievements([]);
      setError('No se pudieron cargar los datos del panel. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('payment') === 'success') {
      setPaymentReturnPending(true);
      history.replace('/dashboard');
    }
  }, [location.search, history]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Calculate accuracy color
  const getAccuracyColor = useCallback((accuracy) => {
    if (accuracy >= 80) return 'var(--md-sys-color-primary)';
    if (accuracy >= 60) return 'var(--md-sys-color-tertiary)';
    return 'var(--md-sys-color-error)';
  }, []);

  if (loading) {
    return (
      <div className='v2-center-state v2-min-h-60vh'>
        <div className='v2-card-tonal v2-flex-align-center v2-gap-16 v2-p-24 v2-px-24'>
          <i className='material-icons v2-text-primary' style={{ fontSize: '32px' }}>medical_services</i>
          <span className='v2-headline-medium'>Cargando...</span>
        </div>
        <div className='v2-linear-progress' role='progressbar' aria-label='Cargando dashboard' style={{ width: '200px' }}>
          <div className='v2-linear-progress-bar' style={{ width: '60%', animation: 'v2-loading 1.5s ease-in-out infinite' }}></div>
        </div>
      </div>
    );
  }

  return (
    <div className='v2-page-hero'>
      {/* Header */}
      <header className='v2-page-header-row v2-mb-32'>
        <div>
          <h1 className='v2-headline-medium'>
            ¡Hola, <span className='v2-text-primary'>{displayName}</span>!
          </h1>
          <p className='v2-body-large v2-opacity-70'>
            Tu preparación va por {stats.accuracy >= 70 ? 'excelente' : 'buen'} camino.
          </p>
        </div>
        
        {/* Quick Stats */}
        <div className='v2-flex v2-gap-12 v2-flex-wrap'>
          {stats.totalPoints > 0 && (
            <div className='v2-card-tonal v2-flex-align-center v2-gap-8 v2-p-16'>
              <i className='material-icons v2-text-primary' aria-hidden='true'>bolt</i>
              <span className='v2-text-bold'>{stats.totalPoints.toLocaleString()} XP</span>
            </div>
          )}
        </div>
      </header>

      {paymentReturnPending && (
        <V2AlertBanner
          variant='info'
          title='Pago en proceso de confirmación'
          message='Regresaste desde el pago. Tu suscripción se actualizará cuando Stripe confirme el cargo; puedes revisar su estado en Suscripción.'
          onDismiss={() => setPaymentReturnPending(false)}
          className='v2-mb-24'
        >
          <Link
            to='/suscripcion'
            className='v2-btn-filled v2-alert-banner-retry v2-text-decoration-none'
          >
            Ver mi suscripción
          </Link>
        </V2AlertBanner>
      )}

      {totalUnread > 0 && (
        <div className='v2-dashboard-unread-banner v2-mb-24' role='status'>
          <div className='v2-dashboard-unread-banner-main'>
            <span className='v2-dashboard-unread-icon' aria-hidden='true'>
              <i className='material-icons'>forum</i>
            </span>
            <div className='v2-dashboard-unread-copy'>
              <span className='v2-title-medium'>
                {totalUnread === 1
                  ? 'Tienes 1 mensaje sin leer'
                  : `Tienes ${totalUnread} mensajes sin leer`}
              </span>
              {unreadConversationsCount > 0 && (
                <span className='v2-body-medium v2-opacity-70'>
                  {unreadConversationsCount === 1
                    ? 'En 1 conversación de estudio'
                    : `En ${unreadConversationsCount} conversaciones de estudio`}
                </span>
              )}
            </div>
          </div>
          <Link
            to='/mensajes'
            className='v2-btn-filled v2-text-decoration-none v2-dashboard-unread-link'
          >
            Ver mensajes
            <i className='material-icons' aria-hidden='true'>arrow_forward</i>
          </Link>
        </div>
      )}

      {error && (
        <div className='v2-card-tonal v2-flex-align-center v2-gap-12 v2-mb-24 v2-p-16' role='alert'>
          <i className='material-icons' aria-hidden='true'>error_outline</i>
          <span className='v2-label-large v2-flex-1'>{error}</span>
          <button className='v2-btn-tonal' onClick={fetchDashboardData}>Reintentar</button>
        </div>
      )}

      {/* Main Grid */}
      <div className='v2-grid-auto-fit v2-gap-24'>
        
        {/* Hero: Quick Practice Card */}
        <section className='v2-card v2-bg-primary v2-grid-span-2 v2-position-relative v2-overflow-hidden v2-flex-col v2-flex-justify-center' style={{ minHeight: '200px' }}>
          <div className='v2-position-relative v2-z-1'>
            <h2 className='v2-title-large'>Reto del Día</h2>
            <p className='v2-body-large v2-mt-16 v2-mb-24' style={{ maxWidth: '80%' }}>
              Pon a prueba tus conocimientos con un caso clínico aleatorio de cualquier especialidad.
            </p>
            <div className='v2-flex v2-gap-12 v2-flex-wrap'>
              <button
                className='v2-btn-filled'
                style={{ backgroundColor: 'var(--md-sys-color-on-primary)', color: 'var(--md-sys-color-primary)' }}
                onClick={() => history.push('/caso/random')}
                aria-label='Comenzar caso aleatorio'
              >
                Caso Aleatorio
                <i className='material-icons' aria-hidden='true'>play_arrow</i>
              </button>
              <button
                className='v2-btn-tonal'
                style={{ 
                  backgroundColor: 'var(--v2-on-primary-overlay)', 
                  color: 'var(--md-sys-color-on-primary)',
                  border: '1px solid var(--v2-on-primary-outline)'
                }}
                onClick={() => history.push('/simulacro/setup')}
                aria-label='Iniciar simulacro completo'
              >
                <i className='material-icons' aria-hidden='true'>quiz</i>
                Simulacro Completo
              </button>
            </div>
          </div>
          <i className='material-icons v2-position-absolute v2-hero-icon' aria-hidden='true'>medical_information</i>
        </section>

        {/* Stats Overview Card */}
        <section className='v2-card v2-flex-col v2-gap-16'>
          <h2 className='v2-title-large'>Tu Progreso</h2>
          
          <div className='v2-card-outlined v2-flex-align-center v2-gap-16 v2-p-20'>
            <div className='v2-icon-box v2-icon-box-lg v2-icon-box-primary' style={{ color: getAccuracyColor(stats.accuracy) }}>
              <i className='material-icons' style={{ fontSize: '28px' }} aria-hidden='true'>track_changes</i>
            </div>
            <div className='v2-flex-1'>
              <span className='v2-label-large v2-opacity-70'>Precisión Global</span>
              <h3 className='v2-title-large' style={{ margin: '4px 0 0', color: getAccuracyColor(stats.accuracy) }}>
                {stats.accuracy}%
              </h3>
            </div>
          </div>

          <div className='v2-grid-2 v2-gap-12'>
            <div className='v2-card-outlined v2-p-16 v2-text-center'>
              <i className='material-icons v2-text-primary' aria-hidden='true'>assignment_turned_in</i>
              <h3 className='v2-title-large' style={{ margin: '8px 0 4px' }}>{stats.questionsAnswered}</h3>
              <span className='v2-label-large v2-opacity-70'>Preguntas</span>
            </div>
            <div className='v2-card-outlined v2-p-16 v2-text-center'>
              <i className='material-icons v2-text-primary' aria-hidden='true'>military_tech</i>
              <h3 className='v2-title-large' style={{ margin: '8px 0 4px' }}>{achievements.length}</h3>
              <span className='v2-label-large v2-opacity-70'>Logros</span>
            </div>
          </div>

          <Link 
            to='/leaderboard'
            className='v2-btn-filled v2-btn-full v2-text-decoration-none'
            aria-label='Ver ranking completo'
          >
            Ver Ranking
            <i className='material-icons' aria-hidden='true'>leaderboard</i>
          </Link>
        </section>

        {/* Categories / Specialties Progress */}
        <section className='v2-card v2-grid-span-2'>
          <div className='v2-flex-justify-between v2-flex-align-center v2-mb-20'>
          <h2 className='v2-title-large'>Dominios Médicos</h2>
            <Link 
              to='/practica' 
              className='v2-label-large v2-text-primary v2-text-decoration-none'
              aria-label='Ver todas las especialidades'
            >
              Ver todas
            </Link>
          </div>
          
          {specialtyProgress.length > 0 ? (
            <div className='v2-grid-auto-fit-sm v2-gap-20'>
              {specialtyProgress.map(item => (
                <button
                  key={item.category_id}
                  type='button'
                  className='v2-card-tonal v2-text-left v2-cursor-pointer'
                  style={{ border: 'none' }}
                  onClick={() => history.push(`/especialidad/${item.category_id}`)}
                >
                  <div className='v2-flex-justify-between v2-mb-8'>
                    <span className='v2-label-large'>{item.name}</span>
                    <span className='v2-label-large v2-text-primary'>{item.progress}%</span>
                  </div>
                  <div
                    className='v2-linear-progress'
                    role='progressbar'
                    aria-label={`Progreso en ${item.name}`}
                    aria-valuenow={item.progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className='v2-linear-progress-bar'
                      style={{ width: `${Math.min(Number(item.progress) || 0, 100)}%` }}
                    />
                  </div>
                  <div className='v2-flex-justify-between v2-mt-8'>
                    <span className='v2-label-medium v2-opacity-70'>
                      {item.answered}/{item.total_questions} preguntas
                    </span>
                    <span className='v2-label-medium v2-opacity-70'>
                      {item.accuracy}% precisión
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className='v2-empty-state v2-opacity-70'>
              <i className='material-icons' style={{ fontSize: '40px' }} aria-hidden='true'>medical_services</i>
              <p className='v2-body-large'>Aún no hay respuestas. Practica para ver tu progreso por especialidad.</p>
              <Link to='/practica' className='v2-btn-tonal v2-text-decoration-none'>
                Practicar ahora
              </Link>
            </div>
          )}
        </section>

        {/* Recent Achievements */}
        <section className='v2-card'>
          <div className='v2-flex-justify-between v2-flex-align-center v2-mb-20'>
          <h2 className='v2-title-large'>Logros Recientes</h2>
            {user?.id && (
              <Link
                to={`/perfil/publico/${user.id}`}
                className='v2-label-large v2-text-primary v2-text-decoration-none'
                aria-label='Ver todos los logros'
              >
                Ver todos
              </Link>
            )}
          </div>
          
          {achievements.length > 0 ? (
            <div className='v2-flex-col v2-gap-12'>
              {achievements.slice(0, 3).map(ach => (
                <div
                  key={ach.id}
                  className='v2-card-tonal v2-flex-align-center v2-gap-12'
                >
                  <i
                    className='material-icons v2-medal-gold'
                    aria-hidden='true'
                  >
                    emoji_events
                  </i>
                  <span className='v2-label-large'>{ach.name}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className='v2-empty-state v2-opacity-60' style={{ border: '2px dashed var(--md-sys-color-outline-variant)' }}>
              <i className='material-icons' style={{ fontSize: '40px' }} aria-hidden='true'>lock</i>
              <p className='v2-body-large'>Sigue practicando para desbloquear logros.</p>
            </div>
          )}
        </section>

        {/* Quick Actions */}
        <section className='v2-card'>
          <h2 className='v2-title-large v2-mb-20'>Acciones Rápidas</h2>
          
          <div className='v2-flex-col v2-gap-12'>
            <button 
              className='v2-btn-tonal v2-btn-full v2-btn-justify-start v2-p-16'
              onClick={() => history.push('/flashcards')}
              aria-label='Estudiar flashcards'
            >
              <i className='material-icons' aria-hidden='true'>style</i>
              Flashcards de Repaso
            </button>
            
            <button 
              className='v2-btn-tonal v2-btn-full v2-btn-justify-start v2-p-16'
              onClick={() => history.push('/imagenes')}
              aria-label='Ver banco de imágenes'
            >
              <i className='material-icons' aria-hidden='true'>image</i>
              Banco de Imágenes
            </button>
            
            <button 
              className='v2-btn-tonal v2-btn-full v2-btn-justify-start v2-p-16'
              onClick={() => history.push('/biblioteca')}
              aria-label='Ver biblioteca de conocimiento'
            >
              <i className='material-icons' aria-hidden='true'>menu_book</i>
              Biblioteca
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

export default V2PlayerDashboard;