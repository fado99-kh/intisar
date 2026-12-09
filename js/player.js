// نظام الاستماع والتكرار: قارئ مختار، مدى للحفظ، تكرار الآية والمدى، ترديد بعد القارئ، سرعة، تظليل الكلمة، وتنزيل للاستماع دون إنترنت.
// التسجيلات من QuranicAudio / Quran Foundation: تُبثّ من مصدرها، وتُحفظ على الجهاز فقط عندما تطلبين التنزيل.
import { store } from './store.js';
import { ar, esc, nTimes, nAyat } from './app.js';

const $ = id => document.getElementById(id);
const CACHE = 'intisar-audio-v1';
const REPS = [1, 2, 3, 5, 7, 10, 0];            // 0 = بلا توقف
const SPEEDS = [0.6, 0.75, 0.85, 1, 1.15, 1.3, 1.5];
const repLabel = n => n === 0 ? 'بلا توقف' : nTimes(n);

export class Player {
  constructor(ctx) {
    Object.assign(this, ctx);                    // Q, app, paint, goto, toast, openSheet, closeSheet, updateDock, pauseRecite
    this.audio = new Audio(); this.audio.preload = 'auto'; this.audio.crossOrigin = 'anonymous';
    this.reciters = null; this.timing = new Map(); this.state = null; this.playing = false;
    this.sura = 0; this.blobUrl = null; this.from = 0; this.to = 0; this.ayahLeft = 1; this.rangeLeft = 1; this.once = false; this.waiting = null; this.dl = null;
    $('pl-close').onclick = () => this.close();
    $('pl-play').onclick = () => (this.playing ? this.pause() : this.play());
    $('pl-next').onclick = () => this.skip(1); $('pl-prev').onclick = () => this.skip(-1);
    $('pl-opts').onclick = () => this.options(); $('pl-info').onclick = () => this.options();
    this.audio.addEventListener('ended', () => this.onVerseEnd(true));
    this.audio.addEventListener('error', () => { if (this.playing) { this.pause(); this.toast(navigator.onLine ? 'تعذّر تشغيل التلاوة. جرّبي قارئاً آخر' : 'لا يوجد اتصال، وهذه السورة غير منزّلة على الجهاز'); } });
    this.tick = this.tick.bind(this);
  }
  get S() { return store.data.settings; }
  async loadReciters() { if (!this.reciters) this.reciters = await (await fetch('data/timing/index.json')).json(); return this.reciters; }
  reciter() { return this.reciters.find(r => r.id === this.S.reciter) || this.reciters[0]; }
  async loadTiming() { const r = this.reciter(); if (!this.timing.has(r.id)) this.timing.set(r.id, await (await fetch(`data/timing/${r.qid}.json`)).json()); return this.timing.get(r.id); }
  verseTiming(t, vi) { const [s, a] = this.Q.verses[vi]; return t.suras[s - 1].v[a - 1]; }

