// شاشة المصحف: قراءة، استماع، حفظ (تسميع). محرك التعرّف والمتابعة (tracker / asr-worker / stream-decoder / align) في ./engine/ (نسخة المعاينة من محرك النسخة المستقرة، تُصلَح فيها أخطاء التسميع دون المساس بالمستقرة).
import { arQ, $, ar, esc, sheet, toast } from './ui.js';
import { quran } from './quran-data.js';
import { store } from './store.js';
import { Player, nAyat, nWords, nTimes } from './player.js';
import { Tracker } from './engine/tracker.js';
import { profiles } from './profile.js';

export const M = { page: 1, mode: 'read', session: null, cursor: null, focus: null, open: false };
let Q, tracker, player, pageEl, nav, wordEls = new Map(), measureCtx, lastStatus = new Map(), swiped = 0;
const widthCache = new Map(), clampP = p => Math.max(1, Math.min(604, p | 0 || 1));
const IC = { back: 'M9 5l7 7-7 7', view: 'M4 18 9.5 6 15 18M6 14h7M17 18v-6.5a2.5 2.5 0 0 1 5 0V18M17 15h5', prev: 'M7 6l8 6-8 6zM18 6v12', next: 'M17 6l-8 6 8 6zM6 6v12', play: 'M8 5.5v13l11-6.5z', pause: 'M8 5v14M16 5v14', gear: 'M5 8h9M18 8h1M5 16h1M10 16h9M16 6v4M8 14v4',
  mic: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3' };
const svg = (k, id = '') => `<svg viewBox="0 0 24 24" ${id}><path d="${IC[k]}"/></svg>`;
const MODES = [['read', 'قراءة'], ['listen', 'استماع'], ['hifz', 'حفظ']];
// تمرير داخل حاوية واحدة فقط (scrollIntoView يحرّك الشاشة كلها)
const center = (el, box, smooth) => { if (!el || !box) return; const a = el.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollTo({ top: box.scrollTop + a.top - b.top - box.clientHeight / 2 + a.height / 2, behavior: smooth ? 'smooth' : 'auto' }); };
const S = () => store.data.settings, hiding = () => M.mode === 'hifz' && S().hide;

/* ---------- فتح وإغلاق ---------- */
export async function openMushaf(host, mode, navFn, opts = {}) {
  nav = navFn; M.open = true; host.classList.add('bare');
  host.innerHTML = `<div class="mushaf" id="mushaf">
    <header class="m-top"><button class="round" id="m-back" aria-label="رجوع">${svg('back')}</button><button class="m-where" id="m-where" aria-label="الفهرس"><b id="m-sura">&nbsp;</b><small id="m-meta">&nbsp;</small></button><button class="round" id="m-opts" aria-label="العرض والسجل">${svg('view')}</button></header>
    <span class="seg m-modes" id="m-modes" style="--n:3;--k:${MODES.findIndex(m => m[0] === mode)}"><i></i>${MODES.map(m => `<button data-m="${m[0]}" aria-pressed="${m[0] === mode}">${m[1]}</button>`).join('')}</span>
    <div class="m-stage" id="m-stage"><div class="page" id="page"></div><div class="m-rail" id="m-rail" hidden><button class="m-knob" id="m-knob" aria-label="تمرير تلقائي: اسحب للأسفل لتزيد السرعة"><svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg><b id="m-spd"></b></button></div></div>
    <footer class="m-dock">
      <div class="m-load" id="m-load" hidden><span>تجهيز السمع على جهازك (مرة واحدة)…</span><div class="bar"><i id="m-fill"></i></div></div>
      <div class="m-chips"><button class="chip" id="h-chip" hidden></button><button class="chip gold" id="h-end" hidden>إنهاء وعرض النتيجة</button></div>
      <div class="m-rep" id="pl-rep" hidden><span id="pl-rep-t" role="status"></span><button class="btn line" id="pl-rep-stop">إيقاف</button><button class="btn gold" id="pl-rep-go">أكمل التلاوة</button></div>
      <p class="m-status" id="m-status" role="status">&nbsp;</p>
      <div class="m-row" id="row-read"><button class="btn line" id="r-prev">السابقة</button><button class="btn line" id="r-idx">الفهرس</button><button class="btn line" id="r-next">التالية</button></div>
      <div class="m-row five" id="row-listen" hidden><span></span><button class="round" id="pl-prev" aria-label="الآية السابقة">${svg('prev')}</button><button class="m-big" id="pl-play" aria-label="تشغيل">${svg('play', 'id="pl-ic"')}</button><button class="round" id="pl-next" aria-label="الآية التالية">${svg('next')}</button><button class="round" id="pl-opts" aria-label="خيارات الاستماع">${svg('gear')}</button></div>
      <div class="m-row" id="row-hifz" hidden><button class="btn line" id="h-hide" aria-pressed="false"></button><button class="m-big mic" id="mic" aria-label="بدء التسميع">${svg('mic')}</button><button class="btn line" id="h-left"></button></div>
    </footer><input type="file" id="m-file" accept="audio/*" hidden></div>`;
  pageEl = $('page'); M.mode = mode; M.exam = opts.exam || null; M.session = null; M.cursor = null; M.focus = null;
  Q = await quran(); tracker ||= new Tracker(Q); await store.load(Q.W);
  try { await document.fonts.load('40px Hafs', 'بسم'); } catch { /* */ }
  if (M.exam) { M.exam.prevHide = S().hide; S().hide = true; }        // امتحان التسميع: الآيات مخفية لهذه الزيارة فقط
  if (!M.open || !$('mushaf')) return;
  player ||= new Player({ Q, page: () => M.page, goto: p => { if (!scrollMode()) goto(p); }, paint: () => paint(),
    ui: (playing, busy) => { const b = $('pl-play'); if (!b) return; b.classList.toggle('on', playing); b.classList.toggle('busy', busy); b.setAttribute('aria-label', playing ? 'إيقاف مؤقت' : 'تشغيل'); $('pl-ic').firstChild.setAttribute('d', IC[playing ? 'pause' : 'play']); },
    repeat: f => { const el = $('pl-rep'); if (!el) return; el.hidden = !f; if (f) $('pl-rep-t').textContent = `تكرار الآية ${ar(Q.verses[f.vi][1])}: ${ar(f.n)} من ${ar(f.total)}`; },
    info: (line, where) => { if (M.mode === 'listen' && $('m-status')) { $('m-status').textContent = `${where} · ${line}`; $('m-status').className = 'm-status'; } } });
  M.player = player;                                                   // للفحص الآلي
  M.page = clampP(opts.page ?? store.data.last.page); tracker.reset(firstWord()); wire();
  if (opts.word != null) { M.cursor = Q.verseWord[Q.wordVerse[opts.word]]; M.focus = opts.word; M.page = Q.pageOfWord(opts.word); }
  renderPage(0); await enterMode(mode);
  window.__next.mushaf = { M, store, tracker, asr, player, goto, endSession, startListening, pauseListening, setMode, feedUrl: async (url, speed) => feedAudio(await (await fetch(url)).arrayBuffer(), speed) };
}
/** يُستدعى قبل مغادرة الشاشة: يحفظ الجلسة الجارية ويوقف المايك والتلاوة. */
export async function closeMushaf() {
  if (!M.open) return; M.open = false;
  if (M.session?.search) stopSearch();
  else if (M.session) { await pauseListening(); const sum = tracker.summary(); if (sum.recited) store.addSession(sum, M.session.hidden, Q); M.session = null; }
  if (M.exam) { store.data.settings.hide = M.exam.prevHide; M.exam = null; store.save(); }
  player?.close(); mic.stop(); await store.flush(); pageEl = null;
}
function wire() {
  $('m-back').onclick = () => nav('home'); $('m-where').onclick = $('r-idx').onclick = indexSheet; $('m-opts').onclick = viewSheet;
  $('m-modes').onclick = e => { const b = e.target.closest('[data-m]'); if (b) setMode(b.dataset.m); };
  $('r-next').onclick = () => (scrollMode() ? gotoSura(curSura + 1) : goto(M.page + 1)); $('r-prev').onclick = () => (scrollMode() ? gotoSura(curSura - 1) : goto(M.page - 1));
  pageEl.addEventListener('scroll', onScroll, { passive: true }); auto.wire();
  $('pl-play').onclick = () => (player.playing ? player.pause() : player.play()); $('pl-next').onclick = () => player.skip(1); $('pl-prev').onclick = () => player.skip(-1); $('pl-opts').onclick = () => player.options(); $('pl-rep-go').onclick = () => player.endRepeat(true); $('pl-rep-stop').onclick = () => player.endRepeat(false);
  $('mic').onclick = () => (M.session?.live ? (M.session.search ? stopSearch() : pauseListening()) : startListening());
  $('h-hide').onclick = () => { const st = S(); st.hide = !st.hide; store.save(); if (M.session) M.session.hidden = M.session.hidden || st.hide; paint(); updateDock(); if (!M.session) idleStatus(); };
  $('h-left').onclick = () => { if (!M.session) return historySheet(); const g = tracker.peek(); if (g >= 0) { gotoWord(g); paint(); updateDock(); } };
  $('h-end').onclick = () => endSession(); $('h-chip').onclick = () => { if (M.session) showSummary(tracker.summary(), true); };
  $('m-file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) feedAudio(await f.arrayBuffer(), 1).catch(err => { console.error(err); toast('تعذّر قراءة الملف الصوتي'); }); };
  pageEl.addEventListener('click', onTap);
  let sx = 0, sy = 0, st = 0, on = false; const stage = $('m-stage');
  stage.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; st = Date.now(); on = true; });
  stage.addEventListener('pointerup', e => { if (!on) return; on = false; if (scrollMode()) return; const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - st < 700) { swiped = Date.now(); goto(M.page + (dx > 0 ? 1 : -1)); } });
  stage.addEventListener('pointercancel', () => { on = false; });
}
addEventListener('resize', () => { if (M.open && pageEl && Q) fit(); });
addEventListener('pointerup', () => { auto.held = false; }); addEventListener('pointercancel', () => { auto.held = false; });
addEventListener('keydown', e => { if (!M.open || !Q || !pageEl || $('app').classList.contains('sheet-open') || e.target.tagName === 'INPUT') return; if (scrollMode()) { if (e.key === 'ArrowLeft') gotoSura(curSura + 1); if (e.key === 'ArrowRight') gotoSura(curSura - 1); return; } if (e.key === 'ArrowLeft') goto(M.page + 1); if (e.key === 'ArrowRight') goto(M.page - 1); });

