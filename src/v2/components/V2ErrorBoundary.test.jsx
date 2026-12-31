import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import V2ErrorBoundary from './V2ErrorBoundary';
import { isChunkLoadError } from '../utils/chunkLoadError';
import V2App from '../layouts/V2App';
import V2AdminApp from '../layouts/V2AdminApp';

vi.mock('./V2Navi', () => ({
  default: () => <nav data-testid="v2-navi-mock">Navegación</nav>,
}));

const ThrowingChild = ({ shouldThrow }) => {
  if (shouldThrow) {
    throw new Error('Fallo de renderizado');
  }
  return <div data-testid="healthy-child">Contenido recuperado</div>;
};

describe('V2ErrorBoundary', () => {
  it('catches render errors and displays the Spanish MD3 recovery card', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/practica']}>
        <V2ErrorBoundary>
          <ThrowingChild shouldThrow />
        </V2ErrorBoundary>
      </MemoryRouter>
    );

    expect(container.querySelector('.v2-center-state')).toBeInTheDocument();
    expect(container.querySelector('.v2-card')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Algo salió mal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reintentar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Volver al inicio/i })).toBeInTheDocument();
  });

  it('clears error state when Reintentar is clicked', () => {
    let shouldThrow = true;
    const DynamicChild = () => {
      if (shouldThrow) throw new Error('Error temporal');
      return <div data-testid="recovered-view">Vista estable</div>;
    };

    render(
      <MemoryRouter initialEntries={['/practica']}>
        <V2ErrorBoundary>
          <DynamicChild />
        </V2ErrorBoundary>
      </MemoryRouter>
    );

    expect(screen.getByText('Algo salió mal')).toBeInTheDocument();

    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));

    expect(screen.getByTestId('recovered-view')).toBeInTheDocument();
    expect(screen.queryByText('Algo salió mal')).not.toBeInTheDocument();
  });

  it('navigates to homePath and clears error state when Volver al inicio is clicked', () => {
    const history = createMemoryHistory({ initialEntries: ['/practica'] });
    let shouldThrow = true;
    const DynamicChild = () => {
      if (shouldThrow) throw new Error('Error fatal');
      return <div data-testid="home-view">Inicio</div>;
    };

    render(
      <Router history={history}>
        <V2ErrorBoundary homePath="/dashboard">
          <DynamicChild />
        </V2ErrorBoundary>
      </Router>
    );

    expect(screen.getByText('Algo salió mal')).toBeInTheDocument();

    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /Volver al inicio/i }));

    expect(history.location.pathname).toBe('/dashboard');
    expect(screen.getByTestId('home-view')).toBeInTheDocument();
  });

  it('resets error state automatically when location.pathname changes', () => {
    const history = createMemoryHistory({ initialEntries: ['/ruta-rota'] });
    const RouteDependentChild = () => {
      if (history.location.pathname === '/ruta-rota') {
        throw new Error('Ruta rota');
      }
      return <div data-testid="working-route">Ruta sana</div>;
    };

    render(
      <Router history={history}>
        <V2ErrorBoundary>
          <RouteDependentChild />
        </V2ErrorBoundary>
      </Router>
    );

    expect(screen.getByText('Algo salió mal')).toBeInTheDocument();

    act(() => {
      history.push('/dashboard');
    });

    expect(screen.getByTestId('working-route')).toBeInTheDocument();
    expect(screen.queryByText('Algo salió mal')).not.toBeInTheDocument();
  });

  it('keeps V2App navigation rail usable when page content throws', () => {
    render(
      <MemoryRouter initialEntries={['/practica']}>
        <V2App>
          <ThrowingChild shouldThrow />
        </V2App>
      </MemoryRouter>
    );

    expect(screen.getByTestId('v2-navi-mock')).toBeInTheDocument();
    expect(screen.getByText('Algo salió mal')).toBeInTheDocument();
  });

  it('keeps V2AdminApp sidebar usable when admin page content throws', () => {
    render(
      <MemoryRouter initialEntries={['/admin/usuarios']}>
        <V2AdminApp>
          <ThrowingChild shouldThrow />
        </V2AdminApp>
      </MemoryRouter>
    );

    expect(screen.getByRole('navigation', { name: 'Secciones de administración' })).toBeInTheDocument();
    expect(screen.getByText('Algo salió mal')).toBeInTheDocument();
  });

  describe('chunk load error recovery', () => {
    const originalLocation = window.location;

    afterEach(() => {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    });

    it('detects dynamic import and chunk load errors via isChunkLoadError', () => {
      expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/V2Login-abc.js'))).toBe(true);
      expect(isChunkLoadError(new TypeError('error loading dynamically imported module: /assets/V2Login-abc.js'))).toBe(true);
      expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
      expect(isChunkLoadError(new Error('Loading chunk 42 failed.'))).toBe(true);
      expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/index.css'))).toBe(true);
      const namedErr = new Error('network failed');
      namedErr.name = 'ChunkLoadError';
      expect(isChunkLoadError(namedErr)).toBe(true);

      expect(isChunkLoadError(new Error('Error temporal'))).toBe(false);
      expect(isChunkLoadError(null)).toBe(false);
    });

    it('calls window.location.reload() when clicking Reintentar after a chunk load error', () => {
      const reload = vi.fn();
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: { ...originalLocation, reload },
      });

      const ChunkThrowingChild = () => {
        throw new TypeError('Failed to fetch dynamically imported module: /assets/V2Login-old.js');
      };

      render(
        <MemoryRouter initialEntries={['/login']}>
          <V2ErrorBoundary>
            <ChunkThrowingChild />
          </V2ErrorBoundary>
        </MemoryRouter>
      );

      expect(screen.getByRole('alert')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));

      expect(reload).toHaveBeenCalledTimes(1);
    });
  });
});
