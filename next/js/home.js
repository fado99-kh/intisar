// الصفحة الرئيسية: كل ما فيها بيانات حقيقية من ملف المستخدم وساعة الجهاز. ما لا بيانات له يظهر كحالة فارغة.
import { nu, gdate, $, ar, esc, h, stagger, sheet, toast, raf2 } from './ui.js';
import { profiles } from './profile.js';
import { quran } from './quran-data.js';
import { CITIES, NAMES, nextPrayer, prayerNow, clock, guessMethod } from './prayer.js';
import { platform } from './platform.js';

export const SECTIONS = [['read', 'قراءة القرآن', 1, 'المصحف كاملاً، ٦٠٤ صفحات بالرسم العثماني'], ['listen', 'الاستماع', 2, '١٣ قارئاً مع إبراز الكلمة أثناء التلاوة'], ['hifz', 'الحفظ', 3, 'سمّع من حفظك والتطبيق يتابع كلماتك'], ['exam', 'الامتحان', 4, 'اختبر حفظك بأسئلة ومساعدات محدودة'],
  ['prayer', 'أوقات الصلاة', 5, 'حساب محلي بلا إنترنت'], ['qibla', 'القبلة', 6, 'بوصلة تتحرك مع هاتفك'], ['adhkar', 'الأذكار', 7, 'أذكار وأدعية بمصادرها'], ['tasbih', 'السبحة', 8, 'عدّاد تسبيح بلمسة واحدة']];
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hijri = (d = new Date(), adj = 0) => '⁨' + new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-' + nu(), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d.getTime() + adj * 864e5)) + '⁩';
const greet = hr => hr < 4 ? 'طاب مساؤك' : hr < 12 ? 'صباح الخير' : hr < 17 ? 'طاب يومك' : 'مساء الخير';
let timer;
const RI = { review: 'M4.5 12a7.5 7.5 0 0 1 13-5.1M19.5 12a7.5 7.5 0 0 1-13 5.1M18 3.5v3.8h-3.8M6 20.5v-3.8h3.8', events: 'M19.5 14.2A7.8 7.8 0 1 1 9.8 4.5a6.2 6.2 0 0 0 9.7 9.7z', stats: 'M5.5 19.5v-7M12 19.5v-14M18.5 19.5v-9', target: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z' };
const ri = k => `<span class="ri" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${RI[k]}"/></svg></span>`;
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6.5 9 12l5.5 5.5"/></svg>';

export async function renderHome(host, nav, first) {
  clearInterval(timer);
  const s = profiles.settings, now = new Date(), prog = (await profiles.get('progress')) || {};
  const todayAyahs = (prog.sessions || []).reduce((n, x) => n + (dayKey(new Date(x.t)) === dayKey() ? x.ayahs || 0 : 0), 0), page = Math.max(1, Math.min(604, prog.last?.page || 1));
  host.innerHTML = `
    <header class="hello"><div><small>${hijri(now, s.hijriAdj)} · ${gdate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</small><h2>${greet(now.getHours())}، <b>${esc(profiles.me.name)}</b></h2></div>
      <button class="avatar press" id="h-me" aria-label="الملف الشخصي والإعدادات">${esc([...profiles.me.name][0] || '؟')}</button></header>
    <div id="h-prayer"></div>
    <h3>الأقسام</h3>
    <div class="grid" id="h-grid">${SECTIONS.map((x, i) => `<button class="sec" data-s="${x[0]}"><span class="ico"><img src="icons/${x[2]}.webp" alt="" width="60" height="60"></span>${x[1]}</button>`).join('')}</div>
    <div class="duo">
      <button class="card cont press" id="h-cont"><span class="tag">${prog.last ? 'تابع القراءة' : 'ابدأ القراءة'}</span><div class="aya skel" id="h-aya">.</div><div class="meta" id="h-meta">صفحة ${ar(page)}</div><div class="bar"><i id="h-bar"></i></div></button>
      <button class="card goal press" id="h-goal" aria-label="هدف اليوم"><svg class="ring" viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="42"/><circle class="fg" id="h-ring" pathLength="1" cx="50" cy="50" r="42"/><text x="50" y="58" id="h-n">${ar(0)}</text></svg><b>هدف اليوم</b><small>من ${ar(s.goal)} آيات</small></button>
    </div>
    <div id="h-rev"></div>
    <div class="card group more">
      <button class="row" id="h-review">${ri('review')}<div>مراجعة اليوم<small>مواضع الخطأ والسور التي حان وقتها</small></div>${CHEV}</button>
      <button class="row" id="h-events">${ri('events')}<div>المناسبات الإسلامية<small id="h-ev-next">الأعياد والمواسم القادمة</small></div>${CHEV}</button>
      <button class="row" id="h-stats">${ri('stats')}<div>إحصائياتي<small>سلسلة الأيام، الجلسات، ونسبة الحفظ</small></div>${CHEV}</button>
    </div>`;
  $('h-stats').onclick = () => nav('stats'); $('h-review').onclick = () => nav('review'); $('h-events').onclick = () => nav('events');
  import('./events.js').then(({ upcoming, leftText }) => { const e = upcoming(s.hijriAdj || 0, new Date(), 370)[0], el = $('h-ev-next'); if (e && el) el.textContent = `${e.name} ${leftText(e.left)}`; });
  $('h-me').onclick = () => nav('settings'); $('h-cont').onclick = () => nav('read');
  $('h-grid').onclick = e => { const b = e.target.closest('.sec'); if (b) nav(b.dataset.s, { from: b.querySelector('img') }); };
  $('h-goal').onclick = () => goalSheet().then(ok => ok && renderHome(host, nav));
  prayerCard($('h-prayer'), () => renderHome(host, nav), nav);
  if (first) stagger(host);
  // الأرقام تتحرك بعد الظهور
  setTimeout(() => { $('h-ring') && ($('h-ring').style.strokeDashoffset = 1 - Math.min(1, todayAyahs / s.goal)); $('h-bar') && ($('h-bar').style.transform = `scaleX(${page / 604})`);
    let n = 0; const step = Math.max(1, Math.ceil(todayAyahs / 12)), id = setInterval(() => { n = Math.min(todayAyahs, n + step); const el = $('h-n'); if (!el || n >= todayAyahs) clearInterval(id); if (el) el.textContent = ar(n); }, 60); }, first ? 500 : 60);
  // نص الآية واقتراح المراجعة يحتاجان بيانات المصحف (تُحمَّل بعد الرسم)
  quran().then(Q => { const aya = $('h-aya'); if (!aya) return; const v = Q.verses[Q.flatVerse[Q.pageFirst[page - 1]]]; aya.classList.remove('skel'); aya.textContent = v[2].join(' ');
    $('h-meta').textContent = `${Q.suras[v[0] - 1].name} · الآية ${ar(v[1])} · صفحة ${ar(page)}`;
    const top = Object.entries(prog.mist || {}).map(([g, e]) => ({ g: +g, ...e })).sort((a, b) => b.c - a.c || a.t - b.t)[0];
    if (top) { const w = Q.verseOfWord(top.g), days = Math.floor((Date.now() - top.t) / 864e5);
      $('h-rev').innerHTML = `<button class="card rv-card press">${ri('target')}<div><b>مراجعة مقترحة</b><small>${Q.suras[w.s - 1].name} ${ar(w.a)} · ${days ? `آخر خطأ قبل ${ar(days)} يوم` : 'آخر خطأ اليوم'}</small></div><span class="go">ابدأ</span></button>`;
      $('h-rev').querySelector('button').onclick = () => nav('hifz', { word: top.g }); }
  }).catch(() => { const aya = $('h-aya'); if (aya) { aya.classList.remove('skel'); aya.textContent = ''; } });
}

function prayerCard(host, redraw, nav) {
  const place = profiles.settings.place;
  if (!place) { host.innerHTML = `<div class="card prayer empty"><p>حدّد مدينتك لتظهر أوقات الصلاة والعدّاد.</p><div><button class="btn gold press" id="p-set">اختيار المدينة</button></div></div>`; host.querySelector('#p-set').onclick = () => placeSheet().then(ok => ok && redraw()); return; }
  const now = new Date(), nx = nextPrayer(place, now), cur = prayerNow(place, now), T = nx.today, t0 = T[0].getTime(), t1 = T[5].getTime(), frac = t => (t - t0) / (t1 - t0), path = 'M300 80 A130 62 0 0 0 40 80';
  const at = f => { const a = Math.PI * f; return [170 + 130 * Math.cos(a), 80 - 62 * Math.sin(a)]; }, nowF = Math.min(1, Math.max(0, frac(now.getTime())));
  host.innerHTML = `<button class="card prayer press" aria-label="أوقات الصلاة"><div class="row"><div><small>${cur ? 'الوقت الحالي' : 'الصلاة القادمة'} · ${esc(place.name)}</small><div class="name">${cur ? 'صلاة ' + NAMES[cur.i] : NAMES[nx.i]}</div></div><div style="text-align:left"><small>${cur ? 'ينتهي وقتها بعد' : 'بعد'}</small><div class="count" id="p-count"></div></div></div>
    <svg class="arc" viewBox="0 0 340 116" aria-hidden="true"><path class="track" d="${path}"/><path class="done" pathLength="1" d="${path}"/>${T.map((t, i) => { const [x, y] = at(frac(t.getTime())), end = i === 0 || i === 5, dx = x - 170, dy = (y - 80) * 2.1, L = Math.hypot(dx, dy) || 1, lx = end ? x : x + dx / L * 24, ly = end ? y + 17 : y + dy / L * 24 - 2;
      return `<circle class="dot${i === nx.i && nx.at === t ? ' next' : ''}" cx="${x}" cy="${y}" r="${i === nx.i && nx.at === t ? 5 : 3.6}"/><text x="${lx}" y="${ly}">${NAMES[i]}</text><text class="t" x="${lx}" y="${ly + 12}">${clock(t, place.tz)}</text>`; }).join('')}<circle class="sun" r="7" style="offset-path:path('${path}')"/></svg></button>`;
  host.firstElementChild.onclick = () => nav('prayer');
  const tick = () => { const el = $('p-count'); if (!el) return clearInterval(timer); const sec = Math.round(((cur ? cur.end : nx.at) - Date.now()) / 1000); if (sec < 0) { clearInterval(timer); return redraw(); } if (cur) { el.classList.toggle('warn', sec <= 900 && sec > 300); el.classList.toggle('late', sec <= 300); } const f = n => String(n).padStart(2, '0'); el.textContent = ar(`${f(sec / 3600 | 0)}:${f((sec % 3600) / 60 | 0)}:${f(sec % 60)}`); };
  tick(); timer = setInterval(tick, 1000);
  raf2(() => { host.querySelector('.done').style.strokeDashoffset = 1 - nowF; host.querySelector('.sun').style.offsetDistance = nowF * 100 + '%'; });
}

/** اختيار المدينة: قائمة مدمجة أو موقع الجهاز بإذنه. يحفظ في إعدادات الملف. */
export const placeSheet = () => sheet(`<h3>مدينتك</h3><p class="muted">تُحفظ على جهازك فقط وتُستعمل لحساب الأوقات.</p><div class="stack"><button class="btn gold wide" data-gps>استعمال موقعي الحالي</button><input class="field" placeholder="ابحث عن مدينة أو دولة" data-q></div><div class="group" data-list style="margin-top:.8rem"></div>`, (s, close) => {
  const nrm = t => t.replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase(), cur = profiles.settings.place?.name;
  const list = s.querySelector('[data-list]'), draw = q => { const k = nrm(q), hits = CITIES.filter(c => !k || nrm(c.name + ' ' + c.country + ' ' + c.region).includes(k)); let h = '', last = '';
    for (const c of hits) { if (c.country !== last) { last = c.country; h += `<h3 class="pl-country">${c.country}</h3>`; } h += `<button class="row${c.name === cur ? ' on' : ''}" data-c="${c.name}"><div>${c.name}${c.region ? `<small>${c.region}</small>` : ''}</div><span class="end">${c.name === cur ? '✓' : ''}</span></button>`; }
    list.innerHTML = h || '<p class="soon">لا نتيجة. جرّب «استعمال موقعي الحالي».</p>'; };
  draw(''); s.querySelector('[data-q]').oninput = e => draw(e.target.value.trim());
  list.onclick = async e => { const b = e.target.closest('[data-c]'); if (!b) return; await profiles.saveSettings({ place: { ...CITIES.find(c => c.name === b.dataset.c) } }); close(true); };
  s.querySelector('[data-gps]').onclick = async e => { e.target.disabled = true; try { const p = await platform.position(); await profiles.saveSettings({ place: { name: 'موقعي', lat: +p.lat.toFixed(3), lng: +p.lng.toFixed(3), tz: null, method: guessMethod(p.lat, p.lng) } }); close(true); } catch { e.target.disabled = false; toast('تعذّر تحديد الموقع. اختر مدينة من القائمة'); } };
});
const goalSheet = () => sheet(`<h3>هدف الحفظ اليومي</h3><p class="muted">عدد الآيات التي تسمّعها من حفظك كل يوم.</p><div class="swatches" style="grid-template-columns:repeat(5,1fr);padding:1rem 0 0">${[3, 5, 10, 15, 20].map(n => `<button class="btn ${n === profiles.settings.goal ? 'gold' : 'line'}" data-n="${n}">${ar(n)}</button>`).join('')}</div>`,
  (s, close) => { s.onclick = async e => { const n = +e.target.closest('[data-n]')?.dataset.n; if (n) { await profiles.saveSettings({ goal: n }); close(true); } }; });
