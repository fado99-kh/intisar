// الاستماع والتكرار: ١٣ قارئاً، مدى للحفظ، تكرار الآية والمدى، ترديد بعد القارئ، سرعة، تظليل الكلمة، وتنزيل للاستماع بلا إنترنت.
// منقول من النسخة الحالية بنفس المنطق. التلاوات تُبثّ من مصدرها وتُحفظ على الجهاز فقط عند طلب التنزيل (نفس مخزن النسخة الحالية).
import { $, ar, esc, sheet, toast } from './ui.js';
import { store } from './store.js';

const CACHE = 'intisar-audio-v1', REPS = [1, 2, 3, 5, 7, 10, 0], SPEEDS = [0.6, 0.75, 0.85, 1, 1.15, 1.3, 1.5];
const plural = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : (n % 100 >= 3 && n % 100 <= 10) ? `${ar(n)} ${few}` : `${ar(n)} ${many}`;
export const nAyat = n => plural(n, 'آية واحدة', 'آيتان', 'آيات', 'آية'), nWords = n => plural(n, 'كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة'), nTimes = n => plural(n, 'مرة واحدة', 'مرتان', 'مرات', 'مرة');
const repLabel = n => n === 0 ? 'بلا توقف' : nTimes(n);

/* وصل الآيات: ملفات بعض القرّاء (العفاسي، الحصري، المنشاوي، الشريم، الشاطري، الرفاعي) مجمّعة من تسجيل لكل آية،
   فينقطع صدى الصوت فجأة إلى صمت رقمي تام بين الآيتين ويبدو التلاوة متقطعة. نكمل الصدى المقطوع بذيل صدى قصير
   يُحسب من آخر ثلث ثانية من الآية نفسها، ويُشغَّل بـWeb Audio بجانب الصوت عند لحظة القطع بالضبط.
   الصوت الأصلي لا يمر عبر Web Audio، فالتشغيل مع قفل الشاشة يبقى كما هو؛ والقرّاء بتسجيل متصل لا يُلمسون (لا صمت تام عندهم). */
