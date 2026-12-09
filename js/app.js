// انتصار — المصحف بالصفحات، التسميع المباشر، والربط بين الأجزاء
import { buildQuran } from './quran.js';
import { Tracker } from './tracker.js';
import { store, dayKey } from './store.js';
import { Player } from './player.js';
import { initPanels } from './panels.js';

const $ = id => document.getElementById(id);
export const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
export const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const plural = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : (n % 100 >= 3 && n % 100 <= 10) ? `${ar(n)} ${few}` : `${ar(n)} ${many}`;
export const nAyat = n => plural(n, 'آية واحدة', 'آيتان', 'آيات', 'آية');
export const nWords = n => plural(n, 'كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة');
export const nTimes = n => plural(n, 'مرة واحدة', 'مرتان', 'مرات', 'مرة');

export const app = { Q: null, page: 1, tracker: null, session: null, cursor: null, player: null };
let Q, tracker;

/* ---------- تنبيه وورقة سفلية ---------- */
let toastTimer;
export function toast(msg, ms = 3200) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms); }
let sheetClose = null;
export function openSheet(html, onClose) {
  $('sheet-body').innerHTML = html; $('sheet').classList.remove('out'); $('sheet').hidden = false; $('scrim').hidden = false; $('sheet').scrollTop = 0; sheetClose = onClose || null;
  return $('sheet-body');
}
export function closeSheet() {
  if ($('sheet').hidden) return; const cb = sheetClose; sheetClose = null;
  $('sheet').classList.add('out'); setTimeout(() => { $('sheet').hidden = true; $('scrim').hidden = true; $('sheet').classList.remove('out'); }, 190);
  cb && cb();
}
$('scrim').onclick = closeSheet;
export function openOverlay(id) { const el = $(id); el.classList.remove('out'); el.hidden = false; history.pushState({ overlay: id }, ''); }
export function closeOverlay(id, viaHistory) { const el = $(id); if (el.hidden) return; el.classList.add('out'); setTimeout(() => { el.hidden = true; el.classList.remove('out'); }, 190); if (!viaHistory) history.back(); }
addEventListener('popstate', () => { if (!$('sheet').hidden) closeSheet(); document.querySelectorAll('.overlay:not([hidden])').forEach(o => closeOverlay(o.id, true)); });
document.addEventListener('click', e => { const b = e.target.closest('[data-close]'); if (b) closeOverlay(b.closest('.overlay').id); });

