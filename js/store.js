// حفظ التقدّم على الجهاز نفسه (localStorage). لا شيء يُرسل لأي مكان.
const KEY = 'intisar.v2';
const blank = () => ({
  days: [], sessions: [], mist: {}, mem: '', goal: { n: 10 }, last: { page: 1 },
  settings: { hide: false, heat: true, layout: 'page', size: 28, reciter: 'q7', speed: 1, ayahRep: 1, rangeRep: 1, gap: false, test: false, pin: null, unlocked: false },
});
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const CODE = { ok: 1, wrong: 2, missed: 3, hint: 4 }, NAME = [null, 'ok', 'wrong', 'missed', 'hint'];

export const store = {
  data: blank(), mem: null,
  load(W) {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d) this.data = { ...blank(), ...d, settings: { ...blank().settings, ...d.settings }, goal: { ...blank().goal, ...d.goal } };
      else { const old = JSON.parse(localStorage.getItem('wird-ummi.v1')); if (old?.days) this.data.days = old.days; }   // نحتفظ بسلسلة الأيام من النسخة الأولى
    } catch { /* بداية جديدة */ }
    this.mem = new Uint8Array(W);
    try { if (this.data.mem) { const b = atob(this.data.mem); for (let i = 0; i < b.length && i < W; i++) this.mem[i] = b.charCodeAt(i); } } catch { /* */ }
    return this;
  },
  save() {
    try {
      let s = ''; const m = this.mem; for (let i = 0; i < m.length; i += 8192) s += String.fromCharCode.apply(null, m.subarray(i, i + 8192));
      this.data.mem = btoa(s); localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch { /* الذاكرة ممتلئة */ }
  },

  /** sum: ملخص المتتبّع، hidden: هل كانت الآيات مخفية (تسميع من الحفظ)، Q للحساب */
  addSession(sum, hidden, Q) {
    if (!sum.recited) return null;
    const d = this.data, v0 = Q.verses[Q.wordVerse[sum.lo]], v1 = Q.verses[Q.wordVerse[sum.hi]];
    const full = sum.verses.filter(vi => { for (let g = Q.verseWord[vi]; g < Q.verseWord[vi + 1]; g++) if (g < sum.lo || g > sum.hi) return false; return true; }).length;
    const rec = { t: Date.now(), lo: sum.lo, hi: sum.hi, from: [v0[0], v0[1]], to: [v1[0], v1[1]], ok: sum.ok, wrong: sum.wrong, missed: sum.missed, hint: sum.hint, extra: sum.extra,
      recited: sum.recited, accuracy: sum.accuracy, seconds: sum.seconds, hidden, ayahs: full,
      mist: sum.mistakes.map(m => [m.g, CODE[m.status], m.heard || '', m.fixed ? 1 : 0]), extras: sum.extras.map(e => [e.at, e.heard]) };
    d.sessions.push(rec); if (d.sessions.length > 300) d.sessions.shift();
    const today = dayKey(); if (!d.days.includes(today)) d.days.push(today);
    for (const m of sum.mistakes) { const e = d.mist[m.g] || (d.mist[m.g] = { c: 0, t: 0 }); e.c++; e.t = rec.t; }
    if (hidden) { for (let g = sum.lo; g <= sum.hi; g++) this.mem[g] = 1; for (const m of sum.mistakes) this.mem[m.g] = 2; }
    this.save(); return rec;
  },
  sessionMistakes(rec) { return rec.mist.map(([g, c, heard, fixed]) => ({ g, status: NAME[c], heard: heard || null, fixed: !!fixed })); },
  removeHistoryMistake(g) { delete this.data.mist[g]; if (this.mem[g] === 2) this.mem[g] = 1; this.save(); },

  streak() { const set = new Set(this.data.days); const d = new Date(); let n = 0; if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1); while (set.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); } return n; },
  week() { const set = new Set(this.data.days); const out = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); out.push({ date: d, done: set.has(dayKey(d)) }); } return out; },
  today() { const k = dayKey(); let ayahs = 0, seconds = 0, words = 0; for (const s of this.data.sessions) if (dayKey(new Date(s.t)) === k) { ayahs += s.ayahs; seconds += s.seconds; words += s.recited; } return { ayahs, seconds, words }; },
  totals() { let words = 0, seconds = 0; for (const s of this.data.sessions) { words += s.recited; seconds += s.seconds; } return { words, seconds, sessions: this.data.sessions.length }; },
  heat(g) { const e = this.data.mist[g]; return e ? (e.c >= 4 ? 3 : e.c >= 2 ? 2 : 1) : 0; },
  topMistakes(limit = 30) { return Object.entries(this.data.mist).map(([g, v]) => ({ g: +g, ...v })).sort((a, b) => b.c - a.c || b.t - a.t).slice(0, limit); },
  /** نسبة المحفوظ من كل سورة (كلمات سُمّعت من الحفظ صحيحة) */
  hifz(Q) {
    const out = [];
    for (let s = 1; s <= 114; s++) {
      const a = Q.verseWord[Q.suraVerse[s]], b = s < 114 ? Q.verseWord[Q.suraVerse[s + 1]] : Q.W; let ok = 0, bad = 0;
      for (let g = a; g < b; g++) { if (this.mem[g] === 1) ok++; else if (this.mem[g] === 2) bad++; }
      if (ok + bad) out.push({ s, ok, bad, total: b - a });
    }
    return out;
  },
  wipe() { const st = this.data.settings; this.data = { ...blank(), settings: st }; this.mem.fill(0); this.save(); },
};
