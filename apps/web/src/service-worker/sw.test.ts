import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * The service worker is a plain script executed by the browser, so these tests
 * run the real template with the build placeholders filled in and a fake
 * CacheStorage/fetch. That keeps the regressions they cover (a cache failure
 * must never reject a valid network response, and an SPA rewrite must never be
 * handed to the browser as JavaScript) tied to the code that ships.
 */

// Vitest runs with `apps/web` as its root.
const template = readFileSync(resolve(process.cwd(), 'service-worker/sw.js'), 'utf8')

const ASSET = '/assets/index-BYj8Ssfr.js'

function basic(body: BodyInit, init: ResponseInit = {}): Response {
  const response = new Response(body, init)
  Object.defineProperty(response, 'type', { value: 'basic' })
  return response
}

function js(body = 'console.log(1)'): Response {
  return basic(body, { headers: { 'content-type': 'application/javascript; charset=utf-8' } })
}

function html(body = '<!doctype html><div id="root"></div>'): Response {
  return basic(body, { headers: { 'content-type': 'text/html; charset=utf-8' } })
}

class MockCache {
  readonly entries = new Map<string, Response>()
  failMatch = false
  failPut = false

  async match(key: string): Promise<Response | undefined> {
    if (this.failMatch) throw new Error('cache.match failed')
    return this.entries.get(key)?.clone()
  }

  async put(key: string, response: Response): Promise<void> {
    if (this.failPut) throw new Error('QuotaExceededError')
    this.entries.set(key, response)
  }
}

class MockCacheStorage {
  readonly caches = new Map<string, MockCache>()
  failOpen = false
  failMatch = false

  async open(name: string): Promise<MockCache> {
    if (this.failOpen) throw new Error('caches.open failed')
    let cache = this.caches.get(name)
    if (!cache) {
      cache = new MockCache()
      this.caches.set(name, cache)
    }
    return cache
  }

  async match(key: string): Promise<Response | undefined> {
    if (this.failMatch) throw new Error('caches.match failed')
    for (const cache of this.caches.values()) {
      const hit = await cache.match(key)
      if (hit) return hit
    }
    return undefined
  }

  async keys(): Promise<string[]> {
    return [...this.caches.keys()]
  }

  async delete(name: string): Promise<boolean> {
    return this.caches.delete(name)
  }
}

interface FetchEventLike {
  request: { method: string; url: string; mode: string }
  respondWith: (promise: Promise<Response>) => void
}

type FetchHandler = (event: FetchEventLike) => void

type WorkerHarness = FetchHandler & {
  listeners: Map<string, (event: { waitUntil: (promise: Promise<unknown>) => void }) => void>
  skippedWaiting: () => boolean
  claimedClients: () => boolean
}

function loadWorker(
  storage: MockCacheStorage,
  fetchImpl: (input: unknown) => Promise<Response>,
  { precache = [] }: { precache?: string[] } = {},
): WorkerHarness {
  const listeners = new Map<string, (event: { waitUntil: (promise: Promise<unknown>) => void }) => void>()
  let skipped = false
  let claimed = false
  const self = {
    location: { origin: 'https://app.test' },
    addEventListener: (type: string, listener: (event: never) => void) => {
      listeners.set(type, listener as unknown as (event: { waitUntil: (promise: Promise<unknown>) => void }) => void)
    },
    skipWaiting: async () => {
      skipped = true
    },
    clients: {
      claim: async () => {
        claimed = true
      },
    },
  }

  const code = template
    .replace('__SW_CACHE_NAME__', 'spendwise-static-v4-test')
    .replace('__SW_PRECACHE__', JSON.stringify(precache))

  // Workers resolve relative request URLs against their own location; Node's
  // Request does not, so give the evaluated script a resolving subclass.
  class WorkerRequest extends Request {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(typeof input === 'string' ? new URL(input, 'https://app.test') : input, init)
    }
  }

  // Same global names the worker sees in the browser.
  const run = new Function('self', 'caches', 'fetch', 'Response', 'Request', 'Headers', 'URL', code)
  run(self, storage, fetchImpl, Response, WorkerRequest, Headers, URL)

  const handler = listeners.get('fetch') as FetchHandler | undefined
  if (!handler) throw new Error('service worker did not register a fetch handler')

  const harness = handler as WorkerHarness
  harness.listeners = listeners
  harness.skippedWaiting = () => skipped
  harness.claimedClients = () => claimed
  return harness
}