/* ---------- رسم الصفحة ---------- */
const pageEl = $('page'); let wordEls = new Map(), measureCtx = null; const widthCache = new Map();
const BASMALA = () => Q.verses[0][2].join(' ');
function lineWidths(p) {
  if (widthCache.has(p)) return widthCache.get(p);
  measureCtx ||= document.createElement('canvas').getContext('2d'); measureCtx.font = '100px Hafs';
  const out = Q.pages[p - 1].map(l => {
    if (!l || typeof l[0] !== 'number') return 0;
    let w = 0, n = 0; for (let f = l[0]; f <= l[1]; f++) { w += measureCtx.measureText(Q.text[f] ?? ar(Q.verses[Q.flatVerse[f]][1])).width + 8; n++; }
    return w + (n - 1) * 20;
  });
  widthCache.set(p, out); return out;
}
function fit() {
  if (store.data.settings.layout === 'flow') { pageEl.style.removeProperty('--fs'); return; }
  const w = lineWidths(app.page), max = Math.max(...w), n = Q.pages[app.page - 1].length;
  const cs = getComputedStyle(pageEl), iw = pageEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ih = pageEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const fs = Math.min(iw / max * 100, ih / (Math.max(n, 9) * 1.78), 46);
  pageEl.style.setProperty('--fs', fs.toFixed(2) + 'px');
}
export function renderPage(dir) {
  const p = app.page, lines = Q.pages[p - 1], flow = store.data.settings.layout === 'flow';
  const w = lineWidths(p), sorted = w.filter(Boolean).sort((a, b) => a - b), median = sorted[sorted.length >> 1] || 1;
  let h = '';
  lines.forEach((l, i) => {
    if (!l) return;
    if (l[0] === 's') { h += `<div class="line head">سورة ${Q.suras[l[1] - 1].name}</div>`; return; }
    if (l[0] === 'b') { h += `<div class="line basmala">${BASMALA()}</div>`; return; }
    const center = !flow && (p <= 2 || w[i] < median * 0.84);
    h += `<div class="line${center ? ' center' : ''}">`;
    for (let f = l[0]; f <= l[1]; f++) {
      const g = Q.flatWord[f];
      h += g >= 0 ? `<span class="w" data-g="${g}">${Q.text[f]}</span>` : `<span class="e" data-v="${Q.flatVerse[f]}">${ar(Q.verses[Q.flatVerse[f]][1])}</span>`;
      if (flow) h += ' ';
    }
    h += '</div>';
  });
  pageEl.innerHTML = h; pageEl.classList.toggle('flow', flow); pageEl.classList.toggle('few', !flow && lines.length < 12);
  document.documentElement.style.setProperty('--qsize', store.data.settings.size + 'px');
  wordEls = new Map(); pageEl.querySelectorAll('.w').forEach(el => wordEls.set(+el.dataset.g, el));
  if (dir) { pageEl.classList.remove('turn-fwd', 'turn-back'); void pageEl.offsetWidth; pageEl.classList.add(dir > 0 ? 'turn-fwd' : 'turn-back'); }
  if (flow) pageEl.scrollTop = 0;
  fit(); paint(); header();
  store.data.last.page = p; clearTimeout(renderPage.t); renderPage.t = setTimeout(() => store.save(), 800);
}
function header() {
  // السورة في العنوان: سورة الكلمة التي انتقلنا إليها إن كانت في هذه الصفحة (صفحة ٤٤٠ فيها آخر فاطر وأول يس)، وإلا أول سورة في الصفحة
  const p = app.page, first = Q.pageFirst[p - 1], f = app.focus, s = f != null && Q.pageOfWord(f) === p ? Q.verses[Q.wordVerse[f]][0] : Q.suraOfPage(p);
  $('where-sura').textContent = `سورة ${Q.suras[s - 1].name}`;
  $('where-meta').textContent = `صفحة ${ar(p)} · الجزء ${ar(Q.juzOfFlat(first))}`;
}
export function goto(p, dir) { p = Math.max(1, Math.min(604, p)); if (p === app.page && dir !== 0) return; const d = dir ?? (p > app.page ? 1 : -1); app.page = p; if (app.focus != null && Q.pageOfWord(app.focus) !== p) app.focus = null; renderPage(d); }
export function gotoWord(g, flash) { const p = Q.pageOfWord(g); app.focus = g; if (p !== app.page) goto(p); else header(); if (flash) { const el = wordEls.get(g); el?.scrollIntoView?.({ block: 'center' }); } }

// ألوان الكلمات حسب حالة الجلسة والسجل والاستماع
let lastStatus = new Map();
export function paint() {
  const s = app.session, hide = store.data.settings.hide, heat = store.data.settings.heat;
  pageEl.classList.toggle('session', !!s && !hide); pageEl.classList.toggle('hide', hide); pageEl.classList.toggle('heat', heat && !s);
  const head = s ? tracker.head : -1, extraAt = new Set();
  if (s) { for (const e of tracker.extras) extraAt.add(e.at); for (const e of tracker.previewExtras) extraAt.add(e.at); }
  const pl = app.player?.state;
  for (const [g, el] of wordEls) {
    let c = 'w';
    if (s) {
      const st = tracker.get(g);
      if (st) { c += ' ' + st.status; if (st.fixed) c += ' fixed'; if (st.status === 'ok' && lastStatus.get(g) !== 'ok' && s.live) c += ' pop'; lastStatus.set(g, st.status); } else lastStatus.delete(g);
      if (extraAt.has(g)) c += ' extra';
      if (g === head && (s.live || hide)) c += ' cur';
    } else {
      if (heat) { const h = store.heat(g); if (h) c += ' h' + h; }
      if (hide && app.cursor === g) c += ' cur';
      else if (app.cursor === g) c += ' start-mark';
    }
    if (pl && pl.vi === Q.wordVerse[g]) { c += ' aya-play'; if (pl.g === g) c += ' word-play'; }
    if (el.className !== c) el.className = c;
  }
  if (!s) lastStatus = new Map();
  if (store.data.settings.layout === 'flow' && s?.live) wordEls.get(head)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

/* ---------- تقليب الصفحات ---------- */
$('turn-next').onclick = () => goto(app.page + 1); $('turn-prev').onclick = () => goto(app.page - 1);
addEventListener('keydown', e => { if (!$('sheet').hidden || document.querySelector('.overlay:not([hidden])') || e.target.tagName === 'INPUT') return; if (e.key === 'ArrowLeft') goto(app.page + 1); if (e.key === 'ArrowRight') goto(app.page - 1); });
{ let sx = 0, sy = 0, st = 0, on = false; const stage = $('stage');
  stage.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; st = Date.now(); on = true; });
  stage.addEventListener('pointerup', e => { if (!on) return; on = false; const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - st < 700) { swiped = Date.now(); goto(app.page + (dx > 0 ? 1 : -1)); } });
  stage.addEventListener('pointercancel', () => { on = false; }); }
