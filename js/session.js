// جلسة تسميع: تحتفظ بحالة كل كلمة وتطبّق نتائج التعرّف عليها. بلا اعتماد على المتصفح.
import { alignWords, tokens, normalize, similarity } from './align.js';

const BACK = 10;          // كم كلمة للخلف نسمح بإعادتها
const MIN_QUALITY = 0.45; // أقل من هذا = "لم أسمع بوضوح" ولا نسجّل شيئاً

// عبارات تُقال قبل التلاوة أو بعدها وليست من الآيات المطلوبة
const OPENERS = [tokens('أعوذ بالله من الشيطان الرجيم'), tokens('بسم الله الرحمن الرحيم')];
const CLOSER = tokens('صدق الله العظيم');
const looksLike = (a, b) => a.length === b.length && a.filter((x, i) => similarity(x, b[i]) >= 0.7).length >= b.length - 1;

export class ReciteSession {
  /** sura: كائن السورة من quran.json ، from/to أرقام الآيات (من 1) */
  constructor(sura, from, to) {
    this.sura = sura; this.from = from; this.to = to;
    this.words = [];
    for (let a = from; a <= to; a++) {
      const [disp, keys] = sura.ayahs[a - 1];
      disp.forEach((text, w) => this.words.push({
        ayah: a, w, text, key: normalize(keys[w]).replace(/ /g, ''),
        status: 'hidden',   // hidden | ok | wrong | missed | hint
        heard: null, fixed: false,
      }));
    }
    this.pos = 0;            // أول كلمة لم تُحسم
    this.snapshot = null;
    this.carry = [];         // كلمات مقطع سابق لم تتضح، نضمّها للمقطع التالي
    this.startedAt = Date.now();
  }

  get done() { return this.pos >= this.words.length; }

  // بداية مقطع صوتي جديد: نحفظ الحالة لنعيد المحاذاة كلما تحسّن النص المسموع
  beginSegment() {
    this.snapshot = { pos: this.pos, states: this.words.map(w => [w.status, w.heard, w.fixed]) };
  }
  _restore() {
    if (!this.snapshot) return;
    this.pos = this.snapshot.pos;
    this.snapshot.states.forEach(([s, h, f], i) => { const w = this.words[i]; w.status = s; w.heard = h; w.fixed = f; });
  }

  /**
   * يطبّق نصاً مسموعاً على الجلسة.
   * final=false: نتيجة مؤقتة أثناء الكلام، نكشف الصحيح فقط ولا نسجّل أخطاء.
   * يرجع { unclear, changed:[indices] }
   */
  apply(text, final) {
    if (!this.snapshot) this.beginSegment();
    this._restore();
    let hyp = tokens(text);
    if (final && this.carry.length) { hyp = this.carry.concat(hyp); this.carry = []; }
    const own = tokens(text);
    if (!final && hyp.length) hyp = hyp.slice(0, -1);   // آخر كلمة مؤقتة غير مستقرة
    // الاستعاذة والبسملة في أول المقطع (إلا إذا كانت البسملة هي الآية المطلوبة نفسها)
    for (const ph of OPENERS) {
      const next = this.words.slice(this.pos, this.pos + ph.length).map(w => w.key);
      if (hyp.length >= ph.length && looksLike(hyp.slice(0, ph.length), ph) && !looksLike(next, ph)) hyp = hyp.slice(ph.length);
    }
    if (hyp.length >= 3 && looksLike(hyp.slice(-3), CLOSER) && this.words.length - this.pos < hyp.length) hyp = hyp.slice(0, -3);
    if (!hyp.length) { if (final) this.snapshot = null; return { unclear: final && !!text.trim(), changed: [] }; }

    const start = Math.max(0, this.pos - BACK);
    const lookahead = Math.max(14, Math.ceil(hyp.length * 0.6) + 8);
    const windowEnd = Math.min(this.words.length, this.pos + hyp.length + lookahead);
    const expected = this.words.slice(start, windowEnd).map(w => w.key);
    const res = alignWords(hyp, expected, this.pos - start);

    if (res.quality < MIN_QUALITY || res.matched === 0) {
      if (final) { this.snapshot = null; if (own.length <= 4) this.carry = own; }
      return { unclear: true, changed: [] };
    }
    const changed = [];
    for (const op of res.ops) {
      const i = start + op.j, w = this.words[i];
      if (i < this.pos) {
        // كلمة سبق حسمها وأعادتها القارئة: إن صحّحتها نعلّم ذلك ونبقي الخطأ في الإحصاء
        if (final && op.type === 'ok' && (w.status === 'wrong' || w.status === 'missed') && !w.fixed) { w.fixed = true; changed.push(i); }
        continue;
      }
      if (op.type === 'ok') { w.status = 'ok'; w.heard = null; changed.push(i); }
      else if (final) { w.status = op.type; w.heard = op.heard || null; changed.push(i); }
    }
    const newPos = start + res.end;
    if (final) {
      if (newPos > this.pos) this.pos = newPos;
      this.snapshot = null;
    } else {
      // مؤقتاً: نتقدّم فقط عبر الكلمات الصحيحة المتتالية
      let p = this.pos;
      while (p < newPos && this.words[p].status === 'ok') p++;
      this.pos = p;
    }
    return { unclear: false, changed };
  }

  // تلميح: كشف الكلمة التالية
  hint() {
    if (this.done) return -1;
    this.snapshot = null;
    const i = this.pos; this.words[i].status = 'hint'; this.pos++;
    return i;
  }

  summary() {
    const c = { ok: 0, wrong: 0, missed: 0, hint: 0, hidden: 0 };
    this.words.forEach(w => c[w.status]++);
    const byAyah = new Map();
    this.words.forEach(w => { if (!byAyah.has(w.ayah)) byAyah.set(w.ayah, []); byAyah.get(w.ayah).push(w); });
    const skippedAyahs = [];
    for (const [a, ws] of byAyah) if (ws.every(w => w.status === 'missed' && !w.fixed)) skippedAyahs.push(a);
    const mistakes = this.words
      .map((w, i) => ({ ...w, i }))
      .filter(w => (w.status === 'wrong' || w.status === 'missed' || w.status === 'hint') && !skippedAyahs.includes(w.ayah));
    const recited = this.words.length - c.hidden;
    return {
      sura: this.sura.n, from: this.from, to: this.to,
      total: this.words.length, recited, ...c, skippedAyahs, mistakes,
      accuracy: recited ? Math.round((c.ok / recited) * 100) : 0,
      seconds: Math.round((Date.now() - this.startedAt) / 1000),
      complete: c.hidden === 0,
    };
  }
}
