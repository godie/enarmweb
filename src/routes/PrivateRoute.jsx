import { Route, Redirect } from "react-router-dom";
import Auth from "../modules/Auth"; // ajusta la ruta si tu Auth está en otro sitio

const PrivateRoute = ({ component: Component, render, children, ...rest }) => (
  <Route
    {...rest}
    render={(props) => {
      if (!Auth.isUserAuthenticated()) {
        return (
          <Redirect
            to={{
              pathname: "/login",
              state: { from: props.location },
            }}
          />
        );
      }
      if (!Auth.isAdmin()) {
        return <Redirect to="/dashboard" />;
      }
      if (typeof render === "function") {
        return render(props);
      }
      if (typeof children === "function") {
        return children(props);
      }
      if (children) {
        return children;
      }
      return Component ? <Component {...props} /> : null;
    }}
  />
);

export default PrivateRoute;
