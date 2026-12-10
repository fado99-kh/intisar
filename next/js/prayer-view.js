// قسما أوقات الصلاة والقبلة. الحساب كله على الجهاز.
import { gdate, $, ar, esc, sheet, toast, stagger } from './ui.js';
import { profiles } from './profile.js';
import { NAMES, METHODS, HIGH, timesFor, nextPrayer, prayerNow, clock, qiblaBearing } from './prayer.js';
import { placeSheet, hijri } from './home.js';
import { platform } from './platform.js';

const BACK = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
export const topBar = title => `<div class="top"><button class="round" id="v-back" aria-label="رجوع">${BACK}</button><h2>${title}</h2></div>`;
const needPlace = (what, redraw) => `<div class="card prayer empty"><p>حدّد مدينتك ${what}.</p><div><button class="btn gold press" id="p-set">اختيار المدينة</button></div></div>`;
const savePlace = patch => profiles.saveSettings({ place: { ...profiles.settings.place, ...patch } });
const fmtLeft = sec => { const f = n => String(n).padStart(2, '0'); return ar(`${f(sec / 3600 | 0)}:${f((sec % 3600) / 60 | 0)}:${f(sec % 60)}`); };

export function renderPrayer(host, nav) {
  let timer, day = 0; const redraw = () => { clearInterval(timer); draw(); };
  const draw = () => {
    const place = profiles.settings.place;
    if (!place) { host.innerHTML = topBar('أوقات الصلاة') + needPlace('لتُحسب الأوقات على جهازك'); $('v-back').onclick = () => nav('home'); $('p-set').onclick = () => placeSheet().then(ok => ok && redraw()); return; }
    const now = new Date(), nx = nextPrayer(place, now), pn = prayerNow(place, now), date = new Date(now.getTime() + day * 864e5), T = timesFor(place, date), method = METHODS.find(m => m[0] === place.method) || METHODS[0];
    const cur = day ? -1 : [5, 4, 3, 2, 0].find(i => T[i] <= now) ?? -1;
    host.innerHTML = topBar('أوقات الصلاة') + `
      <div class="card prayer pr-now"><div class="row"><div><small>${pn ? 'الوقت الحالي' : 'الصلاة القادمة'} · ${esc(place.name)}</small><div class="name">${pn ? 'صلاة ' + NAMES[pn.i] : NAMES[nx.i]}</div></div><div style="text-align:left"><small>${pn ? 'ينتهي وقتها بعد' : 'بعد'}</small><div class="count" id="pr-count"></div></div></div>${pn ? `<p class="pr-next">ثم ${NAMES[nx.i]} الساعة ${clock(nx.at, place.tz)}</p>` : ''}</div>
      <span class="seg wide" id="pr-day" style="--n:2;--k:${day};margin:.9rem 0"><i></i><button data-d="0" aria-pressed="${!day}">اليوم</button><button data-d="1" aria-pressed="${!!day}">غداً</button></span>
      <p class="muted" style="text-align:center;font-size:.9rem;margin-bottom:.5rem">${hijri(date, profiles.settings.hijriAdj)} · ${gdate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <div class="card group" id="pr-list">${T.map((t, i) => `<div class="row pr-t${!day && i === nx.i && nx.at === t ? ' next' : ''}${i === cur ? ' cur' : ''}${!day && t < now && i !== cur ? ' past' : ''}"><span>${NAMES[i]}${i === 1 ? '<small>ليس وقت صلاة</small>' : ''}</span><span class="end"><b>${clock(t, place.tz)}</b></span></div>`).join('')}</div>
      <h3>إعدادات الحساب</h3>
      <div class="card group"><button class="row" id="pr-place"><div>المدينة<small>${esc(place.name)}</small></div></button>
        <button class="row" id="pr-method"><div>طريقة الحساب<small>${method[1]}</small></div></button>
        <div class="row">العصر<span class="end"><span class="seg" id="pr-asr" style="--n:2;--k:${place.asr === 'hanafi' ? 1 : 0}"><i></i><button data-a="standard" aria-pressed="${place.asr !== 'hanafi'}">الجمهور</button><button data-a="hanafi" aria-pressed="${place.asr === 'hanafi'}">الحنفي</button></span></span></div>
        <button class="row" id="pr-high"><div>خطوط العرض العالية<small>${(HIGH.find(h => h[0] === (place.high || 'auto')) || HIGH[0])[1]} · لفجر وعشاء الصيف في الشمال</small></div></button>
        <button class="row" id="pr-adj"><div>تعديل يدوي بالدقائق<small>${(place.adj || []).some(Boolean) ? NAMES.map((n, i) => (place.adj[i] ? `${n} ${place.adj[i] > 0 ? '+' : '−'}${ar(Math.abs(place.adj[i]))}` : '')).filter(Boolean).join('، ') : 'لمطابقة تقويم مسجدك'}</small></div></button></div>
      <h3>التنبيه</h3>
      <div class="card group"><div class="row"><div>تنبيه عند دخول الوقت<small>يعمل فقط والتطبيق مفتوح على الشاشة. التنبيه في الخلفية يحتاج نسخة التطبيق المثبّتة (APK) لاحقاً</small></div><span class="end"><button class="switch" role="switch" id="pr-alert" aria-checked="${!!profiles.settings.prayerAlert}"></button></span></div></div>
      <p class="soon" style="font-size:.85rem">الأوقات محسوبة فلكياً على جهازك وقد تختلف دقيقة أو دقيقتين عن تقويم مسجدك. استعمل التعديل اليدوي للمطابقة.</p>`;
    $('v-back').onclick = () => nav('home');
    $('pr-day').onclick = e => { const b = e.target.closest('[data-d]'); if (b && +b.dataset.d !== day) { day = +b.dataset.d; redraw(); } };
    $('pr-place').onclick = () => placeSheet().then(ok => ok && redraw());
    $('pr-asr').onclick = async e => { const b = e.target.closest('[data-a]'); if (b) { await savePlace({ asr: b.dataset.a }); redraw(); } };
    const pick = (title, list, key, cur) => sheet(`<h3>${title}</h3><div class="card group">${list.map(m => `<button class="row${m[0] === cur ? ' on' : ''}" data-v="${m[0]}">${m[1]}<span class="end">${m[0] === cur ? '✓' : ''}</span></button>`).join('')}</div>`, (s, close) => { s.onclick = async e => { const b = e.target.closest('[data-v]'); if (b) { await savePlace({ [key]: b.dataset.v }); close(); redraw(); } }; });
    $('pr-method').onclick = () => pick('طريقة الحساب', METHODS, 'method', method[0]);
    $('pr-high').onclick = () => pick('خطوط العرض العالية', HIGH, 'high', place.high || 'auto');
    $('pr-adj').onclick = () => { const adj = [0, 0, 0, 0, 0, 0].map((_, i) => (place.adj || [])[i] || 0);
      sheet(`<h3>تعديل يدوي بالدقائق</h3><p class="muted">يُضاف أو يُطرح من الوقت المحسوب.</p><div class="card group" style="margin-top:.8rem">${NAMES.map((n, i) => `<div class="row"><span>${n}</span><span class="end stepper"><button data-i="${i}" data-d="-1" aria-label="أقل">−</button><b id="adj-${i}"></b><button data-i="${i}" data-d="1" aria-label="أكثر">+</button></span></div>`).join('')}</div><div class="stack"><button class="btn gold wide" data-ok>حفظ</button><button class="btn line wide" data-zero>تصفير الكل</button></div>`, (s, close) => {
        const show = () => adj.forEach((v, i) => { s.querySelector('#adj-' + i).textContent = v ? `${v > 0 ? '+' : '−'}${ar(Math.abs(v))}` : ar(0); }); show();
        s.onclick = async e => { const b = e.target.closest('[data-i]'); if (b) { const i = +b.dataset.i; adj[i] = Math.max(-30, Math.min(30, adj[i] + +b.dataset.d)); show(); } else if (e.target.closest('[data-zero]')) { adj.fill(0); show(); } else if (e.target.closest('[data-ok]')) { await savePlace({ adj }); close(); redraw(); } }; }); };
    $('pr-alert').onclick = async () => { const v = !profiles.settings.prayerAlert; await profiles.saveSettings({ prayerAlert: v }); $('pr-alert').setAttribute('aria-checked', v); if (v) { chime(true); toast('سأنبّهك عند دخول الوقت ما دام التطبيق مفتوحاً'); } };
    const tick = () => { const el = $('pr-count'); if (!el) return clearInterval(timer); const sec = Math.round(((pn ? pn.end : nx.at) - Date.now()) / 1000); if (sec < 0) return redraw(); if (pn) { el.classList.toggle('warn', sec <= 900 && sec > 300); el.classList.toggle('late', sec <= 300); } el.textContent = fmtLeft(sec); };
    tick(); timer = setInterval(tick, 1000);
  };
  draw(); stagger(host); return () => clearInterval(timer);
}

