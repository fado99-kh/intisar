// الأذان عند دخول وقت الصلاة. يعمل ما دام التطبيق مفتوحاً (المتصفح لا يسمح بتشغيل صوت والتطبيق مغلق).
// الافتراضي: التكبير الأول فقط («الله أكبر الله أكبر») ثم يتوقف. ويمكن اختيار الأذان كاملاً، والمؤذن، والصلوات.
// ملفات الأذان على موقع التطبيق نفسه وتُحفظ على الجهاز بعد أول تشغيل.
import { $, toast, h, sheet } from './ui.js';
import { profiles } from './profile.js';
import { platform } from './platform.js';
import { NAMES, nextPrayer } from './prayer.js';

/** [المعرّف، الاسم]. «chime» نغمة هادئة بلا أذان (التنبيه القديم). */
export const MUEZZINS = [['afasy', 'مشاري العفاسي'], ['makkah', 'أذان الحرم المكي'], ['abdulbasit', 'عبد الباسط عبد الصمد'], ['arkani', 'إبراهيم الأركاني'], ['qatami', 'ناصر القطامي'], ['deghreri', 'حمد الدغريري'], ['chime', 'نغمة هادئة بلا أذان']];
export const PRAYERS = [0, 2, 3, 4, 5];   // الشروق ليس صلاة
export const adhanSettings = () => { const s = profiles.settings, a = s.adhan || {};
  return { on: a.on ?? true, full: !!a.full, who: MUEZZINS.some(m => m[0] === a.who) ? a.who : 'afasy', p: PRAYERS.reduce((o, i) => (o[i] = a.p?.[i] ?? true, o), {}) }; };
export const saveAdhan = patch => profiles.saveSettings({ adhan: { ...adhanSettings(), ...patch } });
const BASE = 'audio/adhan/', AUD = 'intisar-next-adhkar';    // نفس مخزن صوت الأذكار، لا يُمسح مع التحديث
const blobs = new Map();
/** ملف الأذان من المحفوظ على الجهاز (أو يُنزَّل ويُحفظ). رابط blob لأن Safari لا يشغّل صوتاً كاملاً من عامل الخدمة. */
async function srcFor(url) { if (blobs.has(url)) return blobs.get(url);
  try { const c = await caches.open(AUD); let hit = await c.match(url); if (!hit) { if (!navigator.onLine) return null; const res = await fetch(url); if (!res.ok) return null; await c.put(url, res.clone()); hit = res; }
    const u = URL.createObjectURL(await hit.blob()); blobs.set(url, u); return u; } catch { return navigator.onLine ? url : null; } }
/** ملف الأذان: التكبير أو الكامل. الفجر الكامل بأذان فيه «الصلاة خير من النوم». */
export const adhanUrl = (who, full, fajr) => BASE + (!full ? `${who}-t.mp3` : fajr ? 'fajr.mp3' : `${who}.mp3`);

/* ---------- التشغيل ---------- */
let el = null, bar = null, actx;
const audio = () => { if (!el) { el = new Audio(); el.preload = 'auto'; el.onended = () => stopAdhan(); } return el; };
// iOS لا يشغّل صوتاً إلا بعد لمسة: نفتح عنصر الصوت مع أول لمسة في كل جلسة.
const SILENT = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAACAgICA';
addEventListener('pointerdown', function unlock() { removeEventListener('pointerdown', unlock, true); const a = audio(); if (a.src) return;
  a.src = SILENT; a.play().catch(() => { }); }, true);

function chime() { try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); actx.resume?.(); [[523.25, 0], [659.25, .35], [783.99, .7]].forEach(([f, t]) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.connect(g); g.connect(actx.destination); const t0 = actx.currentTime + t; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(.18, t0 + .04); g.gain.exponentialRampToValueAtTime(.001, t0 + 1.4); o.start(t0); o.stop(t0 + 1.5); }); } catch { /* */ } }

export function stopAdhan() { if (el) { el.pause(); } bar?.classList.remove('on'); const b = bar; bar = null; if (b) setTimeout(() => b.remove(), 300); }
export const adhanPlaying = () => !!(el && !el.paused && bar);

/** يشغّل الأذان. i: رقم الصلاة. opts.who/full للتجربة من الإعدادات. */
export async function playAdhan(i, opts = {}) {
  const A = adhanSettings(), who = opts.who || A.who, full = opts.full ?? A.full;
  stopAdhan(); dispatchEvent(new Event('intisar-adhan'));          // يوقف التلاوة والأذكار
  if (who === 'chime') { chime(); return true; }
  const a = audio(), src = await srcFor(adhanUrl(who, full, i === 0)); if (!src) return false;
  a.muted = false; a.src = src; a.currentTime = 0;
  bar = h(`<button class="adhan-bar press" aria-label="إيقاف الأذان"><svg viewBox="0 0 24 24"><path d="M7 6h4v12H7zM13 6h4v12h-4z"/></svg><span>${opts.test ? 'تجربة الأذان' : `أذان ${NAMES[i]}`}</span><small>اضغط للإيقاف</small></button>`);
  bar.onclick = stopAdhan; $('app').append(bar); requestAnimationFrame(() => requestAnimationFrame(() => bar?.classList.add('on')));
  try { await a.play(); return true; } catch { stopAdhan(); return false; }
}

