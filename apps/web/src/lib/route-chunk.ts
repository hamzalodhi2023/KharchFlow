/**
 * Loading a lazily split route chunk can fail for two very different reasons,
 * and the recovery for each is different too:
 *
 *   offline — the browser is offline and the service worker has no copy of the
 *             chunk (it was never visited while online). Reloading would fail
 *             again, so the user gets an offline screen and a retry that only
 *             makes sense once the connection returns.
 *
 *   stale   — the browser is online but the requested file does not exist any
 *             more: the page in this tab was built by an older deployment and
 *             the service worker has already dropped its assets. One reload
 *             re-reads `index.html` and pulls the current build.
 *
 * The reload is guarded per route in `sessionStorage`, so a chunk that is
 * missing from *every* build fails once, then settles on the recovery screen
 * instead of reloading forever.
 */

const RELOAD_MARKER_PREFIX = 'spendwise:chunk-reload:'

/** How long one automatic reload attempt is remembered for. */
const RELOAD_TTL_MS = 60_000

/**
 * Messages browsers produce when a dynamic `import()` cannot be satisfied.
 * Syntax errors and exceptions thrown while a module initialises are *not*
 * chunk failures and must keep reaching the normal error reporting path.
 */
const CHUNK_FAILURE_PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Failed to load module script/i,
  /Expected a JavaScript module script/i,
  /Loading chunk [\w-]+ failed/i,
  /Loading CSS chunk/i,
  /Unable to preload CSS/i,
  /dynamically imported module/i,
]

export type RouteChunkFailure = 'offline' | 'stale'

/** A route chunk could not be loaded; `reason` decides which screen to show. */
export class RouteChunkError extends Error {
  readonly route: string
  readonly reason: RouteChunkFailure

  constructor(route: string, reason: RouteChunkFailure, message: string) {
    super(message)
    this.name = 'RouteChunkError'
    this.route = route
    this.reason = reason
  }
}

/** True when the rejection came from a failed dynamic import, not app code. */
export function isChunkLoadFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const message = String((error as { message?: unknown }).message ?? '')
  return CHUNK_FAILURE_PATTERNS.some((pattern) => pattern.test(message))
}

function markerKey(route: string): string {
  return `${RELOAD_MARKER_PREFIX}${route}`
}

/** Read the marker; unavailable storage counts as "already reloaded". */
function readMarker(route: string): number | null {
  try {
    const raw = window.sessionStorage.getItem(markerKey(route))
    if (raw === null) return null
    const at = Number(raw)
    if (!Number.isFinite(at)) return null
    if (Date.now() - at > RELOAD_TTL_MS) {
      window.sessionStorage.removeItem(markerKey(route))
      return null
    }
    return at
  } catch {
    // Storage is blocked (private mode, iframe policy): assume an attempt was
    // already made so a broken guard can never cause a reload loop.
    return Date.now()
  }
}

/** True when this route already consumed its one automatic reload. */
export function hasReloadAttempted(route: string): boolean {
  return readMarker(route) !== null
}

function writeMarker(route: string): void {
  try {
    window.sessionStorage.setItem(markerKey(route), String(Date.now()))
  } catch {
    // Without storage the guard cannot be persisted across the reload; the
    // path is only reachable in browsers that also cannot reload reliably.
  }
}

/** Forget the attempt so a manual "Try again" may reload once more. */
export function clearReloadAttempt(route: string): void {
  try {
    window.sessionStorage.removeItem(markerKey(route))
  } catch {
    // Nothing to clear.
  }
}

/** Reload the page. One indirection so tests can observe the single attempt. */
export function reloadApp(): void {
  window.location.reload()
}

export interface RouteChunkOptions {
  /** Defaults to `reloadApp`. */
  reload?: () => void
}

/**
 * Import a route chunk, turning a failed import into a `RouteChunkError`.
 *
 * Anything that is not a chunk failure is rethrown untouched, so real bugs in
 * a page keep surfacing instead of being mistaken for a deployment problem.
 */
export async function loadRouteChunk<T>(
  route: string,
  loader: () => Promise<T>,
  options: RouteChunkOptions = {},
): Promise<T> {
  try {
    return await loader()
  } catch (error) {
    if (!isChunkLoadFailure(error)) throw error

    const offline = typeof navigator !== 'undefined' && navigator.onLine === false
    if (offline) {
      throw new RouteChunkError(
        route,
        'offline',
        'This part of SpendWise is not stored on this device and you are offline.',
      )
    }

    if (hasReloadAttempted(route)) {
      throw new RouteChunkError(
        route,
        'stale',
        'This application version has changed and the page needs to be reloaded.',
      )
    }

    writeMarker(route)
    ;(options.reload ?? reloadApp)()
    // The page is going away: stay pending instead of rendering a half-built
    // route while the navigation runs.
    return await new Promise<never>(() => {})
  }
}