function runLifecycle(
  worker: WorkerHarness,
  type: 'install' | 'activate',
): Promise<unknown> {
  const listener = worker.listeners.get(type)
  if (!listener) throw new Error(`service worker did not register ${type}`)
  let promise: Promise<unknown> | undefined
  listener({ waitUntil: (value) => { promise = value } })
  if (!promise) throw new Error(`${type} did not call waitUntil`)
  return promise
}

function dispatch(
  handler: FetchHandler,
  path: string,
  { mode = 'cors', origin = 'https://app.test' }: { mode?: string; origin?: string } = {},
): Promise<Response> | null {
  let promise: Promise<Response> | undefined
  handler({
    request: { method: 'GET', url: `${origin}${path}`, mode },
    respondWith: (value) => {
      promise = value
    },
  })
  return promise ?? null
}

describe('service worker asset responses', () => {
  it('serves a cache miss from the network and remembers it', async () => {
    const storage = new MockCacheStorage()
    const handler = loadWorker(storage, async () => js())
    const response = (await dispatch(handler, ASSET))!

    expect(response.status).toBe(200)
    await expect(response.text()).resolves.toBe('console.log(1)')
    expect(storage.caches.get('spendwise-static-v4-test')?.entries.get(ASSET)).toBeDefined()
  })

  it('returns the network 404 instead of an HTML fallback', async () => {
    const storage = new MockCacheStorage()
    const handler = loadWorker(storage, async () => new Response('missing', { status: 404 }))
    const response = (await dispatch(handler, '/assets/missing.js'))!

    expect(response.status).toBe(404)
    expect(response.headers.get('content-type') ?? '').not.toContain('text/html')
  })

  it('rejects the single-page rewrite for a JavaScript asset', async () => {
    const storage = new MockCacheStorage()
    const handler = loadWorker(storage, async () => html())
    const response = (await dispatch(handler, '/assets/removed.js'))!

    expect(response.status).toBe(404)
    expect(await response.text()).toBe('Not found')
    expect(storage.caches.get('spendwise-static-v4-test')?.entries.get('/assets/removed.js')).toBeUndefined()
  })

  it('rejects the single-page rewrite for a CSS asset', async () => {
    const storage = new MockCacheStorage()
    const handler = loadWorker(storage, async () => html())
    const response = (await dispatch(handler, '/assets/index.css'))!

    expect(response.status).toBe(404)
    expect(await response.text()).toBe('Not found')
  })

  it('does not cache failed responses', async () => {
    const storage = new MockCacheStorage()
    const handler = loadWorker(storage, async () => new Response('boom', { status: 500 }))
    const response = (await dispatch(handler, ASSET))!

    expect(response.status).toBe(500)
    expect(storage.caches.get('spendwise-static-v4-test')?.entries.get(ASSET)).toBeUndefined()
  })
})

describe('service worker cache failures', () => {
  it('still serves a network asset when the cache cannot be opened', async () => {
    const storage = new MockCacheStorage()
    storage.failOpen = true
    const handler = loadWorker(storage, async () => js())

    const response = (await dispatch(handler, ASSET))!
    expect(response.status).toBe(200)
    await expect(response.text()).resolves.toBe('console.log(1)')
  })

  it('still serves a network asset when cache.match throws', async () => {
    const storage = new MockCacheStorage()
    const cache = await storage.open('spendwise-static-v4-test')
    cache.failMatch = true
    const handler = loadWorker(storage, async () => js())

    const response = (await dispatch(handler, ASSET))!
    expect(response.status).toBe(200)
  })

  it('still serves a network asset when caches.match throws', async () => {
    const storage = new MockCacheStorage()
    storage.failMatch = true
    const handler = loadWorker(storage, async () => js())

    const response = (await dispatch(handler, ASSET))!
    expect(response.status).toBe(200)
  })

  it('still serves a network asset when writing to the cache fails', async () => {
    const storage = new MockCacheStorage()
    const cache = await storage.open('spendwise-static-v4-test')
    cache.failPut = true
    const handler = loadWorker(storage, async () => js())

    const response = (await dispatch(handler, ASSET))!
    expect(response.status).toBe(200)
    await expect(response.text()).resolves.toBe('console.log(1)')
  })
})

