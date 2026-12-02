/*
 * KharchFlow service worker.
 *
 * This file is a template: `apps/web/service-worker/plugin.ts` fills in the
 * cache version and the precache list below with the real build output and
 * writes the result to `dist/sw.js`. The list therefore contains the hashed
 * JavaScript and CSS of *this* build, which is what makes every route —
 * including ones never visited while online — available offline.
 *
 * Two rules keep a deployment from breaking a tab that is already open:
 *
 *   1. A new build installs into its own cache and never deletes the previous
 *      build's cache immediately. Assets are looked up across every KharchFlow
 *      cache, so an old tab requesting an old hashed chunk still finds it.
 *      Old caches are pruned only after a grace period, keeping at most two.
 *   2. Navigations always get the freshest HTML the network can provide and
 *      fall back to the cached shell, including when the server answers with
 *      an HTTP error rather than throwing.
 *
 *   3. Every cache operation is optional. If storage is blocked, full or
 *      corrupt, the request is still served from the network; a thrown cache
 *      error must never reject a response the browser could have used.
 *
 * Scope of caching is deliberately narrow: the public app shell, the manifest,
 * the icons and the same-origin files under /assets/. Nothing else is ever
 * intercepted — in particular no Supabase request, because every one of them is
 * cross-origin and therefore returned untouched below. Financial rows and
 * authenticated responses must never be written to disk, so there is no runtime
 * caching of API traffic and no background sync.
 */

const CACHE_NAME = '__SW_CACHE_NAME__'

/** Every file this build needs, generated at build time. */
const PRECACHE = __SW_PRECACHE__

/** Without these the application cannot boot, so installation must fail. */
const REQUIRED_ENTRIES = ['/', '/index.html']

/** Paths that are always cacheable static files. */
const STATIC_PREFIXES = ['/assets/', '/icons/']
const STATIC_FILES = new Set(['/favicon.svg', '/manifest.webmanifest'])

/**
 * Defence in depth. These live on the API origin, so the origin check already
 * skips them; the list keeps that true if the API is ever proxied same-origin.
 * It is only consulted for non-navigation requests: the SPA route
 * `/auth/callback` is a document and must still receive the app shell.
 */
const PRIVATE_PREFIXES = ['/rest/', '/auth/', '/storage/', '/functions/', '/realtime/']

const DOCUMENT_ENTRIES = new Set(['/', '/index.html'])

/** Cache bookkeeping. Each build records when it was installed. */
const CACHE_PREFIX = 'spendwise-static-'
const META_PATH = '/__spendwise-cache-meta'
const CACHE_GRACE_MS = 7 * 24 * 60 * 60 * 1000
const MAX_OLD_CACHES = 2

function isDocument(pathname) {
  return DOCUMENT_ENTRIES.has(pathname)
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache())
})

async function precache() {
  const cache = await caches.open(CACHE_NAME)

  // One missing file must not block the whole update: everything that can be
  // stored is stored, and the required shell decides whether installation
  // succeeds.
  await Promise.allSettled(PRECACHE.map((url) => addEntry(cache, url)))

  for (const url of REQUIRED_ENTRIES) {
    if (!(await cache.match(url))) {
      throw new Error(`KharchFlow could not precache the application shell (${url}).`)
    }
  }

  await cache.put(META_PATH, metaResponse({ createdAt: Date.now() }))
  await self.skipWaiting()
}

function metaResponse(value) {
  return new Response(JSON.stringify(value), {
    headers: { 'Content-Type': 'application/json' },
  })
}

async function addEntry(cache, url) {
  // Documents are revalidated so an older HTML never gets baked into the cache;
  // hashed assets are immutable.
  const request = isDocument(url) ? new Request(url, { cache: 'no-cache' }) : url
  const response = await fetch(request)
  if (!response.ok) throw new Error(`Precache failed for ${url} (${response.status}).`)
  await cache.put(url, response)
}

self.addEventListener('activate', (event) => {
  // Cleanup is an optimisation: a full disk must never stop this build from
  // taking control, so failures only skip the pruning.
  event.waitUntil(
    pruneOldCaches()
      .catch(() => {})
      .then(() => self.clients.claim()),
  )
})

/**
 * Delete only caches that are genuinely stale: keep this build plus up to two
 * previous builds for a week. A tab opened before the update keeps working
 * because its chunks are still on disk.
 */
async function pruneOldCaches() {
  const keys = await caches.keys()
  const old = keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)

  const entries = await Promise.all(
    old.map(async (name) => {
      const cache = await caches.open(name)
      const meta = await cache.match(META_PATH)
      let createdAt = null
      if (meta) {
        try {
          createdAt = Number((await meta.json()).createdAt) || null
        } catch {
          createdAt = null
        }
      }
      if (!createdAt) {
        // A cache written before metadata existed: start its grace period now
        // instead of deleting assets a live tab may still need.
        createdAt = Date.now()
        await cache.put(META_PATH, metaResponse({ createdAt })).catch(() => {})
      }
      return { name, createdAt }
    }),
  )

  entries.sort((a, b) => b.createdAt - a.createdAt)
  const keep = new Set(
    entries
      .filter((entry, index) => index < MAX_OLD_CACHES && Date.now() - entry.createdAt < CACHE_GRACE_MS)
      .map((entry) => entry.name),
  )

  await Promise.all(
    entries.filter((entry) => !keep.has(entry.name)).map((entry) => caches.delete(entry.name)),
  )
}

