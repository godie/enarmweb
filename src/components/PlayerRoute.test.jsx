import { describe, beforeEach, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { Router, Route } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import PlayerRoute from './PlayerRoute';
import Auth from '../modules/Auth';

vi.mock('../modules/Auth', () => ({
  default: {
    isUserAuthenticated: vi.fn(),
  },
}));

describe('PlayerRoute', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders protected content when Auth.isUserAuthenticated() is true', () => {
    vi.mocked(Auth.isUserAuthenticated).mockReturnValue(true);
    const history = createMemoryHistory({ initialEntries: ['/dashboard'] });

    render(
      <Router history={history}>
        <PlayerRoute path="/dashboard" render={() => <div data-testid="protected">Protected</div>} />
      </Router>
    );

    expect(Auth.isUserAuthenticated).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('protected')).toBeInTheDocument();
  });

  it('redirects to /login preserving original location when Auth.isUserAuthenticated() is false', async () => {
    vi.mocked(Auth.isUserAuthenticated).mockReturnValue(false);
    const history = createMemoryHistory({ initialEntries: ['/dashboard?tab=stats'] });

    render(
      <Router history={history}>
        <PlayerRoute path="/dashboard" render={() => <div data-testid="protected">Protected</div>} />
        <Route path="/login" render={() => <div data-testid="login">Login</div>} />
      </Router>
    );

    await waitFor(() => {
      expect(screen.getByTestId('login')).toBeInTheDocument();
    });
    expect(Auth.isUserAuthenticated).toHaveBeenCalledTimes(1);
    expect(history.location.pathname).toBe('/login');
    expect(history.location.state?.from?.pathname).toBe('/dashboard');
    expect(history.location.state?.from?.search).toBe('?tab=stats');
  });
});
