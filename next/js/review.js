// المراجعة الذكية: تُبنى من سجل المستخدم فقط (مواضع الخطأ، ما سُمّع من الحفظ ومتى، أخطاء الامتحان). لا توليد لأي نص.
import { $, ar, esc, stagger } from './ui.js';
import { profiles } from './profile.js';
import { quran } from './quran-data.js';
import { store } from './store.js';
import { topBar } from './prayer-view.js';

const DAY = 864e5, STEPS = [1, 3, 7, 14, 30];     // فواصل المراجعة بالأيام: تتّسع كلما تكرر التسميع السليم
const ago = t => { const d = Math.floor((Date.now() - t) / DAY); return d <= 0 ? 'اليوم' : d === 1 ? 'أمس' : d === 2 ? 'قبل يومين' : d < 11 ? `قبل ${ar(d)} أيام` : `قبل ${ar(d)} يوماً`; };
/** خطة المراجعة: { weak: [{vi, c, t, gs}], due: [{s, last, days, clean, pct}], exam: [vi] } */
export async function buildReview(Q) {
  await store.load(Q.W); const d = store.data, by = new Map();
  for (const [g, e] of Object.entries(d.mist)) { const vi = Q.wordVerse[+g]; const x = by.get(vi) || { vi, c: 0, t: 0, gs: [] }; x.c += e.c; x.t = Math.max(x.t, e.t); x.gs.push(+g); by.set(vi, x); }
  const weak = [...by.values()].sort((a, b) => b.c - a.c || a.t - b.t).slice(0, 12);
  const due = [];
  for (const h of store.hifz(Q)) { const a = Q.verseWord[Q.suraVerse[h.s]], b = a + h.total - 1; let last = 0, clean = 0;
    for (const s of d.sessions) { if (!s.hidden || s.lo == null || s.hi < a || s.lo > b) continue; last = Math.max(last, s.t); if (!(s.wrong + s.missed + s.extra)) clean++; else clean = 0; }
    if (!last) continue; const gap = STEPS[Math.min(clean, STEPS.length - 1)], days = Math.floor((Date.now() - last) / DAY);
    if (days >= gap || h.bad) due.push({ s: h.s, last, days, gap, pct: Math.round(100 * h.ok / h.total), bad: h.bad, word: a }); }
  due.sort((x, y) => (y.days - y.gap) - (x.days - x.gap));
  const exams = (await profiles.get('exams')) || [], seen = new Set(weak.map(w => w.vi)), exam = [];
  for (const e of exams.slice(-5).reverse()) for (const vi of e.miss || []) if (!seen.has(vi) && exam.length < 6) { seen.add(vi); exam.push(vi); }
  return { weak, due: due.slice(0, 8), exam };
}
export async function renderReview(host, nav) {
  host.innerHTML = topBar('مراجعة اليوم') + '<div class="card soon skel">.</div>'; $('v-back').onclick = () => nav('home');
  const Q = await quran(), R = await buildReview(Q); if (!$('v-back')) return;
  const label = vi => `سورة ${Q.suras[Q.verses[vi][0] - 1].name}، الآية ${ar(Q.verses[vi][1])}`;
  const ayah = (vi, bad = []) => { const set = new Set(bad); let h = ''; for (let g = Q.verseWord[vi]; g < Q.verseWord[vi + 1]; g++) h += `<span class="w${set.has(g) ? ' wrong' : ''}">${Q.text[Q.wordFlat[g]]}</span> `; return h; };
  const acts = g => `<div class="rv-acts"><button class="btn gold" data-go="hifz" data-w="${g}">سمّعها</button><button class="btn line" data-go="listen" data-w="${g}">استمع</button><button class="btn line" data-go="read" data-w="${g}">افتحها</button></div>`;
  const n = R.weak.length + R.due.length + R.exam.length;
  host.innerHTML = topBar('مراجعة اليوم') + (n ? `<p class="muted" style="margin:.2rem .3rem .2rem">${ar(n)} ${n > 10 ? 'بنداً' : n > 2 ? 'بنود' : n === 2 ? 'بندان' : 'بند'} من سجلّك. ابدأ بالأعلى.</p>` : '') +
    (R.due.length ? `<h3>سور حان وقت مراجعتها</h3><div class="card group">${R.due.map(x => `<button class="row" data-go="hifz" data-w="${x.word}" data-hide="1"><div style="flex:1">سورة ${Q.suras[x.s - 1].name}<small>آخر تسميع ${ago(x.last)} · ${ar(x.pct)}٪ متقَن${x.bad ? ` · ${ar(x.bad)} كلمات تحتاج تثبيتاً` : ''}</small></div><span class="end">سمّع</span></button>`).join('')}</div>` : '') +
    (R.weak.length ? `<h3>مواضع تكرّر فيها الخطأ</h3>${R.weak.map(x => `<article class="card rv"><p class="quran">${ayah(x.vi, x.gs)}</p><small>${label(x.vi)} · ${x.c === 1 ? 'خطأ واحد' : x.c === 2 ? 'خطآن' : ar(x.c) + ' أخطاء'} · ${ago(x.t)}</small>${acts(Q.verseWord[x.vi])}</article>`).join('')}` : '') +
    (R.exam.length ? `<h3>أخطأت فيها في الامتحان</h3>${R.exam.map(vi => `<article class="card rv"><p class="quran">${ayah(vi)}</p><small>${label(vi)}</small>${acts(Q.verseWord[vi])}</article>`).join('')}` : '') +
    (n ? '<p class="soon" style="font-size:.85rem">السورة تعود للقائمة بعد يوم ثم ٣ ثم ٧ ثم ١٤ ثم ٣٠ يوماً من كل تسميع سليم لها والآيات مخفية. أي خطأ يعيدها ليوم واحد.</p>'
      : `<div class="card soon" style="margin-top:1rem"><b style="color:var(--text)">لا شيء للمراجعة بعد</b><p>سمّع في قسم الحفظ والآيات مخفية، وستُبنى مراجعتك هنا تلقائياً من مواضع الخطأ ومن مواعيد إعادة كل سورة.</p><p style="margin-top:.9rem"><button class="btn gold" data-go="hifz">ابدأ التسميع</button></p></div>`);
  $('v-back').onclick = () => nav('home');
  host.onclick = e => { const b = e.target.closest('[data-go]'); if (!b) return; host.onclick = null; nav(b.dataset.go, b.dataset.w != null ? { word: +b.dataset.w } : {}); };
  stagger(host);
}
