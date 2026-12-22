import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { RouterProvider, createMemoryRouter, useLocation } from 'react-router';
import PrivateRoute from './PrivateRoute';
import PlayerRoute from '../components/PlayerRoute';
import Logout, { AdminLogout } from '../components/Logout';
import Auth from '../modules/Auth';

vi.mock('../modules/Auth', () => ({
  default: {
    isUserAuthenticated: vi.fn(),
    isPlayerAuthenticated: vi.fn(),
    isAdmin: vi.fn(),
    deauthenticateUser: vi.fn(),
    deauthenticatePlayer: vi.fn(),
  },
}));

function LoginProbe() {
  const location = useLocation();
  return (
    <div data-testid="login-probe">
      {location.state?.from?.pathname || ''}
      {location.state?.from?.search || ''}
    </div>
  );
}

describe('React Router v7 route guards and logout components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('PlayerRoute renders Outlet when authenticated and redirects with state.from when unauthenticated', async () => {
    Auth.isPlayerAuthenticated.mockReturnValue(true);
    const authedRouter = createMemoryRouter(
      [
        {
          element: <PlayerRoute />,
          children: [{ path: '/dashboard', element: <div data-testid="player-content">Dashboard</div> }],
        },
        { path: '/login', element: <LoginProbe /> },
      ],
      { initialEntries: ['/dashboard'] }
    );
    const { unmount } = render(<RouterProvider router={authedRouter} />);
    expect(await screen.findByTestId('player-content')).toBeInTheDocument();
    unmount();

    Auth.isPlayerAuthenticated.mockReturnValue(false);
    const unauthedRouter = createMemoryRouter(
      [
        {
          element: <PlayerRoute />,
          children: [{ path: '/practica', element: <div data-testid="player-content">Practica</div> }],
        },
        { path: '/login', element: <LoginProbe /> },
      ],
      { initialEntries: ['/practica?especialidad=3'] }
    );
    render(<RouterProvider router={unauthedRouter} />);
    const probe = await screen.findByTestId('login-probe');
    expect(probe).toHaveTextContent('/practica?especialidad=3');
    expect(unauthedRouter.state.location.pathname).toBe('/login');
  });

  it('PrivateRoute renders Outlet for admins and redirects non-admins with state.from', async () => {
    Auth.isUserAuthenticated.mockReturnValue(true);
    Auth.isAdmin.mockReturnValue(true);
    const adminRouter = createMemoryRouter(
      [
        {
          element: <PrivateRoute />,
          children: [{ path: '/admin', element: <div data-testid="admin-content">Admin</div> }],
        },
        { path: '/login', element: <LoginProbe /> },
      ],
      { initialEntries: ['/admin'] }
    );
    const { unmount } = render(<RouterProvider router={adminRouter} />);
    expect(await screen.findByTestId('admin-content')).toBeInTheDocument();
    unmount();

    Auth.isUserAuthenticated.mockReturnValue(true);
    Auth.isAdmin.mockReturnValue(false);
    const nonAdminRouter = createMemoryRouter(
      [
        {
          element: <PrivateRoute />,
          children: [{ path: '/admin/usuarios', element: <div data-testid="admin-content">Users</div> }],
        },
        { path: '/login', element: <LoginProbe /> },
      ],
      { initialEntries: ['/admin/usuarios'] }
    );
    render(<RouterProvider router={nonAdminRouter} />);
    const probe = await screen.findByTestId('login-probe');
    expect(probe).toHaveTextContent('/admin/usuarios');
    expect(nonAdminRouter.state.location.pathname).toBe('/login');
  });

  it('Logout and AdminLogout deauthenticate and navigate to /', async () => {
    const logoutRouter = createMemoryRouter(
      [
        { path: '/logout', element: <Logout /> },
        { path: '/', element: <div data-testid="home">Home</div> },
      ],
      { initialEntries: ['/logout'] }
    );
    const { unmount } = render(<RouterProvider router={logoutRouter} />);
    expect(await screen.findByTestId('home')).toBeInTheDocument();
    await waitFor(() => {
      expect(Auth.deauthenticateUser).toHaveBeenCalledTimes(1);
      expect(Auth.deauthenticatePlayer).toHaveBeenCalledTimes(1);
    });
    expect(logoutRouter.state.location.pathname).toBe('/');
    unmount();

    vi.clearAllMocks();
    const adminLogoutRouter = createMemoryRouter(
      [
        { path: '/admin/logout', element: <AdminLogout /> },
        { path: '/', element: <div data-testid="home">Home</div> },
      ],
      { initialEntries: ['/admin/logout'] }
    );
    render(<RouterProvider router={adminLogoutRouter} />);
    expect(await screen.findByTestId('home')).toBeInTheDocument();
    await waitFor(() => {
      expect(Auth.deauthenticateUser).toHaveBeenCalledTimes(1);
    });
    expect(Auth.deauthenticatePlayer).not.toHaveBeenCalled();
    expect(adminLogoutRouter.state.location.pathname).toBe('/');
  });
});