self.addEventListener('fetch', (event) => {
  const { request } = event

  // Mutations, uploads and anything non-GET are none of our business.
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Supabase, Google Fonts and every other third party: leave them alone.
  if (url.origin !== self.location.origin) return

  // Navigations first: an app route such as /auth/callback shares a prefix with
  // the API paths below and must still receive the cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      // The handler already tolerates failure; this is a final guarantee that
      // an unexpected bug still yields the shell instead of a network error.
      networkFirstShell(request).catch(async () => (await matchCached('/index.html')) || offlinePage()),
    )
    return
  }

  if (PRIVATE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return

  if (isStaticAsset(url)) {
    // Never let an exception inside the cache path reject the response: a
    // thrown service worker turns a perfectly good network asset into a failed
    // script load. The last resort retries the network directly.
    event.respondWith(cacheFirstAsset(url).catch(() => lastResortAsset(url)))
  }
})

function isStaticAsset(url) {
  return STATIC_FILES.has(url.pathname) || STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
}

/** Fresh HTML whenever the network is up, cached shell as the offline fallback. */
async function networkFirstShell(request) {
  try {
    // `no-cache` revalidates with the server so a new deployment is picked up
    // even when the HTTP cache still holds the previous index.html.
    const response = await fetch(request, { cache: 'no-cache' })
    if (response.ok) {
      if (!response.redirected) {
        // Only the public document is stored — never the route's data. A
        // failed write must not discard the fresh page we already have.
        try {
          await rememberAsset('/index.html', response.clone())
        } catch {
          // Storage full or read-only: keep serving the network document.
        }
      }
      return response
    }
    // The network answered but the server could not (404/502/503/504): treat it
    // like being offline rather than handing the error page to the app.
    return (await matchCached('/index.html')) || response
  } catch {
    return (await matchCached('/index.html')) || offlinePage()
  }
}

/**
 * Cache access that can never throw.
 *
 * Opening storage may fail (storage blocked or evicted) and match/put may
 * reject (quota exceeded, a corrupt entry). None of those is a reason to fail a
 * request the network can still satisfy.
 */
async function openAppCache() {
  try {
    return await caches.open(CACHE_NAME)
  } catch {
    return null
  }
}

/** This build's cache first, then every retained build. Never throws. */
async function matchCached(key) {
  const cache = await openAppCache()
  if (cache) {
    try {
      const hit = await cache.match(key)
      if (hit) return hit
    } catch {
      // Fall through to the other caches, then to the network.
    }
  }
  try {
    return (await caches.match(key)) || null
  } catch {
    return null
  }
}

/** Best-effort write; a full or read-only cache must not affect the response. */
async function rememberAsset(key, response) {
  const cache = await openAppCache()
  if (!cache) return
  try {
    await cache.put(key, response)
  } catch {
    // Quota exceeded, storage evicted or writes blocked: the caller still has
    // a valid network response to return.
  }
}

/** First visit, offline: say so plainly instead of showing a browser error. */
function offlinePage() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>KharchFlow is offline</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f5f8f6;color:#0b1f18;font:16px/1.6 system-ui,sans-serif;padding:24px}
main{max-width:26rem;text-align:center}h1{font-size:1.15rem;margin:0 0 .5rem}p{margin:0;color:#42564d}</style>
</head><body><main><h1>KharchFlow is offline</h1>
<p>This device has not stored the app yet. Reconnect once to download it; nothing on this device has been changed.</p>
</main></body></html>`
  return new Response(html, {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}

/**
 * Hashed build output: cache first (this build, then any retained build), then
 * network, then remember the result.
 *
 * Two failure modes are answered with a real (non-2xx) response instead of a
 * rejected `respondWith`, so a missing chunk surfaces as a failed dynamic
 * import the application can recover from:
 *   - the SPA rewrite serving index.html for a file that no longer exists
 *   - the network being unreachable with nothing cached
 */
async function cacheFirstAsset(url) {
  // A tab opened before an update may ask for a chunk from a previous build,
  // which now lives only in a retained cache.
  const cached = await matchCached(url.pathname)
  // A response poisoned with the SPA shell must never be handed to a script or
  // stylesheet request; fall through and try the network instead.
  if (cached && !(url.pathname.startsWith('/assets/') && isHtmlResponse(cached))) return cached

  let response
  try {
    response = await fetch(url.href)
  } catch {
    return assetUnavailable()
  }

  const htmlInDisguise = response.ok && isHtmlResponse(response)
  if (htmlInDisguise && url.pathname.startsWith('/assets/')) {
    // The single-page rewrite answers for a removed chunk. Never store HTML
    // under a .js name, and fail the import explicitly.
    return notFound()
  }

  if (response.ok && response.type === 'basic') {
    try {
      await rememberAsset(url.pathname, response.clone())
    } catch {
      // `clone()` failed or the write hit the quota: the network copy below is
      // still valid, so the request must succeed.
    }
  }
  return response
}

function isHtmlResponse(response) {
  return /text\/html/i.test(response.headers.get('content-type') || '')
}

/** Plain, non-HTML failure for an asset that is neither cached nor reachable. */
function assetUnavailable() {
  return new Response('KharchFlow is offline and this file is not cached.', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

function notFound() {
  return new Response('Not found', {
    status: 404,
    statusText: 'Not Found',
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

/**
 * Final guard for a static asset. Reaches this only when cache handling itself
 * failed unexpectedly; the network answer (if any) must still reach the page.
 */
async function lastResortAsset(url) {
  try {
    const response = await fetch(url.href)
    if (response.ok && url.pathname.startsWith('/assets/') && isHtmlResponse(response)) {
      return notFound()
    }
    return response
  } catch {
    return assetUnavailable()
  }
}