const Tail = { ac: null, ir: null, cache: new Map(), metas: new Map(), live: new Set(),
  ctx() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { /* */ }
    if (!this.ac) { try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
    if (this.ac.state !== 'running') this.ac.resume().catch(() => {}); return this.ac;
  },
  impulse(sr) { if (this.ir?.sampleRate === sr) return this.ir; const n = Math.round(sr * 1.1), b = this.ac.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 6.2) * Math.min(1, t / 0.004); } }
    return this.ir = b; },
  async bytes(p, a, b) {
    if (p.srcBlob) return { buf: await p.srcBlob.slice(a, b).arrayBuffer(), total: p.srcBlob.size };
    const r = await fetch(p.srcUrl, { headers: { Range: `bytes=${a}-${b - 1}` } }); if (r.status !== 206) throw new Error('range');
    return { buf: await r.arrayBuffer(), total: +((r.headers.get('Content-Range') || '').split('/')[1]) || 0 };
  },
  async meta(p, vt0) {
    const k = p.srcUrl; if (this.metas.has(k)) return this.metas.get(k);
    let { buf, total } = await this.bytes(p, 0, 10); const h = new Uint8Array(buf);
    if (!total) total = +(await fetch(p.srcUrl, { method: 'HEAD' })).headers.get('Content-Length') || 0;   // Content-Range غير مكشوف عبر CORS
    const start = h[0] === 0x49 && h[1] === 0x44 && h[2] === 0x33 ? 10 + ((h[6] & 127) << 21 | (h[7] & 127) << 14 | (h[8] & 127) << 7 | (h[9] & 127)) : 0;
    const d = p.audio.duration, m = { start, total, ms: Number.isFinite(d) && d > 0 ? d * 1000 : vt0 };
    if (!total || !m.ms) throw new Error('meta'); this.metas.set(k, m); return m;
  },
  async prepare(key, p, vt, lastEnd) {
    this.cache.set(key, null); const ac = this.ac; if (!ac) return;
    try {
      const m = await this.meta(p, lastEnd), bpm = (m.total - m.start) / m.ms, B = vt[1];
      const a = Math.max(m.start, Math.floor(m.start + (B - 700) * bpm)), b = Math.min(m.total, Math.ceil(m.start + (B + 300) * bpm));
      const { buf } = await this.bytes(p, a, b), ab = await ac.decodeAudioData(buf);
      const sr = ab.sampleRate, d0 = ab.getChannelData(0), d1 = ab.numberOfChannels > 1 ? ab.getChannelData(1) : d0, chunkT = (a - m.start) / bpm;
      const exp = Math.round((B - chunkT) / 1000 * sr), minRun = Math.round(sr * 0.012), win = sr * 0.16; let best = null;
      for (let i = 0, run = 0; i <= d0.length; i++) {
        if (i < d0.length && Math.abs(d0[i]) < 3e-4 && Math.abs(d1[i]) < 3e-4) { run++; continue; }
        if (run >= minRun) { const dist = Math.abs(i - exp); if (dist < win && (!best || dist < best.dist)) best = { st: i - run, dist }; } run = 0;
      }
      const pre = Math.round(sr * 0.35), L = Math.round(sr * 0.025); if (!best || best.st < pre + L * 3) return;       // تسجيل متصل أو مقطع غير واضح: لا شيء
      const g0 = Math.round(sr * 0.015), L2 = Math.round(sr * 0.04); let e2 = 0; for (let i = best.st - g0 - L2; i < best.st - g0; i++) e2 += d0[i] * d0[i]; const endRms = Math.sqrt(e2 / L2);   // قبل القطع بقليل (بعض الملفات تخفت آخر أجزاء من الثانية)
      if (endRms < 0.0004) return;                                                                                   // الصوت خفت وحده قبل القطع
      const off = new OfflineAudioContext(2, pre + Math.round(sr * 1.1), sr), seg = off.createBuffer(ab.numberOfChannels, pre, sr);
      for (let c = 0; c < ab.numberOfChannels; c++) seg.getChannelData(c).set(ab.getChannelData(c).subarray(best.st - pre, best.st));
      const src = off.createBufferSource(), cv = off.createConvolver(), lp = off.createBiquadFilter(); src.buffer = seg; cv.buffer = this.impulse(sr); lp.type = 'lowpass'; lp.frequency.value = 5000;
      src.connect(cv); cv.connect(lp); lp.connect(off.destination); src.start();
      const out = await off.startRendering(), o0 = out.getChannelData(0); let w2 = 0; for (let i = pre; i < pre + L; i++) w2 += o0[i] * o0[i];
      const g = Math.min(8, 0.7 * endRms / (Math.sqrt(w2 / L) || 1e-6)), n = Math.round(sr * 0.9), fi = sr * 0.006, fo = sr * 0.25, tail = ac.createBuffer(2, n, sr);
      for (let c = 0; c < 2; c++) { const o = out.getChannelData(c), t = tail.getChannelData(c); for (let i = 0; i < n; i++) t[i] = o[pre + i] * g * Math.min(1, i / fi, (n - i) / fo); }
      this.cache.set(key, { buf: tail, at: chunkT + best.st / sr * 1000 });
      if (this.cache.size > 40) this.cache.delete(this.cache.keys().next().value);
    } catch { /* بلا وصل: يبقى الصوت كما هو */ }
  },
  play(e, waitMs) { const ac = this.ac; if (!ac || ac.state !== 'running' || waitMs < -60) return;
    const s = ac.createBufferSource(); s.buffer = e.buf; s.connect(ac.destination); s.start(ac.currentTime + Math.max(0, waitMs) / 1000, Math.max(0, -waitMs) / 1000);
    this.played = (this.played || 0) + 1; this.live.add(s); s.onended = () => this.live.delete(s); },
  stop() { for (const s of this.live) { try { s.stop(); } catch { /* */ } } this.live.clear(); },
};
window.__tail = Tail;