async function enterMode(mode) {
  M.mode = mode; const el = $('m-modes'); [...el.querySelectorAll('button')].forEach((b, i) => { const on = b.dataset.m === mode; b.setAttribute('aria-pressed', on); if (on) el.style.setProperty('--k', i); });
  if (mode === 'listen') { $('m-status').textContent = '…'; try { await player.open(Q.wordVerse[M.cursor ?? firstWord()]); } catch { toast('تعذّر تحميل قائمة القرّاء. تأكد من الاتصال أول مرة'); } }
  updateDock(); if (mode !== 'listen') idleStatus(); paint(); auto.show();
}
export async function setMode(mode) {
  if (mode === M.mode) return;
  if (M.session?.search) stopSearch(); else if (M.session) await endSession();
  if (M.mode === 'listen') player.close();
  await enterMode(mode);
}

/* ---------- رسم الصفحة ---------- */
const BASMALA = () => Q.verses[0][2].join(' ');
function lineWidths(p) {
  if (widthCache.has(p)) return widthCache.get(p);
  measureCtx ||= document.createElement('canvas').getContext('2d'); measureCtx.font = '100px Hafs';
  const out = Q.pages[p - 1].map(l => { if (!l || typeof l[0] !== 'number') return 0; let w = 0, n = 0; for (let f = l[0]; f <= l[1]; f++) { w += measureCtx.measureText(Q.text[f] ?? ar(Q.verses[Q.flatVerse[f]][1])).width + 8; n++; } return w + (n - 1) * 20; });
  widthCache.set(p, out); return out;
}
function fit() {
  if (S().layout === 'flow') { pageEl.style.removeProperty('--fs'); return; }
  if (scrollMode()) {                                            // خط واحد للسورة كلها: على عرض أطول سطر فيها (كما في صفحة المصحف)
    const cs = getComputedStyle(pageEl), iw = pageEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); let max = 1;
    for (const b of suraBlocks(curSura)) { const w = lineWidths(b.p); for (const i of b.idx) if (w[i] > max) max = w[i]; }
    pageEl.style.setProperty('--fs', Math.min(iw / max * 100, 46).toFixed(2) + 'px'); return; }
  const w = lineWidths(M.page), max = Math.max(...w), n = Q.pages[M.page - 1].length, cs = getComputedStyle(pageEl);
  const iw = pageEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ih = pageEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  pageEl.style.setProperty('--fs', Math.min(iw / max * 100, ih / (Math.max(n, 9) * 1.78), 46).toFixed(2) + 'px');
}
/* ---------- التمرير العمودي: كل سورة وحدها (طلب فؤاد بدل التقليب يميناً ويساراً) ---------- */
const scrollMode = () => S().scroll !== false;
/** أول كلمة في الصفحة الظاهرة، ومن السورة المعروضة إن كانت الصفحة تجمع أكثر من سورة (٦٠٤) */
const firstWord = () => { const g = Q.firstWordOfPage(M.page); return scrollMode() && curSura ? Math.max(g, Q.verseWord[Q.suraVerse[curSura]]) : g; };
let curSura = 0, scrollRaf = 0;
const blockCache = new Map();
/** صفحات السورة وأسطرها منها فقط (رأس السورة والبسملة معها). سور المدينة تبدأ بسطر جديد فلا يختلط سطر بسورتين */
function suraBlocks(s) {
  if (blockCache.has(s)) return blockCache.get(s);
  const v0 = Q.suraVerse[s], v1 = (s < 114 ? Q.suraVerse[s + 1] : Q.V) - 1, p0 = Math.max(1, Q.pageOfWord(Q.verseWord[v0]) - 1), p1 = Q.pageOfWord(Q.verseWord[v1 + 1] - 1), out = [];
  for (let p = p0; p <= p1; p++) { let cur = 0; const idx = []; Q.pages[p - 1].forEach((l, i) => { if (!l) return; if (l[0] === 's') cur = l[1]; else if (l[0] !== 'b') cur = Q.verses[Q.flatVerse[l[0]]][0]; if (cur === s) idx.push(i); }); if (idx.length) out.push({ p, idx }); }
  blockCache.set(s, out); return out;
}
function renderSura(s, opts = {}) {
  s = Math.max(1, Math.min(114, s)); curSura = s; auto.stop();
  const flow = S().layout === 'flow', blocks = suraBlocks(s), nx = s < 114 ? Q.suras[s].name : '';
  let h = '';
  for (const b of blocks) h += `<section class="pg" data-p="${b.p}">${linesHTML(b.p, b.idx)}<div class="pg-n">${ar(b.p)}</div></section>`;
  h += s < 114 ? `<button class="btn gold wide next-sura" id="m-nexts" data-s="${s + 1}"><small>السورة التالية</small>سورة ${nx}</button>` : '<p class="sura-end">خُتم المصحف</p>';
  pageEl.innerHTML = h; pageEl.classList.add('scroll'); pageEl.classList.toggle('flow', flow); pageEl.classList.remove('few', 'turn-fwd', 'turn-back'); pageEl.style.setProperty('--qsize', S().size + 'px');
  wordEls = new Map(); pageEl.querySelectorAll('.w').forEach(el => wordEls.set(+el.dataset.g, el));
  $('m-nexts')?.addEventListener('click', e => { e.stopPropagation(); gotoSura(s + 1); });
  fit(); paint();
  const target = opts.word != null ? wordEls.get(opts.word) : opts.page ? pageEl.querySelector(`.pg[data-p="${opts.page}"]`) : null;
  pageEl.scrollTop = 0; if (target) { if (opts.word != null) center(target, pageEl); else pageEl.scrollTop = target.offsetTop - 6; }
  if (!blocks.some(b => b.p === M.page)) M.page = blocks[0].p;
  onScroll(true);
}
function gotoSura(s) { if (s < 1 || s > 114) return; M.focus = null; renderSura(s); M.page = suraBlocks(curSura)[0].p; header(); store.data.last.page = M.page; store.save(); }
/** الصفحة الظاهرة في أعلى الثلث الأول: للعنوان وآخر موضع قراءة */
function onScroll(now) {
  if (!scrollMode() || !pageEl) return; if (scrollRaf && now !== true) return;
  const run = () => { scrollRaf = 0; if (!pageEl) return; const top = pageEl.scrollTop + pageEl.clientHeight / 3; let p = M.page;
    for (const el of pageEl.querySelectorAll('.pg')) { if (el.offsetTop <= top) p = +el.dataset.p; else break; }
    if (p !== M.page || now === true) { M.page = p; header(); store.data.last.page = p; store.save(); } };
  if (now === true) run(); else scrollRaf = requestAnimationFrame(run);
}
/* شريط التمرير التلقائي: اسحب المقبض للأسفل، وكلما سحبته أكثر أسرع النزول. يبقى حيث تركته؛ أعده للأعلى أو المسه ليتوقف */
const auto = { v: 0, r: 0, pos: 0, raf: 0, held: false,
  show() { const rail = $('m-rail'); if (!rail) return; rail.hidden = !(scrollMode() && M.mode === 'read'); pageEl?.classList.toggle('railed', !rail.hidden); if (rail.hidden) this.stop(); if (scrollMode() && pageEl) fit(); },
  set(r) { this.r = Math.max(0, Math.min(1, r)); const knob = $('m-knob'), rail = $('m-rail'); if (!knob) return;
    const H = rail.clientHeight - knob.offsetHeight; knob.style.transform = `translateY(${(this.r * H).toFixed(1)}px)`;
    this.v = this.r < 0.04 ? 0 : 4 + this.r * this.r * 110;        // بكسل/ثانية: من سطر كل ١٠ث تقريباً إلى قراءة سريعة
    const lvl = this.v ? Math.max(1, Math.round(this.r * 10)) : 0; $('m-spd').textContent = lvl ? ar(lvl) : ''; rail.classList.toggle('on', !!lvl);
    if (this.v && !this.raf) { this.pos = pageEl.scrollTop; let last = performance.now(); const step = t => { if (!this.v || !pageEl) { this.raf = 0; return; }
        const dt = Math.min(0.1, (t - last) / 1000); last = t;
        if (Math.abs(pageEl.scrollTop - this.pos) > 3) this.pos = pageEl.scrollTop;    // القارئ مرّر بيده: نكمل من موضعه
        if (!this.held) { this.pos += this.v * dt; pageEl.scrollTop = this.pos; }
        if (pageEl.scrollTop + pageEl.clientHeight >= pageEl.scrollHeight - 2) { this.stop(); return; }
        this.raf = requestAnimationFrame(step); };
      this.raf = requestAnimationFrame(step); } },
  stop() { this.v = 0; cancelAnimationFrame(this.raf); this.raf = 0; if ($('m-knob')) this.set(0); },
  wire() { const knob = $('m-knob'), rail = $('m-rail'); let y0 = 0, r0 = 0, moved = false, id = null;
    knob.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; try { knob.setPointerCapture(id); } catch { /* */ } y0 = e.clientY; r0 = this.r; moved = false; knob.classList.add('drag'); });
    knob.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const H = rail.clientHeight - knob.offsetHeight, dy = e.clientY - y0; if (Math.abs(dy) > 4) moved = true; if (moved) this.set(r0 + dy / H); });
    const up = e => { if (e.pointerId !== id) return; id = null; knob.classList.remove('drag'); if (!moved && this.r > 0) this.stop(); };
    knob.addEventListener('pointerup', up); knob.addEventListener('pointercancel', up);
    pageEl.addEventListener('pointerdown', () => { this.held = true; }); },
};
function linesHTML(p, idx) {
  const lines = Q.pages[p - 1], flow = S().layout === 'flow', w = lineWidths(p), sorted = w.filter(Boolean).sort((a, b) => a - b), median = sorted[sorted.length >> 1] || 1;
  let h = '';
  for (const i of idx ?? lines.keys()) { const l = lines[i];
    if (!l) continue;
    if (l[0] === 's') { h += `<div class="line head">سورة ${Q.suras[l[1] - 1].name}</div>`; continue; }
    if (l[0] === 'b') { h += `<div class="line basmala">${BASMALA()}</div>`; continue; }
    h += `<div class="line${!flow && (p <= 2 || w[i] < median * 0.84) ? ' center' : ''}">`;
    for (let f = l[0]; f <= l[1]; f++) { const g = Q.flatWord[f]; h += g >= 0 ? `<span class="w" data-g="${g}">${Q.text[f]}</span>` : `<span class="e" data-v="${Q.flatVerse[f]}">${arQ(Q.verses[Q.flatVerse[f]][1])}</span>`; if (flow) h += ' '; }
    h += '</div>';
  }
  return h;
}
function renderPage(dir) {
  if (scrollMode()) { const f = M.focus ?? M.cursor; renderSura(f != null && Q.pageOfWord(f) === M.page ? Q.verses[Q.wordVerse[f]][0] : Q.suraOfPage(M.page), f != null && Q.pageOfWord(f) === M.page ? { word: f } : { page: M.page }); return; }
  const p = M.page, lines = Q.pages[p - 1], flow = S().layout === 'flow';
  pageEl.innerHTML = linesHTML(p); pageEl.classList.remove('scroll'); pageEl.classList.toggle('flow', flow); pageEl.classList.toggle('few', !flow && lines.length < 12); pageEl.style.setProperty('--qsize', S().size + 'px');
  wordEls = new Map(); pageEl.querySelectorAll('.w').forEach(el => wordEls.set(+el.dataset.g, el));
  if (dir) { pageEl.classList.remove('turn-fwd', 'turn-back'); void pageEl.offsetWidth; pageEl.classList.add(dir > 0 ? 'turn-fwd' : 'turn-back'); }
  if (flow) pageEl.scrollTop = 0;
  fit(); paint(); header();
  store.data.last.page = p; store.save();
}
function header() {
  const p = M.page, first = Q.pageFirst[p - 1], f = M.focus, s = scrollMode() && curSura ? curSura : f != null && Q.pageOfWord(f) === p ? Q.verses[Q.wordVerse[f]][0] : Q.suraOfPage(p);
  $('m-sura').textContent = `سورة ${Q.suras[s - 1].name}`; $('m-meta').textContent = `صفحة ${ar(p)} · الجزء ${ar(Q.juzOfFlat(first))}`;
  const sc = scrollMode(); $('r-prev').textContent = sc ? 'السورة السابقة' : 'السابقة'; $('r-next').textContent = sc ? 'السورة التالية' : 'التالية';
  $('r-prev').disabled = sc ? curSura <= 1 : p <= 1; $('r-next').disabled = sc ? curSura >= 114 : p >= 604;
}
function goto(p, dir) { p = clampP(p);
  if (scrollMode()) { const el = pageEl.querySelector(`.pg[data-p="${p}"]`); if (el && curSura === Q.suraOfPage(p)) { pageEl.scrollTop = el.offsetTop - 6; onScroll(true); } else { M.page = p; M.focus = null; renderSura(Q.suraOfPage(p), { page: p }); } return; }
  if (p === M.page && dir !== 0) return; const d = dir ?? (p > M.page ? 1 : -1); M.page = p; if (M.focus != null && Q.pageOfWord(M.focus) !== p) M.focus = null; renderPage(d); }
