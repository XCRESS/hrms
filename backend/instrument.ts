import 'dotenv/config';
import * as Sentry from '@sentry/node';

/** Loaded with `node --import` so Sentry can patch Express and Pino before the app imports them (ESM). */
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    release: process.env.RAILWAY_GIT_COMMIT_SHA,
    initialScope: { tags: { service: 'backend' } },
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
    // v11 streams spans by default, which silently disables ignoreTransactions; ignoreSpans can't replace it
    // because it runs at span start, when every request is still named a bare 'GET'.
    traceLifecycle: 'static',
    // A bare method means no route matched: scanners probing /.env and /phpinfo.php.
    ignoreTransactions: [/^[A-Z]+$/],
    // Info logs are per-request noise and can carry names/emails; warnings include the auth denials worth seeing.
    integrations: [Sentry.pinoIntegration({ log: { levels: ['warn', 'error', 'fatal'] } })],
    // v11 collects bodies, headers, DB params and stack locals by default; this is HR and salary data.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
      genAI: { inputs: false, outputs: false },
    },
  });
}
