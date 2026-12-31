import React from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import { isChunkLoadError } from '../utils/chunkLoadError';
import '../styles/v2-theme.css';

class V2ErrorBoundaryClass extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      isChunkError: false,
      lastResetKey: props.resetKey,
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      isChunkError: isChunkLoadError(error),
    };
  }

  static getDerivedStateFromProps(nextProps, prevState) {
    if (nextProps.resetKey !== prevState.lastResetKey) {
      return {
        hasError: false,
        isChunkError: false,
        lastResetKey: nextProps.resetKey,
      };
    }
    return null;
  }

  componentDidCatch(error) {
    console.error('V2ErrorBoundary:', error?.message || 'render_error');
  }

  handleRetry = () => {
    if (this.state.isChunkError) {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  handleGoHome = () => {
    this.setState({ hasError: false, isChunkError: false });
    if (typeof this.props.onGoHome === 'function') {
      this.props.onGoHome();
    }
  };

  render() {
    if (this.state.hasError) {
      const {
        title = 'Algo salió mal',
        description = 'Ocurrió un problema inesperado al cargar el contenido. Revisa tu conexión e intenta de nuevo.',
      } = this.props;

      return (
        <div className="v2-center-state v2-min-h-60vh" role="alert" aria-live="assertive">
          <section className="v2-card v2-recovery-card">
            <div className="v2-recovery-badge" aria-hidden="true">
              <i className="material-icons">error_outline</i>
            </div>
            <h1 className="v2-headline-small v2-m-0">{title}</h1>
            <p className="v2-body-large v2-opacity-70 v2-m-0">{description}</p>
            <div className="v2-recovery-actions">
              <button type="button" className="v2-btn-filled" onClick={this.handleRetry}>
                <i className="material-icons" aria-hidden="true">refresh</i>
                Reintentar
              </button>
              <button type="button" className="v2-btn-tonal" onClick={this.handleGoHome}>
                <i className="material-icons" aria-hidden="true">home</i>
                Volver al inicio
              </button>
            </div>
          </section>
        </div>
      );
    }

    return this.props.children;
  }
}

const V2ErrorBoundary = ({ children, homePath = '/dashboard', title, description }) => {
  const location = useLocation();
  const history = useHistory();

  return (
    <V2ErrorBoundaryClass
      resetKey={location.pathname}
      onGoHome={() => history.push(homePath)}
      title={title}
      description={description}
    >
      {children}
    </V2ErrorBoundaryClass>
  );
};

export default V2ErrorBoundary;
