// المناسبات الإسلامية: خط زمني للسنة القادمة. التواريخ محسوبة على الجهاز من تقويم أم القرى (مع تعديل التاريخ الهجري من الإعدادات).
import { $, ar, esc, stagger } from './ui.js';
import { profiles } from './profile.js';
import { hijri } from './home.js';
import { topBar } from './prayer-view.js';

// [شهر، يوم، الاسم، وصف قصير، عيد؟]
const LIST = [
  [1, 1, 'رأس السنة الهجرية', 'أول أيام شهر محرّم'],
  [1, 9, 'تاسوعاء', 'اليوم التاسع من محرّم'],
  [1, 10, 'عاشوراء', 'اليوم العاشر من محرّم'],
  [3, 12, 'ذكرى المولد النبوي', 'الثاني عشر من ربيع الأول'],
  [7, 27, 'ذكرى الإسراء والمعراج', 'السابع والعشرون من رجب'],
  [8, 15, 'ليلة النصف من شعبان', 'تبدأ من مغرب اليوم السابق'],
  [9, 1, 'أول رمضان', 'بداية شهر الصيام'],
  [9, 21, 'العشر الأواخر من رمضان', 'تبدأ من مغرب اليوم السابق، وفيها تُتحرّى ليلة القدر'],
  [9, 27, 'ليلة السابع والعشرين', 'من ليالي الوتر في العشر الأواخر، تبدأ من مغرب اليوم السابق'],
  [10, 1, 'عيد الفطر', 'أول أيام شوّال', 1],
  [12, 1, 'عشر ذي الحجة', 'أول الأيام العشر'],
  [12, 8, 'يوم التروية', 'الثامن من ذي الحجة'],
  [12, 9, 'يوم عرفة', 'التاسع من ذي الحجة'],
  [12, 10, 'عيد الأضحى', 'يوم النحر، العاشر من ذي الحجة', 1],
  [12, 11, 'أيام التشريق', 'الحادي عشر والثاني عشر والثالث عشر من ذي الحجة'],
];
const DAY = 864e5, fmtH = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric' });
const hm = d => { const p = fmtH.formatToParts(d); return [+p.find(x => x.type === 'month').value, +p.find(x => x.type === 'day').value]; };
const noon = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
/** مناسبات الـ٣٧٠ يوماً القادمة مرتبة: [{date, left, name, note, eid}] */
export function upcoming(adj = 0, from = new Date(), span = 370) {
  const out = [], t0 = noon(from);
  for (let i = 0; i < span; i++) { const d = new Date(t0.getTime() + i * DAY), [m, day] = hm(new Date(d.getTime() + adj * DAY));
    for (const e of LIST) if (e[0] === m && e[1] === day) out.push({ date: d, left: i, name: e[2], note: e[3], eid: !!e[4] }); }
  return out;
}
export const leftText = n => n === 0 ? 'اليوم' : n === 1 ? 'غداً' : n === 2 ? 'بعد يومين' : n < 11 ? `بعد ${ar(n)} أيام` : `بعد ${ar(n)} يوماً`;
export function renderEvents(host, nav) {
  const adj = profiles.settings.hijriAdj || 0, E = upcoming(adj), next = E[0], eid = E.find(e => e.eid);
  const G = (d, o) => new Intl.DateTimeFormat('ar-u-nu-arab', o).format(d);
  let month = '', body = '';
  for (const e of E) { const mk = G(e.date, { month: 'long', year: 'numeric' }); if (mk !== month) { month = mk; body += `<h3 class="ev-month">${mk}</h3>`; }
    body += `<div class="ev${e.eid ? ' eid' : ''}${e.left === 0 ? ' now' : ''}"><div class="ev-day"><b>${G(e.date, { day: 'numeric' })}</b><small>${G(e.date, { weekday: 'long' })}</small></div>
      <article class="card ev-card"><div class="ev-head"><b>${e.name}</b>${e.eid ? '<span class="tag">عيد</span>' : ''}</div><p>${e.note}</p><div class="ev-foot"><span class="ev-chip${e.left <= 7 ? ' soonish' : ''}">${leftText(e.left)}</span><small>${hijri(e.date, adj)}</small></div></article></div>`; }
  host.innerHTML = topBar('المناسبات الإسلامية') + `
    <div class="card ev-hero"><small>${eid === next ? 'المناسبة القادمة' : 'العيد القادم'}</small><b>${eid.name}</b><div class="ev-count"><span>${ar(eid.left)}</span><em>${eid.left === 1 ? 'يوم' : eid.left === 2 ? 'يومان' : eid.left < 11 && eid.left ? 'أيام' : 'يوماً'}</em></div><small>${G(eid.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${hijri(eid.date, adj)}</small></div>
    <div class="ev-line">${body}</div>
    <p class="soon" style="font-size:.85rem">التواريخ محسوبة بتقويم أم القرى وقد تتقدّم أو تتأخر يوماً حسب رؤية الهلال في بلدك. إن اختلفت، عدّل «التاريخ الهجري» من الإعدادات فتتعدّل كلها.</p>`;
  $('v-back').onclick = () => nav('home'); stagger(host);
}