/* تنبيه دخول الوقت والتطبيق مفتوح: نغمة هادئة مولَّدة (لا ملف أذان) + رسالة */
let actx;
function chime(quiet) { try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); actx.resume?.(); if (quiet) return; [[523.25, 0], [659.25, .35], [783.99, .7]].forEach(([f, t]) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.connect(g); g.connect(actx.destination); const t0 = actx.currentTime + t; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(.18, t0 + .04); g.gain.exponentialRampToValueAtTime(.001, t0 + 1.4); o.start(t0); o.stop(t0 + 1.5); }); } catch { /* */ } }
let watchAt = 0, watchI = -1;
/** يُستدعى مرة عند الإقلاع. busy() ← true أثناء تسميع حي (لا نقاطعه بلوحة). */
export function prayerWatch(busy) {
  setInterval(() => { const s = profiles.me && profiles.settings; if (!s?.prayerAlert || !s.place) { watchAt = 0; return; }
    const now = Date.now();
    if (watchAt && now >= watchAt && now - watchAt < 90000) { const name = NAMES[watchI]; watchAt = 0; platform.haptic('success'); if (!busy()) chime(); toast(`حان الآن وقت صلاة ${name}`); return; }
    if (!watchAt || now > watchAt) { const nx = nextPrayer(s.place, new Date(now)); watchAt = nx.at.getTime(); watchI = nx.i; }
  }, 15000);
}

