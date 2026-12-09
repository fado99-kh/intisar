// الإعداد الأول، إضافة فرد، واختيار المستخدم/القفل.
import { $, esc, h, MARK, pinPad, toast } from './ui.js';
import { profiles } from './profile.js';
import { applyLook, swatches, wireSwatches } from './theme.js';

const flow = () => { let f = $('flow'); if (!f) { f = h('<div class="flow" id="flow"><div class="steps"></div><div id="flow-body" style="display:grid"></div><div id="flow-foot" style="display:grid;gap:.6rem"></div></div>'); $('app').append(f); } return f; };
const endFlow = () => { const f = $('flow'); if (!f) return; f.style.transition = 'opacity .3s'; f.style.opacity = 0; setTimeout(() => f.remove(), 300); };
function show(k, n, html, foot = '', back) { const f = flow(); f.querySelector('.steps').innerHTML = n ? Array.from({ length: n }, (_, i) => `<i class="${i === k ? 'on' : ''}"></i>`).join('') : '';
  $('flow-body').innerHTML = `<div class="step${back ? ' back' : ''}">${html}</div>`; $('flow-foot').innerHTML = foot; return $('flow-body').firstChild; }

/** معالج إنشاء ملف. first = أول استخدام على الجهاز (ترحيب). يعيد الملف أو null إن أُلغي. */
export async function createProfile(first) {
  const needFamily = !(await profiles.familyOk()), n = 3 + (needFamily ? 1 : 0); let k = 0, name = '';
  if (first) { show(-1, 0, `${MARK}<h2>أهلاً بك في انتصار</h2><p>رفيق القرآن لعائلتنا: قراءة، استماع، حفظ، وأذكار. نجهّز ملفك في دقيقة.</p>`, '<button class="btn gold wide" id="f-next">ابدأ</button>'); await new Promise(r => $('f-next').onclick = r); }
  // الاسم
  const ok = await new Promise(res => { show(k, n, `<h2>ما الاسم الذي نرحّب بك به؟</h2><p>يظهر في التحية ويمكن تغييره لاحقاً.</p><input class="field" id="f-name" maxlength="24" autocomplete="off" enterkeyhint="done" placeholder="الاسم">`, `<button class="btn gold wide" id="f-next" disabled>التالي</button>${first ? '' : '<button class="btn line wide" id="f-cancel">إلغاء</button>'}`);
    const f = $('f-name'); f.oninput = () => { $('f-next').disabled = !f.value.trim(); }; f.onkeydown = e => { if (e.key === 'Enter' && f.value.trim()) $('f-next').click(); };
    $('f-next').onclick = () => { name = f.value.trim(); f.blur(); res(true); }; if ($('f-cancel')) $('f-cancel').onclick = () => res(false); });
  if (!ok) { endFlow(); return null; }
  k++;
  if (needFamily) { const el = show(k++, n, `<h2>رمز العائلة</h2><p>يُكتب مرة واحدة على هذا الجهاز.</p><div id="f-pad"></div>`); await pinPad(el.querySelector('#f-pad'), c => profiles.checkFamily(c)); }
  // الرمز الشخصي: اختيار ثم تأكيد
  let pin;
  for (;;) { let el = show(k, n, `<h2>اختر رمزك الشخصي</h2><p>ستة أرقام. يُطلب عند تبديل المستخدم أو إن فعّلت القفل، لا عند كل فتح.</p><div id="f-pad"></div>`); pin = await pinPad(el.querySelector('#f-pad'), async () => true);
    el = show(k, n, `<h2>أعد كتابة الرمز</h2><p>للتأكد أنك تتذكره.</p><div id="f-pad"></div>`, '<button class="btn line wide" id="f-redo">اختيار رمز آخر</button>');
    const same = await Promise.race([pinPad(el.querySelector('#f-pad'), async p => p === pin).then(() => true), new Promise(r => $('f-redo').onclick = () => r(false))]); if (same) break; }
  k++;
  const p = await profiles.create(name, pin, { mode: 'dark', theme: 'emerald' });
  // المظهر (اختياري)
  const el = show(k, n, `<h2>اختر المظهر</h2><p>جرّب الألوان. يمكنك تغييرها متى شئت من الإعدادات.</p><div class="swatches" id="f-sw" style="padding:0;width:100%">${swatches()}</div>`, '<button class="btn gold wide" id="f-next">تمام</button>');
  wireSwatches(el.querySelector('#f-sw')); await new Promise(r => $('f-next').onclick = r);
  // تقدّم النسخة الحالية على هذا الجهاز
  if (profiles.legacy() && first) { show(-1, 0, `<h2>وجدنا تقدّماً سابقاً على هذا الجهاز</h2><p>جلسات التسميع وآخر موضع قراءة من النسخة الحالية. ننسخها إلى ملفك؟ النسخة الحالية لا تتأثر.</p>`, '<button class="btn gold wide" id="f-yes">انسخها إلى ملفي</button><button class="btn line wide" id="f-no">ابدأ من جديد</button>');
    if (await new Promise(r => { $('f-yes').onclick = () => r(true); $('f-no').onclick = () => r(false); })) await profiles.importLegacy(); }
  show(-1, 0, `<svg class="check" viewBox="0 0 60 60"><circle pathLength="1" cx="30" cy="30" r="27"/><path pathLength="1" d="M18 31l8 8 16-17"/></svg><h2>أهلاً، ${esc(name)}</h2><p>ملفك جاهز.</p>`); await new Promise(r => setTimeout(r, 1300));
  endFlow(); return p;
}

