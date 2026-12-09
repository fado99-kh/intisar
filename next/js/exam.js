// وضع الامتحان. كل نص قرآني يُؤخذ من بيانات المصحف كما هو؛ الأسئلة تركيب آلي (آية ← خياراتها) بلا توليد.
// نوعان: أسئلة اختيار تُصحَّح بيقين، وتسميع صوتي يقيّمه محرك التسميع ويُعرض موسوماً «تجريبي».
import { $, ar, esc, sheet, toast, stagger } from './ui.js';
import { profiles } from './profile.js';
import { quran } from './quran-data.js';
import { store } from './store.js';
import { platform } from './platform.js';
import { topBar } from './prayer-view.js';

const rnd = n => Math.floor(Math.random() * n), shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
const MAXW = 16, HINTS = 2;
let state = { scope: 'sura', sura: 1, juz: 30, n: 10 };
export async function saveExam(rec) { const all = (await profiles.get('exams')) || []; all.push(rec); while (all.length > 60) all.shift(); await profiles.set('exams', all); }

function pool(Q) {
  if (state.scope === 'sura') { const a = Q.suraVerse[state.sura]; return Array.from({ length: Q.suras[state.sura - 1].ayahs }, (_, i) => a + i); }
  if (state.scope === 'juz') { const J = Q.m.juz, a = J[state.juz - 1], b = state.juz < J.length ? J[state.juz] : Q.N, out = []; for (let vi = Q.flatVerse[a]; vi < Q.V && Q.verseFlat[vi] < b; vi++) out.push(vi); return out; }
  const out = []; for (let vi = 0; vi < Q.V; vi++) if (store.mem[Q.verseWord[vi]]) out.push(vi); return out;
}
const scopeLabel = Q => state.scope === 'sura' ? `سورة ${Q.suras[state.sura - 1].name}` : state.scope === 'juz' ? `الجزء ${ar(state.juz)}` : 'ما سمّعته من حفظي';
const words = (Q, vi) => Q.verses[vi][2], key = (Q, vi) => { let k = ''; for (let g = Q.verseWord[vi]; g < Q.verseWord[vi + 1]; g++) k += Q.keys[g] + ' '; return k; };
const show = (ws, max = MAXW) => ws.length > max ? ws.slice(0, max).join(' ') + ' …' : ws.join(' ');

/** يبني الأسئلة: كل سؤال { type, ask, text, options:[{text, ok}], vi } */
function build(Q, P, n) {
  const count = new Map(); for (const vi of P) count.set(key(Q, vi), (count.get(key(Q, vi)) || 0) + 1);
  const uniq = vi => count.get(key(Q, vi)) === 1 || !count.has(key(Q, vi)), inP = new Set(P), many = new Set(P.map(vi => Q.verses[vi][0])).size >= 4;
  // مشتِّتات: آيات قريبة من نفس النطاق أولاً ثم من جوارها في المصحف
  const near = (vi, test, need, used) => { const out = []; for (let d = 1; d < 400 && out.length < need; d++) for (const c of [vi + d, vi - d]) { if (c < 0 || c >= Q.V || out.length >= need || !test(c)) continue; const k = key(Q, c); if (used.has(k)) continue; used.add(k); out.push(c); } return out; };
  const makers = {
    next(vi) { const nx = vi + 1; if (nx >= Q.V || Q.verses[nx][0] !== Q.verses[vi][0] || !uniq(vi)) return null; const used = new Set([key(Q, nx), key(Q, vi)]), ds = near(nx, c => c !== vi, 3, used); if (ds.length < 3) return null;
      return { type: 'next', ask: 'ما الآية التي تليها؟', text: show(words(Q, vi), 30), options: [nx, ...ds].map((c, i) => ({ text: show(words(Q, c)), ok: !i })), vi: nx }; },
    prev(vi) { const pv = vi - 1; if (pv < 0 || Q.verses[pv][0] !== Q.verses[vi][0] || !uniq(vi)) return null; const used = new Set([key(Q, pv), key(Q, vi)]), ds = near(pv, c => c !== vi, 3, used); if (ds.length < 3) return null;
      return { type: 'prev', ask: 'ما الآية التي قبلها؟', text: show(words(Q, vi), 30), options: [pv, ...ds].map((c, i) => ({ text: show(words(Q, c)), ok: !i })), vi: pv }; },
    rest(vi) { const w = words(Q, vi); if (w.length < 6 || w.length > 40 || !uniq(vi)) return null; const cut = Math.max(3, Math.min(w.length - 3, Math.round(w.length / 2))), tail = v => words(Q, v).slice(-Math.min(words(Q, v).length - 1, w.length - cut));
      const used = new Set([key(Q, vi)]), ds = near(vi, c => words(Q, c).length >= 4, 3, used); if (ds.length < 3) return null; const opts = [w.slice(cut), ...ds.map(tail)]; if (new Set(opts.map(o => o.join(' '))).size < 4) return null;
      return { type: 'rest', ask: 'أكمل الآية', text: w.slice(0, cut).join(' ') + ' …', options: opts.map((o, i) => ({ text: show(o), ok: !i })), vi }; },
    sura(vi) { if (!many || !uniq(vi) || words(Q, vi).length < 4) return null; const s = Q.verses[vi][0], ss = [...new Set(P.map(v => Q.verses[v][0]))].filter(x => x !== s).sort((a, b) => Math.abs(a - s) - Math.abs(b - s)).slice(0, 6); if (ss.length < 3) return null;
      return { type: 'sura', ask: 'من أي سورة هذه الآية؟', text: show(words(Q, vi), 30), options: [s, ...shuffle(ss).slice(0, 3)].map((x, i) => ({ text: 'سورة ' + Q.suras[x - 1].name, ok: !i, plain: true })), vi }; },
  };
  const types = Object.keys(makers), out = [], seen = new Set(), order = shuffle([...P]);
  for (let round = 0; round < 3 && out.length < n; round++) for (const vi of order) { if (out.length >= n) break; const t = types[(rnd(types.length) + round) % types.length], q = makers[t](vi); if (!q || seen.has(t + vi)) continue; seen.add(t + vi); shuffle(q.options); out.push(q); }
  return out;
}

