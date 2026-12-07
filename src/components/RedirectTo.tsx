import { Navigate, useLocation } from 'react-router';

/** Redirects to `to`, keeping the query string (for moved pages). */
export function RedirectTo({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={to + search} replace />;
}
