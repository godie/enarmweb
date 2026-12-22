import "./passiveTouchEvents"; // Before Materialize to fix touchmove/touchstart passive listener violation
import React from "react";
import { createRoot } from "react-dom/client";
import "@materializecss-css";
import "@materializecss/materialize";
import "./index.css";
import { GoogleTagManager, GTMRouteTracker, guardResetRouteNavigation } from './components/google/GoogleTagManager';
import { appRoutes } from "./routes/AppRoutes.jsx";
import { createBrowserRouter, Outlet, RouterProvider } from "react-router";
import { installAuthInterceptor } from "./services/AuthInterceptor";

import * as serviceWorker from "./serviceWorker";

// eslint-disable-next-line react-refresh/only-export-components -- root layout for createBrowserRouter
function RootLayout() {
  return (
    <>
      <GoogleTagManager gtmId="G-XH57C3M6CB" />
      <GTMRouteTracker />
      <Outlet />
    </>
  );
}

const router = guardResetRouteNavigation(
  createBrowserRouter([
    {
      element: <RootLayout />,
      children: appRoutes,
    },
  ])
);
installAuthInterceptor({ router });

const container = document.getElementById("root");
const root = createRoot(container);
root.render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);

// If you want your app to work offline and load faster, you can change
// unregister() to register() below. Note this comes with some pitfalls.
// Learn more about service workers: https://bit.ly/CRA-PWA
serviceWorker.unregister();
