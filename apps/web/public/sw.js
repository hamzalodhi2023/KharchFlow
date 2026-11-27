/*
 * SpendWise service worker.
 *
 * Scope of caching is deliberately narrow: the public app shell, the manifest,
 * the icons and the hashed build assets under /assets/. Nothing else is ever
 * intercepted — in particular no Supabase request is, because every one of them
 * is cross-origin and therefore returned untouched below. Financial rows and
 * authenticated responses must never be written to disk, so there is no
 * runtime caching of API traffic and no background sync.
 *
 * Bump CACHE_NAME when the precache list or shell semantics change.
 */

const CACHE_NAME = 'spendwise-static-v2'

const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
]

/** Paths that are always cacheable static files. */
const STATIC_PREFIXES = ['/assets/', '/icons/']
const STATIC_FILES = new Set(['/favicon.svg', '/manifest.webmanifest'])

/**
 * Defence in depth. These live on the API origin, so the origin check already
 * skips them; the list keeps that true if the API is ever proxied same-origin.
 */
const PRIVATE_PREFIXES = ['/rest/', '/auth/', '/storage/', '/functions/', '/realtime/']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  )
})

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
    const response = await fetch(request)
    if (response.ok && !response.redirected) {
      // Only the public document is stored — never the route's data.
      await cache.put('/index.html', response.clone())
    }
    return response
  } catch {
    const cached = await cache.match('/index.html')
    if (cached) return cached
    return new Response('SpendWise is offline and the app shell has not been cached yet.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
}

/** Hashed build output: cache first, then network, then remember the result. */
async function cacheFirstAsset(url) {
  const cache = await caches.open(CACHE_NAME)
  const cached = await cache.match(url.pathname)
  if (cached) return cached

  const response = await fetch(url.href)
  if (response.ok && response.type === 'basic') {
    await cache.put(url.pathname, response.clone())
  }
  return response
}
