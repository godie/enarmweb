import { describe, beforeEach, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { Router, Route } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import PrivateRoute from './PrivateRoute';
import Auth from '../modules/Auth';

vi.mock('../modules/Auth', () => ({
  default: {
    isUserAuthenticated: vi.fn(),
    isAdmin: vi.fn(),
  },
}));

describe('PrivateRoute', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders protected admin content when authenticated and admin', () => {
    vi.mocked(Auth.isUserAuthenticated).mockReturnValue(true);
    vi.mocked(Auth.isAdmin).mockReturnValue(true);
    const history = createMemoryHistory({ initialEntries: ['/admin/usuarios'] });

    render(
      <Router history={history}>
        <PrivateRoute path="/admin/usuarios" render={() => <div data-testid="admin-content">Admin</div>} />
      </Router>
    );

    expect(screen.getByTestId('admin-content')).toBeInTheDocument();
  });

  it('redirects unauthenticated visitors to /login preserving pathname, search, and hash', async () => {
    vi.mocked(Auth.isUserAuthenticated).mockReturnValue(false);
    vi.mocked(Auth.isAdmin).mockReturnValue(false);
    const history = createMemoryHistory({ initialEntries: ['/admin/usuarios?role=player#list'] });

    render(
      <Router history={history}>
        <PrivateRoute path="/admin/usuarios" render={() => <div data-testid="admin-content">Admin</div>} />
        <Route path="/login" render={() => <div data-testid="login">Login</div>} />
      </Router>
    );

    await waitFor(() => {
      expect(screen.getByTestId('login')).toBeInTheDocument();
    });
    expect(history.location.pathname).toBe('/login');
    expect(history.location.state?.from?.pathname).toBe('/admin/usuarios');
    expect(history.location.state?.from?.search).toBe('?role=player');
    expect(history.location.state?.from?.hash).toBe('#list');
  });

  it('redirects authenticated non-admin users directly to /dashboard without landing on /login', async () => {
    vi.mocked(Auth.isUserAuthenticated).mockReturnValue(true);
    vi.mocked(Auth.isAdmin).mockReturnValue(false);
    const history = createMemoryHistory({ initialEntries: ['/admin/usuarios?role=player'] });

    render(
      <Router history={history}>
        <PrivateRoute path="/admin/usuarios" render={() => <div data-testid="admin-content">Admin</div>} />
        <Route path="/dashboard" render={() => <div data-testid="dashboard">Dashboard</div>} />
        <Route path="/login" render={() => <div data-testid="login">Login</div>} />
      </Router>
    );

    await waitFor(() => {
      expect(screen.getByTestId('dashboard')).toBeInTheDocument();
    });
    expect(history.location.pathname).toBe('/dashboard');
    expect(screen.queryByTestId('login')).not.toBeInTheDocument();
  });
});
