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

const DEVICE_ID_KEY = 'deviceId';

/** Stable per-browser id, deliberately kept across logout, so each login replaces this browser's previous session. */
export function getDeviceId(): string | undefined {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return undefined;
  }
}

/** The one definition of "signed in": the login and landing redirects must agree with RequireRole or they bounce the user between them. */
export const isSignedIn = (): boolean => tokenStorage.exists() && getCurrentRole() !== null;
