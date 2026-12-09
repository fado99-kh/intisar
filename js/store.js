// حفظ التقدّم على الجهاز نفسه (localStorage). لا شيء يُرسل لأي مكان.
const KEY = 'wird-ummi.v1';
const blank = () => ({ sessions: [], words: {}, days: [], resume: null, read: { sura: 1, top: 0 }, settings: { size: 30, engine: 'local', test: false } });

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const store = {
  data: blank(),
  load() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) this.data = { ...blank(), ...d, settings: { ...blank().settings, ...d.settings } }; } catch { /* بداية جديدة */ }
    return this;
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* الذاكرة ممتلئة */ } },

  addSession(sum) {
    const d = this.data;
    if (sum.recited === 0) return;
    d.sessions.push({ t: Date.now(), sura: sum.sura, from: sum.from, to: sum.to, total: sum.total, recited: sum.recited, ok: sum.ok,
      wrong: sum.wrong, missed: sum.missed, hint: sum.hint, skipped: sum.skippedAyahs, accuracy: sum.accuracy, complete: sum.complete, seconds: sum.seconds });
    if (d.sessions.length > 400) d.sessions.shift();
    const today = dayKey(); if (!d.days.includes(today)) d.days.push(today);
    for (const m of sum.mistakes) {
      const k = `${sum.sura}:${m.ayah}:${m.w}`;
      const e = d.words[k] || (d.words[k] = { c: 0, t: 0 });
      e.c++; e.t = Date.now();
    }
    for (const a of sum.skippedAyahs) { const k = `${sum.sura}:${a}:-`; const e = d.words[k] || (d.words[k] = { c: 0, t: 0 }); e.c++; e.t = Date.now(); }
    this.save();
  },

  // عدد الأيام المتتالية حتى اليوم (أو حتى أمس إن لم تسمّع اليوم بعد)
  streak() {
    const set = new Set(this.data.days); const d = new Date(); let n = 0;
    if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1);
    while (set.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  },
  week() {
    const set = new Set(this.data.days); const out = [];
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); out.push({ date: d, done: set.has(dayKey(d)) }); }
    return out;
  },
  topMistakes(limit = 12) {
    return Object.entries(this.data.words).map(([k, v]) => { const [s, a, w] = k.split(':'); return { sura: +s, ayah: +a, w: w === '-' ? null : +w, ...v }; })
      .sort((x, y) => y.c - x.c || y.t - x.t).slice(0, limit);
  },
  suraStats() {
    const m = new Map();
    for (const s of this.data.sessions) {
      const e = m.get(s.sura) || { sura: s.sura, count: 0, best: 0, last: 0 };
      e.count++; e.best = Math.max(e.best, s.accuracy); e.last = Math.max(e.last, s.t); m.set(s.sura, e);
    }
    return [...m.values()].sort((a, b) => b.last - a.last);
  },
};
