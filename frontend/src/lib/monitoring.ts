import * as Sentry from '@sentry/react';
import { jwtDecode } from 'jwt-decode';
import { tokenStorage } from './tokenStorage';

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;

const currentUser = (): { id: string; role?: string } | null => {
  const token = tokenStorage.get();
  if (!token) return null;
  try {
    const { userId, role } = jwtDecode<{ userId?: string; role?: string }>(token);
    return userId ? { id: userId, role } : null;
  } catch {
    return null;
  }
};

export function initMonitoring(): void {
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    // v11 collects bodies, headers and query params by default; this is HR and salary data. Users are identified by id only.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend(event) {
      const user = currentUser();
      if (user) {
        event.user = { id: user.id };
        event.tags = { ...event.tags, role: user.role ?? 'unknown' };
      }
      return event;
    },
  });
}

const reportedSignOuts = new Set<string>();

/** One report per sign-out cause per page load, so a redirect loop shows up once with its diagnostics rather than flooding. */
export function reportSignOut(source: 'client_guard' | 'server', details: Record<string, unknown>): void {
  const key = `${source}:${String(details.message ?? details.reason ?? '')}`;
  if (!dsn || reportedSignOuts.has(key)) return;
  reportedSignOuts.add(key);
  Sentry.captureMessage(`Signed out by ${source === 'server' ? 'server' : 'client guard'}`, {
    level: 'warning',
    fingerprint: ['sign-out', source, String(details.code ?? details.message ?? '')],
    tags: { signOutSource: source },
    contexts: { session: { ...details, ...tokenStorage.inspect() } },
  });
}

const routePattern = (url: string | undefined): string =>
  (url ?? 'unknown').split('?')[0].replace(/\/[0-9a-f]{24}(?=\/|$)/gi, '/:id').replace(/\/\d+(?=\/|$)/g, '/:n');

export function reportApiFailure(info: { status?: number; method?: string; url?: string; message?: string; network?: boolean }): void {
  if (!dsn) return;
  const route = routePattern(info.url);
  const label = info.network ? 'network error' : String(info.status);
  Sentry.captureMessage(`API ${label}: ${info.method?.toUpperCase() ?? ''} ${route}`, {
    level: info.network ? 'warning' : 'error',
    fingerprint: ['api', label, info.method ?? '', route],
    tags: { apiStatus: label, apiRoute: route },
    extra: { message: info.message },
  });
}

export const captureException = (error: unknown, context?: Record<string, unknown>): void => {
  if (dsn) Sentry.captureException(error, context ? { extra: context } : undefined);
};
