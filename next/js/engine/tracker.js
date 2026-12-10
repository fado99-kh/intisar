// متتبّع التلاوة: يأخذ الكلمات المسموعة (نهائية ومؤقتة) ويحدّد موضع القارئ في المصحف كله،
// ويعلّم كل كلمة: صحيحة / مختلفة / ناقصة، ويسجّل الكلمات الزائدة. بلا اعتماد على المتصفح.
import { alignWords, similarity, rasm } from './align.js';

const BACK = 10, MIN_QUALITY = 0.45, SEAL_AT = 12, KEEP = 5, PAUSE = 1.1, SKIP_MAX = 90, REPEAT_BACK = 6;
const words = s => s.split(' ').map(rasm);
const BASMALA = words('بسم الله الرحمن الرحيم'), ISTIADHA = words('اعوذ بالله من الشيطان الرجيم'), CLOSER = words('صدق الله العظيم');
const like = (a, b, miss = 1) => a.length === b.length && a.filter((x, i) => similarity(x, b[i]) >= 0.7).length >= b.length - miss;

export class Tracker {
  constructor(Q) { this.Q = Q; this.reset(0); }
  reset(cursor = 0) {
    this.cursor = cursor; this.pos = cursor; this.located = false; this.cutG = -1; this.tentSeen = new Map(); this.now = 0; this.lastFinal = null;
    this.sealed = new Map(); this.preview = new Map(); this.extras = []; this.previewExtras = [];
    this.pending = []; this.fresh = true; this.lo = Infinity; this.hi = -1; this.previewPos = cursor;
    this.startedAt = Date.now(); this.unclear = false; this.heardWords = 0; this.run = []; this.held = null;
  }
  get(g) { return this.preview.get(g) || this.sealed.get(g) || null; }
  get head() { return this.located ? Math.max(this.pos, this.previewPos) : this.cursor; }

  _expectAt(g, phrase) { return like(this.Q.keys.slice(g, g + phrase.length), phrase, 0); }
  // حذف الاستعاذة والبسملة وصدق الله العظيم من الكلمات المنتظرة (ليست من الآيات المطلوبة)
  _strip(base) {
    const P = this.pending, Q = this.Q;
    for (let i = 0; i + 5 <= P.length; i++) if (like(P.slice(i, i + 5).map(w => w.text), ISTIADHA, 0)) { P.splice(i, 5); i--; }
    for (let i = 0; i + 4 <= P.length; i++) {
      if (!like(P.slice(i, i + 4).map(w => w.text), BASMALA)) continue;
      // هل البسملة نفسها آية متوقعة هنا (الفاتحة 1، النمل 30)؟
      const at = this.located ? base + i : this.cursor; let real = false;
      for (let g = Math.max(0, at - 6); g <= at + 6 && !real; g++) if (this._expectAt(g, BASMALA)) real = true;
      if (!real) { P.splice(i, 4); i--; }
    }
    const n = P.length;
    if (n >= 3 && like(P.slice(n - 3).map(w => w.text), CLOSER, 0) && !this._expectAt(Math.max(0, this.head - 1), CLOSER)) P.splice(n - 3, 3);
  }
  _waitOpener(hyp, base) { // بداية بسملة/استعاذة لم تكتمل بعد: ننتظر
    if (!hyp.length || hyp.length >= 5) return false;
    const starts = ph => hyp.every((w, i) => i < ph.length && similarity(w, ph[i]) >= 0.7);
    return (starts(ISTIADHA) || (hyp.length < 4 && starts(BASMALA))) && !this._expectAt(base, hyp.length <= 4 ? BASMALA : ISTIADHA);
  }

