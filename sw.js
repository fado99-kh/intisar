// يحفظ التطبيق والنموذج والمصحف على الجهاز ليعمل بلا إنترنت بعد أول فتح. (التلاوات المنزّلة في مخزن مستقل لا يُمسح عند التحديث)
const CACHE = 'intisar-v4', KEEP = ['intisar-audio-v1'];
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && !KEEP.includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/test-audio/')) return;
  const heavy = /\/(models|vendor|fonts|icons|data\/timing)\//.test(url.pathname) && !url.pathname.endsWith('index.json');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit && heavy) return hit;                       // الملفات الثقيلة: من المحفوظ مباشرة
    try {
      const res = await fetch(e.request);               // الباقي: الأحدث من الشبكة ثم المحفوظ
      if (res.ok && res.status === 200) cache.put(e.request, res.clone());
      return res;
    } catch (err) { if (hit) return hit; throw err; }
  })());
});
