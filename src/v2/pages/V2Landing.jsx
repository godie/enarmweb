import { Link } from 'react-router-dom';
import V2PixcompBadge from '../components/V2PixcompBadge';
import V2ConsentFooterTrigger from '../components/V2ConsentFooterTrigger';
import '../styles/v2-theme.css';

const V2Landing = () => {
  return (
    <main className='v2-app-container v2-min-h-screen'>
      {/* Hero Section */}
      <section className='v2-landing-hero'>
        <div className='v2-flex-col v2-gap-32'>
          <div className='v2-flex-align-center v2-gap-12 v2-bg-primary-container v2-fit-content' style={{ padding: '8px 24px', borderRadius: '40px' }}>
            <i className="material-icons">verified</i>
            <span className="v2-label-large">PREPARACIÓN ELITE ENARM 2026</span>
          </div>

          <h1 className='v2-display-large v2-text-bold' style={{ lineHeight: '1.1' }}>
            Domina el ENARM con <span className="v2-text-primary">Práctica Inteligente</span>
          </h1>

          <p className='v2-headline-medium v2-opacity-80' style={{ fontWeight: '400' }}>
            La plataforma médica definitiva para tu preparación profesional con IA, simulacros inmersivos y analíticas de precisión.
          </p>

          <div className='v2-flex v2-flex-wrap v2-gap-16'>
            <Link to='/signup' className='v2-btn-filled v2-text-decoration-none' style={{ height: '64px', padding: '0 40px', fontSize: '18px' }}>
              <i className="material-icons">app_registration</i>
              Registrarme Ahora
            </Link>
            <Link to='/login' className='v2-btn-tonal v2-text-decoration-none' style={{ height: '64px', padding: '0 40px', fontSize: '18px' }}>
              Iniciar Sesión
            </Link>
          </div>
        </div>

        <div className='v2-position-relative'>
          <div style={{
            position: 'absolute', inset: '-20px',
            background: 'radial-gradient(circle, var(--md-sys-color-primary-container) 0%, transparent 70%)',
            opacity: 0.5, borderRadius: '50%', filter: 'blur(40px)'
          }}></div>
          <div
            role="img"
            aria-label="Panel médico ENARM con métricas de preparación y dominio por especialidad"
            className="v2-landing-hero-preview"
          >
            <div className="v2-flex v2-justify-between v2-flex-align-center v2-gap-12">
              <div className="v2-flex-align-center v2-gap-12">
                <div className="v2-icon-box-md v2-icon-box-primary">
                  <i className="material-icons" aria-hidden="true">medical_services</i>
                </div>
                <div>
                  <div className="v2-label-large v2-text-bold">Panel ENARM</div>
                  <div className="v2-label-small v2-opacity-70">Progreso clínico en tiempo real</div>
                </div>
              </div>
              <span className="v2-badge v2-badge-primary">Repaso Inteligente</span>
            </div>

            <div className="v2-landing-hero-metric-grid">
              <div className="v2-card-tonal v2-p-16">
                <div className="v2-label-small v2-opacity-70">Precisión Global</div>
                <div className="v2-headline-medium v2-text-primary v2-mt-4">84.6%</div>
              </div>
              <div className="v2-card-tonal v2-p-16">
                <div className="v2-label-small v2-opacity-70">Racha de Repaso</div>
                <div className="v2-headline-medium v2-text-primary v2-mt-4">18 días</div>
              </div>
            </div>

            <div className="v2-flex-col v2-gap-12">
              {[
                { label: 'Medicina Interna', pct: 88, color: 'var(--v2-specialty-internal)' },
                { label: 'Pediatría', pct: 82, color: 'var(--v2-specialty-pediatrics)' },
                { label: 'Cirugía', pct: 76, color: 'var(--v2-specialty-surgery)' },
                { label: 'Gineco-Obstetricia', pct: 80, color: 'var(--v2-specialty-obgyn)' },
              ].map((item) => (
                <div key={item.label}>
                  <div className="v2-flex v2-justify-between v2-mb-4">
                    <span className="v2-label-medium">{item.label}</span>
                    <span className="v2-label-medium v2-text-semibold" style={{ color: item.color }}>{item.pct}%</span>
                  </div>
                  <div className="v2-linear-progress">
                    <div
                      className="v2-linear-progress-bar"
                      style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Specialties Grid */}
      <section id='especialidades' className='v2-bg-surface-variant v2-landing-section' style={{ padding: '80px 24px' }}>
        <div className='v2-page-hero'>
          <h2 className='v2-headline-medium v2-mb-40 v2-text-center'>Áreas Médicas de Especialización</h2>
          <div className='v2-landing-specialties-grid' style={{ gap: '24px' }}>
            {[
              { name: 'Medicina Interna', icon: 'monitor_heart', color: 'var(--v2-specialty-internal)' },
              { name: 'Pediatría', icon: 'child_care', color: 'var(--v2-specialty-pediatrics)' },
              { name: 'Cirugía', icon: 'content_cut', color: 'var(--v2-specialty-surgery)' },
              { name: 'Gineco-Obstetricia', icon: 'pregnant_woman', color: 'var(--v2-specialty-obgyn)' }
            ].map((spec) => (
              <div key={spec.name} className='v2-card v2-text-center' style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '20px', alignItems: 'center' }}>
                <div className='v2-icon-box-xl' style={{
                  borderRadius: '20px',
                  backgroundColor: `color-mix(in srgb, ${spec.color} 15%, transparent)`,
                  color: spec.color
                }}>
                  <i className="material-icons" style={{ fontSize: '32px' }}>{spec.icon}</i>
                </div>
                <h3 className='v2-title-large v2-text-bold'>{spec.name}</h3>
                <p className='v2-body-large v2-opacity-70'>Casos actualizados basados en guías de práctica clínica internacionales.</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section id='comunidad' className='v2-landing-section v2-text-center' style={{ padding: '80px 24px' }}>
        <div className='v2-card v2-bg-primary v2-position-relative v2-overflow-hidden' style={{ padding: '80px 40px', borderRadius: '60px' }}>
          <div className='v2-position-relative v2-z-1'>
            <h2 className='v2-display-large v2-text-bold v2-mb-20'>150,000+</h2>
            <p className='v2-headline-medium v2-opacity-80'>Casos clínicos resueltos por nuestra comunidad.</p>
            <div className='v2-mt-48'>
               <Link to='/signup' className='v2-btn-tonal' style={{ backgroundColor: 'var(--md-sys-color-on-primary)', color: 'var(--md-sys-color-primary)', padding: '20px 60px', fontSize: '20px' }}>
                 Únete al Grupo de Élite
               </Link>
            </div>
          </div>
          <i className="material-icons" style={{ position: 'absolute', right: '-40px', bottom: '-40px', fontSize: '300px', opacity: 0.1 }}>diversity_3</i>
        </div>
      </section>

      {/* Footer */}
      <footer className='v2-landing-footer' style={{ backgroundColor: 'var(--md-sys-color-on-background)', color: 'var(--md-sys-color-background)', padding: '80px 24px' }}>
        <div className='v2-page-hero v2-flex v2-flex-justify-between v2-flex-wrap v2-gap-32 v2-landing-footer-content' style={{ gap: '40px' }}>
          <div style={{ maxWidth: '400px' }}>
            <div className='v2-flex-align-center v2-gap-12 v2-mb-24'>
              <i className="material-icons" style={{ color: 'var(--md-sys-color-primary)', fontSize: '32px' }}>medical_services</i>
              <span className="v2-headline-medium" style={{ color: 'var(--md-sys-color-background)', fontWeight: 'bold' }}>ENARM</span>
            </div>
            <p className='v2-body-large v2-opacity-60'>
              La evolución en educación médica continua. Desarrollada por y para médicos especialistas.
            </p>
          </div>
          <nav aria-label="Enlaces del pie de página" style={{ display: 'flex', gap: '60px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <span className="v2-label-large" style={{ color: 'var(--md-sys-color-background)' }}>PLATAFORMA</span>
              <a href="#especialidades" className="v2-landing-footer-link">Especialidades</a>
              <a href="#comunidad" className="v2-landing-footer-link">Comunidad</a>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <span className="v2-label-large" style={{ color: 'var(--md-sys-color-background)' }}>ACCESO</span>
              <Link to="/signup" className="v2-landing-footer-link">Crear cuenta</Link>
              <Link to="/login" className="v2-landing-footer-link">Iniciar sesión</Link>
              <Link to="/forgot-password" className="v2-landing-footer-link">Recuperar contraseña</Link>
            </div>
          </nav>
        </div>
        <div className='v2-page-hero v2-landing-footer-badge'>
          <V2PixcompBadge tone='inverse' />
          <V2ConsentFooterTrigger tone='inverse' />
        </div>
      </footer>
    </main>
  );
};

export default V2Landing;
