// PlanetUP service worker — weak-device optimization P3.
// Strategy:
//   - API requests: network-first, fall back to cached response (offline support).
//   - Navigations: network-first, fall back to cached app shell.
//   - Static assets: stale-while-revalidate.
const CACHE = 'planetup-v1'
const MANIFEST_URL = '/api/content?view=manifest'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(['/']))
      .catch(() => {}),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // API: network-first, fall back to cache so the site works offline.
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(request, copy))
          return res
        })
        .catch(() => caches.match(request).then((r) => r || caches.match(MANIFEST_URL))),
    )
    return
  }

  // Navigations: network-first, fall back to cached app shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('/index.html', copy))
          return res
        })
        .catch(() => caches.match('/index.html')),
    )
    return
  }

  // Static assets: stale-while-revalidate. IMPORTANT: always resolve to a
  // Response (never a rejected promise) so a failed fetch (404 image, offline)
  // cannot throw "Failed to convert value to 'Response'" and kill the SW.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached
      return fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(request, copy))
          return res
        })
        .catch(() => new Response('', { status: 504, statusText: 'offline' }))
    }),
  )
})
