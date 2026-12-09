// انتصار — الواجهة والتنقّل وربط المايك بالتعرّف والمطابقة
import { ReciteSession } from './session.js';
import { Segmenter } from './vad.js';
import { store } from './store.js';

const $ = id => document.getElementById(id);
const ar = n => Number(n).toLocaleString('ar-EG', { useGrouping: false });
const ayat = n => `${ar(n)} ${n === 1 ? 'آية' : n === 2 ? 'آيتان' : n % 100 >= 3 && n % 100 <= 10 ? 'آيات' : 'آية'}`.replace(/^١ آية$/, 'آية واحدة').replace(/^٢ آيتان$/, 'آيتان');
const streakText = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومان متتاليان' : n <= 10 ? 'أيام متتالية' : 'يوماً متتالياً';
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
let Q = null;                       // بيانات القرآن
const sura = n => Q.suras[n - 1];
store.load();

/* ---------- التنقّل ---------- */
const screens = Object.fromEntries([...document.querySelectorAll('.screen')].map(s => [s.dataset.screen, s]));
let current = 'home';
const stack = [];
function show(name, { back = false, push = true } = {}) {
  if (name === current) return;
  screens[current].hidden = true;
  const el = screens[name];
  el.hidden = false; el.classList.remove('enter', 'enter-back');
  void el.offsetWidth; el.classList.add(back ? 'enter-back' : 'enter');
  if (push && !back) { stack.push(current); history.pushState({ name }, ''); }
  current = name;
  onShow[name]?.();
}
function goBack() { if (stack.length) history.back(); else show('home', { back: true, push: false }); }
addEventListener('popstate', () => {
  if (current === 'recite' && active) { history.pushState({ name: 'recite' }, ''); return endSession(); }
  const prev = stack.pop() || 'home';
  show(prev, { back: true, push: false });
});
function goHome() { stack.length = 0; show('home', { back: true, push: false }); }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-go],[data-back],[data-home]');
  if (!t) return;
  if (t.dataset.back !== undefined) return goBack();
  if (t.dataset.home !== undefined) return goHome();
  if (t.dataset.mode) pickMode = t.dataset.mode;
  show(t.dataset.go);
});

let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}

/* ---------- الرئيسية ---------- */
const DAYS = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
function weekDots() {
  return `<div class="week">${store.week().map((d, i) => `<span class="day${d.done ? ' done' : ''}${i === 6 ? ' today' : ''}">${DAYS[d.date.getDay()]}</span>`).join('')}</div>`;
}
const onShow = {
  home() {
    const h = new Date().getHours();
    $('greet').textContent = h < 12 ? 'صباح الخير يا أمي' : h < 18 ? 'السلام عليكم يا أمي' : 'مساء الخير يا أمي';
    const n = store.streak();
    $('streak').innerHTML = `<p class="streak-text">${n ? `${n > 2 ? `<b>${ar(n)}</b>` : ''}${streakText(n)}` : 'ابدئي وِرد اليوم'}</p>${weekDots()}`;
    const r = store.data.resume, b = $('resume');
    b.hidden = !r;
    if (r) b.innerHTML = `أكملي من حيث توقفتِ<small>سورة ${sura(r.sura).name}، من الآية ${ar(r.from)}</small>`;
  },
  pick() { $('pick-title').textContent = pickMode === 'recite' ? 'أي سورة تسمّعين؟' : 'اختاري السورة'; $('sura-search').value = ''; renderSuraList(''); },
  read() { renderReader(); },
  progress() { renderProgress(); },
  settings() {
    document.querySelectorAll('input[name=engine]').forEach(r => { r.checked = r.value === store.data.settings.engine; });
    $('test-mode').checked = store.data.settings.test;
  },
};
$('resume').onclick = () => { const r = store.data.resume; startRecite(r.sura, r.from, r.to); };

