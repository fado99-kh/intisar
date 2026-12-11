// الإعدادات والملف الشخصي والنسخ الاحتياطي.
import { $, ar, esc, stagger, toast, confirmSheet, promptSheet, sheet } from './ui.js';
import { offline } from './offline.js';
import { profiles, local } from './profile.js';
import { applyLook, swatches, wireSwatches } from './theme.js';
import { createProfile, pickProfile, unlock, askNewPin } from './onboard.js';
import { placeSheet, hijri } from './home.js';
import { platform } from './platform.js';
import { adhanSheet } from './adhan.js';
import { adhanLabel } from './prayer-view.js';

const seg = (id, opts, cur) => `<span class="seg" id="${id}" style="--n:${opts.length};--k:${Math.max(0, opts.findIndex(o => o[0] === cur))}"><i></i>${opts.map(o => `<button data-v="${o[0]}" aria-pressed="${o[0] === cur}">${o[1]}</button>`).join('')}</span>`;
const wireSeg = (id, fn) => { const el = $(id); el.onclick = e => { const b = e.target.closest('button'); if (!b) return; [...el.querySelectorAll('button')].forEach((x, i) => { x.setAttribute('aria-pressed', x === b); if (x === b) el.style.setProperty('--k', i); }); fn(b.dataset.v, e); }; };
const sw = (id, on) => `<button class="switch" role="switch" id="${id}" aria-checked="${!!on}"></button>`;
const wireSw = (id, fn) => { const el = $(id); el.onclick = () => { const v = el.getAttribute('aria-checked') !== 'true'; el.setAttribute('aria-checked', v); platform.haptic(); fn(v); }; };