  /** فتح شريط الاستماع على الموضع الحالي دون تشغيل */
  async open(vi) {
    await this.pauseRecite?.(); await this.loadReciters();
    const Q = this.Q; vi ??= this.app.cursor != null ? Q.wordVerse[this.app.cursor] : Q.wordVerse[Q.firstWordOfPage(this.app.page)];
    if (!this.state) { const s = Q.verses[vi][0]; this.from = vi; this.to = (s < 114 ? Q.suraVerse[s + 1] : Q.V) - 1; }
    this.state = { vi, g: -1 }; this.once = false; this.ayahLeft = this.S.ayahRep; this.rangeLeft = this.S.rangeRep;
    $('dock').dataset.mode = 'listen'; this.updateDock(); this.info(); this.paint();
  }
  close() { this.pause(); this.state = null; $('dock').dataset.mode = 'idle'; this.updateDock(); this.idleStatus?.(); this.paint(); }
  async playVerse(vi, opts = {}) {
    await this.open(vi);
    if (opts.from != null) { this.from = opts.from; this.to = opts.to; }
    else if (vi < this.from || vi > this.to) { const s = this.Q.verses[vi][0]; this.from = vi; this.to = (s < 114 ? this.Q.suraVerse[s + 1] : this.Q.V) - 1; }
    this.once = !!opts.once; this.ayahLeft = opts.repeatAyah ?? this.S.ayahRep; if (opts.repeatAyah) this.S.ayahRep = opts.repeatAyah;
    this.state.vi = vi; this.info(); await this.play(true);
  }
  async source(s) {
    if (this.sura === s && this.audio.src) return;
    const t = await this.loadTiming(), url = t.suras[s - 1].u;
    if (this.blobUrl) { URL.revokeObjectURL(this.blobUrl); this.blobUrl = null; }
    let src = url;
    try { const hit = await (await caches.open(CACHE)).match(url); if (hit) src = this.blobUrl = URL.createObjectURL(await hit.blob()); } catch { /* بلا تخزين */ }
    this.audio.src = src; this.sura = s; this.audio.playbackRate = this.S.speed;
    await new Promise((res, rej) => { const ok = () => { off(); res(); }, bad = () => { off(); rej(new Error('audio')); }; const off = () => { this.audio.removeEventListener('loadedmetadata', ok); this.audio.removeEventListener('error', bad); };
      this.audio.addEventListener('loadedmetadata', ok); this.audio.addEventListener('error', bad); });
  }
  async play(seek = false) {
    if (!this.state) return; clearTimeout(this.waiting); this.waiting = null;
    $('pl-play').classList.add('busy');
    try {
      const t = await this.loadTiming(), vi = this.state.vi, [s] = this.Q.verses[vi], vt = this.verseTiming(t, vi);
      const fresh = this.sura !== s || !this.audio.src; await this.source(s);
      const now = this.audio.currentTime * 1000;
      if (seek || fresh || now < vt[0] - 50 || now > vt[1]) this.audio.currentTime = vt[0] / 1000;
      this.audio.playbackRate = this.S.speed; this.audio.preservesPitch = true;
      await this.audio.play(); this.playing = true; requestAnimationFrame(this.tick);
      const p = this.Q.pageOfVerse(vi); if (p !== this.app.page) this.goto(p);
    } catch (e) { this.playing = false; if (e.name !== 'AbortError') this.toast(navigator.onLine ? 'تعذّر تشغيل التلاوة' : 'لا يوجد اتصال، وهذه السورة غير منزّلة على الجهاز'); }
    $('pl-play').classList.remove('busy'); $('pl-play').classList.toggle('on', this.playing); this.paint();
  }
  pause() { clearTimeout(this.waiting); this.waiting = null; this.audio.pause(); this.playing = false; $('pl-play').classList.remove('on'); }
  tick() {
    if (!this.playing || !this.state || this.waiting) return;
    const t = this.timing.get(this.reciter().id), vt = this.verseTiming(t, this.state.vi), now = this.audio.currentTime * 1000;
    if (now >= vt[1] - 30) return this.onVerseEnd(false);
    const seg = vt[2]; let g = -1; for (let i = 0; i < seg.length; i += 3) if (now >= seg[i + 1] && now < seg[i + 2]) { g = this.Q.verseWord[this.state.vi] + seg[i] - 1; break; }
    if (g !== -1 && g !== this.state.g) { this.state.g = g; this.paint(); }
    requestAnimationFrame(this.tick);
  }
  onVerseEnd(fileEnded) {
    if (!this.state || this.waiting) return;
    const t = this.timing.get(this.reciter().id), vi = this.state.vi, vt = this.verseTiming(t, vi);
    const go = () => {
      this.waiting = null; if (!this.state) return;
      if (this.ayahLeft === 0 || --this.ayahLeft > 0) return this.play(true);                 // تكرار الآية
      this.ayahLeft = this.S.ayahRep;
      if (this.once) { this.pause(); this.state.g = -1; this.paint(); return; }
      if (vi >= this.to) {                                                                      // نهاية المدى
        if (this.rangeLeft === 0 || --this.rangeLeft > 0) { this.state.vi = this.from; this.state.g = -1; this.info(); return this.play(true); }
        this.rangeLeft = this.S.rangeRep; this.pause(); this.state.vi = this.from; this.state.g = -1; this.paint(); this.toast('انتهى المدى المحدّد'); return;
      }
      this.state.vi = vi + 1; this.state.g = -1; this.info();
      const sameFile = this.Q.verses[vi + 1][0] === this.Q.verses[vi][0] && !fileEnded && !this.S.gap && this.S.ayahRep === 1;
      if (sameFile) { const p = this.Q.pageOfVerse(vi + 1); if (p !== this.app.page) this.goto(p); else this.paint(); requestAnimationFrame(this.tick); }   // تواصل بلا تقطيع
      else this.play(true);
    };
    if (this.S.gap && !this.once) {            // ترديد بعد القارئ: صمت بطول الآية لتعيديها
      this.audio.pause(); this.state.g = -1; this.paint();
      this.waiting = setTimeout(go, Math.min(30000, (vt[1] - vt[0]) / this.S.speed * 1.15 + 800));
    } else go();
  }
  skip(d) { if (!this.state) return; const vi = Math.max(0, Math.min(this.Q.V - 1, this.state.vi + d)); this.state.vi = vi; this.state.g = -1; this.ayahLeft = this.S.ayahRep;
    if (vi < this.from) this.from = vi; if (vi > this.to) this.to = vi; this.info();
    if (this.playing || this.waiting) this.play(true); else { const p = this.Q.pageOfVerse(vi); if (p !== this.app.page) this.goto(p); else this.paint(); } }
  label(vi) { const [s, a] = this.Q.verses[vi]; return `${this.Q.suras[s - 1].name} ${ar(a)}`; }
  info() {
    if (!this.reciters || !this.state) return; const r = this.reciter(), S = this.S;
    const bits = [r.name, `من ${this.label(this.from)} إلى ${this.label(this.to)}`]; if (S.ayahRep !== 1) bits.push(`الآية ${repLabel(S.ayahRep)}`); if (S.speed !== 1) bits.push(`السرعة ${ar(S.speed)}`); if (S.gap) bits.push('مع ترديد');
    $('pl-info').textContent = bits.join(' · ');
    const st = $('status'); st.className = 'status'; st.textContent = `استماع: سورة ${this.Q.suras[this.Q.verses[this.state.vi][0] - 1].name}، الآية ${ar(this.Q.verses[this.state.vi][1])}`;
  }