  /** أين تبدأ هذه الكلمات في المصحف؟ نفضّل القريب من near. يرجع فهرس الكلمة أو -1 */
  locate(hyp, near) {
    const Q = this.Q; if (hyp.length < 2) return -1;
    const check = g => { if (g < 0 || g >= Q.W) return 0; const r = alignWords(hyp, Q.keys.slice(g, g + hyp.length + 4), 0); return r.ops.length && r.ops[0].type !== 'ok' && hyp.length < 5 ? 0 : (r.matched >= Math.min(3, hyp.length) ? r.quality : 0); };
    if (check(near) >= 0.6) return near;
    const votes = new Map();
    const vote = (map, n) => { for (let i = 0; i + n <= hyp.length; i++) { const hit = map.get(hyp.slice(i, i + n).join(' ')); if (hit && hit.length < 400) for (const p of hit) votes.set(p - i, (votes.get(p - i) || 0) + n); } };
    vote(Q.tri, 3); if (!votes.size || hyp.length < 4) vote(Q.bi, 2);
    let best = -1, bs = 0, bd = Infinity;
    for (const [g, s] of votes) { const d = Math.abs(g - near); if (s > bs || (s === bs && d < bd)) { best = g; bs = s; bd = d; } }
    if (best < 0) return -1;
    if (hyp.length < 3 && bd > 400) return -1;              // كلمتان فقط: لا نقفز بعيداً
    // مطلع مشترك بين موضعين («قل هو الذي انشاكم» / «قل هو الذي ذراكم»): ننتظر كلمات أكثر بدل اختيار الأقرب (قيس: 12 «ناقصة» كاذبة)
    if (hyp.length < 8) { let ties = 0; for (const [g, s] of votes) if (s === bs && Math.abs(g - best) > 3) ties++; if (ties) return -1; }
    // أول كلمة قد تُسمع مقسومة («ول الذين») فينزاح التصويت كلمة: نجرّب الجوار ونأخذ أحسن مطابقة
    let pick = -1, pq = 0;
    for (const d of [0, 1, -1, 2, -2]) { const g = best + d; let q = check(g); if (q < 0.6) continue;
      if (alignWords(hyp, Q.keys.slice(g, g + hyp.length + 4), 0).ops[0].type !== 'ok') q -= 0.05;     // موضع يبدأ بكلمة «ناقصة»: الجار الذي يبدأ بمطابقة أولى
      if (q > pq + 1e-9) { pq = q; pick = g; } }
    return pick;
  }

  _soft(list) { let set = null; list.forEach((w, i) => { if (w.tail) (set ||= new Set()).add(i); }); return set; }
  _apply(hyp, final, base, target, extras, soft = null) {
    const Q = this.Q, start = Math.max(0, base - BACK);
    const end = Math.min(Q.W, base + hyp.length + Math.max(14, Math.ceil(hyp.length * 0.6) + 8));
    const res = alignWords(hyp, Q.keys.slice(start, end), base - start, soft);
    if (res.quality < MIN_QUALITY || res.matched === 0) return { unclear: true, pos: base };
    const seen = new Map();
    for (const op of res.ops) {
      const g = start + op.j;
      if (op.type === 'extra') {
        // إعادة كلمة قُرئت للتوّ (تردّد أو تصحيح ذاتي) ليست خطأ: لا تُسجَّل زائدة
        let again = false; for (let k = Math.max(0, g - REPEAT_BACK); k <= Math.min(Q.W - 1, g) && !again; k++) if (similarity(op.heard, Q.keys[k]) >= 0.72) again = true;
        if (!again && g < Q.W && op.heard.length >= 2 && Q.keys[g].length > op.heard.length && Q.keys[g].startsWith(op.heard)) again = true;   // بداية الكلمة التالية ثم الكلمة كاملة (تأتأة: «كن كنتم»)
        if (final && g >= base && op.heard.length >= 2 && !again) extras.push({ at: g, heard: op.heard }); continue; }
      if (g < base) {
        const cur = this.sealed.get(g);
        if (final && op.type === 'ok' && cur && (cur.status === 'wrong' || cur.status === 'missed') && !cur.fixed) target.set(g, { ...cur, fixed: true });
        continue;
      }
      // الكلمة قد تمرّ مرتين في الدفعة نفسها (إعادة): خطأ ثم صواب = خطأ صُحِّح، وصواب ثم خطأ = خطأ
      const before = seen.get(g); seen.set(g, op.type);
      if (op.type === 'ok') { if (before && before !== 'ok' && final) target.set(g, { ...target.get(g), fixed: true }); else target.set(g, { status: 'ok' }); }
      else if (final && op.type === 'missed' && this.tentSeen.get(g)?.n >= 2 && this.now - this.tentSeen.get(g).at < 12) target.set(g, { status: 'ok' });   // سُمعت خاتمة الآية مرتين قبل أن يُسقطها النموذج (قيس: «الرحيم» في بسملة متصلة بما بعدها)
      else if (final) target.set(g, { status: op.type, heard: op.heard || null });
    }
    let pos = Math.max(base, start + res.end);
    if (!final) { pos = base; while (pos < start + res.end && target.get(pos)?.status === 'ok') pos++; }
    return { unclear: false, pos, quality: res.quality };
  }

