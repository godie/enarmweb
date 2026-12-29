import { describe, beforeEach, afterEach, it, expect, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { Router, Route } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import Logout, { AdminLogout } from './Logout';
import Auth from '../modules/Auth';
import FeatureService from '../services/FeatureService';
import ExamService from '../services/ExamService';

vi.mock('../modules/Auth', () => ({
  default: {
    deauthenticateUser: vi.fn(),
  },
}));

describe('Logout', () => {
  let clearFeaturesSpy;
  let clearCategoriesSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    clearFeaturesSpy = vi.spyOn(FeatureService, 'clearFeaturesCache');
    clearCategoriesSpy = vi.spyOn(ExamService, 'clearCategoriesCache');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls Auth.deauthenticateUser once on mount and redirects to /', async () => {
    const history = createMemoryHistory({ initialEntries: ['/logout'] });

    render(
      <Router history={history}>
        <Route path="/logout" component={Logout} />
        <Route path="/" exact render={() => <div data-testid="home" />} />
      </Router>
    );

    await waitFor(() => {
      expect(history.location.pathname).toBe('/');
    });
    expect(Auth.deauthenticateUser).toHaveBeenCalledTimes(1);
    expect(clearFeaturesSpy).toHaveBeenCalledTimes(1);
    expect(clearCategoriesSpy).toHaveBeenCalledTimes(1);
  });

  it('AdminLogout calls Auth.deauthenticateUser once on mount and redirects to /', async () => {
    const history = createMemoryHistory({ initialEntries: ['/admin/logout'] });

    render(
      <Router history={history}>
        <Route path="/admin/logout" component={AdminLogout} />
        <Route path="/" exact render={() => <div data-testid="home" />} />
      </Router>
    );

    await waitFor(() => {
      expect(history.location.pathname).toBe('/');
    });
    expect(Auth.deauthenticateUser).toHaveBeenCalledTimes(1);
    expect(clearFeaturesSpy).toHaveBeenCalledTimes(1);
    expect(clearCategoriesSpy).toHaveBeenCalledTimes(1);
  });
});