/* ---------- اختيار السورة والآيات ---------- */
let pickMode = 'recite';
const plain = s => s.replace(/[ً-ٰٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
function renderSuraList(q) {
  q = plain(q.trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  $('sura-list').innerHTML = Q.suras
    .filter(s => !q || plain(s.name).includes(q) || String(s.n) === q)
    .map(s => `<li><button data-sura="${s.n}"><span class="num">${ar(s.n)}</span><span class="sura-name">${s.name}</span><span class="sura-meta">${ayat(s.ayahs.length)}</span></button></li>`).join('')
    || '<li class="empty">لا توجد سورة بهذا الاسم</li>';
}
$('sura-search').oninput = e => renderSuraList(e.target.value);
$('sura-list').onclick = e => {
  const b = e.target.closest('[data-sura]'); if (!b) return;
  const n = +b.dataset.sura;
  if (pickMode === 'read') { store.data.read = { sura: n, top: 0 }; store.save(); stack.pop(); history.back(); return; }
  range.sura = n; range.from = 1; range.to = sura(n).ayahs.length;
  show('range'); renderRange();
};
const range = { sura: 1, from: 1, to: 7 };
function renderRange() {
  const s = sura(range.sura), max = s.ayahs.length;
  range.from = Math.min(Math.max(1, range.from || 1), max);
  range.to = Math.min(Math.max(range.from, range.to || max), max);
  $('range-title').textContent = `سورة ${s.name}`;
  $('range-lead').textContent = `عدد آياتها ${ar(max)}. اختاري ما تريدين تسميعه.`;
  $('from').value = range.from; $('to').value = range.to;
}
document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { range[b.dataset.step] += +b.dataset.d; if (b.dataset.step === 'from' && range.to < range.from) range.to = range.from; renderRange(); });
for (const k of ['from', 'to']) $(k).onchange = e => { range[k] = parseInt(e.target.value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)), 10) || 1; renderRange(); };
$('whole').onclick = () => { range.from = 1; range.to = sura(range.sura).ayahs.length; renderRange(); };
$('start-recite').onclick = () => startRecite(range.sura, range.from, range.to);

/* ---------- رسم صفحة المصحف ---------- */
const ayaEnd = a => `<span class="aya-end">۝${ar(a)}</span> `;
function pageHTML(s, from, to, hidden) {
  let h = `<div class="sura-head">سورة ${s.name}</div>`;
  if (from === 1 && s.n !== 1 && s.n !== 9) h += `<div class="basmala">${Q.bismillah}</div>`;
  let i = 0;
  for (let a = from; a <= to; a++) {
    const ws = s.ayahs[a - 1][0];
    ws.forEach((text, k) => {
      const span = `<span class="w${hidden ? ' hidden' : ''}" data-i="${i++}">${text}</span>`;
      h += k === ws.length - 1 ? `<span class="nb">${span} ${ayaEnd(a)}</span>` : span + ' ';   // رقم الآية لا ينفصل عن آخر كلمة
    });
  }
  return h;
}

/* ---------- التعرّف: داخل الجهاز ---------- */
const asr = {
  worker: null, ready: false, loading: null, busy: false, seq: 0, pending: new Map(),
  load() {
    if (this.ready) return Promise.resolve();
    if (this.loading) return this.loading;
    $('loading').hidden = false; $('load-fill').style.transform = 'scaleX(0)';
    this.loading = new Promise((resolve, reject) => {
      this.worker = new Worker(new URL('./asr-worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => {
        const m = e.data;
        if (m.type === 'progress') $('load-fill').style.transform = `scaleX(${m.value})`;
        else if (m.type === 'ready') { this.ready = true; $('loading').hidden = true; resolve(); }
        else if (m.type === 'result') { this.pending.get(m.id)?.resolve(m); this.pending.delete(m.id); }
        else if (m.type === 'error') {
          if (m.id == null) { $('loading').hidden = true; this.loading = null; reject(new Error(m.message)); }
          else { this.pending.get(m.id)?.reject(new Error(m.message)); this.pending.delete(m.id); }
        }
      };
      this.worker.onerror = e => { $('loading').hidden = true; this.loading = null; reject(new Error(e.message || 'تعذّر تشغيل السمع')); };
      this.worker.postMessage({ type: 'load' });
    });
    return this.loading;
  },
  transcribe(audio) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.worker.postMessage({ type: 'transcribe', id, audio }); });
  },
};

/* ---------- جلسة التسميع ---------- */
let active = null;   // { session, els, listening, queue, ... }
const STATUS = {
  idle: 'اضغطي الزر وابدئي التلاوة',
  listening: 'أسمعكِ… اقرئي على مهلكِ',
  paused: 'توقّف مؤقت. اضغطي الزر لتكملي',
  unclear: 'لم أسمع بوضوح، أعيدي من فضلكِ',
  checking: 'لحظة، أراجع ما قرأتِ…',
};
function setStatus(key, warn = false) { const s = $('status'); s.textContent = STATUS[key] || key; s.classList.toggle('warn', warn); }

