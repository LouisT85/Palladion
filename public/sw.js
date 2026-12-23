/*
 * Jouer sans réseau. La page vient du réseau d'abord : une nouvelle version n'attend
 * jamais. Les fichiers de assets/ portent leur empreinte dans leur nom : une fois
 * gardés, ils ne changent plus.
 */
const RESERVE = 'palladion-1'
const MAX = 80

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const { request } = e
  const u = new URL(request.url)
  if (request.method !== 'GET' || u.origin !== location.origin) return
  const fige = u.pathname.includes('/assets/')
  e.respondWith(
    (async () => {
      const c = await caches.open(RESERVE)
      if (fige) {
        const garde = await c.match(request)
        if (garde) return garde
      }
      try {
        let r = await fetch(request)
        // demandé pendant une mise en ligne, un fichier a pu répondre « absent », et le navigateur le retenir
        if (fige && !r.ok) r = await fetch(new Request(request, { cache: 'reload' }))
        if (r.ok) {
          e.waitUntil(
            (async () => {
              await c.put(request, r.clone())
              const cles = await c.keys()
              for (const k of cles.slice(0, Math.max(0, cles.length - MAX))) await c.delete(k)
            })(),
          )
        }
        return r
      } catch (err) {
        const garde = await c.match(request, { ignoreSearch: true })
        if (garde) return garde
        throw err
      }
    })(),
  )
})