  /**
   * finals: كلمات ثبتت [{text,t0,t1}] ، tentative: كلمات آخر النافذة قد تتغيّر ، now: زمن الصوت الحالي بالثواني.
   * يرجع { located, unclear, jumped }
   */
  feed(finals, tentative = [], now = 0, held) {
    const segEnd = Array.isArray(held);               // المحرّك أعلن وقفة نَفَس
    this.now = now;
    for (const w of finals) {
      // النموذج ثبّت كلمة مبتورة ثم أعادها كاملة من الزمن نفسه («الرح» ثم «الرحيم»): تصحيح من النموذج لا إعادة من القارئة
      const last = this.lastFinal; this.lastFinal = w;
      if (last && Math.abs(w.t0 - last.t0) < 0.2 && w.text.length > last.text.length && w.text.startsWith(last.text)) {
        if (this.pending[this.pending.length - 1] === last) { this.pending[this.pending.length - 1] = w; continue; }
        let done = false; for (let g = this.pos - 1; g >= this.pos - 3 && !done; g--) { const e = this.sealed.get(g); if (e && e.status === 'wrong' && e.heard === last.text && similarity(w.text, this.Q.keys[g]) >= 0.8) { this.sealed.set(g, { status: 'ok' }); done = true; } }
        if (done) continue;
      }
      this.pending.push(w); this.heardWords++; }
    if (this.held && this.located) this._resolveHeld(segEnd && held.length > 0);
    if (segEnd && held.length && this.located) {        // محجوز له دليل صوتي ويطابق ما بعد المقروء: يُقبل فوراً (لا ننتظر ما يُقال بعد الوقفة)
      const P = this.pending, bc = this._cost(P.map(w => w.text), this._soft(P)); let acc = 0;
      for (let k = 1; k <= held.length && held[k - 1].voiced; k++) { const W = P.concat(held.slice(0, k)); if (this._cost(W.map(w => w.text), this._soft(W)) <= bc) acc = k; else break; }
      if (acc) { this.pending.push(...held.slice(0, acc)); this.heardWords += acc; held = held.slice(acc); }
    }
    if (segEnd && held.length) this.held = { words: held.slice(), at: this.pending.length };
    this.preview = new Map(); this.previewExtras = []; this.previewPos = this.pos; this.unclear = false;
    let jumped = false;
    this._strip(this.pos);
    let hyp = this.pending.map(w => w.text);
    const tent = tentative.slice(0, -1).map(w => w.text);
    if (!this.located) {
      const all = hyp.concat(tent);
      if (this._waitOpener(all, this.cursor)) return { located: false };
      // (المعاينة) آية من كلمتين («الرحمن الرحيم»): الثانية تبقى مؤقتة حتى الوقفة، فلا نجد كلمتين للتحديد ولا تُرى خاتمتها. نستعين بآخر كلمة مؤقتة للتحديد فقط
      const g = this.locate(all.length < 2 && tentative.length ? hyp.concat(tentative.map(w => w.text)) : all, this.cursor);
      if (g < 0) { if (this.pending.length > 10) this.pending.splice(0, this.pending.length - 6); return { located: false, unclear: all.length >= 4 }; }
      this.pos = this.previewPos = g; this.located = true; this.lo = g;
    }
    if (this._waitOpener(hyp.concat(tent), this.pos)) return { located: true };
    let res = hyp.length ? this._apply(hyp, true, this.pos, this.preview, this.previewExtras, this._soft(this.pending)) : { unclear: false, pos: this.pos };
    if (res.unclear && hyp.length >= 4) {           // ربما انتقل القارئ إلى موضع آخر
      const g = this.locate(hyp, this.pos);
      if (g >= 0 && (g > this.pos + 3 || g < this.pos - BACK)) {
        const Q = this.Q; const sameSura = Q.verses[Q.wordVerse[g]][0] === Q.verses[Q.wordVerse[Math.min(this.pos, Q.W - 1)]][0];
        if (g > this.pos && g - this.pos <= SKIP_MAX && sameSura) for (let i = this.pos; i < g; i++) this.sealed.set(i, { status: 'missed', heard: null });   // تخطّي آيات
        // بداية ملتبسة (مثل «قل أعوذ برب» في الفلق والناس): إن كان ما سُجّل حتى الآن قليلاً ويطابق ما قبل الموضع الجديد ننقله إليه
        const R = this.run, nR = R.length;
        if (nR && nR <= 12 && this.sealed.size <= nR + 1 && g - nR >= 0) {
          const a = alignWords(R, Q.keys.slice(g - nR, g), 0);
          if (a.quality >= 0.75 && a.matched >= nR - 1) { this.sealed = new Map(); this.extras = []; for (const op of a.ops) if (op.type !== 'extra') this.sealed.set(g - nR + op.j, op.type === 'ok' ? { status: 'ok' } : { status: op.type, heard: op.heard || null }); this.lo = g - nR; }
        }
        this.run = [];
        this.pos = g; this.lo = Math.min(this.lo, g); jumped = true;
        this.preview = new Map(); this.previewExtras = [];
        res = this._apply(hyp, true, this.pos, this.preview, this.previewExtras, this._soft(this.pending));
      }
    }
    if (res.unclear) {
      this.unclear = hyp.length >= 3;
      if (hyp.length >= 8) this.pending.splice(0, this.pending.length - 3);   // كلام غير مفهوم: لا نسجّل شيئاً
    }
    this.previewPos = res.pos;
    // نهاية آية وصلت إليها القراءة دون وقفة: نخبر المحرّك بزمنها ليبدأ نافذته بعدها.
    // النموذج مدرَّب على آية واحدة؛ نافذة فيها أكثر من آية تجعله يُسقط كلاماً (قيس: قراءة متصلة بلا وقفات ← 5% علامات كاذبة بالسرعة العادية و12% بالسريعة).
    let cutAt;
    if (!res.unclear) { const Q = this.Q;
      for (let g = Math.min(res.pos, Q.W) - 1; g >= this.pos && g > this.cutG; g--) if (Q.wordVerse[g] !== Q.wordVerse[g + 1]) {
        for (let i = finals.length - 1; i >= 0; i--) if (similarity(finals[i].text, Q.keys[g]) >= 0.7) { cutAt = finals[i].t1; this.cutG = g; break; }
        break; } }
    if (!res.unclear && tent.length) { const r = this._apply(tent, false, res.pos, this.preview, []); if (!r.unclear) this.previewPos = r.pos; }
    // تثبيت نهائي عند الوقفة أو عند طول الانتظار
    const last = this.pending[this.pending.length - 1];
    const paused = last && !tentative.length && (segEnd || now - last.t1 > PAUSE);
    if (!res.unclear && this.pending.length && (paused || this.pending.length >= SEAL_AT)) {
      this._seal(paused ? this.pending.length : this.pending.length - KEEP);
      if (this.pending.length) { const r = this._apply(this.pending.map(w => w.text), true, this.pos, this.preview, this.previewExtras, this._soft(this.pending)); this.previewPos = r.pos; if (!r.unclear && tent.length) { const t = this._apply(tent, false, r.pos, this.preview, []); if (!t.unclear) this.previewPos = t.pos; } }
    }
    let softAt, softText;                                    // خاتمة آية ما زالت غير مثبّتة: نطلب من المحرّك تثبيتها أبكر
    if (cutAt === undefined && !res.unclear && tentative.length) { const Q = this.Q, n = tentative.length;
      for (let g = Math.min(Q.W - 1, this.previewPos); g >= this.pos && g > this.cutG; g--) if (Q.wordVerse[g] !== Q.wordVerse[g + 1]) {
        for (let i = n - 1; i >= 0; i--) if ((g < this.previewPos || i === n - 1) && tentative[i].text === Q.keys[g]) { softAt   /* مطابقة تامة فقط: كلمة ممدودة عند الوقف تُسمع مبتورة أولاً («فاو» من «فاوي») وتثبيتها أبكر يعطي «مختلفة» كاذبة (قيس: 12 علامة في 612 مقطعاً) */ = tentative[i].t1; softText = tentative[i].text;
          const e = this.tentSeen.get(g); this.tentSeen.set(g, { n: (e ? e.n : 0) + 1, at: now }); break; }
        // (المعاينة) خاتمة الآية رُئيت ناقصة حرفاً أو حرفين في آخر النافذة («الرحم» من «الرحيم»: النموذج يؤخّر حروف آخر كلمة) وقبلها الكلمة الصحيحة:
        // تُحسب «رؤية» لها؛ فإن أسقطها النموذج حين دخلت الآية التالية النافذة لا تُعلَّم «ناقصة» (قيس: البسملة عند الشريم).
        if (softAt === undefined) { const t = tentative[n - 1].text, k = Q.keys[g], pv = n >= 2 ? tentative[n - 2].text : this.pending[this.pending.length - 1]?.text;
          if (g === this.previewPos && t !== k && t.length >= Math.max(3, k.length - 2) && similarity(t, k) >= 0.75 && pv && g > 0 && similarity(pv, Q.keys[g - 1]) >= 0.8) { const e = this.tentSeen.get(g); this.tentSeen.set(g, { n: (e ? e.n : 0) + 1, at: now }); } }
        break; } }
    return { located: true, unclear: this.unclear, jumped, cutAt, softAt, softText };
  }
  _seal(k) {
    const hyp = this.pending.slice(0, k).map(w => w.text);
    if (this.run.length <= 12) this.run.push(...hyp);
    const r = this._apply(hyp, true, this.pos, this.sealed, this.extras, this._soft(this.pending.slice(0, k)));
    if (!r.unclear) { this.pos = r.pos; this.hi = Math.max(this.hi, r.pos - 1); }
    this.pending.splice(0, k); if (this.held) this.held.at = Math.max(0, this.held.at - k); this.preview = new Map(); this.previewExtras = []; this.previewPos = this.pos;
  }
  // كلفة محاذاة مجموعة كلمات عند الموضع الحالي: عدد العلامات التي ستظهر (مختلفة/ناقصة/زائدة) + نصف لكل إعادة
  _cost(hyp, soft = null) {
    const Q = this.Q, start = Math.max(0, this.pos - BACK), end = Math.min(Q.W, this.pos + hyp.length + 14);
    const r = alignWords(hyp, Q.keys.slice(start, end), this.pos - start, soft); let c = r.repeats * 0.5;
    for (const op of r.ops) if (op.type !== 'ok' && (op.type === 'extra' || start + op.j >= this.pos)) c++;
    return c;
  }
  /**
   * الكلمات المحجوزة عند الوقفة (منطقة الحارس): هل قيلت فعلاً قبل الوقفة أم أكملها النموذج من حفظه؟
   * نحكم مما قيل بعد الوقفة: إن كان إدراجها يجعل المحاذاة أنظف (القارئة أكملت مما بعدها) فهي حقيقية وتُدرج في موضعها؛
   * وإن بدأت القارئة بها نفسها بعد الوقفة أو لم يقل شيء بعدها فتُهمل (لا نحسب لها ما لم نتأكد أنها قالته).
   */
  _resolveHeld(force) {
    const H = this.held, after = this.pending.length - H.at;
    if (after < 1 && !force) return false;
    this.held = null;
    if (after < 1) return true;
    // المحجوز قد يبدأ بكلمة حقيقية ثم يتبعها إكمال مخترَع: نجرّب كل بادئة ونأخذ أنظفها (وعند التساوي الأقصر)
    const P = this.pending; let best = P, bc = this._cost(P.map(w => w.text), this._soft(P));
    for (let k = 1; k <= H.words.length; k++) { const W = P.slice(0, H.at).concat(H.words.slice(0, k), P.slice(H.at)), c = this._cost(W.map(w => w.text), this._soft(W)); if (c < bc) { best = W; bc = c; } }
    this.pending = best;
    return true;
  }
  /** عند الإيقاف: نثبّت كل ما بقي */
  finish() { this._strip(this.pos); if (this.located && this.pending.length) this._seal(this.pending.length); this.pending = []; this.preview = new Map(); this.previewExtras = []; }