  /* ---------- خيارات الاستماع ---------- */
  async options() {
    await this.loadReciters(); const Q = this.Q, S = this.S, r = this.reciter();
    const [fs, fa] = Q.verses[this.from], [ts, ta] = Q.verses[this.to];
    const step = (id, label, value) => `<div class="field"><p>${label}</p><div class="stepper"><button data-step="${id}" data-d="-1" aria-label="أقل">−</button><b id="v-${id}">${value}</b><button data-step="${id}" data-d="1" aria-label="أكثر">+</button></div></div>`;
    const body = this.openSheet(`<h3>خيارات الاستماع</h3>
      <div class="field"><p>القارئ</p><button class="row on" id="o-reciter"><span class="grow"><span class="title">${esc(r.name)}</span><br><span class="meta">${esc(r.style)}</span></span><span class="end">تغيير</span></button></div>
      <div class="field"><p>مدى الحفظ</p>
        <div class="btn-row" style="margin-bottom:8px"><button class="btn btn-quiet" data-range="page">هذه الصفحة</button><button class="btn btn-quiet" data-range="sura">السورة كلها</button><button class="btn btn-quiet" data-range="ayah">هذه الآية</button></div>
        <p class="lead" id="v-range" style="margin:0"></p></div>
      ${step('from', 'من الآية', '')}${step('to', 'إلى الآية', '')}
      ${step('ayahRep', 'تكرار كل آية', repLabel(S.ayahRep))}${step('rangeRep', 'تكرار المدى كله', repLabel(S.rangeRep))}${step('speed', 'السرعة', ar(S.speed))}
      <button class="switch" id="o-gap" role="switch" aria-checked="${S.gap}"><span class="grow"><span class="title">ردّدي بعد القارئ</span><br><span class="meta">يسكت بعد كل آية بقدر طولها لتعيديها</span></span><i></i></button>
      <div class="field" style="margin-top:10px"><p>الاستماع دون إنترنت</p><div class="stack"><button class="btn btn-quiet" id="o-dl-sura"></button><button class="btn btn-quiet" id="o-dl-all"></button><button class="btn btn-danger" id="o-dl-del" hidden>حذف ما نُزّل لهذا القارئ</button></div><p class="lead" id="o-dl-msg" style="margin-top:8px"></p></div>
      <button class="btn btn-primary btn-block" id="o-done">تمّ</button>`);
    const q = s => body.querySelector(s);
    const draw = () => {
      const [a, b] = [Q.verses[this.from], Q.verses[this.to]];
      q('#v-from').textContent = `${Q.suras[a[0] - 1].name} ${ar(a[1])}`; q('#v-to').textContent = `${Q.suras[b[0] - 1].name} ${ar(b[1])}`;
      q('#v-range').textContent = `المدى: ${nAyat(this.to - this.from + 1)}`;
      q('#v-ayahRep').textContent = repLabel(S.ayahRep); q('#v-rangeRep').textContent = repLabel(S.rangeRep); q('#v-speed').textContent = ar(S.speed);
      this.info();
    };
    const cyc = (list, v, d) => list[Math.max(0, Math.min(list.length - 1, list.indexOf(v) + d))];
    body.onclick = e => {
      const b = e.target.closest('[data-step]'), rg = e.target.closest('[data-range]');
      if (b) { const d = +b.dataset.d, id = b.dataset.step;
        if (id === 'from') this.from = Math.max(0, Math.min(this.to, this.from + d));
        else if (id === 'to') this.to = Math.max(this.from, Math.min(Q.V - 1, this.to + d));
        else if (id === 'speed') { S.speed = cyc(SPEEDS, S.speed, d); this.audio.playbackRate = S.speed; }
        else { S[id] = cyc(REPS, S[id], d); this.ayahLeft = S.ayahRep; this.rangeLeft = S.rangeRep; }
        if (this.state && (this.state.vi < this.from || this.state.vi > this.to)) { this.state.vi = this.from; if (this.playing) this.play(true); }
        store.save(); draw(); }
      if (rg) { const vi = this.state?.vi ?? this.from, s = Q.verses[vi][0];
        if (rg.dataset.range === 'sura') { this.from = Q.suraVerse[s]; this.to = (s < 114 ? Q.suraVerse[s + 1] : Q.V) - 1; }
        else if (rg.dataset.range === 'ayah') { this.from = this.to = vi; }
        else { const p = this.app.page, f = Q.pageFirst[p - 1], l = (p < 604 ? Q.pageFirst[p] : Q.N) - 1; this.from = Q.flatVerse[f]; this.to = Q.flatVerse[l]; }
        if (this.state && (this.state.vi < this.from || this.state.vi > this.to)) { this.state.vi = this.from; if (this.playing) this.play(true); else this.paint(); }
        draw(); }
    };
    q('#o-gap').onclick = () => { S.gap = !S.gap; q('#o-gap').setAttribute('aria-checked', S.gap); store.save(); this.info(); };
    q('#o-done').onclick = this.closeSheet; q('#o-reciter').onclick = () => this.pickReciter();
    q('#o-dl-sura').onclick = () => this.download([Q.verses[this.state?.vi ?? this.from][0]]);
    q('#o-dl-all').onclick = () => this.download(Array.from({ length: 114 }, (_, i) => i + 1));
    q('#o-dl-del').onclick = async () => { const t = await this.loadTiming(), c = await caches.open(CACHE); for (const s of t.suras) await c.delete(s.u); this.sura = 0; this.toast('حُذفت التنزيلات'); this.dlStatus(q); };
    draw(); this.dlStatus(q);
  }
  async dlStatus(q) {
    try {
      const t = await this.loadTiming(), c = await caches.open(CACHE), keys = new Set((await c.keys()).map(k => k.url)), r = this.reciter();
      const have = t.suras.filter(s => keys.has(s.u)), s = this.Q.verses[this.state?.vi ?? this.from][0], bytes = t.suras.reduce((a, x) => a + (x.b || 0), 0);
      if (!q('#o-dl-sura')) return;
      const hasSura = keys.has(t.suras[s - 1].u);
      q('#o-dl-sura').textContent = hasSura ? `سورة ${this.Q.suras[s - 1].name} منزّلة ✓` : `نزّلي سورة ${this.Q.suras[s - 1].name} (${ar(Math.max(1, Math.round((t.suras[s - 1].b || 0) / 1e6)))} م.ب)`; q('#o-dl-sura').disabled = hasSura || !!this.dl;
      q('#o-dl-all').textContent = this.dl ? 'إيقاف التنزيل' : have.length === 114 ? 'المصحف كاملاً منزّل ✓' : `نزّلي المصحف كاملاً بصوت ${r.name}${bytes ? ` (${ar((bytes / 1e9).toFixed(1))} غ.ب)` : ''}`; q('#o-dl-all').disabled = !this.dl && have.length === 114;
      q('#o-dl-del').hidden = !have.length || !!this.dl;
      if (!this.dl) q('#o-dl-msg').textContent = have.length ? `منزّل على هذا الجهاز: ${ar(have.length)} سورة من ١١٤.` : 'التنزيل يحفظ التلاوة على هذا الجهاز فقط، ويمكن حذفها متى شئتِ.';
    } catch { /* */ }
  }
  async download(list) {
    const q = s => document.querySelector('#sheet-body ' + s);
    if (this.dl) { this.dl.abort(); return; }
    if (!navigator.onLine) return this.toast('التنزيل يحتاج اتصالاً بالإنترنت');
    const t = await this.loadTiming(), c = await caches.open(CACHE), ctl = this.dl = new AbortController(); let done = 0, failed = 0;
    try { await navigator.storage?.persist?.(); } catch { /* */ }
    this.dlStatus(q);
    for (const s of list) {
      if (ctl.signal.aborted) break; const url = t.suras[s - 1].u;
      try { if (!(await c.match(url))) { const res = await fetch(url, { signal: ctl.signal }); if (!res.ok) throw new Error(res.status); await c.put(url, res); } done++; }
      catch (e) { if (e.name === 'AbortError') break; failed++; if (e.name === 'QuotaExceededError') { this.toast('امتلأت مساحة الجهاز'); break; } }
      const m = q('#o-dl-msg'); if (m) m.textContent = `جارٍ التنزيل: ${ar(done)} من ${ar(list.length)}… أبقي التطبيق مفتوحاً`;
    }
    this.dl = null; this.sura = 0;
    this.toast(ctl.signal.aborted ? 'أُوقف التنزيل. ما نُزّل محفوظ' : failed ? `تعذّر تنزيل ${ar(failed)} سورة. أعيدي المحاولة` : 'اكتمل التنزيل');
    this.dlStatus(q);
  }
  async pickReciter() {
    const list = await this.loadReciters(); let have = new Map();
    try { const keys = (await (await caches.open(CACHE)).keys()).map(k => k.url); for (const r of list) { const m = /qdc\/([^/]+\/[^/]+)\//.exec((this.timing.get(r.id)?.suras[0].u) || ''); if (m) have.set(r.id, keys.filter(k => k.includes(m[1])).length); } } catch { /* */ }
    const body = this.openSheet(`<h3>اختاري القارئ</h3><p class="lead">كل القرّاء هنا متزامنون مع المصحف كلمة كلمة.</p>` + list.map(r =>
      `<button class="row${r.id === this.S.reciter ? ' on' : ''}" data-r="${r.id}"><span class="grow"><span class="title">${esc(r.name)}</span><br><span class="meta">${esc(r.style)}</span></span>${have.get(r.id) ? `<span class="dl done">${ar(have.get(r.id))} سورة منزّلة</span>` : ''}</button>`).join(''));
    body.onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; const was = this.playing; this.pause(); this.S.reciter = b.dataset.r; store.save(); this.sura = 0; this.audio.removeAttribute('src'); this.info(); this.closeSheet(); setTimeout(() => { if (was) this.play(true); else this.options(); }, 220); };
  }
}
