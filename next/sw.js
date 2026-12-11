// عامل خدمة المعاينة: نطاقه /next/ ومخزنه مستقل، ولا يمسّ مخازن النسخة المستقرة.
// يحفظ أيضاً ما تطلبه المعاينة من ملفات النسخة المستقرة (بيانات المصحف والخط) لتعمل بلا إنترنت.
const CACHE = 'intisar-next-v20';
// الملفات الثقيلة الثابتة (نموذج السمع ٣٥ ميغا، محرك ONNX ١٤ ميغا، الخطوط) في مخزن لا يُمسح مع كل تحديث، كي لا يُعاد تنزيلها.
const ASSETS = 'intisar-next-assets-v1', ADHKAR = 'intisar-next-adhkar';   // صوت الأذكار المحفوظ لا يُمسح مع التحديث
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('intisar-next-') && k !== CACHE && k !== ASSETS && k !== ADHKAR) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/audio/')) return;   // الأذان وصوت الأذكار: الصفحة تحفظها بنفسها
  const fixed = /\/(fonts|models|vendor)\//.test(url.pathname), heavy = fixed || /\/(icons|brand)\//.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(fixed ? ASSETS : CACHE), hit = await cache.match(e.request, { ignoreSearch: true });
    if (hit && heavy) return hit;
    try { const res = await fetch(e.request); if (res.ok && res.status === 200) cache.put(e.request, res.clone()); return res; }
    catch (err) { if (hit) return hit; throw err; }
  })());
});
