// الإحصائيات: كلها من سجل المستخدم الفعلي (جلسات التسميع، الأخطاء، ما سُمّع من الحفظ، السبحة).
import { $, ar, esc, stagger } from './ui.js';
import { profiles } from './profile.js';
import { quran } from './quran-data.js';
import { store, dayKey } from './store.js';
import { topBar } from './prayer-view.js';

const DAYS = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'], GOALS = [3, 5, 10, 15, 20, 30, 50];
export async function renderStats(host, nav) {
  host.innerHTML = topBar('إحصائياتي') + '<div class="card soon skel">.</div>'; $('v-back').onclick = () => nav('home');
  const Q = await quran(); await store.load(Q.W); if (!$('v-back')) return;
  const d = store.data, set = new Set(d.days), goal = profiles.settings.goal, today = dayKey(), S = d.sessions.filter(x => x.lo != null);
  let streak = 0; { const x = new Date(); if (!set.has(dayKey(x))) x.setDate(x.getDate() - 1); while (set.has(dayKey(x))) { streak++; x.setDate(x.getDate() - 1); } }
  const week = Array.from({ length: 7 }, (_, i) => { const x = new Date(); x.setDate(x.getDate() - 6 + i); const k = dayKey(x); return { x, k, n: d.sessions.reduce((a, s) => a + (dayKey(new Date(s.t)) === k ? s.ayahs || 0 : 0), 0), done: set.has(k) }; });
  const t = week[6], max = Math.max(goal, ...week.map(w => w.n)), words = S.reduce((a, s) => a + s.recited, 0), secs = S.reduce((a, s) => a + s.seconds, 0), last = S.slice(-10), acc = last.length ? Math.round(last.reduce((a, s) => a + s.accuracy, 0) / last.length) : null;
  const hifz = store.hifz(Q), memOk = hifz.reduce((a, h) => a + h.ok, 0), tas = (await profiles.get('tasbih')) || {}, page = d.last.page || 1, lb = profiles.settings.lastBackup;
  host.innerHTML = topBar('إحصائياتي') + `
    <div class="card st-hero"><div><b>${ar(streak)}</b><small>${streak === 1 ? 'يوم متواصل' : streak === 2 ? 'يومان متواصلان' : 'أيام متواصلة'}</small></div>
      <div class="st-week">${week.map(w => `<span class="${w.k === today ? 'today' : ''}"><i style="height:${Math.max(6, Math.round(100 * w.n / max))}%" class="${w.n >= goal ? 'full' : w.n ? 'some' : ''}"></i><em>${DAYS[w.x.getDay()]}</em></span>`).join('')}</div></div>
    <p class="muted" style="font-size:.85rem;margin:.5rem .3rem 0">الأعمدة: آيات سُمّعت كل يوم، والذهبي يوم تحقّق فيه الهدف (${ar(goal)} آيات).</p>
    <h3>التسميع</h3>
    <div class="stats"><div class="stat"><b>${ar(t.n)}</b><span>آية اليوم</span></div><div class="stat"><b>${ar(S.length)}</b><span>جلسة</span></div><div class="stat"><b>${ar(Math.round(secs / 60))}</b><span>دقيقة</span></div>
      <div class="stat"><b>${ar(words)}</b><span>كلمة سُمّعت</span></div><div class="stat"><b>${acc == null ? '—' : ar(acc) + '٪'}</b><span>دقة آخر الجلسات</span></div><div class="stat"><b>${ar(Object.keys(d.mist).length)}</b><span>موضع خطأ</span></div></div>
    <h3>الهدف اليومي</h3>
    <div class="chips" id="st-goal">${GOALS.map(n => `<button class="btn ${n === goal ? 'gold' : 'line'}" data-n="${n}">${ar(n)}</button>`).join('')}</div>
    <h3>الحفظ والقراءة</h3>
    <div class="card group"><div class="row"><div>كلمات سُمّعت من الحفظ صحيحة<small>والآيات مخفية</small></div><span class="end"><b>${ar(memOk)}</b></span></div>
      <div class="row"><div style="flex:1">موضع القراءة<span class="track"><i style="width:${Math.max(1, Math.round(100 * page / 604))}%"></i></span><small>صفحة ${ar(page)} من ٦٠٤</small></div></div>
      ${hifz.slice(0, 8).map(h => { const pct = Math.round(100 * h.ok / h.total); return `<div class="row"><div style="flex:1">سورة ${Q.suras[h.s - 1].name}<span class="track"><i class="${h.bad ? 'weak' : ''}" style="width:${Math.max(3, pct)}%"></i></span><small>${ar(pct)}٪ متقَن</small></div></div>`; }).join('')}</div>
    ${hifz.length ? '' : '<p class="soon" style="font-size:.88rem">أخفِ الآيات في قسم الحفظ وسمّع، وستظهر هنا نسبة كل سورة.</p>'}
    <h3>أخرى</h3>
    <div class="card group"><div class="row">مجموع التسبيح<span class="end"><b>${ar(tas.total || 0)}</b></span></div><div class="row"><div>آخر نسخة احتياطية<small>${lb ? new Intl.DateTimeFormat('ar-u-nu-arab', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(lb)) : 'لم تُحفظ نسخة بعد'}</small></div></div></div>`;
  $('v-back').onclick = () => nav('home');
  $('st-goal').onclick = async e => { const b = e.target.closest('[data-n]'); if (b) { await profiles.saveSettings({ goal: +b.dataset.n }); nav('stats', { quiet: true }); } };
  stagger(host);
}
