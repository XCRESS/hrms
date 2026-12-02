import { jwtDecode } from 'jwt-decode';

const TOKEN_KEY = 'authToken';
const EXPIRES_KEY = 'authTokenExpiresAt';

type Claims = { exp?: number; iat?: number };

const decode = (token: string): Claims | null => {
  try {
    return jwtDecode<Claims>(token);
  } catch {
    return null;
  }
};

/**
 * Expiry is measured from when this device received the token (exp − iat), not
 * the absolute `exp`, so a device clock that is days off can't expire a fresh token.
 */
const localExpiry = (claims: Claims | null): number | null => {
  if (!claims?.exp) return null;
  return claims.iat ? Date.now() + (claims.exp - claims.iat) * 1000 : claims.exp * 1000;
};

const safe = <T,>(fn: () => T, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const tokenStorage = {
  get: (): string | null => safe(() => localStorage.getItem(TOKEN_KEY), null),

  set(token: string): void {
    safe(() => {
      localStorage.setItem(TOKEN_KEY, token);
      const expiresAt = localExpiry(decode(token));
      if (expiresAt) localStorage.setItem(EXPIRES_KEY, String(expiresAt));
      else localStorage.removeItem(EXPIRES_KEY);
    }, undefined);
  },

  remove(): void {
    safe(() => {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(EXPIRES_KEY);
    }, undefined);
  },

  /** Client-side hint only; the backend decides. An unknown expiry counts as valid so the server can rule on it. */
  exists(): boolean {
    const token = this.get();
    if (!token) return false;
    const claims = decode(token);
    if (!claims) return false;
    const stored = Number(safe(() => localStorage.getItem(EXPIRES_KEY), null));
    const expiresAt = stored || (claims.exp ? claims.exp * 1000 : null);
    return expiresAt === null || Date.now() < expiresAt;
  },

  /** Why exists() said what it did, for error reports. Contains no token material. */
  inspect() {
    const token = this.get();
    const claims = token ? decode(token) : null;
    return {
      hasToken: !!token,
      decodes: !!claims,
      storedExpiresAt: Number(safe(() => localStorage.getItem(EXPIRES_KEY), null)) || null,
      exp: claims?.exp ?? null,
      iat: claims?.iat ?? null,
      deviceNow: Math.floor(Date.now() / 1000),
    };
  },
};
