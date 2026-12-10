// تعرّف متدفّق على التلاوة. بلا اعتماد على المتصفح: infer(Float32Array) → { data: logProbs, T, V }  (CTC، blank=0، آخر رمز فاصل الكلمات)
// ثلاث حقائق عن النموذج (قيست بالتجربة) بُني عليها التصميم:
//  1) يحفظ الآيات: إذا انقطع الصوت وسط الكلام قد «يكمّل» الآية بكلمات مضغوطة يتبدّل زمنها مع كل تشغيل ← لا نثبّت أثناء الكلام إلا ما ثبت نصه وزمنه.
//  2) يؤخّر حروف آخر كلمة إلى نهاية الصوت ← آخر كلمة لا تُثبَّت إلا عند الوقفة.
//  3) إذا احتوت النافذة وقفة طويلة ينسى ما قبلها (مدرَّب على آية واحدة) ← نقطّع عند كل نَفَس: كل مقطع بين وقفتين يُقرأ كاملاً ويُثبَّت كله.
const SR = 16000, FRAME = 640, VF = 320;          // 40ms لكل إطار خرج، 20ms لكل إطار كشف صوت
export class StreamDecoder {
  constructor({ infer, tokens, ctxWords = 4, minLeft = 2.5, lag = 0.4, maxWin = 14, pad = 0.5, stable = 0.9, tol = 3, pause = 0.55, guard = 0.5, squeeze = 0.07, settle = 0.25, dupSkip = true, lead = 0, longWin = 8, softStable = 0.5, voicedMin = 0.25 }) {
    this.voicedMin = voicedMin * SR;
    this.guard = guard * SR; this.squeeze = squeeze * SR; this.settle = settle * SR; this.dupSkip = dupSkip; this.lead = Math.round(lead * SR); this.softStable = softStable * SR; this.forceUntil = 0; this.pendingCut = 0; this.longWin = longWin * SR;
    this.infer = infer; this.tokens = tokens; this.sep = tokens.length - 1;
    this.ctxWords = ctxWords; this.minLeft = minLeft * SR; this.lag = lag * SR; this.maxWin = maxWin * SR; this.pad = Math.round(pad * SR);
    this.stable = stable * SR; this.tol = tol * FRAME; this.pause = pause * SR;
    this.reset();
  }
  reset() {
    this.chunks = []; this.pendingCut = 0; this.forceUntil = 0; this.base = 0; this.total = 0; this.lastDecoded = -1; this.prev = []; this.hist = [];
    this.segStart = 0; this.committed = 0; this.lastSpeech = 0; this.segSpeech = 0;
    this.floor = 0.002; this.vrem = null; this.level = 0;
  }
  push(samples) {
    this.chunks.push(samples);
    // كشف الصوت بالطاقة مع أرضية ضجيج متكيّفة
    let x = samples; if (this.vrem) { const y = new Float32Array(this.vrem.length + x.length); y.set(this.vrem); y.set(x, this.vrem.length); x = y; }
    let o = 0; const at0 = this.total + samples.length - x.length;
    for (; o + VF <= x.length; o += VF) {
      let s = 0; for (let i = o; i < o + VF; i++) s += x[i] * x[i]; const rms = Math.sqrt(s / VF);
      if (rms < this.floor * 2) this.floor = 0.97 * this.floor + 0.03 * Math.max(rms, 1e-4); else this.floor *= 1.0015;
      const th = Math.min(0.03, Math.max(0.004, this.floor * 3.5));
      if (rms > th) { this.lastSpeech = at0 + o + VF; this.segSpeech++; }
      this.level = rms;
    }
    this.vrem = o < x.length ? x.slice(o) : null;
    this.total += samples.length;
  }
  get speaking() { return this.segSpeech >= 5 && this.total - this.lastSpeech < this.pause; }
  _window(start, end) {
    const n = end - start, L = this.lead; const out = new Float32Array(L + n + this.pad); let pos = this.base, o = L;
    for (let i = 0; i < L; i++) out[i] = (Math.random() - 0.5) * 2e-4;               // صمت خفيف في الأول: النافذة قد تبدأ وسط كلام متصل
    for (const c of this.chunks) { const from = Math.max(0, start - pos), to = Math.min(c.length, end - pos); if (from < to) { out.set(c.subarray(from, to), o); o += to - from; } pos += c.length; if (pos >= end) break; }
    for (let i = L + n; i < out.length; i++) out[i] = (Math.random() - 0.5) * 2e-4;      // صمت خفيف في الآخر
    return out;
  }
  _trim(start) { while (this.chunks.length && this.base + this.chunks[0].length <= start) { this.base += this.chunks[0].length; this.chunks.shift(); } }
  /** المتتبّع يخبرنا أن الكلمة المنتهية عند tSec ختمت آية: النافذة التالية تبدأ بعدها (بين الكلمتين) */
  cut(tSec) {
    const t = Math.round(tSec * SR), h = this.hist; let k = -1;
    for (let i = h.length - 1; i >= 0; i--) if (Math.abs(h[i].t1 - t) <= 2 * FRAME) { k = i; break; }
    if (k < 0) return false;
    // لا نقطع حتى تظهر كلمة بعدها: آخر الآية يُمدّ عند الوقف، والقطع عند نهاية الكلمة المسموعة يترك ذيل المدّ في النافذة الجديدة
    // فيخرج حرفاً شارداً يُحسب أول كلمة من الآية التالية (قيس: 12 «مختلفة» كاذبة في 612 مقطعاً).
    const nextT0 = h[k + 1] ? h[k + 1].t0 : this.prev[0] ? this.prev[0].t0 : -1;
    if (nextT0 < 0) { this.pendingCut = t; return false; }
    const c = Math.round((h[k].t1 + Math.max(h[k].t1, nextT0)) / 2); this.pendingCut = 0; if (c <= this.segStart) return false;
    this.segStart = c; this.hist = h.slice(k + 1); this._trim(c); return true;
  }
  /** المتتبّع يرى أن كلمة غير مثبّتة بعد (تنتهي عند tSec) تختم آية: تُثبَّت أبكر (دون انتظار كلمة بعدها) ثم تُقطع النافذة بعدها.
   *  بلا هذا تبقى آخر كلمة في الآية معلّقة حتى تدخل الآية التالية النافذة، وعندها يُسقطها النموذج (قيس: «الرحيم» في البسملة ← «ناقصة»). */
  soft(tSec, text) { this.forceUntil = Math.round(tSec * SR); this.forceText = text; }
  _start(end) {
    // النافذة تبدأ من أول المقطع؛ وإن طال المقطع فمن قبل آخر ctxWords كلمة مثبّتة (في الفراغ بين كلمتين)
    const h = this.hist; let s = Math.max(this.base, this.segStart);
    if (end - s > this.longWin && h.length > this.ctxWords) {
      let k = h.length - this.ctxWords; while (k > 0 && this.committed - h[k].t0 < this.minLeft) k--;
      if (k > 0) s = Math.max(s, Math.round((h[k - 1].t1 + h[k].t0) / 2));
    }
    if (end - s > this.maxWin) s = end - this.maxWin;
    return s;
  }
  _decode(data, T, V, start) {
    const words = []; let cur = null, prev = -1;
    for (let t = 0; t < T; t++) {
      let b = 0, bv = data[t * V]; for (let v = 1; v < V; v++) if (data[t * V + v] > bv) { bv = data[t * V + v]; b = v; }
      if (b !== prev && b !== 0) {
        if (b === this.sep) { if (cur) { words.push(cur); cur = null; } }
        else { if (!cur) cur = { text: '', t0: start + t * FRAME, t1: 0, p: 0, n: 0 }; cur.text += this.tokens[b]; cur.t1 = start + (t + 1) * FRAME; cur.p += bv; cur.n++; }
      } else if (b !== 0 && b === prev && cur && b !== this.sep) cur.t1 = start + (t + 1) * FRAME;
      prev = b;
    }
    if (cur) words.push(cur);
    return words;
  }
  /** يشغّل النموذج مرة. final=true عند الإيقاف. يعيد { final, tentative, windowSec, segmentEnd } أو null إن لم يكن هناك جديد. */
  async step(final = false) {
    if (this.segSpeech < 5) {                       // لا كلام في هذا المقطع بعد: نُبقي آخر 0.3 ثانية فقط
      if (this.total - this.segStart > 0.6 * SR && this.total - this.lastSpeech > 0.4 * SR) { this.segStart = this.committed = this.total - Math.round(0.3 * SR); this.segSpeech = 0; this._trim(this.segStart); }
      return final ? { final: [], tentative: [], held: [], windowSec: 0, segmentEnd: true } : null;
    }
    const endSeg = final || this.total - this.lastSpeech >= this.pause;
    if (!endSeg && this.total === this.lastDecoded) return null;
    const end = this.total;      // عند الوقفة نُبقي ذيل الصمت كله: آخر حرف (ميم/نون ساكنة) خافت وقد يقع تحت عتبة الطاقة
    const start = this._start(end);
    if (end - start < 0.3 * SR) return null;
    this.lastDecoded = this.total;
    const x = this._window(start, end); const { data, T, V } = await this.infer(x);
    const words = this._decode(data, T, V, start - this.lead);
    // الجديد = ما يأتي بعد آخر الكلمات المثبّتة في هذا المقطع: نطابق ذيل المثبّت مع ما قُرئ الآن بالنص (أزمنة CTC تنزاح بين تشغيل وآخر)
    let cut = 0; const H = this.hist, n = H.length;
    if (n) {
      let bestRun = 0;
      for (let j = 1; j <= words.length && words[j - 1].t0 <= this.committed + 2 * SR; j++) {
        // نسمح باختلاف كلمة واحدة في آخر الذيل (إعادة القراءة قد تغيّر آخر كلمة مثبّتة قليلاً)
        let r = 0, miss = 0; for (let i = 0; i < j && i < n; i++) { if (words[j - 1 - i].text === H[n - 1 - i].text) r++; else if (!miss && i <= 1) miss++; else break; }
        let score = r - 0.5 * miss;
        // احتمال آخر: آخر كلمة مثبّتة كانت تكراراً من النموذج واختفت في هذه القراءة (قيس: «سالهم سالهم» ثم ضاعت «خزنتها» بعدها).
        // نطابق مع إسقاطها؛ وعند التساوي يفوز القطع الأبكر (كلمة مكرّرة يتجاهلها المتتبّع، أما الضائعة فتظهر «ناقصة» كاذبة).
        if (this.dupSkip && n >= 3) { let r2 = 0; for (let i = 0; i < j && i + 1 < n; i++) { if (words[j - 1 - i].text === H[n - 2 - i].text) r2++; else break; } if (r2 >= 2 && r2 - 0.5 > score) score = r2 - 0.5; }
        if (score >= 0.5 && score > bestRun) { bestRun = score; cut = j; }
      }
      if (!bestRun) { while (cut < words.length && (words[cut].t0 + words[cut].t1) / 2 <= this.committed) cut++; }
    } else while (cut < words.length && (words[cut].t0 + words[cut].t1) / 2 <= this.committed) cut++;
    const fresh = words.slice(cut);
    for (let k = 0; k < fresh.length; k++) { const w = fresh[k], p = this.prev[k];
      const same = p && p.text === w.text && Math.abs(p.t0 - w.t0) <= this.tol && Math.abs(p.t1 - w.t1) <= this.tol;
      w.first = same ? p.first : this.total;
      // inner: منذ متى والكلمة ثابتة وبعدها كلمة أخرى. الكلمة الأخيرة ينقصها حرفها الأخير حتى تأتي التي بعدها
      // (قيس: «يكن» بقيت «يك» ثابتة 0.9ث وهي الأخيرة فثُبّتت ناقصة)، فلا يُحسب ثباتها وهي الأخيرة.
      w.inner = k < fresh.length - 1 ? (same && p.inner !== undefined ? p.inner : this.total) : undefined; }
    // حارس نهاية المقطع: عند التوقف يميل النموذج إلى «إكمال» الآية المحفوظة بكلمات مضغوطة قرب نهاية الصوت (قيس: 65% من حالات التوقف وسط الآية).
    // الكلمة التي تبدأ في آخر guard ثانية من الكلام، وما انضغط قبلها مباشرة، لا تُثبَّت.
    let keep = fresh.length;
    if (endSeg) {
      const zone = this.lastSpeech - this.guard;
      while (keep > 0 && fresh[keep - 1].t0 > zone) keep--;
      if (keep < fresh.length) while (keep > 0 && (fresh[keep].t0 - fresh[keep - 1].t0) / fresh[keep - 1].text.length < this.squeeze) keep--;
    }
    const edge = this.total - this.lag, fin = [], tent = [], held = []; let nFin = 0;
    if (this.forceUntil && this.total - this.forceUntil > 3 * SR) this.forceUntil = 0;
    const fu = this.forceUntil, ft = this.forceText, forced = w => fu && w.t1 <= fu + 3 * FRAME && (w.t1 < fu - 4 * FRAME || !ft || w.text === ft) && this.total - w.first >= this.softStable && w.t1 <= this.total - this.guard;
    fresh.forEach((w, k) => {
      const o = { text: w.text, t0: w.t0 / SR, t1: w.t1 / SR, conf: Math.exp(w.p / w.n) };
      if (k === nFin && (endSeg ? k < keep : (forced(w) || (this.total - w.first >= this.stable && w.inner !== undefined && this.total - w.inner >= this.settle && w.t1 <= edge)))) { fin.push(o); this.hist.push({ t0: w.t0, t1: w.t1, text: w.text }); this.committed = w.t1; nFin++; } else if (!endSeg) tent.push(o); else if (k >= keep) held.push(o);
    });
    if (!endSeg && fu && nFin && Math.abs(this.committed - fu) <= 4 * FRAME && (!ft || fin[fin.length - 1].text === ft)) {   // الكلمة المثبّتة هي الخاتمة نفسها لا كلمة قبلها (النموذج «يُكمل» الآية قبل نطقها فيأتي زمن الخاتمة مبكراً)      // ثُبّتت خاتمة الآية: النافذة التالية تبدأ بعدها
      fin[fin.length - 1].tail = true; this.forceUntil = 0; this.pendingCut = this.committed;
    }
    if (endSeg) {                                   // مقطع جديد بعد الوقفة
      this.pendingCut = 0; this.forceUntil = 0; this.segStart = this.committed = this.total - Math.round(0.25 * SR); this.hist = []; this.prev = []; this.segSpeech = 0; this.lastDecoded = -1; this._trim(this.segStart);
    } else { this.prev = fresh.slice(nFin); if (this.pendingCut) this.cut(this.pendingCut / SR); if (this.hist.length > 60) this.hist.splice(0, this.hist.length - 60); this._trim(this._start(this.total) - SR); }
    if (endSeg) { held.forEach(w => { w.tail = true; }); if (fin.length) fin[fin.length - 1].tail = true; }
    // دليل صوتي للمحجوز (المعاينة، بلاغ فؤاد «آخر كلمة قلتها صح ولم تُحسب»): كلمة بدأت قبل نهاية الكلام المسموع بـ voicedMin على الأقل
    // نُطق جزء حقيقي منها؛ أما «إكمال» النموذج من حفظه فيقع مضغوطاً في آخر الصوت. المتتبّع يقبلها إن طابقت المتوقَّع.
    if (endSeg) { let ok = true; held.forEach(w => { ok = ok && this.lastSpeech - w.t0 * SR >= this.voicedMin; if (ok) w.voiced = true; }); }   // آخر كلمة قبل الوقفة: حرفها الأخير غير موثوق
    // held: كلمات منطقة الحارس عند الوقفة. لا تُثبَّت ولا تُهمل: المتتبّع يحكم عليها مما يُقال بعد الوقفة
    // (إن أكملت القارئة مما بعدها فقد قيلت فعلاً؛ وإن بدأت بها فهي إكمال من النموذج).
    return { final: fin, tentative: tent, held: endSeg ? held : undefined, windowSec: (end - start) / SR, segmentEnd: endSeg };
  }
}
