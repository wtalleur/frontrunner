import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useMe } from "../lib/session";

/** Sends signed-out visitors to /login and brings them back afterwards. */
export function RequireAuth() {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) return null;
  if (me.isError) return <p className="page error">{me.error.message}</p>;
  if (!me.data) {
    const returnTo = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?returnTo=${returnTo}`} replace />;
  }
  return <Outlet />;
}
