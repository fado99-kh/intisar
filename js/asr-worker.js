// عامل التعرّف على التلاوة: يشغّل نموذج Whisper المدرَّب على القرآن داخل الجهاز (لا يُرسل الصوت لأي خادم).
import { pipeline, env } from '../vendor/transformers.min.js';

// النموذج محفوظ مع التطبيق نفسه: نجعل "المصدر البعيد" هو مجلد models عندنا، ولا اتصال بأي موقع آخر
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.remoteHost = new URL('../', import.meta.url).href;
env.remotePathTemplate = 'models/{model}/';
env.backends.onnx.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;   // خيط واحد: يعمل على أي استضافة عادية (تعدد الخيوط علّق في التجربة)

let asr = null;

async function load() {
  const files = new Map();
  asr = await pipeline('automatic-speech-recognition', 'whisper-base-ar-quran', {
    device: 'wasm', dtype: 'q8',
    progress_callback: p => {
      if (p.status !== 'progress' || !p.total) return;
      files.set(p.file, [p.loaded, p.total]);
      let l = 0, t = 0; for (const [a, b] of files.values()) { l += a; t += b; }
      self.postMessage({ type: 'progress', value: Math.min(0.99, l / Math.max(t, 95e6)) });
    },
  });
  await asr(new Float32Array(8000));   // تسخين
  self.postMessage({ type: 'ready' });
}

self.onmessage = async e => {
  const m = e.data;
  try {
    if (m.type === 'load') return await load();
    if (m.type === 'transcribe') {
      const t = performance.now();
      const out = await asr(m.audio, { max_new_tokens: 120 });
      self.postMessage({ type: 'result', id: m.id, text: out.text || '', ms: Math.round(performance.now() - t) });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) });
  }
};
