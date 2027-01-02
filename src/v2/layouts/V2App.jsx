import { Suspense, useEffect } from "react";
import V2Navi from "../components/V2Navi";
import V2PixcompBadge from "../components/V2PixcompBadge";
import V2ErrorBoundary from "../components/V2ErrorBoundary";
import { UnreadMessagesProvider } from "../contexts/UnreadMessagesContext";
import V2RouteFallback from "../components/V2RouteFallback";
import "../styles/v2-theme.css";

const V2App = ({ children }) => {
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('theme', savedTheme);
  }, []);

  return (
    <UnreadMessagesProvider>
      <div className="v2-app-container">
        <V2Navi />
        <div className="v2-content-wrapper v2-app-content">
          <main className="v2-app-main">
            <V2ErrorBoundary homePath="/dashboard">
              <Suspense fallback={<V2RouteFallback />}>
                {children}
              </Suspense>
            </V2ErrorBoundary>
          </main>
          <footer className="v2-app-footer">
            <V2PixcompBadge />
          </footer>
        </div>
      </div>
    </UnreadMessagesProvider>
  );
};

export default V2App;
