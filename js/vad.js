// تقطيع الصوت إلى مقاطع عند الوقفات (كل نَفَس مقطع). النموذج أدقّ على المقاطع القصيرة.
// يعمل على عيّنات 16kHz أحادية Float32. بلا اعتماد على المتصفح.

const SR = 16000;
const FRAME = 320;                 // 20ms

export class Segmenter {
  constructor({ onSegment, silenceMs = 640, minSpeechMs = 350, maxMs = 13000 } = {}) {
    this.onSegment = onSegment;
    this.silFrames = Math.round(silenceMs / 20);
    this.minFrames = Math.round(minSpeechMs / 20);
    this.maxFrames = Math.round(maxMs / 20);
    this.rest = new Float32Array(0);
    this.floor = 0.004;            // تقدير ضجيج الخلفية
    this.pre = [];                 // إطارات قبل بداية الكلام (150ms)
    this.frames = [];              // إطارات المقطع المفتوح
    this.rms = [];
    this.speaking = false;
    this.voiced = 0; this.silent = 0; this.run = 0;
    this.level = 0;                // مستوى الصوت الحالي (للواجهة)
  }

  get threshold() { return Math.max(0.01, this.floor * 3.2); }

  push(samples) {
    let buf = samples;
    if (this.rest.length) { buf = new Float32Array(this.rest.length + samples.length); buf.set(this.rest); buf.set(samples, this.rest.length); }
    let o = 0;
    for (; o + FRAME <= buf.length; o += FRAME) this._frame(buf.subarray(o, o + FRAME));
    this.rest = buf.slice(o);
  }

  _frame(f) {
    let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * f[i];
    const rms = Math.sqrt(s / f.length);
    this.level = rms;
    // عتبة البدء أعلى من عتبة الاستمرار: الغنّة والمدّ الهادئ لا يقطعان المقطع
    const loud = rms > (this.speaking ? Math.max(0.005, this.floor * 1.5) : this.threshold);
    if (!this.speaking) {
      this.floor = Math.min(0.03, this.floor * 0.97 + rms * 0.03);
      this.pre.push(f.slice()); if (this.pre.length > 8) this.pre.shift();
      this.run = loud ? this.run + 1 : 0;
      if (this.run >= 3) {
        this.speaking = true; this.frames = this.pre; this.rms = this.frames.map(() => rms); this.pre = [];
        this.voiced = this.run; this.silent = 0; this.run = 0;
      }
      return;
    }
    this.frames.push(f.slice()); this.rms.push(rms);
    if (loud) { this.voiced++; this.silent = 0; } else this.silent++;
    if (this.silent >= this.silFrames) return this._close(this.frames.length - this.silent + 10);
    if (this.frames.length >= this.maxFrames) {
      // مقطع طويل بلا وقفة: نقطع عند أهدأ لحظة في آخر 3 ثوانٍ
      let best = this.frames.length - 1, bv = Infinity;
      for (let i = this.frames.length - 150; i < this.frames.length - 10; i++) {
        const v = (this.rms[i - 1] + this.rms[i] + this.rms[i + 1]) / 3;
        if (v < bv) { bv = v; best = i; }
      }
      const tail = this.frames.slice(best), tailR = this.rms.slice(best);
      this._emit(this.frames.slice(0, best));
      this.frames = tail; this.rms = tailR; this.voiced = tail.length; this.silent = 0;
    }
  }

  _close(keep) {
    const frames = this.frames.slice(0, Math.min(keep, this.frames.length));
    const ok = this.voiced >= this.minFrames;
    this.speaking = false; this.frames = []; this.rms = []; this.voiced = 0; this.silent = 0; this.pre = [];
    if (ok) this._emit(frames);
  }

  _emit(frames) { if (frames.length && this.onSegment) this.onSegment(join(frames)); }

  // المقطع المفتوح حالياً (للنتائج المؤقتة أثناء الكلام)
  open() { return this.speaking && this.frames.length > 40 ? join(this.frames) : null; }
  openMs() { return this.speaking ? this.frames.length * 20 : 0; }

  // إنهاء: نخرج ما تبقّى
  flush() { if (this.speaking) this._close(this.frames.length); this.rest = new Float32Array(0); }
}

function join(frames) {
  const out = new Float32Array(frames.length * FRAME);
  frames.forEach((f, i) => out.set(f, i * FRAME));
  return out;
}
export { SR };