/** اختيار المستخدم ثم رمزه. يعيد عند الدخول. */
export async function pickProfile() {
  for (;;) {
    const el = show(-1, 0, `${MARK}<h2>من يستخدم انتصار؟</h2><div class="people">${profiles.list.map(p => `<button class="card row press" data-p="${p.id}"><span class="avatar">${esc([...p.name][0])}</span><b>${esc(p.name)}</b></button>`).join('')}</div>`, '<button class="btn line wide" id="f-add">إضافة فرد جديد</button>');
    const choice = await new Promise(r => { el.querySelector('.people').onclick = e => { const b = e.target.closest('[data-p]'); if (b) r(b.dataset.p); }; $('f-add').onclick = () => r('+'); });
    if (choice === '+') { if (await createProfile(false)) return; continue; }
    const p = profiles.list.find(x => x.id === choice);
    if (await unlock(p, true)) { await profiles.enter(p); applyLook(); endFlow(); return; }
  }
}
/** شاشة رمز ملف. back=true يضيف زر رجوع (يعيد false). */
export async function unlock(p, back) {
  const el = show(-1, 0, `<span class="avatar big">${esc([...p.name][0])}</span><h2>${esc(p.name)}</h2><p>اكتب رمزك الشخصي</p><div id="f-pad"></div>`, back ? '<button class="btn line wide" id="f-back">رجوع</button>' : '');
  const ok = await Promise.race([pinPad(el.querySelector('#f-pad'), pin => profiles.verify(p, pin)).then(() => true), new Promise(r => { if ($('f-back')) $('f-back').onclick = () => r(false); })]);
  if (ok && !back) endFlow(); return ok;
}
/** طلب رمز جديد مرتين (لتغيير الرمز). يعيد الرمز أو null. */
export async function askNewPin() {
  let el = show(-1, 0, `<h2>الرمز الجديد</h2><p>ستة أرقام.</p><div id="f-pad"></div>`, '<button class="btn line wide" id="f-back">إلغاء</button>');
  const pin = await Promise.race([pinPad(el.querySelector('#f-pad'), async () => true), new Promise(r => $('f-back').onclick = () => r(null))]); if (!pin) { endFlow(); return null; }
  el = show(-1, 0, `<h2>أعد كتابة الرمز</h2><div id="f-pad"></div>`, '<button class="btn line wide" id="f-back">إلغاء</button>');
  const ok = await Promise.race([pinPad(el.querySelector('#f-pad'), async p => p === pin).then(() => true), new Promise(r => $('f-back').onclick = () => r(false))]); endFlow(); return ok ? pin : null;
}
