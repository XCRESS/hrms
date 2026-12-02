import { jwtDecode } from 'jwt-decode';
import { tokenStorage } from './tokenStorage';

export type Role = 'admin' | 'hr' | 'employee';

/** Synchronous by design: route guards call this during render, so it must never fetch. */
export function getCurrentRole(): Role | null {
  const token = tokenStorage.get();
  if (!token) return null;
  try {
    const { role } = jwtDecode<{ role?: string }>(token);
    return role === 'admin' || role === 'hr' || role === 'employee' ? role : null;
  } catch {
    return null;
  }
}

/** The one definition of "signed in": the login and landing redirects must agree with RequireRole or they bounce the user between them. */
export const isSignedIn = (): boolean => tokenStorage.exists() && getCurrentRole() !== null;
