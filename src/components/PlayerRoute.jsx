import { Route, Redirect } from "react-router-dom";
import Auth from "../modules/Auth";

const PlayerRoute = ({ component: Component, render, children, ...rest }) => (
  <Route
    {...rest}
    render={(props) => {
      if (!Auth.isPlayerAuthenticated()) {
        return (
          <Redirect
            to={{
              pathname: "/login",
              state: { from: props.location },
            }}
          />
        );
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

export default PlayerRoute;
