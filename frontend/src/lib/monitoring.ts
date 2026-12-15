import { useEffect } from 'react';
import { createRoutesFromChildren, matchRoutes, Routes, useLocation, useNavigationType } from 'react-router';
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

const apiUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000/api';
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isProduction = import.meta.env.MODE === 'production';

export function initMonitoring(): void {
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    // Vercel exposes the commit to Vite builds; Railway's backend uses the same sha, so both share a release.
    release: import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA as string | undefined,
    initialScope: { tags: { service: 'frontend' } },
    integrations: [
      Sentry.reactRouterV7BrowserTracingIntegration({
        useEffect,
        useLocation,
        useNavigationType,
        createRoutesFromChildren,
        matchRoutes,
      }),
    ],
    tracesSampleRate: isProduction ? 0.1 : 1.0,
    tracePropagationTargets: [new RegExp(`^${escapeRegExp(apiUrl)}`)],
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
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
  if (document.readyState === 'complete') void addReplay();
  else window.addEventListener('load', () => void addReplay(), { once: true });
}

/** Replay's recorder is ~100 kB gzipped; fetched from Sentry's CDN after load so it stays off the first paint. */
async function addReplay(): Promise<void> {
  try {
    const replayIntegration = await Sentry.lazyLoadIntegration('replayIntegration');
    // Recorded only around an error; every text node, input and image is masked.
    Sentry.addIntegration(replayIntegration({ maskAllText: true, maskAllInputs: true, blockAllMedia: true }));
  } catch {
    // Blocked by an ad blocker or offline: errors still report, just without a replay.
  }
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

// The browser cancels in-flight requests when the page navigates away (e.g. the sign-out redirect); those aren't failures.
let pageUnloading = false;
const RESUME_GRACE_MS = 15_000;
let resumedAt = 0;
if (typeof window !== 'undefined') {
  const markUnloading = () => {
    pageUnloading = true;
  };
  const markResumed = () => {
    if (document.visibilityState === 'visible') resumedAt = Date.now();
  };
  window.addEventListener('beforeunload', markUnloading);
  window.addEventListener('pagehide', markUnloading);
  document.addEventListener('visibilitychange', markResumed);
  window.addEventListener('online', markResumed);
}

/** A device waking from sleep refetches before its network is back; those failures are the device's, not ours. */
const networkNotReady = () => !navigator.onLine || Date.now() - resumedAt < RESUME_GRACE_MS;

export function reportApiFailure(info: { status?: number; method?: string; url?: string; message?: string; network?: boolean }): void {
  if (!dsn || (info.network && (pageUnloading || networkNotReady()))) return;
  const route = routePattern(info.url);
  const label = info.network ? 'network error' : String(info.status);
  Sentry.captureMessage(`API ${label}: ${info.method?.toUpperCase() ?? ''} ${route}`, {
    level: info.network ? 'warning' : 'error',
    // A dropped connection fails every in-flight request at once, so per-route grouping split one outage into a dozen issues.
    fingerprint: info.network ? ['api', label] : ['api', label, info.method ?? '', route],
    tags: { apiStatus: label, apiRoute: route },
    extra: { message: info.message },
  });
}

export const SentryRoutes = Sentry.withSentryReactRouterV7Routing(Routes);

export const captureException = (error: unknown, context?: Record<string, unknown>): void => {
  if (dsn) Sentry.captureException(error, context ? { extra: context } : undefined);
};