let swiped = 0;
addEventListener('resize', () => { fit(); });

/* ---------- السمع: العامل والمايك ---------- */
const asr = {
  worker: null, ready: false, loading: null, onWords: null, threads: 1,
  load() {
    if (this.ready) return Promise.resolve(); if (this.loading) return this.loading;
    $('loading').hidden = false; $('load-fill').style.transform = 'scaleX(0)';
    this.loading = new Promise((resolve, reject) => {
      this.worker = new Worker(new URL('./asr-worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => { const m = e.data;
        if (m.type === 'progress') $('load-fill').style.transform = `scaleX(${m.value})`;
        else if (m.type === 'ready') { this.ready = true; this.threads = m.threads; $('loading').hidden = true; resolve(); }
        else if (m.type === 'words') this.onWords?.(m);
        else if (m.type === 'error') { console.error('asr', m.message); if (!this.ready) { $('loading').hidden = true; this.loading = null; reject(new Error(m.message)); } } };
      this.worker.onerror = e => { $('loading').hidden = true; this.loading = null; reject(new Error(e.message || 'worker')); };
      this.worker.postMessage({ type: 'load' });
    });
    return this.loading;
  },
  post(m, transfer) { this.worker.postMessage(m, transfer || []); },
};
function resampler(from) {            // إلى 16k بالاستيفاء الخطي
  if (from === 16000) return x => x; const ratio = from / 16000; let pos = 0, last = 0;
  return x => { const out = new Float32Array(Math.ceil((x.length - pos) / ratio)); let n = 0;
    for (; pos < x.length; pos += ratio) { const i = Math.floor(pos), a = i === 0 ? last : x[i - 1], b = x[i]; out[n++] = pos < 1 && i === 0 ? b : a + (b - a) * (pos - i + (i === 0 ? 0 : 0)); }
    pos -= x.length; last = x[x.length - 1]; return out.subarray(0, n); };
}
const mic = {
  ctx: null, stream: null, node: null, lock: null,
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    try { this.ctx = new AudioContext({ sampleRate: 16000 }); } catch { this.ctx = new AudioContext(); }
    await this.ctx.audioWorklet.addModule(new URL('./pcm-worklet.js', import.meta.url));
    const src = this.ctx.createMediaStreamSource(this.stream); this.node = new AudioWorkletNode(this.ctx, 'pcm');
    const rs = resampler(this.ctx.sampleRate);
    this.node.port.onmessage = e => { const x = rs(e.data); let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
      $('mic-ring').style.transform = `scale(${1 + Math.min(.4, Math.sqrt(s / x.length) * 7)})`;
      const c = x.slice(); asr.post({ type: 'audio', samples: c }, [c.buffer]); };
    src.connect(this.node);
    try { this.lock = await navigator.wakeLock?.request('screen'); } catch { /* غير مدعوم */ }
  },
  stop() { this.node?.disconnect(); this.stream?.getTracks().forEach(t => t.stop()); this.ctx?.close(); this.lock?.release?.(); this.ctx = this.stream = this.node = this.lock = null; $('mic-ring').style.transform = ''; },
};

