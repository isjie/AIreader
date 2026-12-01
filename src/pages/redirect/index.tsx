import { Navigate } from "react-router-dom";

/**
 * Fallback destination for any location that has no concrete route.
 *
 * Electron loads index.html without a hash on cold start, so the initial
 * location is "/" and no /manager/* child route can match. Sending it to the
 * library home is what makes "全部图书" the default view on every launch;
 * `replace` keeps the empty entry out of the navigation history.
 */
const Redirect = () => <Navigate to="/manager/home" replace />;

export default Redirect;