async function startRecite(n, from, to) {
  const s = sura(n);
  const session = new ReciteSession(s, from, to);
  $('recite-title').textContent = `سورة ${s.name}${from === 1 && to === s.ayahs.length ? '' : ` (${ar(from)}–${ar(to)})`}`;
  $('recite-page').innerHTML = pageHTML(s, from, to, true);
  active = { session, els: [...$('recite-page').querySelectorAll('.w')], listening: false, queue: Promise.resolve(), queued: 0, segId: 0, interimBusy: false, lastInterimMs: 0, n, from, to };
  $('test-file').hidden = !store.data.settings.test; $('dock-spacer').hidden = store.data.settings.test;
  $('mic').classList.remove('on'); $('hint').disabled = false;
  setStatus('idle'); paint([]);
  show('recite');
  $('recite-scroll').scrollTop = 0;
  if (store.data.settings.engine === 'local') {
    try { await asr.load(); } catch (err) { console.error(err); toast('تعذّر تجهيز السمع داخل الجهاز. جرّبي «خدمة المتصفح» من الإعدادات.'); }
  }
}

// تحديث الكلمات التي تغيّرت + مؤشر الكلمة التالية
function paint(changed) {
  const { session, els } = active;
  for (const i of changed) {
    const w = session.words[i], el = els[i];
    const was = el.className;
    el.className = `w ${w.status}${w.fixed ? ' fixed' : ''}`;
    if (w.status === 'ok' && was.includes('hidden')) el.classList.add('pop');
    if (w.heard) el.title = `سُمعت: ${w.heard}`;
  }
  els.forEach((el, i) => { if (session.words[i].status === 'hidden') el.className = 'w hidden'; });
  const next = els[session.pos];
  if (next) { next.classList.add('next'); next.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  $('recite-count').textContent = `${ar(session.pos)} / ${ar(session.words.length)}`;
}

function applyText(text, final) {
  if (!active) return;
  const r = active.session.apply(text, final);
  paint(r.changed.length || final ? active.session.words.map((_, i) => i) : []);
  if (final) {
    if (r.unclear) setStatus('unclear', true);
    else if (active.listening) setStatus('listening');
    if (active.session.done) setTimeout(() => active && active.session.done && endSession(), 900);
  }
}

// مقطع مكتمل: نعالجه بالدور
function enqueueFinal(audio) {
  const a = active; a.segId++; a.queued++;
  a.queue = a.queue.then(async () => {
    try { const r = await asr.transcribe(audio); if (active === a) applyText(r.text, true); }
    catch (err) { console.error(err); }
    a.queued--;
  });
  return a.queue;
}
// نتيجة مؤقتة أثناء الكلام حين يكون العامل فارغاً
async function maybeInterim() {
  const a = active;
  if (!a || !a.listening || a.interimBusy || a.queued || !mic.seg) return;
  const ms = mic.seg.openMs();
  if (ms < 1400 || ms - a.lastInterimMs < 900) return;
  const audio = mic.seg.open(); if (!audio) return;
  a.interimBusy = true; a.lastInterimMs = ms; const seg = a.segId;
  try { const r = await asr.transcribe(audio); if (active === a && a.segId === seg && !a.queued) applyText(r.text, false); }
  catch { /* نتجاهل */ }
  a.interimBusy = false;
}

/* ---------- المايك ---------- */
const mic = {
  ctx: null, stream: null, node: null, seg: null, timer: null, lock: null,
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    this.ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    await this.ctx.audioWorklet.addModule(new URL('./pcm-worklet.js', import.meta.url));
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, 'pcm');
    this.seg = new Segmenter({ onSegment: a => { active.lastInterimMs = 0; setStatus('checking'); enqueueFinal(a); } });
    const ratio = this.ctx.sampleRate / 16000;      // بعض المتصفحات لا تلتزم بـ 16k
    this.node.port.onmessage = e => {
      const x = ratio === 1 ? e.data : downsample(e.data, ratio);
      this.seg.push(x);
      $('mic-ring').style.transform = `scale(${1 + Math.min(.35, this.seg.level * 6)})`;
    };
    src.connect(this.node);
    this.timer = setInterval(maybeInterim, 300);
    try { this.lock = await navigator.wakeLock?.request('screen'); } catch { /* غير مدعوم */ }
  },
  stop() {
    clearInterval(this.timer);
    this.seg?.flush();
    this.node?.disconnect(); this.stream?.getTracks().forEach(t => t.stop()); this.ctx?.close();
    this.lock?.release?.();
    this.ctx = this.stream = this.node = this.lock = null;
    $('mic-ring').style.transform = '';
  },
};
function downsample(x, ratio) {
  const out = new Float32Array(Math.floor(x.length / ratio));
  for (let i = 0; i < out.length; i++) out[i] = x[Math.floor(i * ratio)];
  return out;
}

