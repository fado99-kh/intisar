// الأذكار (نصوص «حصن المسلم» كما هي من موقعه الرسمي، بلا توليد ولا تعديل) والسبحة.
import { $, ar, esc, toast, stagger } from './ui.js';
import { profiles } from './profile.js';
import { platform } from './platform.js';
import { topBar } from './prayer-view.js';

let data;
const load = () => data || (data = fetch('data/adhkar.json').then(r => r.json()));
const norm = s => s.replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const FEATURED = [27, 28, 1, 25];     // الصباح والمساء، النوم، الاستيقاظ، بعد السلام من الصلاة
/* ---------- صوت الأذكار: تسجيلات موقع «حصن المسلم» الرسمي، تُحفظ على الجهاز بعد أول تشغيل ---------- */
const AUD = 'intisar-next-adhkar', audUrl = id => `https://www.hisnmuslim.com/audio/ar/${id}.mp3`, NO_AUDIO = new Set([153]);
const IC_PLAY = 'M8 5.5v13l11-6.5z', IC_STOP = 'M7 6h4v12H7zM13 6h4v12h-4z';
export const au = { el: null, url: null, i: -1, all: false, onEnd: null, stopAt: 0 };   // مُصدَّر للفحص الآلي
/* صوت ثانٍ: أذكار الصباح والمساء بصوت مشاري العفاسي (تسجيلان كاملان، وكل ذكر له بداية ونهاية فيهما) */
export const AFASY_CH = 27; let afasy;
const loadAfasy = () => afasy || (afasy = fetch('data/adhkar-afasy.json').then(r => r.json()).catch(e => { afasy = null; throw e; }));
const speed = () => +(profiles.settings.dhikrSpeed || 1);
const blobs = new Map();       // الملفات الطويلة تبقى مفتوحة طوال الجلسة كي لا تُقرأ من جديد مع كل ذكر
async function fileSrc(url) { if (blobs.has(url)) return blobs.get(url);
  try { const c = await caches.open(AUD); let hit = await c.match(url); if (!hit) { if (!navigator.onLine) return null; const res = await fetch(url); if (!res.ok) return null; await c.put(url, res.clone()); hit = res; }
    const u = URL.createObjectURL(await hit.blob()); blobs.set(url, u); return u; } catch { return navigator.onLine ? url : null; } }