export function renderSettings(host, nav, redraw) {
  const s = profiles.settings, me = profiles.me;
  host.innerHTML = `
    <div class="top"><h2>الإعدادات</h2></div>
    <div class="card group"><div class="row"><span class="avatar">${esc([...me.name][0])}</span><div><b>${esc(me.name)}</b><small>ملف محلي على هذا الجهاز</small></div></div>
      <button class="row" id="s-name">تغيير الاسم</button><button class="row" id="s-pin">تغيير الرمز الشخصي</button></div>
    <h3>المظهر</h3>
    <div class="card group"><div class="row">الوضع<span class="end">${seg('s-mode', [['system', 'النظام'], ['dark', 'داكن'], ['light', 'فاتح']], s.mode)}</span></div><div class="swatches" id="s-sw">${swatches()}</div></div>
    <h3>العرض وسهولة الاستخدام</h3>
    <div class="card group"><div class="row">حجم الخط<span class="end">${seg('s-scale', [['1', 'عادي'], ['1.12', 'كبير'], ['1.25', 'أكبر']], String(s.scale))}</span></div>
      <div class="row"><div>أرقام وأشهر إنجليزية<small>123 و December في كل التطبيق. أرقام الآيات في المصحف تبقى عربية</small></div><span class="end">${sw('s-digits', s.digits === 'latn')}</span></div>
      <div class="row"><div>تقليل الحركة<small>يُبقي التلاشي ويلغي الحركات</small></div><span class="end">${sw('s-calm', s.calm)}</span></div>
      <div class="row"><div>الوضع الخفيف<small>للأجهزة الأقدم: بلا ضبابية ولا توهج</small></div><span class="end">${sw('s-lite', document.documentElement.classList.contains('lite'))}</span></div></div>
    <h3>التاريخ والموقع</h3>
    <div class="card group"><button class="row" id="s-place"><div>المدينة<small>${s.place ? esc(s.place.name) : 'لم تُحدَّد'}</small></div></button>
      <div class="row"><div>تعديل التاريخ الهجري<small id="s-hij">${hijri(new Date(), s.hijriAdj)}</small></div><span class="end">${seg('s-adj', [['-1', '−١'], ['0', '٠'], ['1', '+١']], String(s.hijriAdj))}</span></div></div>
    <h3>الأذان</h3>
    <div class="card group"><button class="row" id="s-adhan"><div>الأذان عند دخول الوقت<small id="s-adhan-st">${adhanLabel()}</small></div></button></div>
    <h3>القفل</h3>
    <div class="card group"><div class="row"><div>طلب الرمز عند كل فتح<small>الرمز حاجز بين أفراد العائلة، لا حماية أمنية</small></div><span class="end">${sw('s-lock', s.lockOnOpen)}</span></div></div>
    <h3>بياناتي</h3>
    <div class="card group"><button class="row" id="s-export"><div>حفظ نسخة احتياطية<small>ملف يحوي تقدّمك وإعداداتك، لنقلها لجهاز آخر</small></div></button>
      <button class="row" id="s-import"><div>استعادة من نسخة احتياطية<small>تستبدل بيانات ملفك الحالي</small></div></button>
      ${profiles.legacy() ? '<button class="row" id="s-legacy"><div>نسخ تقدّم النسخة الحالية<small>جلسات التسميع وآخر موضع قراءة على هذا الجهاز</small></div></button>' : ''}
      <button class="row" id="s-wipe" style="color:var(--bad)">مسح تقدّمي</button></div>
    <h3>أفراد العائلة</h3>
    <div class="card group"><button class="row" id="s-switch"><div>تبديل المستخدم<small>${ar(profiles.list.length)} ${profiles.list.length === 1 ? 'ملف' : 'ملفات'} على هذا الجهاز</small></div></button>
      <button class="row" id="s-add">إضافة فرد جديد</button><button class="row" id="s-del" style="color:var(--bad)">حذف ملفي من هذا الجهاز</button></div>
    <div class="card group"><div class="row"><div>تسجيل التسميع للتشخيص<small>يحفظ صوت آخر جلسة تسميع على هذا الجهاز فقط، لتشاركه إن ظهر خطأ في السمع</small></div><span class="end">${sw('s-diag', s.diag)}</span></div><button class="row" id="s-offline"><div style="flex:1">العمل بلا إنترنت<small id="s-off-st">جارٍ الفحص…</small></div><span class="end" id="s-off-go"></span></button><button class="row" id="s-about">الخصوصية والمصادر</button></div>
    <p class="soon">انتصار · نسخة معاينة المرحلة الثانية${window.__next?.version ? ' · رقم ' + ar(window.__next.version) : ''}${local ? ' · محلي' : ''}</p><input type="file" id="s-file" accept=".intisar,.json,application/json" hidden>`;
  stagger(host);
  const offSt = async () => { const el = $('s-off-st'); if (!el) return; if (!offline.supported()) { el.textContent = 'غير مدعوم في هذا المتصفح'; return; } const s = await offline.status();
    el.textContent = !s.active ? 'يُفعَّل بعد إعادة فتح التطبيق مرة والإنترنت متصل' : s.ready ? 'جاهز: المصحف والتسميع والأذكار والصلاة تعمل بلا إنترنت. التلاوات تُنزَّل من خيارات الاستماع' : s.heavy ? 'ينقصه محرك التسميع (نحو ٥٠ ميغا)' : 'ينقصه بعض الملفات الصغيرة'; $('s-off-go').textContent = s.active && !s.ready ? 'نزّل الآن' : ''; };
  offSt(); $('s-offline').onclick = async () => { const s = await offline.status(); if (s.ready || !s.active) return offSt(); if (!navigator.onLine) return toast('لا يوجد اتصال الآن'); $('s-off-go').textContent = ''; const ok = await offline.prepare({ onStep: (i, n) => { const el = $('s-off-st'); if (el) el.textContent = `جارٍ التنزيل… ${ar(i)} من ${ar(n)}`; } }); toast(ok ? 'صار التطبيق جاهزاً للعمل بلا إنترنت' : 'لم يكتمل التنزيل. أعد المحاولة'); offSt(); };
  $('s-about').onclick = () => sheet(`<h3>الخصوصية والمصادر</h3><p class="muted"><b>الخصوصية:</b> صوتك يُحلَّل داخل هذا الجهاز ولا يُرسل إلى أي مكان، والتقدّم محفوظ على الجهاز فقط. التعرّف يعمل بلا إنترنت بعد أول فتح.</p><p class="muted" style="margin-top:.7rem"><b>المصادر:</b> نص المصحف وترتيب صفحاته وتوقيت التلاوات من Quran Foundation (Quran.com). التلاوات من QuranicAudio.com بأصوات قرّائها، للاستعمال الشخصي غير التجاري. خط المصحف: KFGQPC Uthmanic Script HAFS من مجمع الملك فهد لطباعة المصحف الشريف. نموذج التعرّف: quran-asr-small (ترخيص MIT). حساب أوقات الصلاة: adhan-js (ترخيص MIT). أصوات الأذان من مجموعة Athan-MP3 المنشورة على GitHub، وأذكار الصباح والمساء بصوت مشاري العفاسي من تسجيل منشور على archive.org، للاستعمال الشخصي غير التجاري. معاني الكلمات من كتاب «السراج في بيان غريب القرآن» للدكتور محمد الخضيري، منقولة كما هي من الموسوعة القرآنية (Quranpedia.net). تطبيق عائلي غير تجاري.</p><div class="stack"><button class="btn gold wide" data-ok>تمّ</button></div>`, (b, close) => { b.querySelector('[data-ok]').onclick = () => close(); });
  $('s-name').onclick = async () => { const v = await promptSheet('الاسم', 'يظهر في التحية.', { value: me.name }); if (v) { await profiles.rename(v); toast('تم تغيير الاسم'); redraw(); } };
  $('s-pin').onclick = async () => { if (!(await unlock(me, true))) return document.getElementById('flow')?.remove(); const pin = await askNewPin(); if (pin) { await profiles.setPin(pin); toast('تم تغيير الرمز'); } };
  wireSeg('s-mode', async (v, e) => { await profiles.saveSettings({ mode: v }); applyLook({ x: e.clientX, y: e.clientY }); $('s-sw').innerHTML = swatches(); });
  wireSwatches($('s-sw'), () => { const m = profiles.settings.mode, el = $('s-mode'); [...el.querySelectorAll('button')].forEach((x, i) => { const on = x.dataset.v === m; x.setAttribute('aria-pressed', on); if (on) el.style.setProperty('--k', i); }); });
  wireSw('s-digits', async v => { await profiles.saveSettings({ digits: v ? 'latn' : 'arab' }); applyLook(); redraw(); });
  wireSeg('s-scale', async v => { await profiles.saveSettings({ scale: +v }); applyLook(); });
  wireSw('s-calm', async v => { await profiles.saveSettings({ calm: v }); applyLook(); });
  wireSw('s-lite', async v => { await profiles.saveSettings({ lite: v }); applyLook(); });
  $('s-adhan').onclick = () => adhanSheet(() => { const el = $('s-adhan-st'); if (el) el.textContent = adhanLabel(); });
  $('s-place').onclick = () => placeSheet().then(ok => ok && redraw());
  wireSeg('s-adj', async v => { await profiles.saveSettings({ hijriAdj: +v }); $('s-hij').textContent = hijri(new Date(), +v); });
  wireSw('s-lock', v => profiles.saveSettings({ lockOnOpen: v }));
  wireSw('s-diag', v => profiles.saveSettings({ diag: v }));
  $('s-export').onclick = async () => { const pw = await promptSheet('نسخة احتياطية', 'كلمة سر لتشفير الملف (اختيارية). إن وضعتها فلن يُفتح الملف بدونها.', { type: 'password', ok: 'حفظ الملف', optional: true }); if (pw === null) return;
    const d = new Date(), name = `intisar-${me.name}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.intisar`;
    if (await platform.saveFile(await profiles.export(pw), name)) { await profiles.saveSettings({ lastBackup: Date.now() }); toast('حُفظت النسخة الاحتياطية'); } };
  $('s-import').onclick = () => $('s-file').click();
  $('s-file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const text = await f.text(); let body, pw;
    for (;;) { try { body = await profiles.readBackup(text, pw); break; } catch (err) { if (err.message === 'password') { pw = await promptSheet('ملف مشفّر', 'اكتب كلمة سر النسخة الاحتياطية.', { type: 'password', ok: 'فتح' }); if (!pw) return; } else return toast(pw ? 'كلمة السر خاطئة أو الملف تالف' : 'هذا ليس ملف نسخة احتياطية من انتصار'); } }
    if (!(await confirmSheet('استعادة النسخة', `نسخة «${esc(body.name || '')}». ستُستبدل بيانات ملفك الحالي بمحتواها.`, 'استعادة'))) return;
    await profiles.restore(body); applyLook(); toast('تمت الاستعادة'); redraw(); };
  if ($('s-legacy')) $('s-legacy').onclick = async () => { if (await confirmSheet('نسخ التقدّم', 'يُنسخ تقدّم النسخة الحالية إلى ملفك ويستبدل تقدّمك هنا. النسخة الحالية لا تتأثر.', 'انسخ')) { await profiles.importLegacy(); toast('تم النسخ'); redraw(); } };
  $('s-wipe').onclick = async () => { if (await confirmSheet('مسح تقدّمي', 'يُحذف تقدّم الحفظ والقراءة والإحصائيات من ملفك. الإعدادات تبقى. لا يمكن التراجع.', 'امسح', true)) { await profiles.wipe(); toast('مُسح التقدّم'); redraw(); } };
  $('s-switch').onclick = async () => { await profiles.leave(); nav('boot'); };
  $('s-add').onclick = async () => { if (await createProfile(false)) { applyLook(); nav('home', { first: true }); } };
  $('s-del').onclick = async () => { if (!(await confirmSheet('حذف الملف', `يُحذف ملف «${esc(me.name)}» وكل بياناته من هذا الجهاز نهائياً. احفظ نسخة احتياطية أولاً إن أردت.`, 'احذف نهائياً', true))) return;
    if (!(await unlock(me, true))) return document.getElementById('flow')?.remove(); await profiles.remove(me); nav('boot'); };
}