/* ---------- بديل: خدمة المتصفح (Web Speech) ---------- */
const web = {
  rec: null,
  start() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) throw new Error('nosr');
    const rec = this.rec = new SR();
    rec.lang = 'ar-SA'; rec.continuous = true; rec.interimResults = true;
    rec.onresult = e => {
      for (let i = e.resultIndex; i < e.results.length; i++) applyText(e.results[i][0].transcript, e.results[i].isFinal);
    };
    rec.onend = () => { if (active?.listening && this.rec === rec) try { rec.start(); } catch { /* يعيد المحاولة */ } };
    rec.onerror = e => { if (e.error === 'not-allowed') { toast('اسمحي للتطبيق باستعمال الميكروفون'); pauseListening(); } };
    rec.start();
  },
  stop() { const r = this.rec; this.rec = null; try { r?.stop(); } catch { /* */ } },
};

async function startListening() {
  const a = active; if (!a || a.listening) return;
  const local = store.data.settings.engine === 'local';
  $('mic').classList.add('busy');
  try {
    if (local) { await asr.load(); await mic.start(); } else web.start();
    a.listening = true; $('mic').classList.add('on'); $('mic').setAttribute('aria-label', 'توقّف مؤقت'); setStatus('listening');
  } catch (err) {
    console.error(err);
    toast(err.message === 'nosr' ? 'هذا المتصفح لا يدعم خدمة الاستماع. اختاري «داخل الجهاز» من الإعدادات.'
      : err.name === 'NotAllowedError' ? 'اسمحي للتطبيق باستعمال الميكروفون ثم اضغطي الزر من جديد'
      : 'تعذّر تشغيل الميكروفون');
  }
  $('mic').classList.remove('busy');
}
function pauseListening() {
  const a = active; if (!a || !a.listening) return;
  a.listening = false;
  if (store.data.settings.engine === 'local') mic.stop(); else web.stop();
  $('mic').classList.remove('on'); $('mic').setAttribute('aria-label', 'ابدئي التلاوة'); setStatus('paused');
}
$('mic').onclick = () => (active?.listening ? pauseListening() : startListening());
$('hint').onclick = () => { if (!active || active.session.done) return; active.session.hint(); paint(active.session.words.map((_, i) => i)); if (active.session.done) endSession(); };
$('recite-end').onclick = () => endSession();

let lastSummary = null;
async function endSession() {
  const a = active; if (!a) return;
  pauseListening();
  setStatus('checking');
  await a.queue;
  if (active !== a) return;
  active = null;
  const sum = a.session.summary();
  lastSummary = { sum, n: a.n, from: a.from, to: a.to };
  store.addSession(sum);
  const stop = a.session.words[a.session.pos];
  store.data.resume = sum.recited > 0 && !sum.complete && stop ? { sura: a.n, from: stop.ayah, to: a.to } : (sum.complete ? null : store.data.resume);
  store.save();
  if (sum.recited === 0) return goHome();
  renderSummary(sum);
  stack.length = 0; show('summary', { push: false });
}
$('again').onclick = () => lastSummary && startRecite(lastSummary.n, lastSummary.from, lastSummary.to);

