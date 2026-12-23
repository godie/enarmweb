import "./passiveTouchEvents"; // Before Materialize to fix touchmove/touchstart passive listener violation
import React from "react";
import { createRoot } from "react-dom/client";
import "@materializecss-css";
import "@materializecss/materialize";
import "./index.css";
import { GoogleTagManager, GTMRouteTracker, guardResetRouteNavigation } from './components/google/GoogleTagManager';
import AppRoutes from "./routes/AppRoutes.jsx";
import V2ErrorBoundary from "./v2/components/V2ErrorBoundary.jsx";
import V2FeedbackProvider from "./v2/components/V2FeedbackProvider";
import { Router } from "react-router-dom";
import { createBrowserHistory } from "history";
import { installAuthInterceptor } from "./services/AuthInterceptor";

import * as serviceWorker from "./serviceWorker";

const appHistory = guardResetRouteNavigation(createBrowserHistory());
installAuthInterceptor({ history: appHistory });

const container = document.getElementById("root");
const root = createRoot(container);
root.render(
  <React.StrictMode>
    <Router history={appHistory}>
      <V2FeedbackProvider>
        <GoogleTagManager gtmId="G-XH57C3M6CB" />
        <GTMRouteTracker />
        <V2ErrorBoundary homePath="/">
          <AppRoutes />
        </V2ErrorBoundary>
      </V2FeedbackProvider>
    </Router>
  </React.StrictMode>
);

// If you want your app to work offline and load faster, you can change
// unregister() to register() below. Note this comes with some pitfalls.
// Learn more about service workers: https://bit.ly/CRA-PWA
serviceWorker.unregister();