function gotoWord(g, flash) { const p = Q.pageOfWord(g); M.focus = g;
  if (scrollMode()) { const s = Q.verses[Q.wordVerse[g]][0]; if (s !== curSura || !wordEls.has(g)) renderSura(s, { word: g }); else center(wordEls.get(g), pageEl, !!flash); onScroll(true); return; }
  if (p !== M.page) goto(p); else header(); if (flash || S().layout === 'flow') center(wordEls.get(g), pageEl); }

function paint() {
  if (!pageEl || !Q) return;
  const s = M.session?.search ? null : M.session, hide = hiding(), heat = S().heat;
  pageEl.classList.toggle('session', !!s && !hide); pageEl.classList.toggle('hide', hide); pageEl.classList.toggle('heat', heat && !s);
  const head = s ? tracker.head : -1, extraAt = new Set();
  if (scrollMode()) {                                              // التسميع أو التلاوة دخلا السورة التالية: نعرضها
    const want = head >= 0 && s?.live ? head : player?.playing && player.state ? Q.verseWord[player.state.vi] : -1;
    if (want >= 0 && want < Q.W && !wordEls.has(want)) { renderSura(Q.verses[Q.wordVerse[want]][0], { word: want }); return; } }
  if (s) { for (const e of tracker.extras) extraAt.add(e.at); for (const e of tracker.previewExtras) extraAt.add(e.at); }
  const pl = player && (M.mode === 'listen' || player.playing) ? player.state : null;
  for (const [g, el] of wordEls) {
    let c = 'w';
    if (s) {
      const st = tracker.get(g);
      if (st) { c += ' ' + st.status; if (st.fixed) c += ' fixed'; if (st.status === 'ok' && lastStatus.get(g) !== 'ok' && s.live) c += ' pop'; lastStatus.set(g, st.status); } else lastStatus.delete(g);
      if (extraAt.has(g)) c += ' extra';
      if (g === head && (s.live || hide)) c += ' cur';
    } else {
      if (heat) { const h = store.heat(g); if (h) c += ' h' + h; }
      if (hide && M.cursor === g) c += ' cur'; else if (M.cursor === g) c += ' start-mark';
    }
    if (pl && pl.vi === Q.wordVerse[g]) { c += ' aya-play'; if (pl.g === g) c += ' word-play'; }
    if (el.className !== c) el.className = c;
  }
  if (!s) lastStatus = new Map();
  if ((S().layout === 'flow' || scrollMode()) && s?.live) center(wordEls.get(head), pageEl, true);
  if (scrollMode() && pl && player.playing && pl.vi !== followVi) { followVi = pl.vi; const el = wordEls.get(pl.g >= 0 ? pl.g : Q.verseWord[pl.vi]), b = el && pageEl.getBoundingClientRect(), a = el && el.getBoundingClientRect();
    if (el && (a.top < b.top + b.height * 0.12 || a.bottom > b.top + b.height * 0.8)) center(el, pageEl, true); }   // الآية المتلوّة تبقى ظاهرة
}
let followVi = -1;

