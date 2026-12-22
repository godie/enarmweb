import { Navigate, Outlet, useLocation } from "react-router";
import Auth from "../modules/Auth";

const PlayerRoute = () => {
  const location = useLocation();
  return Auth.isPlayerAuthenticated() ? (
    <Outlet />
  ) : (
    <Navigate to="/login" state={{ from: location }} replace />
  );
};

export default PlayerRoute;