describe('service worker offline behaviour', () => {
  it('returns a cached asset from a retained previous build', async () => {
    const storage = new MockCacheStorage()
    const old = await storage.open('spendwise-static-v4-previous')
    old.entries.set('/assets/old-chunk.js', js('old build'))
    const handler = loadWorker(storage, async () => {
      throw new TypeError('Failed to fetch')
    })

    const response = (await dispatch(handler, '/assets/old-chunk.js'))!
    expect(response.status).toBe(200)
    await expect(response.text()).resolves.toBe('old build')
  })

  it('answers a cache miss offline with plain text, never HTML', async () => {
    const storage = new MockCacheStorage()
    const handler = loadWorker(storage, async () => {
      throw new TypeError('Failed to fetch')
    })

    const response = (await dispatch(handler, ASSET))!
    expect(response.status).toBe(503)
    expect(response.headers.get('content-type')).toContain('text/plain')
    const body = await response.text()
    expect(body).not.toContain('<!doctype html')
  })

  it('does not try to satisfy an offline asset from the cached shell', async () => {
    const storage = new MockCacheStorage()
    const cache = await storage.open('spendwise-static-v4-test')
    cache.entries.set('/index.html', html())
    const handler = loadWorker(storage, async () => {
      throw new TypeError('Failed to fetch')
    })

    const response = (await dispatch(handler, ASSET))!
    expect(response.status).toBe(503)
    expect(await response.text()).not.toContain('<div id="root">')
  })
})

describe('service worker navigations', () => {
  it('returns the cached shell when the network fails', async () => {
    const storage = new MockCacheStorage()
    const cache = await storage.open('spendwise-static-v4-test')
    cache.entries.set('/index.html', html('cached shell'))
    const handler = loadWorker(storage, async () => {
      throw new TypeError('Failed to fetch')
    })

    const response = (await dispatch(handler, '/dashboard', { mode: 'navigate' }))!
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('cached shell')
  })

  it('keeps a fresh network shell when caching it fails', async () => {
    const storage = new MockCacheStorage()
    const cache = await storage.open('spendwise-static-v4-test')
    cache.failPut = true
    const handler = loadWorker(storage, async () => html('fresh shell'))

    const response = (await dispatch(handler, '/dashboard', { mode: 'navigate' }))!
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('fresh shell')
  })

  it('keeps a fresh network shell when the cache cannot be opened', async () => {
    const storage = new MockCacheStorage()
    storage.failOpen = true
    const handler = loadWorker(storage, async () => html('fresh shell'))

    const response = (await dispatch(handler, '/dashboard', { mode: 'navigate' }))!
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('fresh shell')
  })
})