/* ---------- جلسة التسميع ---------- */
const STATUS = {
  idle: 'اضغطي الميكروفون واقرئي من أي موضع', idleHide: 'الآيات مخفية. اضغطي الميكروفون وسمّعي من حفظكِ',
  listening: 'أسمعكِ…', locating: 'أسمعكِ… أبحث عن موضع التلاوة', unclear: 'لم أسمع بوضوح، أعيدي من فضلكِ', paused: 'توقّف مؤقت', checking: 'لحظة…', search: 'اقرئي الآية التي تبحثين عنها…',
};
function setStatus(key, cls = '') { const s = $('status'); s.textContent = STATUS[key] ?? key; s.className = 'status ' + cls; }
function idleStatus() { setStatus(store.data.settings.hide ? 'idleHide' : 'idle'); }
function mistakeCount() { if (!app.session) return 0; let n = tracker.extras.length + tracker.previewExtras.length; const seen = new Set(); for (const m of [tracker.sealed, tracker.preview]) for (const [g, s] of m) if (!seen.has(g) && s.status !== 'ok') { seen.add(g); n++; } return n; }
function updateDock() {
  const s = app.session, live = !!s?.live, listen = $('dock').dataset.mode === 'listen';
  $('row-recite').hidden = listen; $('row-listen').hidden = !listen; $('pl-info').hidden = !listen;
  $('mic').classList.toggle('on', live); $('mic').setAttribute('aria-label', live ? 'توقّف مؤقت' : 'ابدئي التسميع');
  $('btn-listen').hidden = !!s; $('btn-peek').hidden = !s;
  $('btn-end').hidden = listen || !s || live;
  const chip = $('mistakes-chip'); chip.hidden = !s || listen;
  if (s) { const n = mistakeCount(); chip.textContent = n ? `الأخطاء: ${ar(n)}` : 'لا أخطاء'; chip.classList.toggle('none', !n); }
  $('btn-hide').setAttribute('aria-pressed', store.data.settings.hide); $('hide-label').textContent = store.data.settings.hide ? 'إظهار الآيات' : 'إخفاء الآيات';
}
function onWords(m) {
  const s = app.session; if (!s) return;
  if (s.search) return searchWords(m);
  const r = tracker.feed(m.final, m.tentative, m.now + (m.end ? 5 : 0), m.held);
  if (r.cutAt !== undefined) asr.post({ type: 'cut', t: r.cutAt }); else if (r.softAt !== undefined) asr.post({ type: 'soft', t: r.softAt, text: r.softText });      // نهاية آية بلا وقفة: نافذة التعرّف تبدأ بعدها
  if (m.end) { tracker.finish(); s.stopping?.(); }
  if (s.live) { if (!r.located) setStatus(r.unclear ? 'unclear' : 'locating', r.unclear ? 'warn' : 'live'); else setStatus(r.unclear ? 'unclear' : 'listening', r.unclear ? 'warn' : 'live'); }
  if (tracker.located) { const head = Math.min(tracker.head, Q.W - 1), p = Q.pageOfWord(head); if (p !== app.page && (s.live || m.end)) { goto(p); updateDock(); return; } }
  paint(); updateDock();
  if (m.ms && window.__intisar) window.__intisar.lastMs = m.ms, window.__intisar.lastWin = m.win;
}
function ensureSession() {
  if (app.session) return;
  const start = app.cursor ?? Q.firstWordOfPage(app.page);
  tracker.reset(start); app.session = { live: false, hidden: store.data.settings.hide, startPage: app.page }; lastStatus = new Map();
}
async function startListening() {
  if (app.session?.live) return; app.player?.pause();
  $('mic').classList.add('busy');
  try {
    await asr.load(); ensureSession();
    const s = app.session;
    // إن غيّرت الصفحة أثناء التوقف: نبدأ من أول الصفحة الجديدة
    if (tracker.located && Q.pageOfWord(Math.min(tracker.head, Q.W - 1)) !== app.page) tracker.moveTo(Q.firstWordOfPage(app.page));
    asr.onWords = onWords; asr.post({ type: 'start' }); await mic.start();
    s.live = true; setStatus(tracker.located ? 'listening' : 'locating', 'live');
  } catch (err) {
    console.error(err);
    toast(err.name === 'NotAllowedError' ? 'اسمحي للتطبيق باستعمال الميكروفون ثم اضغطي الزر من جديد' : err.name === 'NotFoundError' ? 'لم أجد ميكروفوناً في هذا الجهاز' : 'تعذّر تشغيل السمع. تأكدي من الاتصال أول مرة ثم أعيدي المحاولة');
    if (app.session && !tracker.located && !tracker.sealed.size) app.session = null;
  }
  $('mic').classList.remove('busy'); updateDock(); paint();
}
function pauseListening() {
  const s = app.session; if (!s?.live) return Promise.resolve();
  s.live = false; mic.stop(); setStatus('checking'); updateDock();
  return new Promise(res => { s.stopping = () => { s.stopping = null; setStatus('paused'); paint(); updateDock(); res(); }; asr.post({ type: 'stop' }); setTimeout(() => s.stopping?.(), 4000); });
}
$('mic').onclick = () => (app.session?.live ? pauseListening() : startListening());
$('btn-peek').onclick = () => { if (!app.session) return; const g = tracker.peek(); if (g >= 0) { gotoWord(g); paint(); updateDock(); } };
$('btn-hide').onclick = () => { const st = store.data.settings; st.hide = !st.hide; store.save(); if (app.session) app.session.hidden = app.session.hidden || st.hide; paint(); updateDock(); if (!app.session) idleStatus(); };
$('btn-end').onclick = () => endSession();
$('mistakes-chip').onclick = () => { if (app.session) showSummary(tracker.summary(), true); };

