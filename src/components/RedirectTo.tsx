import { Navigate, generatePath, useLocation, useParams } from 'react-router';

/** Redirects to `to` (whose `:params` come from the current address), keeping the query string (for moved pages). */
export function RedirectTo({ to }: { to: string }) {
  const { search } = useLocation();
  const params = useParams();
  return <Navigate to={generatePath(to, params) + search} replace />;
}