  /** نقل موضع المتابعة يدوياً (غيّرت الصفحة أثناء التوقف): نُبقي ما سُجّل ونبحث عن الموضع قرب g */
  moveTo(g) { this.finish(); this.held = null; this.cursor = this.pos = this.previewPos = g; this.located = false; this.fresh = true; }

  /** تلميح: كشف الكلمة التالية (تُحسب للمراجعة) */
  peek() {
    if (!this.located) { this.located = true; this.pos = this.cursor; this.lo = this.cursor; }
    this.finish(); if (this.pos >= this.Q.W) return -1;
    const g = this.pos; this.sealed.set(g, { status: 'hint', heard: null }); this.pos++; this.previewPos = this.pos; this.hi = Math.max(this.hi, g); return g;
  }
  removeMistake(g) { const s = this.sealed.get(g); if (s && s.status !== 'ok') this.sealed.set(g, { status: 'ok', removed: true }); this.extras = this.extras.filter(e => e.at !== g); }

  summary() {
    const Q = this.Q, c = { ok: 0, wrong: 0, missed: 0, hint: 0 }, mistakes = [], byVerse = new Map();
    for (const [g, s] of this.sealed) { c[s.status]++; const vi = Q.wordVerse[g]; if (!byVerse.has(vi)) byVerse.set(vi, []); byVerse.get(vi).push(g); if (s.status !== 'ok') mistakes.push({ g, ...s }); }
    const skipped = [];
    for (const [vi, gs] of byVerse) { const n = Q.verseWord[vi + 1] - Q.verseWord[vi]; if (gs.length === n && gs.every(g => { const s = this.sealed.get(g); return s.status === 'missed' && !s.fixed; })) skipped.push(vi); }
    const recited = c.ok + c.wrong + c.missed + c.hint;
    const gs = [...this.sealed.keys()]; const lo = gs.length ? Math.min(...gs) : -1, hi = gs.length ? Math.max(...gs) : -1;
    return { ...c, extra: this.extras.length, extras: this.extras.slice(), recited, mistakes: mistakes.sort((a, b) => a.g - b.g), skipped, lo, hi,
      verses: [...byVerse.keys()].sort((a, b) => a - b), accuracy: recited ? Math.round(100 * c.ok / recited) : 0, seconds: Math.round((Date.now() - this.startedAt) / 1000) };
  }
}