async function endSession() {
  const s = app.session; if (!s) return; await pauseListening();
  const sum = tracker.summary();
  if (sum.recited) { store.addSession(sum, s.hidden, Q); showSummary(sum, false); }
  app.session = null; app.cursor = null; tracker.reset(Q.firstWordOfPage(app.page)); idleStatus(); paint(); updateDock();
}
export function ayahHTML(vi, marks = {}) { let h = ''; for (let g = Q.verseWord[vi]; g < Q.verseWord[vi + 1]; g++) h += `<span class="w ${marks[g] || ''}">${Q.text[Q.wordFlat[g]]}</span> `; return h + `<span class="e">${ar(Q.verses[vi][1])}</span>`; }
export const verseLabel = vi => `سورة ${Q.suras[Q.verses[vi][0] - 1].name}، الآية ${ar(Q.verses[vi][1])}`;
export function rangeLabel(lo, hi) { const a = Q.verseOfWord(lo), b = Q.verseOfWord(hi); const sa = Q.suras[a.s - 1].name; return a.s === b.s ? `سورة ${sa} (${a.a === b.a ? ar(a.a) : ar(a.a) + '–' + ar(b.a)})` : `من ${sa} ${ar(a.a)} إلى ${Q.suras[b.s - 1].name} ${ar(b.a)}`; }
/** قائمة أخطاء مجمّعة حسب الآية */
export function mistakesHTML(mistakes, extras, skipped = []) {
  let h = ''; const skip = new Set(skipped);
  for (const vi of skipped) h += `<div class="mistake m-missed"><p class="ayah">${ayahHTML(vi)}</p><p class="note"><b>${verseLabel(vi)} لم أسمعها</b>، كأنها تُخطّيت.</p></div>`;
  const by = new Map(); const add = (vi, x) => { if (!by.has(vi)) by.set(vi, []); by.get(vi).push(x); };
  for (const m of mistakes) { const vi = Q.wordVerse[m.g]; if (!skip.has(vi)) add(vi, m); }
  for (const e of extras) add(Q.wordVerse[Math.min(e.at, Q.W - 1)], { g: e.at, status: 'extra', heard: e.heard });
  for (const [vi, ms] of [...by].sort((a, b) => a[0] - b[0])) {
    const marks = {}; ms.forEach(m => { if (m.status !== 'extra') marks[m.g] = m.status; });
    const word = g => `«${Q.text[Q.wordFlat[Math.min(g, Q.W - 1)]]}»`;
    const notes = ms.map(m => m.status === 'wrong' ? `${word(m.g)} سمعتُها: <b>${esc(m.heard || '؟')}</b>${m.fixed ? ' (صحّحتِها بعدها)' : ''}` : m.status === 'missed' ? `${word(m.g)} لم أسمعها${m.fixed ? ' (قرأتِها بعدها)' : ''}` : m.status === 'hint' ? `${word(m.g)} بتذكير` : `كلمة زائدة قبل ${word(m.g)}: <b>${esc(m.heard)}</b>`);
    const kind = ms.some(m => m.status === 'wrong' || m.status === 'extra') ? '' : ms.some(m => m.status === 'missed') ? ' m-missed' : ' m-hint';
    h += `<div class="mistake${kind}"><p class="ayah">${ayahHTML(vi, marks)}</p><p class="note">${verseLabel(vi)}: ${notes.join('، ')}</p></div>`;
  }
  return h;
}
function showSummary(sum, live) {
  const errors = sum.wrong + sum.missed + sum.extra;
  const verdict = !sum.recited ? 'لم أسمع تلاوة بعد' : errors + sum.hint === 0 ? `ما شاء الله، ${nWords(sum.recited)} دون خطأ` : `سمّعتِ ${nWords(sum.recited)}. هذه مواضع تستحق المراجعة`;
  const h = `<h3>${live ? 'الأخطاء حتى الآن' : 'نتيجة التسميع'}</h3><p class="lead">${sum.recited ? rangeLabel(sum.lo, sum.hi) : ''}</p>
    <p class="verdict">${verdict}</p>
    <div class="stats" style="grid-template-columns:repeat(4,1fr)"><div class="stat s-ok"><b>${ar(sum.ok)}</b><span>صحيحة</span></div><div class="stat s-wrong"><b>${ar(sum.wrong)}</b><span>مختلفة</span></div><div class="stat s-missed"><b>${ar(sum.missed)}</b><span>ناقصة</span></div><div class="stat s-wrong"><b>${ar(sum.extra)}</b><span>زائدة</span></div></div>
    <div style="margin-top:12px">${mistakesHTML(sum.mistakes, sum.extras, sum.skipped)}</div>
    <div class="btn-row">${live ? '' : `<button class="btn btn-quiet" id="sum-again">أعيدي المقطع</button>`}<button class="btn btn-primary" id="sum-ok">${live ? 'متابعة' : 'تمّ'}</button></div>`;
  const body = openSheet(h);
  body.querySelector('#sum-ok').onclick = closeSheet;
  const again = body.querySelector('#sum-again'); if (again) again.onclick = () => { closeSheet(); app.cursor = Q.verseWord[Q.wordVerse[sum.lo]]; gotoWord(app.cursor); paint(); toast('سأتابعكِ من بداية المقطع. اضغطي الميكروفون'); };
}