/* ---------- مراقبة دخول الوقت ---------- */
let watchAt = 0, watchI = -1, doneAt = 0;
/** يُستدعى مرة عند الإقلاع. busy() ← true أثناء تسميع حي (لا نشغّل صوتاً فوق الميكروفون). */
export function adhanWatch(busy) {
  const check = () => { const s = profiles.me && profiles.settings, A = s && adhanSettings(); if (!A?.on || !s.place) { watchAt = 0; return; }
    const now = Date.now();
    // نقبل التأخر حتى ١٠ دقائق (المتصفح يبطّئ المؤقتات حين تكون الشاشة مطفأة أو التطبيق في الخلفية)
    if (watchAt && now >= watchAt) { const late = now - watchAt, at = watchAt, i = watchI; watchAt = 0;
      if (late < 600000 && at !== doneAt && A.p[i]) { doneAt = at; platform.haptic('success'); toast(`حان الآن وقت صلاة ${NAMES[i]}`);
        if (!busy() && document.visibilityState === 'visible') playAdhan(i).then(ok => { if (!ok) chime(); }); else if (!busy()) playAdhan(i); }
      return; }
    if (!watchAt) { let nx = nextPrayer(s.place, new Date(now)); if (nx.i === 1) nx = nextPrayer(s.place, new Date(nx.at.getTime() + 1000)); watchAt = nx.at.getTime(); watchI = nx.i; } };
  setInterval(check, 5000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
}

/** يحفظ ملف المؤذن المختار على الجهاز (التكبير دائماً، والكامل إن اختير). */
export async function cacheAdhan() { const A = adhanSettings(); if (A.who === 'chime' || !navigator.onLine || !self.caches) return;
  const urls = [adhanUrl(A.who, false)]; if (A.full) urls.push(adhanUrl(A.who, true), adhanUrl(A.who, true, true));
  try { const c = await caches.open(AUD); for (const u of urls) if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) await c.put(u, r); } } catch { /* */ } }

/* ---------- لوحة إعدادات الأذان (من الإعدادات ومن صفحة الصلاة) ---------- */
const SW = (id, on, extra = '') => `<button class="switch" role="switch" ${extra} id="${id}" aria-checked="${!!on}"></button>`;
export function adhanSheet(onChange) {
  const draw = () => { const A = adhanSettings();
    return `<h3>الأذان</h3>
    <div class="card group"><div class="row"><div>الأذان عند دخول الوقت<small>يعمل والتطبيق مفتوح. الهاتف لا يسمح لتطبيقات الويب بتشغيل صوت وهي مغلقة</small></div><span class="end">${SW('ad-on', A.on)}</span></div></div>
    <div class="ad-more"${A.on ? '' : ' hidden'}>
    <h3>ماذا يُشغَّل</h3>
    <span class="seg wide" id="ad-full" style="--n:2;--k:${A.full ? 1 : 0}"><i></i><button data-f="0" aria-pressed="${!A.full}">التكبير فقط</button><button data-f="1" aria-pressed="${A.full}">الأذان كاملاً</button></span>
    <p class="muted" style="font-size:.85rem;margin:.45rem .2rem 0">${A.full ? 'الأذان كاملاً. وللفجر أذان منصور الزهراني لأن فيه «الصلاة خير من النوم».' : 'يقول المؤذن «الله أكبر، الله أكبر» ثم يتوقف.'}</p>
    <h3>الصلوات</h3>
    <div class="card group">${PRAYERS.map(i => `<div class="row">${NAMES[i]}<span class="end">${SW('ad-p' + i, A.p[i], `data-p="${i}"`)}</span></div>`).join('')}</div>
    <h3>المؤذن</h3>
    <div class="card group" id="ad-who">${MUEZZINS.map(([id, name]) => `<div class="row${id === A.who ? ' on' : ''}"><button class="ad-pick" data-w="${id}">${name}<span class="end">${id === A.who ? '✓' : ''}</span></button><button class="round ad-try" data-t="${id}" aria-label="استمع إلى ${name}"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></button></div>`).join('')}</div>
    </div>
    <div class="stack"><button class="btn gold wide" data-ok>تمّ</button></div>`; };
  return sheet(draw(), (s, close) => {
    const redraw = () => { const y = s.scrollTop; s.innerHTML = '<div class="grab"></div>' + draw(); s.scrollTop = y; };
    s.onclick = async e => { const t = e.target;
      if (t.closest('[data-ok]')) { stopAdhan(); cacheAdhan(); return close(); }
      const sw = t.closest('.switch'); if (sw) { platform.haptic(); const v = sw.getAttribute('aria-checked') !== 'true';
        if (sw.id === 'ad-on') await saveAdhan({ on: v }); else { const A = adhanSettings(); await saveAdhan({ p: { ...A.p, [sw.dataset.p]: v } }); }
        redraw(); onChange?.(); return; }
      const f = t.closest('[data-f]'); if (f) { await saveAdhan({ full: f.dataset.f === '1' }); redraw(); onChange?.(); return; }
      const w = t.closest('[data-w]'); if (w) { await saveAdhan({ who: w.dataset.w }); redraw(); onChange?.(); playAdhan(-1, { who: w.dataset.w, full: false, test: true }); return; }
      const tr = t.closest('[data-t]'); if (tr) { if (adhanPlaying()) { stopAdhan(); return; } const ok = await playAdhan(-1, { who: tr.dataset.t, full: adhanSettings().full, test: true }); if (!ok) toast(navigator.onLine ? 'تعذّر تشغيل الصوت' : 'هذا الأذان غير محفوظ على الجهاز. شغّله مرة والإنترنت متصل'); }
    };
  }).then(() => stopAdhan());
}
/** للفحص الآلي: يضبط موعد الأذان القادم */
export const _watch = (at, i) => { watchAt = at; watchI = i; };
