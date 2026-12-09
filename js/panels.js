// الشاشات الجانبية: الفهرس، تقدّمي، الإعدادات
import { store, dayKey } from './store.js';
import { ar, esc, nAyat, nWords, nTimes, mistakesHTML, rangeLabel, verseLabel, ayahHTML } from './app.js';

const $ = id => document.getElementById(id);
const norm = s => s.replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^ال/, '').trim();
const DAYS = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
const fmtDate = t => { const d = new Date(t), k = dayKey(d), y = new Date(); y.setDate(y.getDate() - 1); const hm = `${ar(d.getHours())}:${ar(String(d.getMinutes()).padStart(2, '0'))}`;
  return (k === dayKey() ? 'اليوم' : k === dayKey(y) ? 'أمس' : `${ar(d.getDate())}/${ar(d.getMonth() + 1)}`) + ' ' + hm; };
const mins = s => s < 60 ? 'أقل من دقيقة' : `${ar(Math.round(s / 60))} دقيقة`;

export function initPanels(c) {
  const { app } = c, Q = app.Q;
  const tabs = (wrapId, draw) => { const w = $(wrapId); w.onclick = e => { const b = e.target.closest('.tab'); if (!b) return; w.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t === b)); draw(b.dataset.tab); }; return () => w.querySelector('.tab.on').dataset.tab; };

  /* ---------- الفهرس ---------- */
  const navBody = $('nav-body');
  function drawNav(tab) {
    $('nav-search-wrap').hidden = tab !== 'suras';
    if (tab === 'suras') {
      const q = norm($('nav-search').value), cur = Q.suraOfPage(app.page);
      const list = Q.suras.filter(s => !q || norm(s.name).includes(q) || String(s.n) === q.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
      navBody.innerHTML = list.length ? list.map(s => `<button class="row${s.n === cur ? ' on' : ''}" data-page="${s.page}" data-sura="${s.n}"><span class="num">${ar(s.n)}</span><span class="grow"><span class="title">سورة ${s.name}</span><br><span class="meta">${s.type === 'Meccan' ? 'مكية' : 'مدنية'}، ${nAyat(s.ayahs)}</span></span><span class="end">ص ${ar(s.page)}</span></button>`).join('') : '<p class="empty">لا توجد سورة بهذا الاسم</p>';
      navBody.querySelector('.row.on')?.scrollIntoView({ block: 'center' });
    } else if (tab === 'juz') {
      const cur = Q.juzOfFlat(Q.pageFirst[app.page - 1]);
      navBody.innerHTML = '<div class="grid-juz">' + Q.m.juz.map((f, i) => `<button data-page="${Q.flatPage[f]}" style="${i + 1 === cur ? 'background:var(--violet);color:#fff' : ''}">${ar(i + 1)}</button>`).join('') + '</div>';
    } else {
      navBody.innerHTML = `<div class="page-jump"><p class="lead">اكتبي رقم الصفحة (١ – ٦٠٤)</p><input id="page-input" type="number" inputmode="numeric" min="1" max="604" value="${app.page}"><button class="btn btn-primary" id="page-go">اذهبي إلى الصفحة</button></div>`;
      const go = () => { const p = +$('page-input').value; if (p >= 1 && p <= 604) { c.closeOverlay('nav'); c.goto(p); } else c.toast('رقم الصفحة بين ١ و٦٠٤'); };
      $('page-go').onclick = go; $('page-input').onkeydown = e => { if (e.key === 'Enter') go(); };
    }
  }
  const navTab = tabs('nav-tabs', drawNav);
  $('nav-search').oninput = () => drawNav('suras');
  navBody.onclick = e => { const b = e.target.closest('[data-page]'); if (!b) return; c.closeOverlay('nav'); const p = +b.dataset.page; if (b.dataset.sura) { const g = Q.verseWord[Q.suraVerse[+b.dataset.sura]]; if (!app.session) app.cursor = g; c.gotoWord(g); } else c.goto(p); c.paint(); };
  $('btn-nav').onclick = () => { if (app.session?.live) return c.toast('أوقفي التسميع أولاً'); $('nav-search').value = ''; c.openOverlay('nav'); drawNav(navTab()); };
  $('voice-search').onclick = () => { c.closeOverlay('nav'); setTimeout(c.voiceSearch, 250); };

  /* ---------- تقدّمي ---------- */
  const dashBody = $('dash-body');
  function drawDash(tab) {
    const d = store.data;
    if (tab === 'today') {
      const t = store.today(), goal = d.goal.n, pct = Math.min(100, Math.round(100 * t.ayahs / goal)), streak = store.streak(), tot = store.totals(), today = dayKey();
      dashBody.innerHTML = `
        <div class="card goal"><div class="ring" style="--p:${pct}"><div><b>${ar(t.ayahs)}</b><small>من ${ar(goal)} آيات</small></div></div>
          <div><h3>${pct >= 100 ? 'أتممتِ وِرد اليوم' : t.ayahs ? 'وِرد اليوم' : 'لم تبدئي وِرد اليوم بعد'}</h3><p>${t.ayahs ? `سمّعتِ ${nAyat(t.ayahs)} في ${mins(t.seconds)}` : 'افتحي المصحف واضغطي الميكروفون'}</p></div></div>
        <div class="card"><div class="streak-line"><b>${ar(streak)}</b><span>${streak === 1 ? 'يوم متواصل' : streak === 2 ? 'يومان متواصلان' : 'أيام متواصلة'}</span></div>
          <div class="week">${store.week().map(w => `<span class="day${w.done ? ' done' : ''}${dayKey(w.date) === today ? ' today' : ''}">${DAYS[w.date.getDay()]}</span>`).join('')}</div></div>
        <div class="card"><div class="stats"><div class="stat"><b>${ar(tot.sessions)}</b><span>جلسة</span></div><div class="stat"><b>${ar(tot.words)}</b><span>كلمة سُمّعت</span></div><div class="stat"><b>${ar(Math.round(tot.seconds / 60))}</b><span>دقيقة</span></div></div></div>
        <div class="card"><div class="field" style="margin:0"><p>الهدف اليومي</p><div class="stepper"><button data-goal="-1" aria-label="أقل">−</button><b>${nAyat(goal)}</b><button data-goal="1" aria-label="أكثر">+</button></div></div></div>`;
    } else if (tab === 'sessions') {
      const list = d.sessions.slice(-60).reverse();
      dashBody.innerHTML = list.length ? list.map(s => { const bad = s.wrong + s.missed + s.extra; return `<button class="row" data-session="${s.t}"><span class="num" style="${bad ? '' : 'background:#E3F2EA;color:var(--ok)'}">${ar(s.accuracy)}٪</span><span class="grow"><span class="title">${rangeLabel(s.lo, s.hi)}</span><br><span class="meta">${fmtDate(s.t)}، ${nWords(s.recited)}${s.hidden ? '، من الحفظ' : ''}</span></span><span class="end">${bad ? `${ar(bad)} خطأ` : 'بلا خطأ'}</span></button>`; }).join('') : '<p class="empty">لا جلسات بعد. كل تسميع تنهينه يُحفظ هنا مع أخطائه.</p>';
    } else if (tab === 'mistakes') {
      const list = store.topMistakes(40);
      dashBody.innerHTML = list.length ? '<p class="section-title">الكلمات التي تكرّر فيها الخطأ، الأكثر أولاً</p>' + list.map(m => { const vi = Q.wordVerse[m.g]; return `<div class="mistake"><p class="ayah">${ayahHTML(vi, { [m.g]: 'wrong' })}</p><p class="note">${verseLabel(vi)}: أخطأتِ في «${Q.text[Q.wordFlat[m.g]]}» <b>${nTimes(m.c)}</b></p><div class="btn-row" style="margin-top:8px"><button class="btn btn-quiet" data-go="${m.g}">اذهبي للآية</button><button class="btn btn-quiet" data-forget="${m.g}">أتقنتُها، احذفيها</button></div></div>`; }).join('') : '<p class="empty">لا أخطاء مسجّلة. المواضع التي تخطئين فيها تظهر هنا وتُظلَّل في المصحف.</p>';
    } else {
      const list = store.hifz(Q);
      dashBody.innerHTML = list.length ? '<p class="section-title">ما سمّعتِه من حفظكِ (والآيات مخفية)</p>' + list.map(h => { const pct = Math.round(100 * h.ok / h.total); return `<button class="row" data-page="${Q.suras[h.s - 1].page}"><span class="num">${ar(h.s)}</span><span class="grow"><span class="title">سورة ${Q.suras[h.s - 1].name}</span><div class="bar-track"><div class="bar-fill${h.bad ? ' weak' : ''}" style="width:${Math.max(3, pct)}%"></div></div><span class="meta">${ar(pct)}٪ متقَن${h.bad ? `، ${nWords(h.bad)} تحتاج مراجعة` : ''}</span></span></button>`; }).join('') : '<p class="empty">أخفي الآيات ثم سمّعي من حفظكِ، وسيظهر هنا ما أتقنتِه من كل سورة.</p>';
    }
  }
  const dashTab = tabs('dash-tabs', drawDash);
  $('btn-dash').onclick = () => { if (app.session?.live) return c.toast('أوقفي التسميع أولاً'); c.openOverlay('dash'); drawDash(dashTab()); };
  dashBody.onclick = e => {
    const t = e.target, g = t.closest('[data-goal]'), s = t.closest('[data-session]'), go = t.closest('[data-go]'), fg = t.closest('[data-forget]'), pg = t.closest('[data-page]');
    if (g) { const steps = [3, 5, 10, 15, 20, 30, 50, 100], i = steps.indexOf(store.data.goal.n); store.data.goal.n = steps[Math.max(0, Math.min(steps.length - 1, (i < 0 ? 2 : i) + +g.dataset.goal))]; store.save(); drawDash('today'); }
    else if (s) { const rec = store.data.sessions.find(x => x.t === +s.dataset.session); if (!rec) return;
      const body = c.openSheet(`<h3>${rangeLabel(rec.lo, rec.hi)}</h3><p class="lead">${fmtDate(rec.t)}، ${nWords(rec.recited)}، الدقة ${ar(rec.accuracy)}٪</p>
        <div class="stats" style="grid-template-columns:repeat(4,1fr)"><div class="stat s-ok"><b>${ar(rec.ok)}</b><span>صحيحة</span></div><div class="stat s-wrong"><b>${ar(rec.wrong)}</b><span>مختلفة</span></div><div class="stat s-missed"><b>${ar(rec.missed)}</b><span>ناقصة</span></div><div class="stat s-wrong"><b>${ar(rec.extra)}</b><span>زائدة</span></div></div>
        <div style="margin-top:12px">${mistakesHTML(store.sessionMistakes(rec), rec.extras.map(([at, heard]) => ({ at, heard }))) || '<p class="empty">جلسة بلا أخطاء</p>'}</div>
        <div class="btn-row"><button class="btn btn-quiet" id="ss-go">اذهبي للموضع</button><button class="btn btn-primary" id="ss-ok">إغلاق</button></div>`);
      body.querySelector('#ss-ok').onclick = c.closeSheet; body.querySelector('#ss-go').onclick = () => { c.closeSheet(); c.closeOverlay('dash'); app.cursor = Q.verseWord[Q.wordVerse[rec.lo]]; c.gotoWord(rec.lo); c.paint(); }; }
    else if (go) { c.closeOverlay('dash'); const g0 = +go.dataset.go; app.cursor = Q.verseWord[Q.wordVerse[g0]]; c.gotoWord(g0); c.paint(); }
    else if (fg) { store.removeHistoryMistake(+fg.dataset.forget); drawDash('mistakes'); c.paint(); }
    else if (pg) { c.closeOverlay('dash'); c.goto(+pg.dataset.page); }
  };

  /* ---------- الإعدادات ---------- */
  const setBody = $('settings-body');
  function drawSettings() {
    const S = store.data.settings, sw = (id, title, meta, on) => `<button class="switch" data-sw="${id}" role="switch" aria-checked="${on}"><span class="grow"><span class="title">${title}</span><br><span class="meta">${meta}</span></span><i></i></button>`;
    setBody.innerHTML = `
      <div class="card"><div class="field"><p>طريقة عرض المصحف</p><div class="seg"><button data-layout="page" class="${S.layout === 'page' ? 'on' : ''}">صفحة المصحف</button><button data-layout="flow" class="${S.layout === 'flow' ? 'on' : ''}">خط كبير</button></div></div>
        ${S.layout === 'flow' ? `<div class="field" style="margin:0"><p>حجم الخط</p><div class="stepper"><button data-size="-2" aria-label="أصغر">−</button><b style="font-family:Hafs;font-size:${S.size}px;line-height:1.6">بِسۡمِ ٱللَّهِ</b><button data-size="2" aria-label="أكبر">+</button></div></div>` : '<p class="lead" style="margin:0">الصفحة مطابقة لمصحف المدينة: ١٥ سطراً و٦٠٤ صفحات.</p>'}</div>
      <div class="card">${sw('heat', 'تظليل مواضع الأخطاء السابقة', 'تُلوَّن في المصحف الكلمات التي أخطأتِ فيها من قبل', S.heat)}${sw('hide', 'إخفاء الآيات للتسميع من الحفظ', 'تنكشف كل كلمة حين تقرئينها صحيحة', S.hide)}</div>
      <div class="card"><div class="stack"><button class="btn btn-quiet" id="st-pin">${S.pin ? 'تغيير رمز الدخول' : 'ضعي رمز دخول للتطبيق'}</button>${S.pin ? '<button class="btn btn-quiet" id="st-nopin">إلغاء رمز الدخول</button>' : ''}
        ${S.test ? '<button class="btn btn-quiet" id="st-file">تجربة بملف صوتي</button>' : ''}<button class="btn btn-danger" id="st-wipe">مسح كل التقدّم المسجّل</button></div></div>
      <p class="credit"><b>خصوصيتكِ:</b> صوتكِ يُحلَّل داخل هذا الجهاز ولا يُرسل إلى أي مكان، والتقدّم محفوظ على الجهاز فقط. التعرّف يعمل دون إنترنت بعد أول فتح.<br>
        <b>المصادر:</b> نص المصحف وترتيب صفحاته وتوقيت التلاوات من Quran Foundation (Quran.com). التلاوات من QuranicAudio.com بأصوات قرّائها، للاستعمال الشخصي غير التجاري. خط المصحف: KFGQPC Uthmanic Script HAFS من مجمع الملك فهد لطباعة المصحف الشريف. نموذج التعرّف: quran-asr-small (ترخيص MIT). تطبيق عائلي غير تجاري.</p>`;
  }
  $('btn-settings').onclick = () => { if (app.session?.live) return c.toast('أوقفي التسميع أولاً'); c.openOverlay('settings'); drawSettings(); };
  setBody.onclick = async e => {
    const S = store.data.settings, t = e.target, sw = t.closest('[data-sw]'), ly = t.closest('[data-layout]'), sz = t.closest('[data-size]');
    if (sw) { S[sw.dataset.sw] = !S[sw.dataset.sw]; sw.setAttribute('aria-checked', S[sw.dataset.sw]); store.save(); c.paint(); c.updateDock(); if (!app.session) c.idleStatus(); }
    else if (ly) { S.layout = ly.dataset.layout; store.save(); drawSettings(); c.renderPage(0); }
    else if (sz) { S.size = Math.max(22, Math.min(48, S.size + +sz.dataset.size)); store.save(); drawSettings(); c.renderPage(0); }
    else if (t.id === 'st-pin') { await c.setPin(); drawSettings(); }
    else if (t.id === 'st-nopin') { S.pin = null; store.save(); drawSettings(); c.toast('أُلغي رمز الدخول'); }
    else if (t.id === 'st-file') { c.closeOverlay('settings'); $('file-input').click(); }
    else if (t.id === 'st-wipe') { const body = c.openSheet('<h3>مسح كل التقدّم؟</h3><p class="lead">تُحذف الجلسات وسجل الأخطاء ونِسب الحفظ والأيام المتواصلة من هذا الجهاز، ولا يمكن استرجاعها.</p><div class="btn-row"><button class="btn btn-quiet" id="w-no">إلغاء</button><button class="btn btn-danger" id="w-yes">امسحي التقدّم</button></div>');
      body.querySelector('#w-no').onclick = c.closeSheet; body.querySelector('#w-yes').onclick = () => { store.wipe(); c.closeSheet(); c.paint(); c.toast('مُسح التقدّم'); }; }
  };
}