/* ---------- لمس كلمة ---------- */
pageEl.addEventListener('click', e => {
  if (Date.now() - swiped < 350) return;
  const el = e.target.closest('.w, .e'); if (!el || app.session?.live) return;
  const g = el.classList.contains('w') ? +el.dataset.g : Q.verseWord[+el.dataset.v];
  const st = app.session ? tracker.get(g) : null;
  if (st && st.status !== 'ok') return mistakeSheet(g, st);
  ayahSheet(g);
});
const KIND = { wrong: 'كلمة مختلفة', missed: 'كلمة ناقصة (لم أسمعها)', hint: 'كُشفت بتذكير' };
function mistakeSheet(g, st) {
  const c = store.data.mist[g]?.c || 0;
  const body = openSheet(`<h3>${KIND[st.status]}</h3><p class="lead">${verseLabel(Q.wordVerse[g])}</p><p class="quran">${Q.text[Q.wordFlat[g]]}</p>
    ${st.heard ? `<div class="heard-box"><small>الذي سمعتُه</small><b>${esc(st.heard)}</b></div>` : ''}
    ${c ? `<p class="lead">أخطأتِ في هذه الكلمة ${nTimes(c)} من قبل.</p>` : ''}
    <div class="stack"><button class="btn btn-quiet" id="ms-play">استمعي للآية</button><button class="btn btn-quiet" id="ms-not">ليست خطأ، احذفيها</button><button class="btn btn-primary" id="ms-close">إغلاق</button></div>`);
  body.querySelector('#ms-close').onclick = closeSheet;
  body.querySelector('#ms-not').onclick = () => { tracker.removeMistake(g); closeSheet(); paint(); updateDock(); };
  body.querySelector('#ms-play').onclick = () => { closeSheet(); app.player.playVerse(Q.wordVerse[g], { once: true }); };
}
function ayahSheet(g) {
  const vi = Q.wordVerse[g], c = store.data.mist[g]?.c || 0, first = Q.verseWord[vi];
  const body = openSheet(`<h3>${verseLabel(vi)}</h3>${c ? `<p class="lead">أخطأتِ في «${Q.text[Q.wordFlat[g]]}» ${nTimes(c)} من قبل.</p>` : '<p class="lead">ماذا تريدين؟</p>'}
    <div class="stack"><button class="btn btn-primary" id="as-recite">سمّعي من هذه الآية</button><button class="btn btn-quiet" id="as-play">استمعي من هذه الآية</button><button class="btn btn-quiet" id="as-rep">كرّري هذه الآية للحفظ</button>
    ${c ? '<button class="btn btn-quiet" id="as-clear">احذفي خطأ هذه الكلمة من السجل</button>' : ''}</div>`);
  body.querySelector('#as-recite').onclick = async () => { closeSheet(); if (app.session) await endSession(); app.cursor = first; paint(); toast('اضغطي الميكروفون وابدئي من هذه الآية'); };
  body.querySelector('#as-play').onclick = () => { closeSheet(); app.player.playVerse(vi); };
  body.querySelector('#as-rep').onclick = () => { closeSheet(); app.player.playVerse(vi, { repeatAyah: Math.max(3, store.data.settings.ayahRep), from: vi, to: vi }); };
  const cl = body.querySelector('#as-clear'); if (cl) cl.onclick = () => { store.removeHistoryMistake(g); closeSheet(); paint(); };
}