/* ---------- السمع: العامل والمايك (نفس مسار النسخة الحالية) ---------- */
const asr = {
  worker: null, ready: false, loading: null, onWords: null, threads: 1,
  load() {
    if (this.ready) return Promise.resolve(); if (this.loading) return this.loading;
    const bar = on => { if ($('m-load')) $('m-load').hidden = !on; }; bar(true); if ($('m-fill')) $('m-fill').style.transform = 'scaleX(0)';
    this.loading = new Promise((resolve, reject) => {
      this.worker = new Worker(new URL('./asr.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => { const m = e.data;
        if (m.type === 'progress') { if ($('m-fill')) $('m-fill').style.transform = `scaleX(${m.value})`; }
        else if (m.type === 'ready') { this.ready = true; this.threads = m.threads; bar(false); resolve(); }
        else if (m.type === 'words') this.onWords?.(m);
        else if (m.type === 'error') { console.error('asr', m.message); if (!this.ready) { bar(false); this.loading = null; reject(new Error(m.message)); } } };
      this.worker.onerror = e => { bar(false); this.loading = null; reject(new Error(e.message || 'worker')); };
      this.worker.postMessage({ type: 'load' });
    });
    return this.loading;
  },
  post(m, transfer) { this.worker.postMessage(m, transfer || []); },
};
function resampler(from) {            // إلى 16k بالاستيفاء الخطي
  if (from === 16000) return x => x; const ratio = from / 16000; let pos = 0, last = 0;
  return x => { const out = new Float32Array(Math.ceil((x.length - pos) / ratio)); let n = 0;
    for (; pos < x.length; pos += ratio) { const i = Math.floor(pos), a = i === 0 ? last : x[i - 1], b = x[i]; out[n++] = pos < 1 && i === 0 ? b : a + (b - a) * (pos - i); }
    pos -= x.length; last = x[x.length - 1]; return out.subarray(0, n); };
}
const mic = {
  ctx: null, stream: null, node: null, lock: null,
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    try { this.ctx = new AudioContext({ sampleRate: 16000 }); } catch { this.ctx = new AudioContext(); }
    await this.ctx.audioWorklet.addModule(new URL('../../js/pcm-worklet.js', import.meta.url));
    const src = this.ctx.createMediaStreamSource(this.stream); this.node = new AudioWorkletNode(this.ctx, 'pcm');
    const rs = resampler(this.ctx.sampleRate), btn = $('mic');
    this.node.port.onmessage = e => { const x = rs(e.data); let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
      btn.style.setProperty('--lvl', (1 + Math.min(.4, Math.sqrt(s / x.length) * 7)).toFixed(3));
      diag.audio(x); const c = x.slice(); asr.post({ type: 'audio', samples: c }, [c.buffer]); };
    src.connect(this.node);
    try { this.lock = await navigator.wakeLock?.request('screen'); } catch { /* غير مدعوم */ }
  },
  stop() { this.node?.disconnect(); this.stream?.getTracks().forEach(t => t.stop()); this.ctx?.close(); this.lock?.release?.(); this.ctx = this.stream = this.node = this.lock = null; $('mic')?.style.removeProperty('--lvl'); },
};

/* ---------- تسجيل التشخيص (اختياري من الإعدادات): صوت الجلسة وما سمعه المحرّك، يبقى على الجهاز ولا يُرسل إلا بمشاركة القارئ ---------- */
const diag = { rec: null, MAX: 16000 * 360,
  on() { return !!profiles.settings?.diag; },
  begin(cursor) { this.rec = this.on() ? { at: new Date().toISOString(), cursor, page: M.page, hidden: S().hide, ua: navigator.userAgent, chunks: [], n: 0, log: [] } : null; },
  audio(x) { const r = this.rec; if (!r || r.n >= this.MAX) return; const y = new Int16Array(x.length); for (let i = 0; i < x.length; i++) y[i] = Math.max(-32768, Math.min(32767, x[i] * 32767)); r.chunks.push(y); r.n += y.length; },
  mark(type) { const r = this.rec; if (r) r.log.push({ type, at: r.n / 16000 }); },
  words(m) { const r = this.rec; if (!r) return; const w = a => a && a.map(x => [x.text, +x.t0.toFixed(2), +x.t1.toFixed(2), x.voiced ? 1 : 0]);
    r.log.push({ at: r.n / 16000, now: m.now, f: w(m.final), t: w(m.tentative), h: w(m.held), end: !!m.end, head: tracker.head, pos: tracker.pos }); },
  files(sum) { const r = this.rec; if (!r || !r.n) return null; const pcm = new Int16Array(r.n); let o = 0; for (const c of r.chunks) { pcm.set(c, o); o += c.length; }
    const h = new DataView(new ArrayBuffer(44)), s = (o, t) => [...t].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
    s(0, 'RIFF'); h.setUint32(4, 36 + pcm.byteLength, true); s(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, 16000, true); h.setUint32(28, 32000, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); s(36, 'data'); h.setUint32(40, pcm.byteLength, true);
    const name = 'intisar-' + r.at.replace(/[:.]/g, '-').slice(0, 19);
    const info = { ...r, chunks: undefined, n: undefined, seconds: r.n / 16000, result: sum && { ok: sum.ok, mistakes: sum.mistakes.map(m => ({ g: m.g, status: m.status, heard: m.heard, word: Q.text[Q.wordFlat[m.g]] })), extras: sum.extras, lo: sum.lo, hi: sum.hi } };
    return [new File([h.buffer, pcm.buffer], name + '.wav', { type: 'audio/wav' }), new File([JSON.stringify(info)], name + '.json', { type: 'application/json' })]; },
  async share(sum) { const f = this.files(sum); if (!f) return toast('لا يوجد تسجيل لهذه الجلسة');
    try { if (navigator.canShare?.({ files: f })) return await navigator.share({ files: f, title: 'تسجيل تشخيص انتصار' }); } catch (e) { if (e.name === 'AbortError') return; }
    for (const x of f) { const a = document.createElement('a'); a.href = URL.createObjectURL(x); a.download = x.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); } },
};