function ayahHTML(s, a, mark = {}) {
  return s.ayahs[a - 1][0].map((t, w) => `<span class="w ${mark[w] || ''}">${t}</span>`).join(' ') + ' ' + ayaEnd(a);
}
function renderSummary(sum) {
  const s = sura(sum.sura);
  const errors = sum.wrong + sum.missed;
  const verdict = !sum.complete ? `سمّعتِ ${ar(sum.recited)} كلمة من ${ar(sum.total)} في سورة ${s.name}`
    : errors + sum.hint === 0 ? `ما شاء الله، أتممتِ سورة ${s.name} دون خطأ`
    : `أتممتِ سورة ${s.name}. هذه مواضع تستحق المراجعة`;
  let h = `<p class="verdict">${verdict}</p>
    <div class="figures">
      <div class="figure"><b>${ar(sum.ok)}</b><span>كلمة صحيحة</span></div>
      <div class="figure f-wrong"><b>${ar(sum.wrong)}</b><span>كلمة مختلفة</span></div>
      <div class="figure f-missed"><b>${ar(sum.missed)}</b><span>كلمة ناقصة</span></div>
    </div>`;
  for (const a of sum.skippedAyahs) {
    h += `<div class="mistake m-missed"><p class="ayah">${ayahHTML(s, a)}</p><p class="note"><b>الآية ${ar(a)} لم أسمعها</b>، كأنها تُخطّيت.</p></div>`;
  }
  const byAyah = new Map();
  for (const m of sum.mistakes) { if (!byAyah.has(m.ayah)) byAyah.set(m.ayah, []); byAyah.get(m.ayah).push(m); }
  for (const [a, ms] of byAyah) {
    const mark = Object.fromEntries(ms.map(m => [m.w, m.status]));
    const notes = ms.map(m => m.status === 'wrong' ? `«${m.text.split(' ')[0]}» سمعتُها: <b>${esc(m.heard || '؟')}</b>${m.fixed ? ' (صحّحتِها بعدها)' : ''}`
      : m.status === 'missed' ? `«${m.text.split(' ')[0]}» لم أسمعها${m.fixed ? ' (قرأتِها بعدها)' : ''}` : `«${m.text.split(' ')[0]}» بتذكير`);
    const kind = ms.some(m => m.status === 'wrong') ? '' : ms.some(m => m.status === 'missed') ? ' m-missed' : ' m-hint';
    h += `<div class="mistake${kind}"><p class="ayah">${ayahHTML(s, a, mark)}</p><p class="note">الآية ${ar(a)}: ${notes.join('، ')}</p></div>`;
  }
  $('summary-body').innerHTML = h;
  $('summary-body').scrollTop = 0;
}

/* ---------- تجربة بملف صوتي (نفس مسار المايك تماماً) ---------- */
async function feedAudio(arrayBuffer) {
  const a = active; if (!a) return;
  await asr.load();
  const tmp = new (window.AudioContext || window.webkitAudioContext)();
  const buf = await tmp.decodeAudioData(arrayBuffer); tmp.close();
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * 16000), 16000);
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const x = (await off.startRendering()).getChannelData(0);
  a.listening = true; $('mic').classList.add('on'); setStatus('listening');
  const seg = new Segmenter({ onSegment: s => enqueueFinal(s) });
  for (let o = 0; o < x.length; o += 1600) {            // نغذّي 100ms كل مرة وننتظر المعالجة ليظهر الكشف تدريجياً
    seg.push(x.subarray(o, o + 1600));
    if (a.queued) await a.queue;
    if (active !== a) return;
  }
  seg.flush(); await a.queue;
  if (active === a) { a.listening = false; $('mic').classList.remove('on'); setStatus('paused'); }
}
$('test-file').onclick = () => $('file-input').click();
$('file-input').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) feedAudio(await f.arrayBuffer()).catch(err => { console.error(err); toast('تعذّر قراءة الملف الصوتي'); }); };
window.__wird = { feedUrl: async url => feedAudio(await (await fetch(url)).arrayBuffer()), startRecite, store, get active() { return active; } };

/* ---------- المصحف ---------- */
function renderReader() {
  const r = store.data.read, s = sura(r.sura);
  $('read-pick').textContent = `سورة ${s.name}`;
  document.documentElement.style.setProperty('--qsize', store.data.settings.size + 'px');
  $('read-page').innerHTML = pageHTML(s, 1, s.ayahs.length, false);
  if (r.flag) { $('read-page').querySelectorAll('.aya-end')[r.flag - 1]?.scrollIntoView({ block: 'center' }); delete r.flag; }
  else $('read-scroll').scrollTop = r.top || 0;
  $('read-prev').disabled = r.sura === 1; $('read-next').disabled = r.sura === 114;
}
let scrollSave;
$('read-scroll').onscroll = () => { clearTimeout(scrollSave); scrollSave = setTimeout(() => { store.data.read.top = $('read-scroll').scrollTop; store.save(); }, 400); };
const readGo = d => { store.data.read = { sura: store.data.read.sura + d, top: 0 }; store.save(); $('read-scroll').style.scrollBehavior = 'auto'; renderReader(); $('read-scroll').style.scrollBehavior = ''; };
$('read-next').onclick = () => readGo(1); $('read-prev').onclick = () => readGo(-1);
$('read-pick').onclick = () => { pickMode = 'read'; show('pick'); };
const resize = d => { const st = store.data.settings; st.size = Math.min(52, Math.max(22, st.size + d)); store.save(); document.documentElement.style.setProperty('--qsize', st.size + 'px'); };
$('size-up').onclick = () => resize(3); $('size-down').onclick = () => resize(-3);

