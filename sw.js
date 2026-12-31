/* 優先抓線上最新版；離線時才用上次的版本 */
const C = 'chahui';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.apk')) return;
  e.respondWith(fetch(u.href, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(u.href, k))); }
    return r;
  }).catch(() => caches.match(u.href, { ignoreSearch: true }).then(r => r || Response.error())));
});