/* ---------- جلسة التسميع ---------- */
const STATUS = { read: 'اسحب لتقليب الصفحات، والمس أي آية لخياراتها', readScroll: 'مرّر للأعلى والأسفل. الشريط الجانبي يمرّر وحده', idle: 'اضغط الميكروفون واقرأ من أي موضع', idleHide: 'الآيات مخفية. اضغط الميكروفون وسمّع من حفظك',
  listening: 'أسمعك…', locating: 'أسمعك… أبحث عن موضع التلاوة', unclear: 'لم أسمع بوضوح، أعد من فضلك', paused: 'توقّف مؤقت', checking: 'لحظة…', search: 'اقرأ الآية التي تبحث عنها…' };
function setStatus(key, cls = '') { const s = $('m-status'); if (!s) return; s.textContent = STATUS[key] ?? key; s.className = 'm-status ' + cls; }
function idleStatus() { if (M.mode === 'listen') return player.refresh(); setStatus(M.mode === 'read' ? (scrollMode() ? 'readScroll' : 'read') : S().hide ? 'idleHide' : 'idle'); }
function mistakeCount() { if (!M.session) return 0; let n = tracker.extras.length + tracker.previewExtras.length; const seen = new Set(); for (const m of [tracker.sealed, tracker.preview]) for (const [g, s] of m) if (!seen.has(g) && s.status !== 'ok') { seen.add(g); n++; } return n; }
function updateDock() {
  if (!$('mushaf')) return; const s = M.session, live = !!s?.live, m = M.mode, real = !!s && !s.search;
  $('row-read').hidden = m !== 'read'; $('row-listen').hidden = m !== 'listen'; $('row-hifz').hidden = m !== 'hifz';
  $('mic').classList.toggle('on', live); $('mic').setAttribute('aria-label', live ? 'توقّف مؤقت' : 'بدء التسميع');
  $('h-left').textContent = real ? 'تذكير' : 'السجل'; $('h-left').disabled = !!s?.search;
  $('h-end').hidden = m !== 'hifz' || !real || live;
  const chip = $('h-chip'); chip.hidden = m !== 'hifz' || !real;
  if (real) { const n = mistakeCount(); chip.textContent = n ? `الأخطاء: ${ar(n)}` : 'لا أخطاء'; chip.classList.toggle('none', !n); }
  $('h-hide').setAttribute('aria-pressed', S().hide); $('h-hide').textContent = S().hide ? 'إظهار الآيات' : 'إخفاء الآيات';
}
function onWords(m) {
  const s = M.session; if (!s) return;
  if (s.search) return searchWords(m);
  const r = tracker.feed(m.final, m.tentative, m.now + (m.end ? 5 : 0), m.held); diag.words(m);
  if (r.cutAt !== undefined) asr.post({ type: 'cut', t: r.cutAt }); else if (r.softAt !== undefined) asr.post({ type: 'soft', t: r.softAt, text: r.softText });      // نهاية آية بلا وقفة: نافذة التعرّف تبدأ بعدها
  if (m.end) { tracker.finish(); s.stopping?.(); }
  if (s.live) { if (!r.located) setStatus(r.unclear ? 'unclear' : 'locating', r.unclear ? 'warn' : 'live'); else setStatus(r.unclear ? 'unclear' : 'listening', r.unclear ? 'warn' : 'live'); }
  if (tracker.located) { const head = Math.min(tracker.head, Q.W - 1), p = Q.pageOfWord(head); if (p !== M.page && (s.live || m.end)) { goto(p); updateDock(); return; } }
  paint(); updateDock();
  if (m.ms) window.__next.lastMs = m.ms, window.__next.lastWin = m.win;
}
function ensureSession() { if (M.session) return; tracker.reset(M.cursor ?? firstWord()); diag.begin(tracker.cursor); M.session = { live: false, hidden: S().hide, startPage: M.page }; lastStatus = new Map(); }
async function startListening() {
  if (M.session?.live) return; player?.pause(); $('mic').classList.add('busy');
  try {
    await asr.load(); if (!M.open) return; ensureSession(); const s = M.session;
    if (scrollMode()) { if (tracker.located) { const b = pageEl.getBoundingClientRect(), el = wordEls.get(Math.min(tracker.head, Q.W - 1)), r = el?.getBoundingClientRect();   // مُرِّر بعيداً أثناء التوقف: نبدأ من أول سطر ظاهر
        if (!r || r.bottom < b.top || r.top > b.bottom) { const v = [...wordEls].find(([, e]) => e.getBoundingClientRect().top >= b.top - 2); if (v) tracker.moveTo(Q.verseWord[Q.wordVerse[v[0]]]); } } }
    else if (tracker.located && Q.pageOfWord(Math.min(tracker.head, Q.W - 1)) !== M.page) tracker.moveTo(firstWord());     // غُيّرت الصفحة أثناء التوقف: نبدأ من أولها
    asr.onWords = onWords; asr.post({ type: 'start' }); diag.mark('start'); await mic.start();
    s.live = true; setStatus(tracker.located ? 'listening' : 'locating', 'live');
  } catch (err) {
    console.error(err);
    toast(err.name === 'NotAllowedError' ? 'اسمح للتطبيق باستعمال الميكروفون ثم اضغط الزر من جديد' : err.name === 'NotFoundError' ? 'لم أجد ميكروفوناً في هذا الجهاز' : 'تعذّر تشغيل السمع. تأكد من الاتصال أول مرة ثم أعد المحاولة');
    if (M.session && !tracker.located && !tracker.sealed.size) M.session = null;
  }
  $('mic')?.classList.remove('busy'); updateDock(); paint();
}
function pauseListening() {
  const s = M.session; if (!s?.live) return Promise.resolve();
  s.live = false; mic.stop(); diag.mark('pause'); setStatus('checking'); updateDock();
  return new Promise(res => { s.stopping = () => { s.stopping = null; setStatus('paused'); paint(); updateDock(); res(); }; asr.post({ type: 'stop' }); setTimeout(() => s.stopping?.(), 4000); });
}
async function endSession() {
  const s = M.session; if (!s) return; await pauseListening();
  const sum = tracker.summary();
  if (sum.recited) { store.addSession(sum, s.hidden, Q); showSummary(sum, false); if (M.exam) { try { await M.exam.onDone?.(sum); } catch { /* */ } } }
  M.session = null; M.cursor = null; tracker.reset(firstWord()); idleStatus(); paint(); updateDock();
}
const ayahHTML = (vi, marks = {}) => { let h = ''; for (let g = Q.verseWord[vi]; g < Q.verseWord[vi + 1]; g++) h += `<span class="w ${marks[g] || ''}">${Q.text[Q.wordFlat[g]]}</span> `; return h + `<span class="e">${arQ(Q.verses[vi][1])}</span>`; };
const verseLabel = vi => `سورة ${Q.suras[Q.verses[vi][0] - 1].name}، الآية ${ar(Q.verses[vi][1])}`;
function rangeLabel(lo, hi) { const a = Q.verseOfWord(lo), b = Q.verseOfWord(hi), sa = Q.suras[a.s - 1].name; return a.s === b.s ? `سورة ${sa} (${a.a === b.a ? ar(a.a) : ar(a.a) + '–' + ar(b.a)})` : `من ${sa} ${ar(a.a)} إلى ${Q.suras[b.s - 1].name} ${ar(b.a)}`; }
/** قائمة أخطاء مجمّعة حسب الآية */
function mistakesHTML(mistakes, extras, skipped = []) {
  let h = ''; const skip = new Set(skipped);
  for (const vi of skipped) h += `<div class="mistake m-missed"><p class="ayah">${ayahHTML(vi)}</p><p class="note"><b>${verseLabel(vi)} لم أسمعها</b>، كأنها تُخطّيت.</p></div>`;
  const by = new Map(), add = (vi, x) => { if (!by.has(vi)) by.set(vi, []); by.get(vi).push(x); };
  for (const m of mistakes) { const vi = Q.wordVerse[m.g]; if (!skip.has(vi)) add(vi, m); }
  for (const e of extras) add(Q.wordVerse[Math.min(e.at, Q.W - 1)], { g: e.at, status: 'extra', heard: e.heard });
  for (const [vi, ms] of [...by].sort((a, b) => a[0] - b[0])) {
    const marks = {}; ms.forEach(m => { if (m.status !== 'extra') marks[m.g] = m.status; });
    const word = g => `«${Q.text[Q.wordFlat[Math.min(g, Q.W - 1)]]}»`;
    const notes = ms.map(m => m.status === 'wrong' ? `${word(m.g)} سمعتُها: <b>${esc(m.heard || '؟')}</b>${m.fixed ? ' (صُحّحت بعدها)' : ''}` : m.status === 'missed' ? `${word(m.g)} لم أسمعها${m.fixed ? ' (قُرئت بعدها)' : ''}` : m.status === 'hint' ? `${word(m.g)} بتذكير` : `كلمة زائدة قبل ${word(m.g)}: <b>${esc(m.heard)}</b>`);
    const kind = ms.some(m => m.status === 'wrong' || m.status === 'extra') ? '' : ms.some(m => m.status === 'missed') ? ' m-missed' : ' m-hint';
    h += `<div class="mistake${kind}"><p class="ayah">${ayahHTML(vi, marks)}</p><p class="note">${verseLabel(vi)}: ${notes.join('، ')}</p></div>`;
  }
  return h;
}
const statsHTML = r => `<div class="stats four"><div class="stat s-ok"><b>${ar(r.ok)}</b><span>صحيحة</span></div><div class="stat s-wrong"><b>${ar(r.wrong)}</b><span>مختلفة</span></div><div class="stat s-missed"><b>${ar(r.missed)}</b><span>ناقصة</span></div><div class="stat s-wrong"><b>${ar(r.extra)}</b><span>زائدة</span></div></div>`;
function showSummary(sum, live) {
  const errors = sum.wrong + sum.missed + sum.extra;
  const verdict = !sum.recited ? 'لم أسمع تلاوة بعد' : errors + sum.hint === 0 ? `ما شاء الله، ${nWords(sum.recited)} دون خطأ` : `سُمّعت ${nWords(sum.recited)}. هذه مواضع تستحق المراجعة`;
  sheet(`<h3>${live ? 'الأخطاء حتى الآن' : 'نتيجة التسميع'}${M.exam && !live ? ' <span class="tag">تقييم تجريبي</span>' : ''}</h3><p class="muted">${sum.recited ? rangeLabel(sum.lo, sum.hi) : ''}</p><p class="verdict">${verdict}</p>${statsHTML(sum)}
    <div style="margin-top:.8rem">${mistakesHTML(sum.mistakes, sum.extras, sum.skipped)}</div>
    <div class="stack">${!live && diag.rec?.n ? '<button class="btn line wide" id="sum-diag">مشاركة تسجيل التشخيص</button>' : ''}${live ? '' : '<button class="btn line wide" id="sum-again">إعادة المقطع</button>'}<button class="btn gold wide" id="sum-ok">${live ? 'متابعة' : 'تمّ'}</button></div>`, (body, close) => {
    body.querySelector('#sum-ok').onclick = () => close(); const dg = body.querySelector('#sum-diag'); if (dg) dg.onclick = () => diag.share(sum);
    const again = body.querySelector('#sum-again'); if (again) again.onclick = () => { close(); M.cursor = Q.verseWord[Q.wordVerse[sum.lo]]; gotoWord(M.cursor); paint(); toast('سأتابعك من بداية المقطع. اضغط الميكروفون'); };
  });
}

