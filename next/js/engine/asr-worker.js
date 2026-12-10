// عامل التعرّف على التلاوة: يشغّل النموذج داخل الجهاز (لا يُرسل الصوت لأي خادم) ويعيد الكلمات أولاً بأول.
// النموذج: quran-asr-small (Conformer-CTC، ترخيص MIT، Abdeladim Fadheli).
// نسخة المعاينة من المحرك (منسوخة من public/js في 2026-12-09) لتُصلَح أخطاء التسميع دون المساس بالنسخة المستقرة.
import * as ort from '../../../vendor/ort.wasm.min.mjs';
import { fbank } from './fbank.js';
import { StreamDecoder } from './stream-decoder.js';

ort.env.wasm.wasmPaths = new URL('../../../vendor/', import.meta.url).href;
const WANT = +(new URL(self.location.href).searchParams.get('threads') || 0);
ort.env.wasm.numThreads = WANT || 1;   // خيط واحد: يكفي (النموذج صغير) ويعمل على أي استضافة؛ تعدد الخيوط علّق عند التجربة

let session = null, decoder = null, running = false, wantStop = false, active = false, lastStart = 0;
const MODEL = new URL('../../../models/quran-asr-small/', import.meta.url).href;

async function fetchWithProgress(url) {
  const res = await fetch(url); if (!res.ok) throw new Error('model ' + res.status);
  const total = +res.headers.get('content-length') || 36e6; const reader = res.body.getReader(); const parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; self.postMessage({ type: 'progress', value: Math.min(0.97, got / total) }); }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
async function infer(x) {
  const { data, frames } = fbank(x);
  const out = await session.run({ x: new ort.Tensor('float32', data, [1, frames, 80]), x_lens: new ort.Tensor('int64', BigInt64Array.from([BigInt(frames)]), [1]) });
  const lp = out.log_probs; return { data: lp.data, T: lp.dims[1], V: lp.dims[2] };
}
async function load() {
  self.postMessage({ type: 'stage', at: 'load', threads: ort.env.wasm.numThreads });
  if (session) return self.postMessage({ type: 'ready', threads: ort.env.wasm.numThreads });
  const [buf, tok] = await Promise.all([fetchWithProgress(MODEL + 'model.int8.onnx'), fetch(MODEL + 'tokens.txt').then(r => r.text())]);
  session = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  self.postMessage({ type: 'stage', at: 'session' });
  const tokens = tok.trim().split('\n').map(l => l.split(' ')[0]);
  decoder = new StreamDecoder({ infer, tokens });
  await infer(new Float32Array(8000));   // تسخين
  self.postMessage({ type: 'ready', threads: ort.env.wasm.numThreads });
}
// حلقة التعرّف: تشغيل تلو الآخر ما دام هناك صوت جديد
async function pump() {
  if (running) return; running = true;
  try {
    while (active || wantStop) {
      const stop = wantStop; const wait = 220 - (performance.now() - lastStart);
      if (!stop && wait > 0) await new Promise(r => setTimeout(r, wait));
      lastStart = performance.now();
      const r = await decoder.step(stop);
      if (r) self.postMessage({ type: 'words', final: r.final, tentative: r.tentative, held: r.held, now: decoder.total / 16000, ms: Math.round(performance.now() - lastStart), win: r.windowSec, end: stop });
      else if (stop) self.postMessage({ type: 'words', final: [], tentative: [], now: decoder.total / 16000, end: true });
      if (stop) { wantStop = false; active = false; break; }
      if (!r) await new Promise(r => setTimeout(r, 60));
    }
  } catch (err) { self.postMessage({ type: 'error', message: String(err && err.message || err) }); }
  running = false;
}
self.onmessage = async e => {
  const m = e.data;
  try {
    if (m.type === 'load') return await load();
    if (m.type === 'start') { decoder.reset(); active = true; wantStop = false; pump(); }
    else if (m.type === 'audio') { if (active) decoder.push(m.samples); }
    else if (m.type === 'cut') { if (active) decoder.cut(m.t); }
    else if (m.type === 'soft') { if (active) decoder.soft(m.t, m.text); }
    else if (m.type === 'stop') { if (active) { wantStop = true; pump(); } else self.postMessage({ type: 'words', final: [], tentative: [], now: 0, end: true }); }
  } catch (err) { self.postMessage({ type: 'error', message: String(err && err.message || err), fatal: m.type === 'load' }); }
};
