/*
 * SpendWise service worker.
 *
 * This file is a template: `apps/web/service-worker/plugin.ts` fills in the
 * cache version and the precache list below with the real build output and
 * writes the result to `dist/sw.js`. The list therefore contains the hashed
 * JavaScript and CSS of *this* build, which is what makes every route —
 * including ones never visited while online — available offline.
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
 */
const PRIVATE_PREFIXES = ['/rest/', '/auth/', '/storage/', '/functions/', '/realtime/']

const DOCUMENT_ENTRIES = new Set(['/', '/index.html'])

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
      throw new Error(`SpendWise could not precache the application shell (${url}).`)
    }
  }

  await self.skipWaiting()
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
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('spendwise-static-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event

  // Mutations, uploads and anything non-GET are none of our business.
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Supabase, Google Fonts and every other third party: leave them alone.
  if (url.origin !== self.location.origin) return
  if (PRIVATE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstShell(request))
    return
  }

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirstAsset(url))
  }
})

function isStaticAsset(url) {
  return STATIC_FILES.has(url.pathname) || STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
}

/** Fresh HTML whenever the network is up, cached shell as the offline fallback. */
async function networkFirstShell(request) {
  const cache = await caches.open(CACHE_NAME)
  try {
    // `no-cache` revalidates with the server so a new deployment is picked up
    // even when the HTTP cache still holds the previous index.html.
    const response = await fetch(request, { cache: 'no-cache' })
    if (response.ok) {
      if (!response.redirected) {
        // Only the public document is stored — never the route's data.
        await cache.put('/index.html', response.clone())
      }
      return response
    }
    // The network answered but the server could not (502/503/504): treat it
    // like being offline rather than handing the error page to the app.
    return (await cache.match('/index.html')) || (await cache.match('/')) || response
  } catch {
    const cached = (await cache.match('/index.html')) || (await cache.match('/'))
    if (cached) return cached
    return new Response('SpendWise is offline and the app shell has not been cached yet.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
}

/**
 * Hashed build output: cache first, then network, then remember the result.
 *
 * Two failure modes are answered with a real (non-2xx) response instead of an
 * rejected `respondWith`, so a missing chunk surfaces as a failed dynamic
 * import the application can recover from:
 *   - the SPA rewrite serving index.html for a file that no longer exists
 *   - the network being unreachable with nothing cached
 */
async function cacheFirstAsset(url) {
  const cache = await caches.open(CACHE_NAME)
  const cached = await cache.match(url.pathname)
  if (cached) return cached

  let response
  try {
    response = await fetch(url.href)
  } catch {
    return new Response('SpendWise is offline and this file is not cached.', {
      status: 503,
      statusText: 'Service Unavailable',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }

  const contentType = response.headers.get('content-type') || ''
  const htmlInDisguise = response.ok && /text\/html/i.test(contentType)
  if (htmlInDisguise && url.pathname.startsWith('/assets/')) {
    // The single-page rewrite answers for a removed chunk. Never store HTML
    // under a .js name, and fail the import explicitly.
    return new Response('Not found', { status: 404, statusText: 'Not Found' })
  }

  if (response.ok && response.type === 'basic') {
    await cache.put(url.pathname, response.clone())
  }
  return response
}
