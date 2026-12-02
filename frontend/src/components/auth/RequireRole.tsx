import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation, type Location } from 'react-router';
import { tokenStorage } from '@/lib/tokenStorage';
import { getCurrentRole, isSignedIn, type Role } from '@/lib/session';
import { reportSignOut } from '@/lib/monitoring';

function SignedOutRedirect({ from, hasRole }: { from: Location; hasRole: boolean }) {
  useEffect(() => {
    if (tokenStorage.get()) reportSignOut('client_guard', { reason: 'session_expired', path: from.pathname, hasRole });
  }, [from.pathname, hasRole]);

  return <Navigate to="/auth/login?reason=session_expired" state={{ from }} replace />;
}

interface RequireRoleProps {
  /** Roles permitted to render this branch of the route tree. */
  roles: readonly Role[];
  children: ReactNode;
}

/**
 * Route-level authorization guard.
 *
 * The backend is still the security boundary — this exists so an unauthorized
 * user is redirected instead of rendering a page shell that then fails every
 * API call with 403.
 */
export default function RequireRole({ roles, children }: RequireRoleProps) {
  const location = useLocation();

  const role = getCurrentRole();

  if (!role || !isSignedIn()) {
    return <SignedOutRedirect from={location} hasRole={!!role} />;
  }

  if (!roles.includes(role)) {
    // Authenticated but not permitted — send them somewhere they can use.
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