export async function renderExam(host, nav, opts = {}) {
  host.innerHTML = topBar('الامتحان') + '<div class="card soon skel">.</div>'; $('v-back').onclick = () => nav('home');
  const Q = await quran(); await store.load(Q.W); if (!$('v-back')) return;
  const saved = profiles.settings.exam; if (saved && !opts.keep) state = { ...state, ...saved };
  const home = async () => {
    const exams = ((await profiles.get('exams')) || []).slice(-8).reverse(), k = ['sura', 'juz', 'mem'].indexOf(state.scope), memN = (() => { let c = 0; for (let vi = 0; vi < Q.V; vi++) if (store.mem[Q.verseWord[vi]]) c++; return c; })();
    host.onclick = null;
    host.innerHTML = topBar('الامتحان') + `
      <span class="seg wide" id="ex-scope" style="--n:3;--k:${k};margin:.4rem 0 .9rem"><i></i><button data-s="sura" aria-pressed="${k === 0}">سورة</button><button data-s="juz" aria-pressed="${k === 1}">جزء</button><button data-s="mem" aria-pressed="${k === 2}">محفوظي</button></span>
      <div class="card group">${state.scope === 'mem' ? `<div class="row"><div>ما سمّعته والآيات مخفية<small>${memN ? ar(memN) + ' آية' : 'لا شيء بعد. سمّع في قسم الحفظ أولاً'}</small></div></div>` : `<button class="row" id="ex-pick"><div>${state.scope === 'sura' ? 'السورة' : 'الجزء'}<small>${scopeLabel(Q)}</small></div><span class="end">تغيير</span></button>`}
        <div class="row">عدد الأسئلة<span class="end"><span class="seg" id="ex-n" style="--n:3;--k:${[5, 10, 20].indexOf(state.n)}"><i></i>${[5, 10, 20].map(n => `<button data-n="${n}" aria-pressed="${n === state.n}">${ar(n)}</button>`).join('')}</span></span></div></div>
      <div class="stack"><button class="btn gold wide" id="ex-go">ابدأ امتحان الاختيار</button>
        <button class="btn line wide" id="ex-voice">امتحان بالتسميع الصوتي <span class="tag">تجريبي</span></button></div>
      <p class="muted" style="font-size:.85rem;margin:.7rem .3rem 0">أسئلة الاختيار تُصحَّح بيقين. التسميع الصوتي يقيّمه محرك التعرّف على الصوت وقد يخطئ في كلمة، فنتيجته تقريبية وموسومة «تجريبي».</p>
      <h3>امتحاناتي السابقة</h3>
      ${exams.length ? `<div class="card group">${exams.map(e => `<div class="row"><div>${esc(e.scope)}${e.kind === 'voice' ? ' <span class="tag">تجريبي</span>' : ''}<small>${new Intl.DateTimeFormat('ar-u-nu-arab', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(e.t))}</small></div><span class="end"><b>${e.kind === 'voice' ? ar(e.pct) + '٪' : ar(e.ok) + ' من ' + ar(e.n)}</b></span></div>`).join('')}</div>` : '<p class="soon">لم تُجرِ امتحاناً بعد</p>'}`;
    $('v-back').onclick = () => nav('home');
    const keep = () => profiles.saveSettings({ exam: { ...state } });
    $('ex-scope').onclick = e => { const b = e.target.closest('[data-s]'); if (b && b.dataset.s !== state.scope) { state.scope = b.dataset.s; keep(); home(); } };
    $('ex-n').onclick = e => { const b = e.target.closest('[data-n]'); if (b) { state.n = +b.dataset.n; keep(); home(); } };
    if ($('ex-pick')) $('ex-pick').onclick = () => state.scope === 'sura'
      ? sheet(`<h3>اختر السورة</h3><input class="field" id="xs-q" placeholder="ابحث عن سورة" autocomplete="off"><div class="card group" id="xs-list" style="margin-top:.8rem"></div>`, (s, close) => { const nrm = t => t.replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا'), draw = () => { const k = nrm(s.querySelector('#xs-q').value.trim()); s.querySelector('#xs-list').innerHTML = Q.suras.filter(x => !k || nrm(x.name).includes(k)).map(x => `<button class="row${x.n === state.sura ? ' on' : ''}" data-v="${x.n}"><span class="num">${ar(x.n)}</span>سورة ${x.name}<span class="end">${ar(x.ayahs)} آية</span></button>`).join(''); }; draw(); s.querySelector('#xs-q').oninput = draw;
        s.onclick = e => { const b = e.target.closest('[data-v]'); if (b) { state.sura = +b.dataset.v; keep(); close(); home(); } }; })
      : sheet(`<h3>اختر الجزء</h3><div class="grid-juz">${Array.from({ length: 30 }, (_, i) => `<button class="btn ${i + 1 === state.juz ? 'gold' : 'line'}" data-v="${i + 1}">${ar(i + 1)}</button>`).join('')}</div>`, (s, close) => { s.onclick = e => { const b = e.target.closest('[data-v]'); if (b) { state.juz = +b.dataset.v; keep(); close(); home(); } }; });
    $('ex-go').onclick = () => { const P = pool(Q); if (!P.length) return toast('لا آيات في هذا النطاق بعد'); const qs = build(Q, P, state.n); if (qs.length < 2) return toast('النطاق صغير لأسئلة الاختيار. اختر سورة أطول أو جزءاً'); run(qs); };
    $('ex-voice').onclick = () => { const P = pool(Q); if (!P.length) return toast('لا آيات في هذا النطاق بعد'); const starts = P.filter(vi => P.includes(vi + 1) || P.length < 3), vi = (starts.length ? starts : P)[rnd((starts.length ? starts : P).length)], label = scopeLabel(Q);
      sheet(`<h3>التسميع الصوتي <span class="tag">تجريبي</span></h3><p class="muted">سأفتح لك المصحف والآيات مخفية عند موضع عشوائي من ${label}. اضغط الميكروفون وسمّع من حفظك ما تشاء، ثم «إنهاء وعرض النتيجة».</p><p class="muted" style="margin-top:.6rem">التقييم يعتمد على التعرّف الآلي على الصوت وقد يخطئ. اعتبره مؤشراً لا حكماً.</p><div class="stack"><button class="btn gold wide" data-y>ابدأ</button><button class="btn line wide" data-n>إلغاء</button></div>`, (s, close) => { s.querySelector('[data-n]').onclick = () => close(); s.querySelector('[data-y]').onclick = () => { close();
        nav('hifz', { word: Q.verseWord[vi], exam: { label, onDone: sum => saveExam({ t: Date.now(), kind: 'voice', scope: label, pct: sum.accuracy, recited: sum.recited, miss: [...new Set(sum.mistakes.map(m => Q.wordVerse[m.g]))].slice(0, 20) }) } }); }; }); };
    if (!opts.quiet) stagger(host);
  };
  const run = qs => {
    let i = 0, ok = 0, hints = HINTS; const miss = [];
    const draw = () => { const q = qs[i]; let done = false; host.onclick = null;
      host.innerHTML = `<div class="top"><button class="round" id="v-back" aria-label="إنهاء الامتحان"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button><h2>سؤال ${ar(i + 1)} من ${ar(qs.length)}</h2><span class="end" style="margin-inline-start:auto;color:var(--muted)">${ar(ok)} صحيحة</span></div>
        <div class="ad-prog"><i style="transform:scaleX(${i / qs.length})"></i></div>
        <div class="card ex-q"><small>${q.ask}</small><p class="quran">${esc(q.text)}</p></div>
        <div class="ex-opts" id="ex-opts">${q.options.map((o, k) => `<button class="card ex-o${o.plain ? ' plain' : ''}" data-k="${k}"><span class="${o.plain ? '' : 'quran'}">${esc(o.text)}</span></button>`).join('')}</div>
        <div class="stack"><button class="btn line wide" id="ex-hint"${hints ? '' : ' disabled'}>مساعدة: احذف إجابتين (${ar(hints)})</button><button class="btn gold wide" id="ex-next" hidden>${i + 1 < qs.length ? 'السؤال التالي' : 'عرض النتيجة'}</button></div>`;
      $('v-back').onclick = () => sheet(`<h3>إنهاء الامتحان؟</h3><p class="muted">لن تُحفظ نتيجة هذا الامتحان.</p><div class="stack"><button class="btn danger wide" data-y>إنهاء</button><button class="btn line wide" data-n>متابعة الامتحان</button></div>`, (s, close) => { s.querySelector('[data-n]').onclick = () => close(); s.querySelector('[data-y]').onclick = () => { close(); home(); }; });
      $('ex-opts').onclick = e => { const b = e.target.closest('[data-k]'); if (!b || done || b.disabled) return; done = true; const good = q.options[+b.dataset.k].ok; if (good) ok++; else miss.push(q.vi); platform.haptic(good ? 'success' : 'light');
        [...$('ex-opts').children].forEach((x, k) => { x.disabled = true; x.classList.add(q.options[k].ok ? 'right' : x === b ? 'wrong' : 'dim'); }); $('ex-hint').hidden = true; $('ex-next').hidden = false; $('ex-next').scrollIntoView?.({ block: 'nearest' }); };
      $('ex-hint').onclick = () => { if (!hints || done) return; hints--; const wrong = shuffle([...$('ex-opts').children].filter((x, k) => !q.options[k].ok && !x.disabled)).slice(0, 2); wrong.forEach(x => { x.disabled = true; x.classList.add('dim'); }); $('ex-hint').disabled = true; $('ex-hint').textContent = `مساعدة: احذف إجابتين (${ar(hints)})`; };
      $('ex-next').onclick = () => { i++; if (i < qs.length) draw(); else finish(); }; host.scrollTop = 0; };
    const finish = async () => { const label = scopeLabel(Q), pct = Math.round(100 * ok / qs.length); await saveExam({ t: Date.now(), kind: 'mcq', scope: label, n: qs.length, ok, miss });
      host.innerHTML = topBar('نتيجة الامتحان') + `<div class="card ex-res"><b>${ar(ok)} من ${ar(qs.length)}</b><small>${label}</small><p>${pct === 100 ? 'ما شاء الله، إجابات كلها صحيحة' : pct >= 70 ? 'أداء طيّب. راجع ما أخطأت فيه' : 'هذا النطاق يحتاج مراجعة قبل امتحان آخر'}</p></div>
        ${miss.length ? `<h3>آيات أخطأت فيها</h3><div class="card group">${[...new Set(miss)].map(vi => `<button class="row" data-w="${Q.verseWord[vi]}"><div style="flex:1"><span class="quran" style="font-size:1.15rem">${esc(show(words(Q, vi), 9))}</span><small>سورة ${Q.suras[Q.verses[vi][0] - 1].name}، الآية ${ar(Q.verses[vi][1])}</small></div><span class="end">افتحها</span></button>`).join('')}</div>` : ''}
        <div class="stack"><button class="btn gold wide" id="ex-again">امتحان جديد</button>${miss.length ? '<button class="btn line wide" id="ex-rev">مراجعة اليوم</button>' : ''}</div>`;
      $('v-back').onclick = () => home(); $('ex-again').onclick = () => home(); if ($('ex-rev')) $('ex-rev').onclick = () => nav('review');
      host.onclick = e => { const b = e.target.closest('[data-w]'); if (b) { host.onclick = null; nav('read', { word: +b.dataset.w }); } }; host.scrollTop = 0; };
    draw();
  };
  window.__next.exam = { build: n => build(Q, pool(Q), n), state, pool: () => pool(Q) };
  home();
}
