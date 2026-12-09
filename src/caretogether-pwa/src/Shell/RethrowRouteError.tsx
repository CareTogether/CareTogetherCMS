import { useRouteError } from 'react-router-dom';

/** Sends route render errors to GlobalErrorBoundary instead of the router's default error page. */
export function RethrowRouteError(): never {
  throw useRouteError();
}