/** الوقت الافتراضي: من الفجر إلى العصر أذكار الصباح، وبعده المساء */
const autoPart = () => { const h = new Date().getHours(); return h >= 3 && h < 15 ? 'sabah' : 'masa'; };
async function audSrc(id) {
  const url = audUrl(id); try { const c = await caches.open(AUD), hit = await c.match(url); if (hit) return URL.createObjectURL(await hit.blob());
    if (!navigator.onLine) return null; const res = await fetch(url); if (!res.ok) return null; const blob = await res.clone().blob(); c.put(url, res).catch(() => {}); return URL.createObjectURL(blob);
  } catch { return navigator.onLine ? url : null; }
}
addEventListener('intisar-adhan', () => { if (au.i >= 0) stopDhikrAudio(); });
export function stopDhikrAudio() { if (au.el) { au.el.onended = null; au.el.ontimeupdate = null; au.el.pause(); } au.stopAt = 0; if (au.url?.startsWith('blob:') && ![...blobs.values()].includes(au.url)) URL.revokeObjectURL(au.url); au.url = null; const i = au.i, f = au.onEnd; au.i = -1; au.all = false; au.onEnd = null; f?.(i, true); }
async function playDhikr(id, i, onEnd, part) {
  stopDhikrAudio(); au.onEnd = onEnd; au.i = i; const seg = part?.seg[id];
  if (seg && !blobs.has(part.file)) toast('جارٍ تحميل صوت العفاسي أول مرة…');
  const src = seg ? await fileSrc(part.file) : await audSrc(id); if (au.i !== i) return false;
  if (!src) { au.i = -1; toast('هذا الذكر غير محفوظ على الجهاز. شغّله مرة والإنترنت متصل ليُحفظ'); return false; }
  au.url = src; au.el ||= new Audio(); const el = au.el; if (el.src !== src) el.src = src;
  const done = () => { el.ontimeupdate = null; const k = au.i, f = au.onEnd; au.i = -1; au.onEnd = null; au.stopAt = 0; f?.(k, false); };
  el.onended = done; au.stopAt = seg ? seg[1] : 0; el.ontimeupdate = () => { if (au.stopAt && el.currentTime >= au.stopAt) { el.pause(); done(); } };
  try { if (seg) { if (el.readyState < 1) await new Promise((ok, no) => { el.addEventListener('loadedmetadata', ok, { once: true }); el.addEventListener('error', no, { once: true }); }); if (au.i !== i) return false; el.currentTime = seg[0]; }
    el.defaultPlaybackRate = el.playbackRate = speed(); el.preservesPitch = true;
    await el.play(); return true; } catch { au.i = -1; toast('تعذّر تشغيل الصوت'); return false; }
}
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export async function renderAdhkar(host, nav, opts = {}) {
  host.innerHTML = topBar('الأذكار') + '<div class="card soon skel">.</div>'; $('v-back').onclick = () => nav('home');
  let D; try { D = await load(); } catch { data = null; host.innerHTML = topBar('الأذكار') + '<div class="card soon">تعذّر تحميل الأذكار. تأكد من الاتصال أول مرة ثم أعد المحاولة.</div>'; $('v-back').onclick = () => nav('home'); return; }
  if (!$('v-back')) return;
  if (opts.chapter) return chapter(host, nav, D, D.chapters.find(c => c.id === opts.chapter));
  stopDhikrAudio();
  const row = c => `<button class="row" data-c="${c.id}"><div>${esc(c.title)}</div><span class="end">${ar(c.items.length)}</span></button>`;
  host.innerHTML = topBar('الأذكار') + `<input class="field" id="ad-q" placeholder="ابحث في الأبواب" autocomplete="off" style="margin-bottom:.9rem">
    <div id="ad-feat"><div class="ad-feat">${FEATURED.map(id => D.chapters.find(c => c.id === id)).filter(Boolean).map(c => `<button class="card press" data-c="${c.id}"><b>${esc(c.title)}</b><small>${ar(c.items.length)} ${c.items.length > 10 ? 'ذكراً' : 'أذكار'}</small></button>`).join('')}</div><h3>كل الأبواب</h3></div>
    <div class="card group" id="ad-list"></div><p class="soon" style="font-size:.85rem">المصدر: ${esc(D.source)}. النصوص منقولة كما هي من الموقع الرسمي للكتاب (${esc(D.via)}).</p>`;
  $('v-back').onclick = () => nav('home');
  const draw = () => { const k = norm($('ad-q').value.trim()); $('ad-feat').hidden = !!k; const list = D.chapters.filter(c => !k || norm(c.title).includes(k)); $('ad-list').innerHTML = list.map(row).join('') || '<p class="soon">لا يوجد باب بهذا الاسم</p>'; };
  draw(); $('ad-q').oninput = draw;
  host.onclick = e => { const b = e.target.closest('[data-c]'); if (b) nav('adhkar', { chapter: +b.dataset.c }); };
  if (!opts.quiet) stagger(host);
}
async function chapter(host, nav, D, c) {
  host.onclick = null; const left = c.items.map(i => i.repeat);
  const AF = c.id === AFASY_CH ? await loadAfasy().catch(() => null) : null; if (!$('v-back')) return;
  let V = AF && profiles.settings.dhikrVoice === 'afasy' ? autoPart() : 'hisn';
  const part = () => V === 'hisn' ? null : AF[V];
  const VOICES = [['hisn', 'حصن المسلم'], ['afasy', 'مشاري العفاسي']], PARTS = [['sabah', 'الصباح'], ['masa', 'المساء']], SPEEDS = [['1', 'عادي'], ['1.35', 'سريع']];
  const segH = (id, opts, cur) => `<span class="seg wide" id="${id}" style="--n:${opts.length};--k:${Math.max(0, opts.findIndex(o => o[0] === cur))}"><i></i>${opts.map(o => `<button data-v="${o[0]}" aria-pressed="${o[0] === cur}">${o[1]}</button>`).join('')}</span>`;
  host.innerHTML = `<div class="top"><button class="round" id="v-back" aria-label="رجوع"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button><h2 style="font-size:1.12rem">${esc(c.title)}</h2></div>
    <div class="ad-prog"><i id="ad-bar"></i></div>
    <div class="ad-tools"><button class="btn line" id="ad-all"><svg viewBox="0 0 24 24"><path d="${IC_PLAY}"/></svg><span>استمع للباب كاملاً</span></button><button class="btn line" id="ad-dl">حفظ الصوت بلا إنترنت</button></div>
    <div class="ad-opts">${AF ? `<div><small>الصوت</small>${segH('ad-v', VOICES, V === 'hisn' ? 'hisn' : 'afasy')}</div><div id="ad-part-w"${V === 'hisn' ? ' hidden' : ''}>${segH('ad-part', PARTS, V === 'hisn' ? autoPart() : V)}</div>` : ''}<div><small>سرعة القراءة</small>${segH('ad-sp', SPEEDS, String(speed()))}</div></div>
    ${c.items.map((it, i) => `<article class="card dhikr" data-i="${i}"><p class="ad-text">${esc(it.text)}</p><div class="ad-foot"><small>${ar(i + 1)} من ${ar(c.items.length)}${it.repeat > 1 ? ` · يُكرَّر ${ar(it.repeat)} مرات` : ''}</small><span class="ad-btns">${NO_AUDIO.has(it.id) ? '' : `<button class="round ad-play" data-p="${i}" aria-label="استمع لهذا الذكر"><svg viewBox="0 0 24 24"><path d="${IC_PLAY}"/></svg></button>`}<button class="ad-count" data-i="${i}" aria-label="عدّ"><b>${ar(it.repeat)}</b></button></span></div></article>`).join('')}
    <p class="soon" style="font-size:.85rem">المصدر: ${esc(D.source)}، باب «${esc(c.title)}». الصوت من تسجيلات الموقع الرسمي للكتاب${AF ? '، وصوت مشاري العفاسي من تسجيل منشور على أرشيف الإنترنت (archive.org)' : ''}.</p>`;
  $('v-back').onclick = () => nav('adhkar', { quiet: true });
  const bar = () => { $('ad-bar').style.transform = `scaleX(${left.filter(n => !n).length / left.length})`; };
  host.querySelectorAll('.ad-count').forEach(b => b.onclick = () => { const i = +b.dataset.i; if (!left[i]) return; left[i]--; platform.haptic(left[i] ? 'light' : 'success'); b.firstChild.textContent = left[i] ? ar(left[i]) : '✓';
    if (!left[i]) { const card = b.closest('.dhikr'); card.classList.add('done'); bar(); const nx = card.nextElementSibling; if (nx?.classList.contains('dhikr')) { const a = nx.getBoundingClientRect(), h = host.getBoundingClientRect(); host.scrollTo({ top: host.scrollTop + a.top - h.top - 90, behavior: 'smooth' }); } else if (left.every(n => !n)) toast('أتممت أذكار هذا الباب'); } });
  // الصوت: زر لكل ذكر، و«استمع للباب كاملاً» يقرأ الأذكار بالترتيب وينتقل إليها
  const cards = [...host.querySelectorAll('.dhikr')], btn = i => host.querySelector(`.ad-play[data-p="${i}"]`);
  const mark = (i, on) => { const b = btn(i); if (b) { b.classList.toggle('on', on); b.querySelector('path').setAttribute('d', on ? IC_STOP : IC_PLAY); b.setAttribute('aria-label', on ? 'إيقاف' : 'استمع لهذا الذكر'); } cards[i]?.classList.toggle('playing', on); };
  const allBtn = on => { if (!$('ad-all')) return; $('ad-all').querySelector('path').setAttribute('d', on ? IC_STOP : IC_PLAY); $('ad-all').querySelector('span').textContent = on ? 'إيقاف الاستماع' : 'استمع للباب كاملاً'; };
  const toCard = i => { const a = cards[i].getBoundingClientRect(), h = host.getBoundingClientRect(); host.scrollTo({ top: host.scrollTop + a.top - h.top - 90, behavior: 'smooth' }); };
  const nextWithAudio = i => { while (i < c.items.length && NO_AUDIO.has(c.items[i].id)) i++; return i < c.items.length ? i : -1; };
  const start = async (i, all) => { mark(i, true); if (all) toCard(i); const ok = await playDhikr(c.items[i].id, i, (k, stopped) => { mark(k, false);
      if (all && !stopped) { const n = nextWithAudio(k + 1); if (n >= 0) return start(n, true); allBtn(false); } else if (stopped && all) allBtn(false); }, part());
    if (!ok) { mark(i, false); if (all) allBtn(false); } else au.all = all; };
  host.querySelectorAll('.ad-play').forEach(b => b.onclick = () => { const i = +b.dataset.p; if (au.i === i) return stopDhikrAudio(); start(i, false); });
  $('ad-all').onclick = () => { if (au.all && au.i >= 0) return stopDhikrAudio(); const n = nextWithAudio(0); if (n < 0) return; allBtn(true); start(n, true); };
  const wireSeg = (id, fn) => { const el = $(id); if (el) el.onclick = e => { const b = e.target.closest('button'); if (!b) return; [...el.querySelectorAll('button')].forEach((x, k) => { x.setAttribute('aria-pressed', x === b); if (x === b) el.style.setProperty('--k', k); }); platform.haptic(); fn(b.dataset.v); }; };
  const setV = v => { const was = au.i, all = au.all; stopDhikrAudio(); V = v; $('ad-part-w').hidden = v === 'hisn'; dlState(); if (was >= 0) { if (all) allBtn(true); start(was, all); } };
  wireSeg('ad-v', v => { profiles.saveSettings({ dhikrVoice: v }); const pb = $('ad-part').querySelector('[aria-pressed="true"]'); setV(v === 'hisn' ? 'hisn' : pb?.dataset.v || autoPart()); });
  wireSeg('ad-part', v => setV(v));
  wireSeg('ad-sp', v => { profiles.saveSettings({ dhikrSpeed: +v }); if (au.el) au.el.defaultPlaybackRate = au.el.playbackRate = +v; });
  $('ad-dl').onclick = async () => { const b = $('ad-dl'); if (!navigator.onLine) return toast('يحتاج اتصالاً بالإنترنت'); b.disabled = true;
    if (part()) { b.textContent = 'جارٍ الحفظ…'; const ok = await fileSrc(part().file); b.textContent = ok ? 'الصوت محفوظ على الجهاز ✓' : 'حفظ الصوت بلا إنترنت'; b.disabled = !!ok; if (ok) toast('صار صوت العفاسي يعمل بلا إنترنت'); return; } const ids = c.items.map(x => x.id).filter(id => !NO_AUDIO.has(id)); let n = 0;
    try { const cc = await caches.open(AUD); for (const id of ids) { if (!(await cc.match(audUrl(id)))) { const r = await fetch(audUrl(id)); if (r.ok) await cc.put(audUrl(id), r); } b.textContent = `جارٍ الحفظ ${ar(++n)} من ${ar(ids.length)}`; }
      b.textContent = 'الصوت محفوظ على الجهاز ✓'; toast('صار صوت هذا الباب يعمل بلا إنترنت'); } catch { b.disabled = false; b.textContent = 'حفظ الصوت بلا إنترنت'; toast('انقطع التنزيل، أعد المحاولة'); } };
  const dlState = async () => { const b = $('ad-dl'); if (!b) return; b.disabled = false; b.textContent = 'حفظ الصوت بلا إنترنت';
    if (part()) { try { if (blobs.has(part().file) || await (await caches.open(AUD)).match(part().file)) { b.disabled = true; b.textContent = 'الصوت محفوظ على الجهاز ✓'; } } catch { /* */ } return; }
    try { const cc = await caches.open(AUD), ids = c.items.map(x => x.id).filter(id => !NO_AUDIO.has(id)); let have = 0; for (const id of ids) if (await cc.match(audUrl(id))) have++; if (have === ids.length && $('ad-dl')) { $('ad-dl').disabled = true; $('ad-dl').textContent = 'الصوت محفوظ على الجهاز ✓'; } } catch { /* */ } };
  dlState();
  host.scrollTop = 0;
  return () => stopDhikrAudio();
}

