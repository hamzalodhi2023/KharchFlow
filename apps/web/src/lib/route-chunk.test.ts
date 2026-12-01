import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearReloadAttempt,
  hasReloadAttempted,
  loadRouteChunk,
  RouteChunkError,
} from './route-chunk'

const chunkFailure = () =>
  new TypeError(
    'Failed to fetch dynamically imported module: http://localhost:4180/assets/sign-in-page-abc123.js',
  )

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, json: async () => body } as Response
}

function setOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online })
}

beforeEach(() => {
  window.sessionStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.sessionStorage.clear()
  setOnline(true)
})

describe('loadRouteChunk', () => {
  it('returns the module without touching the network', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    await expect(loadRouteChunk('sign-in', async () => ({ default: 'page' }))).resolves.toEqual({
      default: 'page',
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('rethrows errors that are not chunk failures', async () => {
    const bug = new Error('Cannot read properties of undefined')
    await expect(loadRouteChunk('dashboard', async () => Promise.reject(bug))).rejects.toBe(bug)
  })

  it('reports offline without reloading or probing the network', async () => {
    setOnline(false)
    const reload = vi.fn()
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    await expect(
      loadRouteChunk('transactions', async () => Promise.reject(chunkFailure()), { reload }),
    ).rejects.toMatchObject({ name: 'RouteChunkError', reason: 'offline' })

    expect(reload).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(hasReloadAttempted()).toBe(false)
  })

  it('reports a host that cannot be reached without reloading', async () => {
    const reload = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(
      loadRouteChunk('analytics', async () => Promise.reject(chunkFailure()), { reload }),
    ).rejects.toMatchObject({ reason: 'unreachable' })
    expect(reload).not.toHaveBeenCalled()
  })

  it('treats a missing build-id endpoint (deleted deployment) as unreachable', async () => {
    const reload = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, false)))

    await expect(
      loadRouteChunk('budgets', async () => Promise.reject(chunkFailure()), { reload }),
    ).rejects.toMatchObject({ reason: 'unreachable' })
    expect(reload).not.toHaveBeenCalled()
  })

  it('treats an HTML answer from an older deployment as a same-build failure', async () => {
    const reload = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => {
          throw new SyntaxError('Unexpected token <')
        },
      } as unknown as Response),
    )

    await expect(
      loadRouteChunk('reports', async () => Promise.reject(chunkFailure()), { reload }),
    ).rejects.toMatchObject({ reason: 'unavailable' })
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload when the server serves the same build', async () => {
    const reload = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ id: 'development' })))

    await expect(
      loadRouteChunk('accounts', async () => Promise.reject(chunkFailure()), { reload }),
    ).rejects.toMatchObject({ reason: 'unavailable' })
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads exactly once when a newer build is available, then shows the stale screen', async () => {
    const reload = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ id: 'newer-build' })))

    const first = loadRouteChunk('sign-in', async () => Promise.reject(chunkFailure()), { reload })

    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(hasReloadAttempted()).toBe(true)

    const second = loadRouteChunk('sign-in', async () => Promise.reject(chunkFailure()), { reload })
    await expect(second).rejects.toBeInstanceOf(RouteChunkError)
    await expect(second).rejects.toMatchObject({ reason: 'stale' })
    expect(reload).toHaveBeenCalledTimes(1)

    // Both calls stay pending instead of rendering a half-built route.
    void first.catch(() => {})
  })

  it('allows a manual retry to reload again', async () => {
    const reload = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ id: 'newer-build' })))

    void loadRouteChunk('sign-in', async () => Promise.reject(chunkFailure()), { reload }).catch(
      () => {},
    )
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1))

    clearReloadAttempt()
    void loadRouteChunk('budgets', async () => Promise.reject(chunkFailure()), { reload }).catch(
      () => {},
    )
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(2))
  })
})