/* ---------- التقدّم ---------- */
function renderProgress() {
  const n = store.streak(), sessions = store.data.sessions;
  let h = `<div class="big-streak"><div><b>${ar(n)}</b><p>${n === 0 ? 'لم تبدئي بعد' : streakText(n)}</p></div>${weekDots()}</div>`;
  if (!sessions.length) {
    h += `<p class="empty">لم تسمّعي شيئاً بعد. بعد أول تسميع يظهر هنا ما أتممتِه والمواضع التي تحتاج مراجعة.</p>`;
  } else {
    const top = store.topMistakes();
    h += `<p class="section-title">مواضع تتكرر فيها الأخطاء</p>`;
    if (!top.length) h += `<p class="empty">لا أخطاء مسجّلة، ما شاء الله.</p>`;
    for (const m of top) {
      const s = sura(m.sura);
      h += `<div class="mistake${m.w === null ? ' m-missed' : ''}"><p class="ayah">${ayahHTML(s, m.ayah, m.w === null ? {} : { [m.w]: 'wrong' })}</p>
        <p class="note">سورة ${s.name}، الآية ${ar(m.ayah)}: <b>${m.c === 1 ? 'مرة واحدة' : m.c === 2 ? 'مرتان' : ar(m.c) + ' مرات'}</b>${m.w === null ? ' (آية متخطّاة)' : ''}</p>
        <div class="row-btn"><button class="btn btn-quiet" data-review="${m.sura}:${m.ayah}">راجعيها في المصحف</button><button class="btn btn-quiet" data-retry="${m.sura}:${m.ayah}">سمّعي هذه الآية</button></div></div>`;
    }
    h += `<p class="section-title">ما سمّعتِه</p>`;
    for (const st of store.suraStats()) {
      h += `<div class="sura-stat"><span class="num">${ar(st.sura)}</span><span class="sura-name">${sura(st.sura).name}</span><span class="sura-meta">${st.count === 1 ? 'مرة' : ar(st.count) + ' مرات'}</span><span class="pct">${ar(st.best)}٪</span></div>`;
    }
  }
  $('progress-body').innerHTML = h;
}
$('progress-body').onclick = e => {
  const rv = e.target.closest('[data-review]'), rt = e.target.closest('[data-retry]');
  if (rv) { const [s, a] = rv.dataset.review.split(':').map(Number); store.data.read = { sura: s, top: 0, flag: a }; show('read'); }
  if (rt) { const [s, a] = rt.dataset.retry.split(':').map(Number); startRecite(s, Math.max(1, a - 1), a); }
};

/* ---------- الإعدادات ---------- */
document.querySelectorAll('input[name=engine]').forEach(r => r.onchange = () => { store.data.settings.engine = r.value; store.save(); });
$('test-mode').onchange = e => { store.data.settings.test = e.target.checked; store.save(); };
let wipeArmed = 0;
$('wipe').onclick = () => {
  if (Date.now() - wipeArmed > 4000) { wipeArmed = Date.now(); return toast('اضغطي مرة ثانية لتأكيد مسح السجل كله'); }
  const st = store.data.settings; localStorage.removeItem('wird-ummi.v1'); store.data = { sessions: [], words: {}, days: [], resume: null, read: { sura: 1, top: 0 }, settings: st }; store.save();
  toast('مُسح سجل التقدّم');
};

/* ---------- البداية ---------- */
(async () => {
  Q = await (await fetch('data/quran.json')).json();
  if (new URLSearchParams(location.search).has('test')) { store.data.settings.test = true; store.save(); }
  onShow.home();
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').catch(() => {});
})();
