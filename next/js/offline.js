// تجهيز التطبيق للعمل بلا إنترنت: ينزّل ملفات التشغيل التي لا تُحمَّل إلا عند أول استعمال (محرك التسميع ونموذجه، خط المصحف، الأذكار، توقيت القارئ).
// التنزيل يمرّ عبر عامل الخدمة فيُحفظ في مخزنه. التلاوات الصوتية نفسها لا تُنزَّل هنا (من خيارات الاستماع).
const u = p => new URL(p, import.meta.url).href;
const LIGHT = ['../data/adhkar.json', '../data/gharib.json', '../../fonts/UthmanicHafs1Ver18.woff2', './asr.js', './engine/asr-worker.js', './engine/fbank.js', './engine/stream-decoder.js', './engine/tracker.js', './engine/align.js', '../../js/pcm-worklet.js', '../../data/timing/index.json'].map(u);
const HEAVY = ['../../vendor/ort.wasm.min.mjs', '../../vendor/ort-wasm-simd-threaded.mjs', '../../vendor/ort-wasm-simd-threaded.wasm', '../../models/quran-asr-small/tokens.txt', '../../models/quran-asr-small/model.int8.onnx'].map(u);
const has = async url => !!(self.caches && await caches.match(url, { ignoreSearch: true }));
const active = () => !!navigator.serviceWorker?.controller;
let running = null;
export const offline = {
  supported: () => 'serviceWorker' in navigator && !!self.caches,
  /** { ready, light, heavy } : هل كل شيء محفوظ؟ */
  async status(extra = []) { const miss = async list => { const out = []; for (const x of list) if (!(await has(x))) out.push(x); return out; }; const l = await miss([...LIGHT, ...extra.map(u)]), h = await miss(HEAVY); return { active: active(), ready: active() && !l.length && !h.length, light: l.length, heavy: h.length }; },
  /** ينزّل الناقص فقط. heavy=false ← الملفات الصغيرة فقط. يعيد true إن اكتمل. */
  prepare({ heavy = true, extra = [], onStep } = {}) {
    if (running) return running;
    return running = (async () => { if (!active()) return false; const list = [...LIGHT, ...extra.map(u), ...(heavy ? HEAVY : [])]; let done = 0, okAll = true;
      for (const x of list) { try { if (!(await has(x))) { const r = await fetch(x); if (!r.ok) throw new Error(r.status); await r.arrayBuffer(); } } catch { okAll = false; } onStep?.(++done, list.length); }
      return okAll; })().finally(() => { running = null; });
  },
};
