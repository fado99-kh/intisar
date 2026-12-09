// تقدّم المستخدم الحالي (جلسات، أخطاء، نِسب الحفظ، إعدادات المصحف) محفوظاً في ملفه الشخصي.
// نفس شكل بيانات النسخة الحالية (intisar.v2) ليُنسخ التقدّم كما هو.
import { profiles } from './profile.js';
const blank = () => ({ days: [], sessions: [], mist: {}, mem: '', goal: { n: 10 }, last: { page: 1 },
  settings: { hide: false, heat: true, layout: 'page', size: 28, reciter: 'q7', speed: 1, ayahRep: 1, rangeRep: 1, gap: false } });
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const CODE = { ok: 1, wrong: 2, missed: 3, hint: 4 }, NAME = [null, 'ok', 'wrong', 'missed', 'hint'];
let timer;

export const store = {
  data: blank(), mem: null, pid: null,
  async load(W) {
    const d = (await profiles.get('progress')) || {}, b = blank();
    this.data = { ...b, ...d, settings: { ...b.settings, ...d.settings }, goal: { ...b.goal, ...d.goal }, last: { ...b.last, ...d.last } };
    this.pid = profiles.me.id; this.mem = new Uint8Array(W);
    try { if (this.data.mem) { const s = atob(this.data.mem); for (let i = 0; i < s.length && i < W; i++) this.mem[i] = s.charCodeAt(i); } } catch { /* */ }
    return this;
  },
  save() { clearTimeout(timer); timer = setTimeout(() => this.flush(), 400); },
  async flush() {
    clearTimeout(timer); if (!this.mem || profiles.me?.id !== this.pid) return;        // لا نكتب تقدّم مستخدم في ملف آخر
    let s = ''; const m = this.mem; for (let i = 0; i < m.length; i += 8192) s += String.fromCharCode.apply(null, m.subarray(i, i + 8192));
    this.data.mem = btoa(s); try { await profiles.set('progress', this.data); } catch { /* الذاكرة ممتلئة */ }
  },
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
    this.flush(); return rec;
  },
  sessionMistakes(rec) { return rec.mist.map(([g, c, heard, fixed]) => ({ g, status: NAME[c], heard: heard || null, fixed: !!fixed })); },
  removeHistoryMistake(g) { delete this.data.mist[g]; if (this.mem[g] === 2) this.mem[g] = 1; this.save(); },
  heat(g) { const e = this.data.mist[g]; return e ? (e.c >= 4 ? 3 : e.c >= 2 ? 2 : 1) : 0; },
  topMistakes(limit = 30) { return Object.entries(this.data.mist).map(([g, v]) => ({ g: +g, ...v })).sort((a, b) => b.c - a.c || b.t - a.t).slice(0, limit); },
  hifz(Q) {
    const out = [];
    for (let s = 1; s <= 114; s++) { const a = Q.verseWord[Q.suraVerse[s]], b = s < 114 ? Q.verseWord[Q.suraVerse[s + 1]] : Q.W; let ok = 0, bad = 0;
      for (let g = a; g < b; g++) { if (this.mem[g] === 1) ok++; else if (this.mem[g] === 2) bad++; }
      if (ok + bad) out.push({ s, ok, bad, total: b - a }); }
    return out;
  },
};