/* ---------- لمس كلمة ---------- */
function onTap(e) {
  if (Date.now() - swiped < 350) return;
  const el = e.target.closest('.w, .e'); if (!el || M.session?.live) return;
  const g = el.classList.contains('w') ? +el.dataset.g : Q.verseWord[+el.dataset.v], st = M.session ? tracker.get(g) : null;
  if (st && st.status !== 'ok') return mistakeSheet(g, st);
  ayahSheet(g);
}
const KIND = { wrong: 'كلمة مختلفة', missed: 'كلمة ناقصة (لم أسمعها)', hint: 'كُشفت بتذكير' };
function mistakeSheet(g, st) {
  const c = store.data.mist[g]?.c || 0;
  sheet(`<h3>${KIND[st.status]}</h3><p class="muted">${verseLabel(Q.wordVerse[g])}</p><p class="quran">${Q.text[Q.wordFlat[g]]}</p>
    ${st.heard ? `<div class="heard"><small>الذي سمعتُه</small><b>${esc(st.heard)}</b></div>` : ''}${c ? `<p class="muted">تكرّر الخطأ في هذه الكلمة ${nTimes(c)} من قبل.</p>` : ''}
    <div class="stack"><button class="btn line wide" id="ms-play">استمع للآية</button><button class="btn line wide" id="ms-not">ليست خطأ، احذفها</button><button class="btn gold wide" id="ms-close">إغلاق</button></div>`, (body, close) => {
    body.querySelector('#ms-close').onclick = () => close();
    body.querySelector('#ms-not').onclick = () => { tracker.removeMistake(g); close(); paint(); updateDock(); };
    body.querySelector('#ms-play').onclick = () => { close(); player.playVerse(Q.wordVerse[g], { once: true }).catch(() => toast('تعذّر تشغيل التلاوة')); };
  });
}
function ayahSheet(g) {
  const vi = Q.wordVerse[g], c = store.data.mist[g]?.c || 0, first = Q.verseWord[vi];
  sheet(`<h3>${verseLabel(vi)}</h3>${c ? `<p class="muted">تكرّر الخطأ في «${Q.text[Q.wordFlat[g]]}» ${nTimes(c)} من قبل.</p>` : ''}
    <div class="stack"><button class="btn gold wide" id="as-recite">سمّع من هذه الآية</button><button class="btn line wide" id="as-play">استمع من هذه الآية</button><button class="btn line wide" id="as-rep">كرّر هذه الآية للحفظ</button>
    ${c ? '<button class="btn line wide" id="as-clear">احذف خطأ هذه الكلمة من السجل</button>' : ''}</div>`, (body, close) => {
    body.querySelector('#as-recite').onclick = async () => { close(); if (M.session) await endSession(); if (M.mode !== 'hifz') await setMode('hifz'); M.cursor = first; M.focus = first; paint(); toast('اضغط الميكروفون وابدأ من هذه الآية'); };
    const listen = async o => { close(); if (M.session) await endSession(); if (M.mode !== 'listen') { M.cursor = first; await setMode('listen'); } player.playVerse(vi, o); };
    body.querySelector('#as-play').onclick = () => listen({});
    body.querySelector('#as-rep').onclick = () => listen({ repeatAyah: S().ayahRep >= 3 ? S().ayahRep : 5, from: vi, to: vi });
    const cl = body.querySelector('#as-clear'); if (cl) cl.onclick = () => { store.removeHistoryMistake(g); close(); paint(); };
  });
}