/* ---------- السبحة ---------- */
const PHRASES = ['سبحان الله', 'الحمد لله', 'الله أكبر', 'لا إله إلا الله', 'أستغفر الله', 'سبحان الله وبحمده', 'لا حول ولا قوة إلا بالله'];
const TARGETS = [33, 99, 100, 0];
export async function renderTasbih(host, nav) {
  const T = { phrase: 0, target: 33, count: 0, total: 0, days: {}, ...((await profiles.get('tasbih')) || {}) }; let saveT;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => profiles.set('tasbih', T), 500); };
  host.innerHTML = topBar('السبحة') + `<div class="tasbih">
    <div class="chips ts-ph" id="ts-ph">${PHRASES.map((p, i) => `<button class="btn ${i === T.phrase ? 'gold' : 'line'}" data-p="${i}">${p}</button>`).join('')}</div>
    <button class="ts-pad" id="ts-pad" aria-label="تسبيحة"><svg viewBox="0 0 200 200"><circle class="bg" cx="100" cy="100" r="92"/><circle class="fg" id="ts-ring" pathLength="1" cx="100" cy="100" r="92"/></svg><span><b id="ts-n"></b><small id="ts-of"></small></span></button>
    <p class="ts-phrase" id="ts-cur"></p>
    <div class="m-row" style="grid-template-columns:1fr 1fr"><span class="seg" id="ts-target" style="--n:4;--k:${Math.max(0, TARGETS.indexOf(T.target))}"><i></i>${TARGETS.map(t => `<button data-t="${t}" aria-pressed="${t === T.target}">${t ? ar(t) : 'حرّ'}</button>`).join('')}</span><button class="btn line" id="ts-reset">تصفير</button></div>
    <p class="soon" id="ts-tot"></p></div>`;
  $('v-back').onclick = () => nav('home');
  const show = () => { $('ts-n').textContent = ar(T.count); $('ts-of').textContent = T.target ? `من ${ar(T.target)}` : 'عدّ حرّ'; $('ts-cur').textContent = PHRASES[T.phrase]; $('ts-ring').style.strokeDashoffset = T.target ? 1 - Math.min(1, T.count / T.target) : 1;
    $('ts-tot').textContent = `اليوم ${ar(T.days[dayKey()] || 0)} · المجموع ${ar(T.total)}`; };
  $('ts-pad').onclick = () => { T.count++; T.total++; const k = dayKey(); T.days[k] = (T.days[k] || 0) + 1; const keys = Object.keys(T.days); if (keys.length > 60) delete T.days[keys.sort()[0]];
    const hit = T.target && T.count % T.target === 0; platform.haptic(hit ? 'success' : 'light'); const pad = $('ts-pad'); pad.classList.remove('hit'); if (hit) { void pad.offsetWidth; pad.classList.add('hit'); toast(`أتممت ${ar(T.count)}`); } show(); save(); };
  $('ts-reset').onclick = () => { T.count = 0; show(); save(); };
  $('ts-ph').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; T.phrase = +b.dataset.p; T.count = 0; [...$('ts-ph').children].forEach(x => { x.className = 'btn ' + (x === b ? 'gold' : 'line'); }); show(); save(); };
  $('ts-target').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; T.target = +b.dataset.t; const el = $('ts-target'); [...el.querySelectorAll('button')].forEach((x, i) => { x.setAttribute('aria-pressed', x === b); if (x === b) el.style.setProperty('--k', i); }); show(); save(); };
  show(); return () => { clearTimeout(saveT); profiles.set('tasbih', T); };
}
