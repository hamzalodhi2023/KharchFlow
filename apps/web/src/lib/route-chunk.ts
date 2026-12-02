/**
 * Loading a lazily split route chunk can fail for four different reasons, and
 * the recovery for each is different:
 *
 *   offline      — the browser is offline and the service worker has no copy of
 *                  the chunk (it was never visited while online). Reloading
 *                  cannot help; retrying after reconnecting can.
 *
 *   stale        — the server is reachable and is serving a *different build*
 *                  than the page in this tab. One reload fetches the current
 *                  HTML and its chunks.
 *
 *   unreachable  — the network or the host is down, so the page cannot even
 *                  read the live build id. This also covers a deleted Vercel
 *                  deployment, where every asset is a 404. Reloading would just
 *                  fail again, so no reload is attempted.
 *
 *   unavailable  — the server is reachable and serving the *same* build, but
 *                  this particular chunk cannot be fetched. Reloading would
 *                  change nothing, so the user gets a clear screen with Retry.
 *
 * The automatic reload is therefore gated on a real build comparison, never on
 * "the import failed". It is also recorded in `sessionStorage` for one minute,
 * so a broken deployment can never produce a reload loop; anything other than a
 * confirmed newer build settles on the recovery screen.
 */

const RELOAD_MARKER_KEY = 'spendwise:chunk-reload'

/** How long one automatic reload attempt is remembered for. */
const RELOAD_TTL_MS = 60_000

/** How long to wait for the live build id before calling the host unreachable. */
const BUILD_ID_TIMEOUT_MS = 4_000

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

export type RouteChunkFailure = 'offline' | 'stale' | 'unreachable' | 'unavailable'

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

/** This bundle's id; `development` when the define is absent (vitest, dev). */
export function currentBuildId(): string {
  try {
    return typeof __SPENDWISE_BUILD_ID__ === 'string' ? __SPENDWISE_BUILD_ID__ : 'development'
  } catch {
    return 'development'
  }
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

/**
 * What the server says about its build. `unreachable` covers a dead host, a
 * deleted deployment and any HTTP error; `missing` means the host answered but
 * this deployment predates `build-id.json` (or the response is not the file).
 */
type ServerBuild = { kind: 'ok'; id: string } | { kind: 'missing' } | { kind: 'unreachable' }

async function fetchServerBuildId(): Promise<ServerBuild> {
  if (typeof fetch !== 'function') return { kind: 'unreachable' }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), BUILD_ID_TIMEOUT_MS)
  try {
    const response = await fetch('/build-id.json', {
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!response.ok) return { kind: 'unreachable' }

    let data: unknown
    try {
      data = await response.json()
    } catch {
      // A single-page rewrite can answer with index.html here.
      return { kind: 'missing' }
    }
    const id = (data as { id?: unknown } | null)?.id
    return typeof id === 'string' && id.length > 0 ? { kind: 'ok', id } : { kind: 'missing' }
  } catch {
    return { kind: 'unreachable' }
  } finally {
    clearTimeout(timer)
  }
}

/** Read the marker; unavailable storage counts as "already reloaded". */
function readMarker(): number | null {
  try {
    const raw = window.sessionStorage.getItem(RELOAD_MARKER_KEY)
    if (raw === null) return null
    const at = Number(raw)
    if (!Number.isFinite(at)) return null
    if (Date.now() - at > RELOAD_TTL_MS) {
      window.sessionStorage.removeItem(RELOAD_MARKER_KEY)
      return null
    }
    return at
  } catch {
    // Storage is blocked (private mode, iframe policy): assume an attempt was
    // already made so a broken guard can never cause a reload loop.
    return Date.now()
  }
}

/** True when this tab already consumed its one automatic reload this minute. */
export function hasReloadAttempted(): boolean {
  return readMarker() !== null
}

function writeMarker(): void {
  try {
    window.sessionStorage.setItem(RELOAD_MARKER_KEY, String(Date.now()))
  } catch {
    // Without storage the guard cannot be persisted across the reload; the
    // build-id comparison above still prevents reloading on a live same build.
  }
}

/** Forget the attempt so a manual "Try again" may reload once more. */
export function clearReloadAttempt(): void {
  try {
    window.sessionStorage.removeItem(RELOAD_MARKER_KEY)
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

/** Turn any chunk failure that escaped `loadRouteChunk` into a typed error. */
export function asRouteChunkError(error: unknown, route = 'unknown'): RouteChunkError | null {
  if (error instanceof RouteChunkError) return error
  if (!isChunkLoadFailure(error)) return null
  const message = error instanceof Error ? error.message : 'A page file could not be loaded.'
  return new RouteChunkError(route, isOffline() ? 'offline' : 'unavailable', message)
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

    if (isOffline()) {
      throw new RouteChunkError(
        route,
        'offline',
        'This part of KharchFlow is not stored on this device and you are offline.',
      )
    }

    const serverBuild = await fetchServerBuildId()
    if (serverBuild.kind === 'unreachable') {
      throw new RouteChunkError(
        route,
        'unreachable',
        'KharchFlow could not reach the server to load this page.',
      )
    }

    if (serverBuild.kind === 'missing' || serverBuild.id === currentBuildId()) {
      throw new RouteChunkError(
        route,
        'unavailable',
        'This page file is missing from the version KharchFlow is serving.',
      )
    }

    if (hasReloadAttempted()) {
      throw new RouteChunkError(
        route,
        'stale',
        'A newer version of KharchFlow is available; this tab is still running the previous one.',
      )
    }

    writeMarker()
    ;(options.reload ?? reloadApp)()
    // The page is going away: stay pending instead of rendering a half-built
    // route while the navigation runs.
    return await new Promise<never>(() => {})
  }
}