/* ---------- البحث بالصوت ---------- */
export async function voiceSearch() {
  if (app.session) await endSession();
  try { await asr.load(); } catch { return toast('تعذّر تشغيل السمع'); }
  const words = []; app.session = { live: true, search: true, words }; asr.onWords = onWords; asr.post({ type: 'start' });
  try { await mic.start(); } catch { app.session = null; return toast('اسمحي للتطبيق باستعمال الميكروفون'); }
  setStatus('search', 'live'); $('mic').classList.add('on'); toast('اقرئي أي آية وسأذهب إلى موضعها', 5000);
  app.session.timer = setTimeout(() => stopSearch('لم أتعرّف على الآية. جرّبي مرة ثانية'), 20000);
}
function stopSearch(msg) { const s = app.session; if (!s?.search) return; clearTimeout(s.timer); mic.stop(); asr.post({ type: 'stop' }); app.session = null; idleStatus(); updateDock(); if (msg) toast(msg); }
function searchWords(m) {
  const s = app.session; for (const w of m.final) s.words.push(w.text);
  const hyp = s.words.concat(m.tentative.slice(0, -1).map(w => w.text)); if (hyp.length < 3) return;
  const g = tracker.locate(hyp, Q.firstWordOfPage(app.page)); if (g < 0) { if (s.words.length > 14) s.words.splice(0, 6); return; }
  stopSearch(); const vi = Q.wordVerse[g]; app.cursor = Q.verseWord[vi]; gotoWord(g); paint(); toast(verseLabel(vi));
}

