// خصائص الصوت (Kaldi fbank، 80 قناة) كما يتوقعها نموذج التعرّف: نافذة povey 25ms، خطوة 10ms،
// إزالة DC، pre-emphasis 0.97، FFT 512، قنوات mel من 20 إلى 7600 هرتز، بلا dither، snip_edges=false.
const SR = 16000, SHIFT = 160, LEN = 400, FFT = 512, BINS = 80, HALF = FFT / 2;
const EPS = 1.1920928955078125e-7;
const win = new Float32Array(LEN);
for (let i = 0; i < LEN; i++) win[i] = Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * i / (LEN - 1)), 0.85);
const mel = f => 1127 * Math.log(1 + f / 700);
// كل قناة: [أول خانة، أوزان...]
const banks = (() => {
  const lo = mel(20), hi = mel(SR / 2 - 400), d = (hi - lo) / (BINS + 1), out = [];
  for (let b = 0; b < BINS; b++) {
    const l = lo + b * d, c = l + d, r = c + d; let first = -1; const w = [];
    for (let i = 0; i < HALF; i++) { const m = mel(SR / FFT * i); if (m > l && m < r) { if (first < 0) first = i; w.push(m <= c ? (m - l) / (c - l) : (r - m) / (r - c)); } }
    out.push({ first, w: Float32Array.from(w) });
  }
  return out;
})();
const rev = new Uint16Array(FFT); for (let i = 0; i < FFT; i++) { let r = 0; for (let b = 0, v = i; b < 9; b++, v >>= 1) r = (r << 1) | (v & 1); rev[i] = r; }
const cosT = new Float32Array(HALF), sinT = new Float32Array(HALF);
for (let i = 0; i < HALF; i++) { cosT[i] = Math.cos(2 * Math.PI * i / FFT); sinT[i] = -Math.sin(2 * Math.PI * i / FFT); }
const re = new Float32Array(FFT), im = new Float32Array(FFT), fr = new Float32Array(LEN);
function fft() {
  for (let i = 0; i < FFT; i++) { const j = rev[i]; if (j > i) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
  im.fill(0);
  for (let size = 2; size <= FFT; size <<= 1) {
    const half = size >> 1, step = FFT / size;
    for (let s = 0; s < FFT; s += size) for (let k = 0; k < half; k++) {
      const c = cosT[k * step], sn = sinT[k * step], a = s + k, b = a + half;
      const tr = re[b] * c - im[b] * sn, ti = re[b] * sn + im[b] * c;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
}
export const numFrames = n => Math.floor((n + SHIFT / 2) / SHIFT);
/** إطار واحد رقم t من الموجة wave → يكتب 80 قيمة في out عند offset */
export function frameInto(wave, t, out, offset) {
  const n = wave.length, start = t * SHIFT + SHIFT / 2 - LEN / 2; let mean = 0;
  for (let i = 0; i < LEN; i++) { let k = start + i; if (k < 0) k = -k - 1; if (k >= n) k = 2 * n - 1 - k; if (k < 0) k = 0; if (k >= n) k = n - 1; fr[i] = wave[k]; mean += fr[i]; }
  mean /= LEN;
  let prev = fr[0] - mean; re.fill(0); re[0] = prev * 0.03 * win[0];
  for (let i = 1; i < LEN; i++) { const v = fr[i] - mean; re[i] = (v - 0.97 * prev) * win[i]; prev = v; }
  fft();
  for (let i = 0; i < HALF; i++) re[i] = re[i] * re[i] + im[i] * im[i];
  for (let b = 0; b < BINS; b++) { const { first, w } = banks[b]; let s = 0; for (let i = 0; i < w.length; i++) s += w[i] * re[first + i]; out[offset + b] = Math.log(s > EPS ? s : EPS); }
}
/** موجة كاملة → Float32Array [frames*80] */
export function fbank(wave) {
  const T = numFrames(wave.length), out = new Float32Array(T * BINS);
  for (let t = 0; t < T; t++) frameInto(wave, t, out, t * BINS);
  return { data: out, frames: T };
}