/* ---------- القبلة ---------- */
export function renderQibla(host, nav) {
  const place = profiles.settings.place; let off = () => { };
  if (!place) { host.innerHTML = topBar('القبلة') + needPlace('ليُحسب اتجاه القبلة'); $('v-back').onclick = () => nav('home'); $('p-set').onclick = () => placeSheet().then(ok => ok && nav('qibla', { quiet: true })); return; }
  const q = qiblaBearing(place), ticks = Array.from({ length: 72 }, (_, i) => `<line x1="0" y1="-118" x2="0" y2="${i % 18 === 0 ? -100 : i % 6 === 0 ? -106 : -112}" transform="rotate(${i * 5})"/>`).join('');
  host.innerHTML = topBar('القبلة') + `
    <div class="qibla"><svg viewBox="-150 -150 300 300" id="q-dial" role="img" aria-label="بوصلة القبلة"><circle class="q-ring" r="128"/><g id="q-rose"><g class="q-ticks">${ticks}</g>
      ${[['ش', 0], ['ق', 90], ['ج', 180], ['غ', 270]].map(([t, a]) => `<text class="q-card${a ? '' : ' n'}" transform="rotate(${a}) translate(0,-78) rotate(${-a})"><tspan>${t}</tspan></text>`).join('')}
      <g transform="rotate(${q})"><line class="q-line" x1="0" y1="0" x2="0" y2="-96"/><g transform="translate(0,-128)"><circle class="q-k" r="17"/><rect class="q-kb" x="-8" y="-8" width="16" height="16" rx="2"/><rect class="q-kg" x="-8" y="-4" width="16" height="3"/></g></g></g>
      <path class="q-me" d="M0-146l9 16h-18z"/><circle class="q-c" r="5"/></svg>
      <div class="q-info"><b id="q-state">اتجاه القبلة ${ar(Math.round(q))}° من الشمال</b><small id="q-sub">${esc(place.name)}</small></div>
      <button class="btn gold wide" id="q-start">تشغيل البوصلة</button>
      <p class="soon" style="font-size:.85rem">أمسك الهاتف أفقياً بعيداً عن المعادن والمغناطيس. إن بدا الاتجاه خاطئاً حرّك الهاتف على شكل ٨ لمعايرة البوصلة. الدقة تعتمد على حسّاس هاتفك.</p></div>`;
  $('v-back').onclick = () => nav('home');
  let acc = 0, last = null, aligned = false, got = false;
  const onHeading = hdg => { if (hdg == null || isNaN(hdg)) return; got = true; const rose = $('q-rose'); if (!rose) return off();
    if (last == null) acc = -hdg; else { let d = last - hdg; if (d > 180) d -= 360; if (d < -180) d += 360; acc += d; } last = hdg;
    rose.style.transform = `rotate(${acc.toFixed(1)}deg)`;
    let diff = Math.abs(((q - hdg) % 360 + 540) % 360 - 180); const on = diff < 5;
    if (on !== aligned) { aligned = on; $('q-dial').classList.toggle('on', on); $('q-state').textContent = on ? 'أنت باتجاه القبلة' : `اتجاه القبلة ${ar(Math.round(q))}° من الشمال`; if (on) platform.haptic('success'); }
    if (!on) $('q-sub').textContent = 'أدر الهاتف حتى تصير علامة الكعبة أعلى الدائرة'; else $('q-sub').textContent = place.name; };
  const handler = e => { const so = (screen.orientation?.angle || 0); if (e.webkitCompassHeading != null) onHeading((e.webkitCompassHeading + so) % 360); else if (e.absolute && e.alpha != null) onHeading((360 - e.alpha + so) % 360); };
  const start = async () => {
    try { if (typeof DeviceOrientationEvent === 'undefined') throw new Error('none'); if (DeviceOrientationEvent.requestPermission) { if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') return toast('لم يُسمح باستعمال البوصلة. اسمح به من إعدادات المتصفح'); } } catch { return noSensor(); }
    addEventListener('deviceorientationabsolute', handler); addEventListener('deviceorientation', handler); off = () => { removeEventListener('deviceorientationabsolute', handler); removeEventListener('deviceorientation', handler); };
    $('q-start').hidden = true; setTimeout(() => { if (!got && $('q-start')) noSensor(); }, 2500);
  };
  const noSensor = () => { off(); const b = $('q-start'); if (b) b.hidden = true; if ($('q-sub')) $('q-sub').textContent = 'لا توجد بوصلة في هذا الجهاز. الدائرة تعرض الاتجاه بالنسبة للشمال: وجّه أعلى الهاتف نحو الشمال ثم اتّبع علامة الكعبة'; };
  $('q-start').onclick = start; window.__next.qibla = { onHeading, bearing: q };
  return () => off();
}
