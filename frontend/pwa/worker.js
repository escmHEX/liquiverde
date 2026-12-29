/* global precache: readonly */

const worker = globalThis
const cachePrefix = 'liquiverde:app:'
const cacheName = cachePrefix + precache.revision
const assetPaths = new Set(precache.assets.map(({ path }) => path))
const htmlPath = '/index.html'
const fingerprintedAsset = /^\/assets\/.*-[A-Za-z0-9_-]{8}\.[^/]+$/

async function installApp() {
  // Validate the bytes before publishing a coherent cache, even if a release changes mid-install.
  const responses = await Promise.all(
    precache.assets.map(async ({ path, integrity }) => {
      const response = await worker.fetch(path, {
        integrity,
        cache: 'reload',
        credentials: 'omit',
        redirect: 'error',
      })
      if (
        !response.ok ||
        /\b(?:private|no-store)\b/i.test(response.headers.get('cache-control') ?? '') ||
        /\b(?:cookie|authorization)\b/i.test(response.headers.get('vary') ?? '')
      ) {
        throw new Error('Cannot precache ' + path)
      }
      return [path, response]
    }),
  )

  const cache = await worker.caches.open(cacheName)
  const writes = await Promise.allSettled(
    responses.map(([path, response]) => cache.put(path, response)),
  )
  const failed = writes.find((result) => result.status === 'rejected')
  if (failed) {
    await worker.caches.delete(cacheName)
    throw failed.reason
  }
}

worker.addEventListener('install', (event) => {
  event.waitUntil(installApp())
})

worker.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await worker.caches.keys()
      const expired = names.filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
      await Promise.all(expired.map((name) => worker.caches.delete(name)))
      await worker.clients.claim()
    })(),
  )
})

async function networkThenCached(request, path) {
  try {
    return await worker.fetch(request)
  } catch (error) {
    const offline = await worker.caches.match(path, { cacheName })
    if (offline) return offline
    throw error
  }
}

worker.addEventListener('fetch', (event) => {
  const { request } = event
  const { origin, pathname, search } = new worker.URL(request.url)
  if (request.method !== 'GET' || origin !== worker.location.origin) return

  if (request.mode === 'navigate' && (pathname === '/' || pathname === htmlPath)) {
    event.respondWith(networkThenCached(request, htmlPath))
    return
  }

  if (search || !assetPaths.has(pathname)) return
  if (fingerprintedAsset.test(pathname)) {
    event.respondWith(
      worker.caches
        .match(pathname, { cacheName })
        .then((response) => response ?? worker.fetch(request)),
    )
  } else {
    event.respondWith(networkThenCached(request, pathname))
  }
})