/* ---------- الفهرس والبحث بالصوت ---------- */
const norm = s => s.replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^ال/, '').trim();
const tabsHTML = (id, list) => `<span class="seg wide" id="${id}" style="--n:${list.length};--k:0"><i></i>${list.map((t, i) => `<button data-tab="${t[0]}" aria-pressed="${!i}">${t[1]}</button>`).join('')}</span>`;
const wireTabs = (el, draw) => { el.onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; [...el.querySelectorAll('button')].forEach((x, i) => { x.setAttribute('aria-pressed', x === b); if (x === b) el.style.setProperty('--k', i); }); draw(b.dataset.tab); }; };
function indexSheet() {
  if (M.session?.live) return toast('أوقف التسميع أولاً');
  sheet(`<h3>الفهرس</h3>${tabsHTML('ix-tabs', [['suras', 'السور'], ['juz', 'الأجزاء'], ['page', 'الصفحة']])}
    <div id="ix-find" class="ix-find"><input class="field" id="ix-q" placeholder="ابحث عن سورة" autocomplete="off"><button class="btn line wide" id="ix-voice">${svg('mic')} ابحث بصوتك: اقرأ أي آية</button></div><div id="ix-body"></div>`, (s, close) => {
    const body = s.querySelector('#ix-body'), q = s.querySelector('#ix-q');
    const draw = tab => { s.querySelector('#ix-find').hidden = tab !== 'suras';
      if (tab === 'suras') { const k = norm(q.value), cur = Q.suraOfPage(M.page), list = Q.suras.filter(x => !k || norm(x.name).includes(k) || String(x.n) === k.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
        body.innerHTML = list.length ? '<div class="card group">' + list.map(x => `<button class="row${x.n === cur ? ' on' : ''}" data-page="${x.page}" data-sura="${x.n}"><span class="num">${ar(x.n)}</span><div>سورة ${x.name}<small>${x.type === 'Meccan' ? 'مكية' : 'مدنية'}، ${nAyat(x.ayahs)}</small></div><span class="end">ص ${ar(x.page)}</span></button>`).join('') + '</div>' : '<p class="soon">لا توجد سورة بهذا الاسم</p>';
        if (!k) center(body.querySelector('.row.on'), s);
      } else if (tab === 'juz') { const cur = Q.juzOfFlat(Q.pageFirst[M.page - 1]); body.innerHTML = '<div class="grid-juz">' + Q.m.juz.map((f, i) => `<button data-page="${Q.flatPage[f]}" class="${i + 1 === cur ? 'on' : ''}" aria-label="الجزء ${i + 1}">${ar(i + 1)}</button>`).join('') + '</div>';
      } else { body.innerHTML = `<div class="stack"><p class="muted" style="text-align:center">رقم الصفحة (١ – ٦٠٤)</p><input class="field" id="ix-p" type="number" inputmode="numeric" min="1" max="604" value="${M.page}"><button class="btn gold wide" id="ix-go">اذهب إلى الصفحة</button></div>`;
        const go = () => { const p = +body.querySelector('#ix-p').value; if (p >= 1 && p <= 604) { close(); goto(p); } else toast('رقم الصفحة بين ١ و٦٠٤'); };
        body.querySelector('#ix-go').onclick = go; body.querySelector('#ix-p').onkeydown = e => { if (e.key === 'Enter') go(); }; } };
    wireTabs(s.querySelector('#ix-tabs'), draw); q.oninput = () => draw('suras');
    body.onclick = e => { const b = e.target.closest('[data-page]'); if (!b) return; close();
      if (b.dataset.sura) { const g = Q.verseWord[Q.suraVerse[+b.dataset.sura]]; if (!M.session) M.cursor = g; gotoWord(g); if (M.mode === 'listen') player.open(Q.wordVerse[g]); } else goto(+b.dataset.page); paint(); };
    s.querySelector('#ix-voice').onclick = () => { close(); setTimeout(voiceSearch, 280); };
    draw('suras');
  });
}
async function voiceSearch() {
  if (M.mode !== 'hifz') await setMode('hifz'); else if (M.session) await endSession();
  $('mic').classList.add('busy');
  try { await asr.load(); } catch { $('mic').classList.remove('busy'); return toast('تعذّر تشغيل السمع'); }
  const words = []; M.session = { live: true, search: true, words }; asr.onWords = onWords; asr.post({ type: 'start' });
  try { await mic.start(); } catch { M.session = null; $('mic').classList.remove('busy'); return toast('اسمح للتطبيق باستعمال الميكروفون'); }
  $('mic').classList.remove('busy'); setStatus('search', 'live'); updateDock(); toast('اقرأ أي آية وسأذهب إلى موضعها');
  M.session.timer = setTimeout(() => stopSearch('لم أتعرّف على الآية. جرّب مرة ثانية'), 20000);
}
function stopSearch(msg) { const s = M.session; if (!s?.search) return; clearTimeout(s.timer); mic.stop(); asr.post({ type: 'stop' }); M.session = null; idleStatus(); updateDock(); if (msg) toast(msg); }
function searchWords(m) {
  const s = M.session; for (const w of m.final) s.words.push(w.text);
  const hyp = s.words.concat(m.tentative.slice(0, -1).map(w => w.text)); if (hyp.length < 3) return;
  const g = tracker.locate(hyp, firstWord()); if (g < 0) { if (s.words.length > 14) s.words.splice(0, 6); return; }
  stopSearch(); const vi = Q.wordVerse[g]; M.cursor = Q.verseWord[vi]; gotoWord(g); paint(); toast(verseLabel(vi));
}

/* ---------- العرض والسجل ---------- */
function viewSheet() {
  if (M.session?.live) return toast('أوقف التسميع أولاً');
  sheet('<h3>العرض</h3><div id="vw"></div>', (s, close) => {
    const host = s.querySelector('#vw'), sw = (id, on) => `<button class="switch" role="switch" data-sw="${id}" aria-checked="${!!on}"></button>`;
    const draw = () => { const st = S(); host.innerHTML = `<div class="card group"><div class="row">طريقة العرض<span class="end"><span class="seg" style="--n:2;--k:${st.layout === 'flow' ? 1 : 0}"><i></i><button data-layout="page" aria-pressed="${st.layout !== 'flow'}">صفحة المصحف</button><button data-layout="flow" aria-pressed="${st.layout === 'flow'}">خط كبير</button></span></span></div>
        <div class="row">التنقّل<span class="end"><span class="seg" style="--n:2;--k:${st.scroll !== false ? 0 : 1}"><i></i><button data-scroll="1" aria-pressed="${st.scroll !== false}">تمرير لأسفل</button><button data-scroll="0" aria-pressed="${st.scroll === false}">تقليب صفحات</button></span></span></div>
        ${st.layout === 'flow' ? `<div class="row"><span>حجم الخط</span><span class="end stepper"><button data-size="-2" aria-label="أصغر">−</button><b style="font-family:Hafs;font-size:${st.size}px;line-height:1.5">بِسۡمِ ٱللَّهِ</b><button data-size="2" aria-label="أكبر">+</button></span></div>` : '<div class="row"><small>الصفحة مطابقة لمصحف المدينة: ١٥ سطراً و٦٠٤ صفحات.</small></div>'}</div>
      <div class="card group"><div class="row"><div>تظليل مواضع الأخطاء السابقة<small>تُلوَّن الكلمات التي تكرّر فيها الخطأ</small></div><span class="end">${sw('heat', st.heat)}</span></div>
        <div class="row"><div>إخفاء الآيات عند الحفظ<small>تنكشف كل كلمة حين تُقرأ صحيحة</small></div><span class="end">${sw('hide', st.hide)}</span></div></div>
      <div class="stack"><button class="btn line wide" id="vw-hist">سجلّ التسميع والأخطاء</button>${new URLSearchParams(location.search).has('test') ? '<button class="btn line wide" id="vw-file">تجربة بملف صوتي</button>' : ''}<button class="btn gold wide" id="vw-ok">تمّ</button></div>`; };
    host.onclick = e => { const st = S(), t = e.target, b = t.closest('[data-sw]'), ly = t.closest('[data-layout]'), sz = t.closest('[data-size]'), sc = t.closest('[data-scroll]');
      if (sc) { st.scroll = sc.dataset.scroll === '1'; store.save(); draw(); renderPage(0); auto.show(); if (!M.session) idleStatus(); return; }
      if (b) { st[b.dataset.sw] = !st[b.dataset.sw]; b.setAttribute('aria-checked', st[b.dataset.sw]); store.save(); paint(); updateDock(); if (!M.session) idleStatus(); }
      else if (ly) { st.layout = ly.dataset.layout; store.save(); draw(); renderPage(0); }
      else if (sz) { st.size = Math.max(22, Math.min(48, st.size + +sz.dataset.size)); store.save(); draw(); renderPage(0); }
      else if (t.id === 'vw-ok') close(); else if (t.id === 'vw-hist') historySheet(); else if (t.id === 'vw-file') { close(); if (M.mode !== 'hifz') setMode('hifz').then(() => $('m-file').click()); else $('m-file').click(); } };
    draw();
  });
}
const fmtDate = t => { const d = new Date(t), k = d.toDateString(), y = new Date(); y.setDate(y.getDate() - 1); return (k === new Date().toDateString() ? 'اليوم' : k === y.toDateString() ? 'أمس' : `${ar(d.getDate())}/${ar(d.getMonth() + 1)}`) + ` ${ar(d.getHours())}:${ar(String(d.getMinutes()).padStart(2, '0'))}`; };
function historySheet() {
  sheet(`<h3>سجلّ التسميع</h3>${tabsHTML('hs-tabs', [['sessions', 'الجلسات'], ['mistakes', 'الأخطاء'], ['hifz', 'المحفوظ']])}<div id="hs-body" style="margin-top:.9rem"></div>`, (s, close) => {
    const body = s.querySelector('#hs-body'), d = store.data;
    const jump = g => { close(); M.cursor = Q.verseWord[Q.wordVerse[g]]; gotoWord(g); paint(); };
    const draw = t => {
      if (t === 'sessions') { const list = d.sessions.filter(x => x.lo != null).slice(-60).reverse();
        body.innerHTML = list.length ? '<div class="card group">' + list.map(x => { const bad = x.wrong + x.missed + x.extra; return `<button class="row" data-session="${x.t}"><span class="num${bad ? '' : ' good'}">${ar(x.accuracy)}٪</span><div>${rangeLabel(x.lo, x.hi)}<small>${fmtDate(x.t)}، ${nWords(x.recited)}${x.hidden ? '، من الحفظ' : ''}</small></div><span class="end">${bad ? `${ar(bad)} خطأ` : 'بلا خطأ'}</span></button>`; }).join('') + '</div>' : '<p class="soon">لا جلسات بعد. كل تسميع تنهيه يُحفظ هنا مع أخطائه.</p>';
      } else if (t === 'mistakes') { const list = store.topMistakes(40);
        body.innerHTML = list.length ? '<p class="muted" style="margin-bottom:.6rem">الكلمات التي تكرّر فيها الخطأ، الأكثر أولاً</p>' + list.map(m => { const vi = Q.wordVerse[m.g]; return `<div class="mistake"><p class="ayah">${ayahHTML(vi, { [m.g]: 'wrong' })}</p><p class="note">${verseLabel(vi)}: تكرّر الخطأ في «${Q.text[Q.wordFlat[m.g]]}» <b>${nTimes(m.c)}</b></p><div class="chips"><button class="btn line" data-go="${m.g}">اذهب للآية</button><button class="btn line" data-forget="${m.g}">أتقنتُها، احذفها</button></div></div>`; }).join('') : '<p class="soon">لا أخطاء مسجّلة. المواضع التي يتكرّر فيها الخطأ تظهر هنا وتُظلَّل في المصحف.</p>';
      } else { const list = store.hifz(Q);
        body.innerHTML = list.length ? '<p class="muted" style="margin-bottom:.6rem">ما سُمّع من الحفظ والآيات مخفية</p><div class="card group">' + list.map(x => { const pct = Math.round(100 * x.ok / x.total); return `<button class="row" data-page="${Q.suras[x.s - 1].page}"><span class="num">${ar(x.s)}</span><div style="flex:1">سورة ${Q.suras[x.s - 1].name}<span class="track"><i class="${x.bad ? 'weak' : ''}" style="width:${Math.max(3, pct)}%"></i></span><small>${ar(pct)}٪ متقَن${x.bad ? `، ${nWords(x.bad)} تحتاج مراجعة` : ''}</small></div></button>`; }).join('') + '</div>' : '<p class="soon">أخفِ الآيات ثم سمّع من حفظك، وسيظهر هنا ما أتقنتَه من كل سورة.</p>'; } };
    wireTabs(s.querySelector('#hs-tabs'), draw);
    body.onclick = e => { const t = e.target, ss = t.closest('[data-session]'), go = t.closest('[data-go]'), fg = t.closest('[data-forget]'), pg = t.closest('[data-page]');
      if (ss) { const rec = d.sessions.find(x => x.t === +ss.dataset.session); if (!rec) return;
        sheet(`<h3>${rangeLabel(rec.lo, rec.hi)}</h3><p class="muted">${fmtDate(rec.t)}، ${nWords(rec.recited)}، الدقة ${ar(rec.accuracy)}٪</p>${statsHTML(rec)}<div style="margin-top:.8rem">${mistakesHTML(store.sessionMistakes(rec), rec.extras.map(([at, heard]) => ({ at, heard }))) || '<p class="soon">جلسة بلا أخطاء</p>'}</div>
          <div class="stack"><button class="btn line wide" id="ss-go">اذهب للموضع</button><button class="btn gold wide" id="ss-ok">إغلاق</button></div>`, (b2, c2) => { b2.querySelector('#ss-ok').onclick = () => c2(); b2.querySelector('#ss-go').onclick = () => { c2(); M.cursor = Q.verseWord[Q.wordVerse[rec.lo]]; gotoWord(rec.lo); paint(); }; }); }
      else if (go) jump(+go.dataset.go); else if (fg) { store.removeHistoryMistake(+fg.dataset.forget); draw('mistakes'); paint(); } else if (pg) { close(); goto(+pg.dataset.page); } };
    draw('sessions');
  });
}

/* ---------- تجربة بملف صوتي (نفس مسار المايك) ---------- */
async function feedAudio(arrayBuffer, speed = 4) {
  await asr.load(); const tmp = new AudioContext(), buf = await tmp.decodeAudioData(arrayBuffer); tmp.close();
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000), src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const x = (await off.startRendering()).getChannelData(0);
  ensureSession(); const s = M.session; asr.onWords = onWords; asr.post({ type: 'start' }); s.live = true; setStatus('locating', 'live'); updateDock();
  for (let o = 0; o < x.length && M.session === s && s.live; o += 1600) { const c = x.slice(o, o + 1600); asr.post({ type: 'audio', samples: c }, [c.buffer]); await new Promise(r => setTimeout(r, 100 / speed)); }
  await new Promise(r => setTimeout(r, 600));
  if (M.session === s) { s.live = false; await new Promise(res => { s.stopping = () => { s.stopping = null; res(); }; asr.post({ type: 'stop' }); setTimeout(() => s.stopping?.(), 5000); }); setStatus('paused'); paint(); updateDock(); }
}
