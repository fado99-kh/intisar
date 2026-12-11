// الإقلاع والتنقل.
import { $, root, vt, raf2, esc, app } from './ui.js';
import { profiles } from './profile.js';
import { applyLook } from './theme.js';
import { createProfile, pickProfile, unlock } from './onboard.js';
import { renderHome, SECTIONS } from './home.js';
import { renderSettings } from './settings.js';
import { platform } from './platform.js';
import { db } from './db.js';
import { offline } from './offline.js';
import { openMushaf, closeMushaf, M } from './mushaf.js';
import { renderPrayer, renderQibla } from './prayer-view.js';
import { adhanWatch, cacheAdhan } from './adhan.js';
import { renderAdhkar, renderTasbih } from './adhkar.js';
import { renderStats } from './stats.js';
import { renderReview } from './review.js';
import { renderExam } from './exam.js';
import { renderEvents } from './events.js';
const VIEWS = { prayer: renderPrayer, qibla: renderQibla, adhkar: renderAdhkar, tasbih: renderTasbih, stats: renderStats, review: renderReview, exam: renderExam, events: renderEvents };
let cleanup = null;

root.style.setProperty('--stars', `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56"><path fill="none" stroke="#000" d="M14 14h28v28H14zM28 8.2 47.8 28 28 47.8 8.2 28z"/></svg>')}")`);
const TABS = [['home', 'الرئيسية', 'M4 11.5 12 4l8 7.5V20h-5v-5H9v5H4z'], ['read', 'المصحف', 'M12 6.5C9.5 4.8 6.5 4.6 3.5 5.5v13c3-.9 6-.7 8.5 1 2.5-1.7 5.5-1.9 8.5-1v-13c-3-.9-6-.7-8.5 1zM12 6.5v13'], ['hifz', 'الحفظ', 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3'], ['prayer', 'الصلاة', 'M4 20v-7.5a8 8 0 0 1 16 0V20M12 4.5V2.8M9 20v-4a3 3 0 0 1 6 0v4M2.5 20h19'], ['settings', 'المزيد', 'M5 12h.01M12 12h.01M19 12h.01']];
$('tabs').insertAdjacentHTML('beforeend', TABS.map(t => `<button class="tab" data-v="${t[0]}" aria-current="false"><svg viewBox="0 0 24 24"><path d="${t[2]}"/></svg>${t[1]}</button>`).join(''));
$('tabs').onclick = e => { const b = e.target.closest('.tab'); if (b) nav(b.dataset.v); };
const setTab = name => { const k = TABS.findIndex(t => t[0] === name); for (const t of $('tabs').querySelectorAll('.tab')) t.setAttribute('aria-current', t.dataset.v === name); if (k >= 0) $('tabs').style.setProperty('--k', k); };

let current = 'home';
function section(host, id) {
  const s = SECTIONS.find(x => x[0] === id), old = ['read', 'listen', 'hifz'].includes(id);
  host.innerHTML = `<div class="top"><button class="round" id="v-back" aria-label="رجوع"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>
    <div class="hero"><img id="v-img" src="icons/${s[2]}.webp" alt="" style="view-transition-name:hero"><h2>${s[1]}</h2><p>${s[3]}</p></div>
    <div class="card soon"><b style="color:var(--text)">هذا القسم قيد البناء</b><p>يُضاف إلى المعاينة في مرحلته من الخطة.${old ? ' وهو يعمل الآن في النسخة الحالية.' : ''}</p>${old ? '<p style="margin-top:.9rem"><a class="btn gold" href="../">افتح النسخة الحالية</a></p>' : ''}</div>`;
  $('v-back').onclick = () => nav('home');
}
const MUSHAF = ['read', 'listen', 'hifz'];
export async function nav(name, opts = {}) {
  await closeMushaf(); if (cleanup) { const c = cleanup; cleanup = null; try { (await c)?.(); } catch { /* */ } }
  if (name === 'boot') return boot();
  const host = $('view'), from = opts.from;
  const draw = () => { host.scrollTop = 0; host.classList.remove('bare'); current = name; setTab({ qibla: 'prayer', listen: 'read', adhkar: 'home', tasbih: 'home', stats: 'home', events: 'home', exam: 'hifz', review: 'hifz' }[name] || name); $('tabs').classList.toggle('away', MUSHAF.includes(name));
    if (name === 'home') renderHome(host, nav, opts.first); else if (MUSHAF.includes(name)) openMushaf(host, name, nav, opts); else if (name === 'settings') renderSettings(host, nav, () => nav('settings', { quiet: true })); else if (VIEWS[name]) cleanup = VIEWS[name](host, nav, opts); else section(host, name); };
  if (opts.quiet || opts.first) return draw();
  if (from) from.style.viewTransitionName = 'hero';
  const t = vt(() => { if (from) from.style.viewTransitionName = ''; draw(); });
}

async function boot() {
  $('tabs').classList.add('away'); $('view').classList.remove('bare'); $('view').innerHTML = '';
  await profiles.load(); applyLook();
  setTimeout(() => $('splash').classList.add('out'), 1500);
  if (!profiles.list.length) await createProfile(true);
  else if (!profiles.me) await pickProfile();
  else if (profiles.settings.lockOnOpen) await unlock(profiles.me, false);
  applyLook(); platform.persist();
  nav('home', { first: true }); trap();
  setTimeout(warm, 6000);
}
// بعد كل فتح: نكمل ما ينقص للعمل بلا إنترنت (الصغير دائماً، والثقيل ٥٠ ميغا مرة واحدة إلا مع «توفير البيانات»).
async function warm() {
  if (!offline.supported() || !navigator.onLine) return;
  const rec = (await profiles.get('progress'))?.settings?.reciter || 'q7', R = rec && await fetch('../data/timing/index.json').then(r => r.json()).then(l => l.find(x => x.id === rec)).catch(() => null);
  cacheAdhan();
  offline.prepare({ heavy: !navigator.connection?.saveData, extra: R ? [`../../data/timing/${R.qid}.json`] : [] });
}
// زر الرجوع في أندرويد: يغلق اللوحة المفتوحة، ثم يرجع من القسم إلى الرئيسية، ومن الرئيسية يخرج من التطبيق.
let trapped = false; const trap = () => { history.pushState({ app: 1 }, ''); trapped = true; };
addEventListener('popstate', () => {
  if (!trapped || !profiles.me) return; trapped = false;
  if (app().classList.contains('sheet-open')) { $('scrim').click(); return trap(); }
  if (current === 'home') return;                                  // خروج طبيعي
  const b = $('v-back') || $('m-back'); if (b) b.click(); else nav('home'); trap();
});
adhanWatch(() => !!M.session?.live);
window.__next = { profiles, nav, db, offline, get view() { return current; } };
const q = new URLSearchParams(location.search);
// التحديث: عند الرجوع للتطبيق نفحص إن نُشرت نسخة أحدث. على أندرويد يبقى التطبيق المثبّت في الذاكرة فلا يُعاد تحميله وحده.
const swVer = () => fetch('sw.js', { cache: 'no-store' }).then(r => r.text()).then(t => (t.match(/intisar-next-v(\d+)/) || [])[1] || null).catch(() => null);
let loadedVer = null; swVer().then(v => { loadedVer = v; window.__next.version = v; });
const idle = () => !M.session?.live && !app().classList.contains('sheet-open') && !document.querySelector('.adhan-bar') && ['home', 'settings', 'prayer', 'qibla', 'stats', 'events'].includes(current);
async function checkUpdate() { if (!loadedVer || !navigator.onLine) return; const v = await swVer(); if (!v || v === loadedVer) return;
  try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch { /* */ }
  if (idle()) return location.reload();
  if (document.querySelector('.upd-bar')) return; const b = document.createElement('button'); b.className = 'upd-bar press'; b.textContent = 'نسخة جديدة جاهزة · اضغط للتحديث'; b.onclick = () => location.reload(); app().append(b); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
setInterval(() => { if (document.visibilityState === 'visible') checkUpdate(); }, 30 * 60000);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || q.has('sw'))) navigator.serviceWorker.register('sw.js').catch(() => { });
boot().catch(e => { console.error(e); $('splash').classList.add('out'); $('view').innerHTML = `<div class="card soon" style="margin-top:4rem"><b style="color:var(--text)">تعذّر فتح التطبيق</b><p>${esc(e.message || e)}</p><p>التصفح الخاص يمنع التخزين على الجهاز. افتح التطبيق في نافذة عادية.</p></div>`; });
