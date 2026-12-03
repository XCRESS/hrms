const RELOADED_AT_KEY = 'staleBuildReloadedAt';
const RELOAD_GUARD_MS = 10_000;

let reloading = false;

/** True once a failed chunk load has triggered a reload; the error boundary stays blank instead of flashing a crash screen. */
export const isReloadingForNewBuild = (): boolean => reloading;

/**
 * Each deploy replaces the hashed chunks that an already-open tab still points at, so the first lazy page
 * it opens fails to load. Reload once to pick up the new build; if that just happened, let the error show.
 */
export function reloadOnStaleBuild(): void {
  window.addEventListener('vite:preloadError', () => {
    let lastReload = 0;
    try {
      lastReload = Number(sessionStorage.getItem(RELOADED_AT_KEY)) || 0;
    } catch {
      return;
    }
    if (Date.now() - lastReload < RELOAD_GUARD_MS) return;
    sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
    reloading = true;
    window.location.reload();
  });
}
