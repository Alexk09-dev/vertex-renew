/**
 * Minimal error monitoring. Sends errors to Sentry through the public store
 * endpoint when VITE_SENTRY_DSN is set; otherwise it only logs to the console.
 * No SDK and no extra bundle weight.
 */
const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const release = (import.meta.env.VITE_APP_VERSION as string | undefined) ?? '1.0.0';

let installed = false;

export function reportError(error: unknown, context: Record<string, unknown> = {}): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error('[vertex-renew]', message, context);
  if (!dsn) return;

  const match = dsn.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!match) return;
  const [, key, host, projectId] = match;

  void fetch(`https://${host}/api/${projectId}/store/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sentry-Auth': `Sentry sentry_key=${key}, sentry_version=7` },
    body: JSON.stringify({
      message,
      level: 'error',
      platform: 'javascript',
      release,
      tags: { app: 'vertex-renew' },
      extra: { ...context, url: window.location.href },
      timestamp: new Date().toISOString(),
    }),
    keepalive: true,
  }).catch(() => undefined);
}

export function installErrorMonitoring(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (event) => reportError(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => reportError(event.reason));
}