describe('service worker installation', () => {
  it('precaches the build and takes control immediately', async () => {
    const storage = new MockCacheStorage()
    const worker = loadWorker(
      storage,
      async (input) => {
        const path = new URL(input instanceof Request ? input.url : String(input), 'https://app.test').pathname
        return path.endsWith('.js') ? js() : html()
      },
      { precache: ['/', '/index.html', ASSET] },
    )

    await runLifecycle(worker, 'install')

    const cache = storage.caches.get('spendwise-static-v4-test')
    expect(cache?.entries.has('/index.html')).toBe(true)
    expect(cache?.entries.has(ASSET)).toBe(true)
    expect(worker.skippedWaiting()).toBe(true)
  })

  it('fails installation when the application shell cannot be precached', async () => {
    const storage = new MockCacheStorage()
    const worker = loadWorker(storage, async () => new Response('missing', { status: 404 }), {
      precache: ['/', '/index.html'],
    })

    await expect(runLifecycle(worker, 'install')).rejects.toThrow(/application shell/)
  })

  it('still installs when one optional asset is missing', async () => {
    const storage = new MockCacheStorage()
    const worker = loadWorker(
      storage,
      async (input) => {
        const path = new URL(input instanceof Request ? input.url : String(input), 'https://app.test').pathname
        if (path === '/assets/missing.js') return new Response('missing', { status: 404 })
        return path.endsWith('.js') ? js() : html()
      },
      { precache: ['/', '/index.html', '/assets/missing.js'] },
    )

    await expect(runLifecycle(worker, 'install')).resolves.toBeUndefined()
    expect(storage.caches.get('spendwise-static-v4-test')?.entries.has('/index.html')).toBe(true)
  })
})

describe('cache retention across deployments', () => {
  it('keeps the current build and the two most recent previous builds', async () => {
    const storage = new MockCacheStorage()
    const now = Date.now()
    await storage.open('spendwise-static-v4-test')

    const addOldBuild = async (name: string, ageMs: number) => {
      const cache = await storage.open(name)
      cache.entries.set(
        '/__spendwise-cache-meta',
        new Response(JSON.stringify({ createdAt: now - ageMs }), {
          headers: { 'content-type': 'application/json' },
        }),
      )
      cache.entries.set('/assets/old.js', js(name))
    }

    await addOldBuild('spendwise-static-v4-a', 60 * 60 * 1000)
    await addOldBuild('spendwise-static-v4-b', 2 * 60 * 60 * 1000)
    await addOldBuild('spendwise-static-v4-c', 3 * 60 * 60 * 1000)
    await addOldBuild('spendwise-static-v4-expired', 8 * 24 * 60 * 60 * 1000)
    await storage.open('other-app-cache')

    const worker = loadWorker(storage, async () => js())
    await runLifecycle(worker, 'activate')

    const names = await storage.keys()
    expect(names).toContain('spendwise-static-v4-test')
    expect(names).toContain('spendwise-static-v4-a')
    expect(names).toContain('spendwise-static-v4-b')
    expect(names).not.toContain('spendwise-static-v4-c')
    expect(names).not.toContain('spendwise-static-v4-expired')
    expect(names).toContain('other-app-cache')
    expect(worker.claimedClients()).toBe(true)
  })
})

describe('service worker cached responses', () => {
  it('ignores an HTML shell cached under a JavaScript path', async () => {
    const storage = new MockCacheStorage()
    const cache = await storage.open('spendwise-static-v4-test')
    cache.entries.set(ASSET, html())
    const handler = loadWorker(storage, async () => js('fresh asset'))

    const response = (await dispatch(handler, ASSET))!
    expect(response.status).toBe(200)
    await expect(response.text()).resolves.toBe('fresh asset')
  })

  it('caches and serves icons', async () => {
    const storage = new MockCacheStorage()
    const handler = loadWorker(
      storage,
      async () => basic('png-bytes', { headers: { 'content-type': 'image/png' } }),
    )

    const first = (await dispatch(handler, '/icons/icon-192.png'))!
    expect(first.status).toBe(200)
    expect(storage.caches.get('spendwise-static-v4-test')?.entries.get('/icons/icon-192.png')).toBeDefined()

    const offline = loadWorker(storage, async () => {
      throw new TypeError('Failed to fetch')
    })
    const second = (await dispatch(offline, '/icons/icon-192.png'))!
    expect(second.status).toBe(200)
    await expect(second.text()).resolves.toBe('png-bytes')
  })
})

describe('service worker scope', () => {
  it('leaves API and cross-origin requests untouched', () => {
    const storage = new MockCacheStorage()
    const handler = loadWorker(storage, async () => js())

    expect(dispatch(handler, '/rest/v1/transactions')).toBeNull()
    expect(dispatch(handler, '/assets/app.js', { origin: 'https://api.example' })).toBeNull()
  })
})
