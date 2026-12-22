import { Navigate, Outlet, useLocation } from "react-router";
import Auth from "../modules/Auth";

const PrivateRoute = () => {
  const location = useLocation();
  return Auth.isUserAuthenticated() && Auth.isAdmin() ? (
    <Outlet />
  ) : (
    <Navigate to="/login" state={{ from: location }} replace />
  );
};

export default PrivateRoute;