/* ---------- تجربة بملف صوتي (نفس مسار المايك) ---------- */
async function feedAudio(arrayBuffer, speed = 4) {
  await asr.load(); const tmp = new AudioContext(); const buf = await tmp.decodeAudioData(arrayBuffer); tmp.close();
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000); const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const x = (await off.startRendering()).getChannelData(0);
  ensureSession(); const s = app.session; asr.onWords = onWords; asr.post({ type: 'start' }); s.live = true; setStatus('locating', 'live'); updateDock();
  for (let o = 0; o < x.length && app.session === s && s.live; o += 1600) { const c = x.slice(o, o + 1600); asr.post({ type: 'audio', samples: c }, [c.buffer]); await new Promise(r => setTimeout(r, 100 / speed)); }
  await new Promise(r => setTimeout(r, 600));
  if (app.session === s) { s.live = false; await new Promise(res => { s.stopping = () => { s.stopping = null; res(); }; asr.post({ type: 'stop' }); setTimeout(() => s.stopping?.(), 5000); }); setStatus('paused'); paint(); updateDock(); }
}
$('file-input').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) feedAudio(await f.arrayBuffer(), 1).catch(err => { console.error(err); toast('تعذّر قراءة الملف الصوتي'); }); };

/* ---------- قفل الخصوصية ---------- */
const FAMILY = '9dc436603a5bb8ef1d59960c4032223dfcb8835a2fc22ddf584f552691a8c800';   // بصمة رمز العائلة (الرمز نفسه في tools/family-code.txt ولا يُنشر)
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('intisar:' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function lockScreen(msg, check) {
  return new Promise(resolve => {
    let pin = ''; const dots = $('pin-dots'), pad = $('pin-pad'); $('lock-msg').textContent = msg; $('lock').hidden = false;
    const draw = () => { dots.innerHTML = Array.from({ length: 6 }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join(''); };
    pad.innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(k => k ? `<button data-k="${k}">${k === '⌫' ? k : ar(k)}</button>` : '<span></span>').join('');
    pad.onclick = async e => { const k = e.target.dataset?.k; if (!k) return; if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k; draw();
      if (pin.length === 6) { if (await check(pin)) { $('lock').hidden = true; resolve(pin); } else { dots.classList.add('bad'); setTimeout(() => { dots.classList.remove('bad'); pin = ''; draw(); }, 320); } } };
    draw();
  });
}
async function gate() {
  const st = store.data.settings;
  if (!st.unlocked && !['localhost', '127.0.0.1'].includes(location.hostname)) { await lockScreen('اكتبي رمز العائلة (مرة واحدة على هذا الجهاز)', async p => (await sha(p)) === FAMILY); st.unlocked = true; store.save(); }
  if (st.pin) await lockScreen('اكتبي رمز الدخول', async p => (await sha(p)) === st.pin);
}
export async function setPin() {
  const p = await lockScreen('اختاري رمز دخول من ٦ أرقام', async () => true);
  await lockScreen('أعيدي كتابة الرمز للتأكيد', async q => q === p); store.data.settings.pin = await sha(p); store.save(); toast('حُفظ رمز الدخول');
}

/* ---------- البداية ---------- */
(async () => {
  const m = await (await fetch('data/mushaf.json')).json();
  Q = app.Q = buildQuran(m); store.load(Q.W); tracker = app.tracker = new Tracker(Q);
  await gate();
  try { await document.fonts.load('40px Hafs', 'بسم'); } catch { /* */ }
  app.page = Math.max(1, Math.min(604, store.data.last.page || 1));
  if (new URLSearchParams(location.search).has('test')) { store.data.settings.test = true; store.save(); }
  app.player = new Player({ Q, app, paint, goto, toast, openSheet, closeSheet, updateDock, pauseRecite: () => app.session && endSession(), idleStatus });
  initPanels({ app, goto, gotoWord, paint, renderPage, toast, openSheet, closeSheet, openOverlay, closeOverlay, voiceSearch, setPin, updateDock, endSession, idleStatus });
  $('btn-listen').onclick = () => app.player.open();
  renderPage(0); idleStatus(); updateDock();
  window.__intisar = { app, store, tracker, asr, feedUrl: async (url, speed) => feedAudio(await (await fetch(url)).arrayBuffer(), speed), endSession, startListening, pauseListening, goto };
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.storage?.persist?.();
})();