// الأذان يوقف التلاوة الجارية
addEventListener('intisar-adhan', () => { const p = Player.active; if (p?.playing) p.pause(); });
export class Player {
  constructor(ctx) {                               // Q, page(), goto(p), paint(), ui(playing, busy), info(text, status)
    Object.assign(this, ctx); Player.active = this;
    this.audio = new Audio(); this.audio.preload = 'auto'; this.audio.crossOrigin = 'anonymous';
    this.reciters = null; this.timing = new Map(); this.state = null; this.playing = false;
    this.sura = 0; this.blobUrl = null; this.from = 0; this.to = 0; this.ayahLeft = 1; this.rangeLeft = 1; this.once = false; this.waiting = null; this.dl = null; this.focus = null;
    this.audio.addEventListener('ended', () => this.onVerseEnd(true));
    this.audio.addEventListener('error', () => { if (this.playing) { this.pause(); toast(navigator.onLine ? 'تعذّر تشغيل التلاوة. جرّب قارئاً آخر' : 'لا يوجد اتصال، وهذه السورة غير منزّلة على الجهاز'); } });
    this.tick = this.tick.bind(this);
    // بلاغ فؤاد: «أطلع من البرنامج وأرجع فيرجع المقرئ لأول الآية / يضيع التتبّع». التتبّع كان على requestAnimationFrame وحده،
    // وهو يتوقف والتطبيق في الخلفية بينما الصوت مستمر: فلا تُكتشف نهاية الآية، وعند الرجوع يُعاد «تكرار الآية» على آية قديمة.
    // timeupdate يصل في الخلفية أيضاً (٤ مرات/ث تقريباً)، فنتابع به نهايات الآيات حين تكون الشاشة مخفية.
    this.audio.addEventListener('timeupdate', () => { if (document.hidden) this.check(); });
    // النظام أوقف الصوت (iPhone عند الخروج، مكالمة…): نُظهر «متوقف» بدل «يشغّل» صامتاً، ونحفظ الموضع
    this.audio.addEventListener('pause', () => { if (this.playing && !this.waiting && !this.loading && !this.audio.ended) { this.playing = false; this.ui(false, false); this.savePos(); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.savePos(true); else if (this.playing) { if (this.check()) this.paint(); this.tick(); } });
    window.addEventListener('pagehide', () => this.savePos(true));
  }
  /** آخر موضع استماع (للرجوع إليه إن أغلق النظام التطبيق): الآية والثانية داخل ملف السورة */
  savePos(now) { if (!this.state || !store.data) return; const ms = this.sura === this.Q.verses[this.state.vi][0] ? Math.round(this.audio.currentTime * 1000) : 0; store.data.listenPos = { r: this.S.reciter, vi: this.state.vi, ms }; if (now) store.flush(); else store.save(); }
  get S() { return store.data.settings; }
  async loadReciters() { if (!this.reciters) this.reciters = await (await fetch('../data/timing/index.json')).json(); return this.reciters; }
  reciter() { return this.reciters.find(r => r.id === this.S.reciter) || this.reciters[0]; }
  async loadTiming() { const r = this.reciter(); if (!this.timing.has(r.id)) this.timing.set(r.id, await (await fetch(`../data/timing/${r.qid}.json`)).json()); return this.timing.get(r.id); }
  verseTiming(t, vi) { const [s, a] = this.Q.verses[vi]; return t.suras[s - 1].v[a - 1]; }
  suraEnd(s) { return (s < 114 ? this.Q.suraVerse[s + 1] : this.Q.V) - 1; }

  /** تجهيز الاستماع على آية دون تشغيل */
  async open(vi) {
    await this.loadReciters(); const Q = this.Q; vi ??= Q.wordVerse[Q.firstWordOfPage(this.page())];
    if (!this.state || vi < this.from || vi > this.to) { this.from = vi; this.to = this.suraEnd(Q.verses[vi][0]); }
    const lp = store.data?.listenPos; this.resumeMs = lp && lp.vi === vi && lp.r === this.S.reciter ? lp.ms : 0;
    this.focus = null; this.state = { vi, g: -1 }; this.once = false; this.ayahLeft = this.S.ayahRep; this.rangeLeft = this.S.rangeRep; this.refresh(); this.paint();
  }
  close() { this.pause(); this.focus = null; this.repeat?.(null); this.state = null; this.paint(); }
  /** إنهاء «كرّر هذه الآية» والعودة للتلاوة العادية حتى آخر السورة. go: أكمل من الآية التالية فوراً */
  endRepeat(go) {
    const f = this.focus; if (!f || !this.state) return; this.focus = null; this.repeat?.(null);
    this.to = this.suraEnd(this.Q.verses[f.vi][0]); this.ayahLeft = this.S.ayahRep; this.rangeLeft = this.S.rangeRep;
    if (go) { this.state.vi = Math.min(f.vi + 1, this.to); this.state.g = -1; this.refresh(); this.play(true); } else { this.pause(); this.refresh(); this.paint(); }
  }
  async playVerse(vi, opts = {}) {
    await this.open(vi);
    if (opts.from != null) { this.from = opts.from; this.to = opts.to; }
    this.once = !!opts.once; this.ayahLeft = opts.repeatAyah ?? this.S.ayahRep;              // التكرار مؤقت لهذه الآية ولا يغيّر الإعدادات
    this.focus = opts.repeatAyah ? { vi, n: 1, total: opts.repeatAyah } : null; this.repeat?.(this.focus);
    this.state.vi = vi; this.refresh(); await this.play(true);
  }
  async source(s) {
    if (this.sura === s && this.audio.src) return;
    const t = await this.loadTiming(), url = t.suras[s - 1].u;
    if (this.blobUrl) { URL.revokeObjectURL(this.blobUrl); this.blobUrl = null; }
    let src = url;
    this.srcBlob = null; this.srcUrl = url;
    try { const hit = await (await caches.open(CACHE)).match(url); if (hit) { this.srcBlob = await hit.blob(); src = this.blobUrl = URL.createObjectURL(this.srcBlob); } } catch { /* بلا تخزين */ }
    this.audio.src = src; this.sura = s; this.audio.playbackRate = this.S.speed;
    await new Promise((res, rej) => { const ok = () => { off(); res(); }, bad = () => { off(); rej(new Error('audio')); }, off = () => { this.audio.removeEventListener('loadedmetadata', ok); this.audio.removeEventListener('error', bad); };
      this.audio.addEventListener('loadedmetadata', ok); this.audio.addEventListener('error', bad); });
  }
  async play(seek = false) {
    if (!this.state) return; clearTimeout(this.waiting); this.waiting = null; this.ui(this.playing, true); Tail.stop(); this.tailKey = null; if (this.S.smooth !== false) Tail.ctx();
    try {
      const t = await this.loadTiming(), vi = this.state.vi, [s] = this.Q.verses[vi], vt = this.verseTiming(t, vi);
      const fresh = this.sura !== s || !this.audio.src; this.loading = true; try { await this.source(s); } finally { this.loading = false; }
      const now = this.audio.currentTime * 1000, rs = this.resumeMs; this.resumeMs = 0;
      if (!seek && fresh && rs > vt[0] && rs < vt[1] - 300) this.audio.currentTime = Math.max(vt[0], rs - 1500) / 1000;   // نكمل من حيث توقّفت (مع ثانية ونصف للسياق)
      else if (seek || fresh || now < vt[0] - 50 || now > vt[1]) this.audio.currentTime = vt[0] / 1000;
      this.audio.playbackRate = this.S.speed; this.audio.preservesPitch = true;
      await this.audio.play(); this.playing = true; this.tick();
      const p = this.Q.pageOfVerse(vi); if (p !== this.page()) this.goto(p);
    } catch (e) { this.playing = false; if (e.name !== 'AbortError') toast(navigator.onLine ? 'تعذّر تشغيل التلاوة' : 'لا يوجد اتصال، وهذه السورة غير منزّلة على الجهاز'); }
    this.ui(this.playing, false); this.paint();
  }
  pause() { clearTimeout(this.waiting); this.waiting = null; this.playing = false; this.audio.pause(); Tail.stop(); this.ui(false, false); this.savePos(); }
  /** يطابق الآية والكلمة المضاءة مع زمن الصوت. يعيد false إن انتهت الآية (تولّى onVerseEnd الباقي) */
  check() {
    if (!this.playing || !this.state || this.waiting || this.loading) return false;
    const t = this.timing.get(this.reciter().id); if (!t) return true; const vt = this.verseTiming(t, this.state.vi), now = this.audio.currentTime * 1000;
    if (now >= vt[1] - 30) { this.onVerseEnd(false); return false; }
    if (now >= vt[1] - 3000 && this.S.smooth !== false && !document.hidden) this.tail(t, vt, now);
    const seg = vt[2]; let g = -1; for (let i = 0; i < seg.length; i += 3) if (now >= seg[i + 1] && now < seg[i + 2]) { g = this.Q.verseWord[this.state.vi] + seg[i] - 1; break; }
    if (g !== -1 && g !== this.state.g) { this.state.g = g; if (!document.hidden) this.paint(); }
    return true;
  }
  /** يجهّز وصل الآية الحالية بالتالية قبل نهايتها بثوانٍ، ويشغّله عند لحظة القطع */
  tail(t, vt, now) {
    const vi = this.state.vi, Q = this.Q; if (!Tail.ac || vi >= this.to || Q.verses[vi + 1]?.[0] !== Q.verses[vi][0] || this.S.gap || this.S.ayahRep !== 1 || this.once || this.focus) return;
    const key = `${this.reciter().id}:${vi}`, e = Tail.cache.get(key);
    if (e === undefined) { const sv = t.suras[Q.verses[vi][0] - 1].v; Tail.prepare(key, this, vt, sv[sv.length - 1][1]); return; }
    if (!e || this.tailKey === key || now < e.at - 400) return;
    this.tailKey = key; Tail.play(e, (e.at - now) / this.S.speed);
  }
  tick() {
    if (this.ticking || document.hidden) return; this.ticking = true;      // حلقة رسم واحدة فقط (كانت تتضاعف مع كل «تواصل بلا تقطيع»)
    requestAnimationFrame(() => { this.ticking = false; if (this.check()) this.tick(); });
  }
  onVerseEnd(fileEnded) {
    if (!this.state || this.waiting) return;
    const t = this.timing.get(this.reciter().id), vi = this.state.vi, vt = this.verseTiming(t, vi);
    const go = () => {
      this.waiting = null; if (!this.state) return;
      const f = this.focus;
      if (f) {                                                                                    // «كرّر هذه الآية»: عدد محدد ثم توقف
        if (f.n < f.total) { f.n++; this.repeat?.(f); return this.play(true); }
        this.focus = null; this.repeat?.(null); this.pause(); this.to = this.suraEnd(this.Q.verses[vi][0]); this.ayahLeft = this.S.ayahRep; this.rangeLeft = this.S.rangeRep;
        this.state.vi = Math.min(vi + 1, this.to); this.state.g = -1; this.refresh(); this.paint(); toast('انتهى تكرار الآية. اضغط تشغيل لتكمل ما بعدها'); return;
      }
      if (this.ayahLeft === 0 || --this.ayahLeft > 0) return this.play(true);                 // تكرار الآية
      this.ayahLeft = this.S.ayahRep;
      if (this.once) { this.pause(); this.state.g = -1; this.paint(); return; }
      if (vi >= this.to) {                                                                      // نهاية المدى
        if (this.rangeLeft === 0 || --this.rangeLeft > 0) { this.state.vi = this.from; this.state.g = -1; this.refresh(); return this.play(true); }
        this.rangeLeft = this.S.rangeRep; this.pause(); this.state.vi = this.from; this.state.g = -1; this.refresh(); this.paint(); toast('انتهى المدى المحدّد'); return;
      }
      this.state.vi = vi + 1; this.state.g = -1; this.refresh();
      const sameFile = this.Q.verses[vi + 1][0] === this.Q.verses[vi][0] && !fileEnded && !this.S.gap && this.S.ayahRep === 1;
      if (sameFile) { const p = this.Q.pageOfVerse(vi + 1); if (p !== this.page()) this.goto(p); else this.paint(); this.tick(); }   // تواصل بلا تقطيع
      else this.play(true);
    };
    if (this.S.gap && !this.once) { this.audio.pause(); this.state.g = -1; this.paint(); this.waiting = setTimeout(go, Math.min(30000, (vt[1] - vt[0]) / this.S.speed * 1.15 + 800)); }   // ترديد بعد القارئ
    else go();
  }
  skip(d) { if (!this.state) return; if (this.focus) { this.focus = null; this.repeat?.(null); this.to = this.suraEnd(this.Q.verses[this.state.vi][0]); } const vi = Math.max(0, Math.min(this.Q.V - 1, this.state.vi + d)); this.state.vi = vi; this.state.g = -1; this.ayahLeft = this.S.ayahRep;
    if (vi < this.from) this.from = vi; if (vi > this.to) this.to = vi; this.refresh();
    if (this.playing || this.waiting) this.play(true); else { const p = this.Q.pageOfVerse(vi); if (p !== this.page()) this.goto(p); else this.paint(); } }
  label(vi) { const [s, a] = this.Q.verses[vi]; return `${this.Q.suras[s - 1].name} ${ar(a)}`; }
  refresh() {
    if (!this.reciters || !this.state) return; const r = this.reciter(), S = this.S;
    const bits = [`${r.name} (${r.style})`, `من ${this.label(this.from)} إلى ${this.label(this.to)}`]; if (S.ayahRep !== 1) bits.push(`الآية ${repLabel(S.ayahRep)}`); if (S.speed !== 1) bits.push(`السرعة ${ar(S.speed)}`); if (S.gap) bits.push('مع ترديد');
    this.info(bits.join(' · '), `سورة ${this.Q.suras[this.Q.verses[this.state.vi][0] - 1].name}، الآية ${ar(this.Q.verses[this.state.vi][1])}`);
  }

  /* ---------- خيارات الاستماع ---------- */
  async options() {
    await this.loadReciters(); if (!this.state) await this.open(); const Q = this.Q, S = this.S, r = this.reciter();
    const step = (id, label) => `<div class="row"><span>${label}</span><span class="end stepper"><button data-step="${id}" data-d="-1" aria-label="أقل">−</button><b id="v-${id}"></b><button data-step="${id}" data-d="1" aria-label="أكثر">+</button></span></div>`;
    sheet(`<h3>خيارات الاستماع</h3>
      <div class="card group"><button class="row" id="o-reciter"><div>${esc(r.name)}<small>${esc(r.style)}</small></div><span class="end">تغيير القارئ</span></button></div>
      <h3>مدى الحفظ</h3>
      <div class="chips"><button class="btn line" data-range="page">هذه الصفحة</button><button class="btn line" data-range="sura">السورة كلها</button><button class="btn line" data-range="ayah">هذه الآية</button></div>
      <div class="card group">${step('from', 'من الآية')}${step('to', 'إلى الآية')}<div class="row"><small id="v-range"></small></div></div>
      <h3>التكرار والسرعة</h3>
      <div class="card group">${step('ayahRep', 'تكرار كل آية')}${step('rangeRep', 'تكرار المدى كله')}${step('speed', 'السرعة')}
        <div class="row"><div>ردّد بعد القارئ<small>يسكت بعد كل آية بقدر طولها لتعيدها</small></div><span class="end"><button class="switch" id="o-gap" role="switch" aria-checked="${S.gap}"></button></span></div>
        <div class="row"><div>وصل الآيات بلا انقطاع<small>بعض التسجيلات مجمّعة آية آية فينقطع الصدى بينها؛ هذا يكمله</small></div><span class="end"><button class="switch" id="o-smooth" role="switch" aria-checked="${S.smooth !== false}"></button></span></div></div>
      <h3>الاستماع بلا إنترنت</h3>
      <div class="stack" style="margin-top:0"><button class="btn line wide" id="o-dl-sura"></button><button class="btn line wide" id="o-dl-all"></button><button class="btn danger wide" id="o-dl-del" hidden>حذف ما نُزّل لهذا القارئ</button></div><p class="muted" id="o-dl-msg" style="margin-top:.6rem;font-size:.88rem"></p>
      <div class="stack"><button class="btn gold wide" id="o-done">تمّ</button></div>`, (body, close) => {
      const q = s => body.querySelector(s);
      const draw = () => { q('#v-from').textContent = this.label(this.from); q('#v-to').textContent = this.label(this.to); q('#v-range').textContent = `المدى: ${nAyat(this.to - this.from + 1)}`;
        q('#v-ayahRep').textContent = repLabel(S.ayahRep); q('#v-rangeRep').textContent = repLabel(S.rangeRep); q('#v-speed').textContent = ar(S.speed); this.refresh(); };
      const cyc = (list, v, d) => list[Math.max(0, Math.min(list.length - 1, list.indexOf(v) + d))];
      const clamp = () => { if (this.state.vi < this.from || this.state.vi > this.to) { this.state.vi = this.from; if (this.playing) this.play(true); else this.paint(); } };
      body.onclick = e => {
        const b = e.target.closest('[data-step]'), rg = e.target.closest('[data-range]');
        if (b) { const d = +b.dataset.d, id = b.dataset.step;
          if (id === 'from') this.from = Math.max(0, Math.min(this.to, this.from + d));
          else if (id === 'to') this.to = Math.max(this.from, Math.min(Q.V - 1, this.to + d));
          else if (id === 'speed') { S.speed = cyc(SPEEDS, S.speed, d); this.audio.playbackRate = S.speed; }
          else { S[id] = cyc(REPS, S[id], d); this.ayahLeft = S.ayahRep; this.rangeLeft = S.rangeRep; }
          clamp(); store.save(); draw(); }
        if (rg) { const vi = this.state.vi, s = Q.verses[vi][0];
          if (rg.dataset.range === 'sura') { this.from = Q.suraVerse[s]; this.to = this.suraEnd(s); }
          else if (rg.dataset.range === 'ayah') this.from = this.to = vi;
          else { const p = this.page(), f = Q.pageFirst[p - 1], l = (p < 604 ? Q.pageFirst[p] : Q.N) - 1; this.from = Q.flatVerse[f]; this.to = Q.flatVerse[l]; }
          clamp(); draw(); }
      };
      q('#o-smooth').onclick = () => { S.smooth = S.smooth === false; q('#o-smooth').setAttribute('aria-checked', S.smooth); store.save(); if (S.smooth) Tail.ctx(); else Tail.stop(); };
      q('#o-gap').onclick = () => { S.gap = !S.gap; q('#o-gap').setAttribute('aria-checked', S.gap); store.save(); this.refresh(); };
      q('#o-done').onclick = () => close(); q('#o-reciter').onclick = () => this.pickReciter();
      q('#o-dl-sura').onclick = () => this.download([Q.verses[this.state.vi][0]]);
      q('#o-dl-all').onclick = () => this.download(Array.from({ length: 114 }, (_, i) => i + 1));
      q('#o-dl-del').onclick = async () => { const t = await this.loadTiming(), c = await caches.open(CACHE); for (const s of t.suras) await c.delete(s.u); this.sura = 0; toast('حُذفت التنزيلات'); this.dlStatus(); };
      draw(); this.dlStatus();
    });
  }
  async dlStatus() {
    const q = s => $('sheet').querySelector(s);
    try {
      const t = await this.loadTiming(), c = await caches.open(CACHE), keys = new Set((await c.keys()).map(k => k.url)), r = this.reciter();
      const have = t.suras.filter(s => keys.has(s.u)), s = this.Q.verses[this.state?.vi ?? this.from][0], bytes = t.suras.reduce((a, x) => a + (x.b || 0), 0), name = this.Q.suras[s - 1].name;
      if (!q('#o-dl-sura')) return;
      const hasSura = keys.has(t.suras[s - 1].u);
      q('#o-dl-sura').textContent = hasSura ? `سورة ${name} منزّلة ✓` : `تنزيل سورة ${name} (${ar(Math.max(1, Math.round((t.suras[s - 1].b || 0) / 1e6)))} م.ب)`; q('#o-dl-sura').disabled = hasSura || !!this.dl;
      q('#o-dl-all').textContent = this.dl ? 'إيقاف التنزيل' : have.length === 114 ? 'المصحف كاملاً منزّل ✓' : `تنزيل المصحف كاملاً بصوت ${r.name}${bytes ? ` (${ar((bytes / 1e9).toFixed(1))} غ.ب)` : ''}`; q('#o-dl-all').disabled = !this.dl && have.length === 114;
      q('#o-dl-del').hidden = !have.length || !!this.dl;
      if (!this.dl) q('#o-dl-msg').textContent = have.length ? `منزّل على هذا الجهاز: ${ar(have.length)} سورة من ١١٤.` : 'التنزيل يحفظ التلاوة على هذا الجهاز فقط، ويمكن حذفها متى شئت.';
    } catch { /* */ }
  }
  async download(list) {
    const q = s => $('sheet').querySelector(s);
    if (this.dl) { this.dl.abort(); return; }
    if (!navigator.onLine) return toast('التنزيل يحتاج اتصالاً بالإنترنت');
    const t = await this.loadTiming(), c = await caches.open(CACHE), ctl = this.dl = new AbortController(); let done = 0, failed = 0;
    try { await navigator.storage?.persist?.(); } catch { /* */ }
    this.dlStatus();
    for (const s of list) {
      if (ctl.signal.aborted) break; const url = t.suras[s - 1].u;
      try { if (!(await c.match(url))) { const res = await fetch(url, { signal: ctl.signal }); if (!res.ok) throw new Error(res.status); await c.put(url, res); } done++; }
      catch (e) { if (e.name === 'AbortError') break; failed++; if (e.name === 'QuotaExceededError') { toast('امتلأت مساحة الجهاز'); break; } }
      const m = q('#o-dl-msg'); if (m) m.textContent = `جارٍ التنزيل: ${ar(done)} من ${ar(list.length)}… أبقِ التطبيق مفتوحاً`;
    }
    this.dl = null; this.sura = 0;
    toast(ctl.signal.aborted ? 'أُوقف التنزيل. ما نُزّل محفوظ' : failed ? `تعذّر تنزيل ${ar(failed)} سورة. أعد المحاولة` : 'اكتمل التنزيل');
    this.dlStatus();
  }
  async pickReciter() {
    const list = await this.loadReciters(); let have = new Map();
    try { const keys = (await (await caches.open(CACHE)).keys()).map(k => k.url); for (const r of list) { const m = /qdc\/([^/]+\/[^/]+)\//.exec((this.timing.get(r.id)?.suras[0].u) || ''); if (m) have.set(r.id, keys.filter(k => k.includes(m[1])).length); } } catch { /* */ }
    sheet(`<h3>اختر القارئ</h3><p class="muted">كل القرّاء هنا متزامنون مع المصحف كلمة كلمة.</p><div class="card group" style="margin-top:.8rem">` + list.map(r =>
      `<button class="row${r.id === this.S.reciter ? ' on' : ''}" data-r="${r.id}"><div>${esc(r.name)}<small>${esc(r.style)}</small></div><span class="end">${have.get(r.id) ? `${ar(have.get(r.id))} سورة منزّلة` : ''}${r.id === this.S.reciter ? ' ✓' : ''}</span></button>`).join('') + '</div>', (body, close) => {
      body.onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; const was = this.playing; this.pause(); this.S.reciter = b.dataset.r; store.save(); this.sura = 0; this.audio.removeAttribute('src'); this.refresh(); close(); setTimeout(() => { if (was) this.play(true); else this.options(); }, 260); };
    });
  }
}
