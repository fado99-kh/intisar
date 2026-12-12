// أدوات الواجهة المشتركة: عناصر، أرقام عربية، انتقالات، لوحة سفلية، إشعار، لوحة أرقام.
export const $ = i => document.getElementById(i), root = document.documentElement, app = () => $('app');
// الأرقام: عربية (١٢٣) أو إنجليزية (123) حسب إعداد المستخدم. الأشهر الميلادية بالإنجليزية مع الأرقام الإنجليزية.
export const NUM = { latn: false };
const AR_D = /[٠-٩٪]/g, toLatn = s => s.replace(AR_D, c => c === '٪' ? '%' : String(c.charCodeAt(0) - 0x660));
/** أرقام الآيات داخل نص القرآن: عربية دائماً مهما كان الإعداد */
export const arQ = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const QURAN = '.page, .quran, .ayah, .e, .ad-text';
export const ar = n => NUM.latn ? toLatn(String(n)) : String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
/** تاريخ ميلادي منسّق: بالعربية كاملاً، أو بأرقام وأشهر إنجليزية مع إبقاء أيام الأسبوع بالعربية. */
export const gdate = (d, o) => { if (!NUM.latn) return new Intl.DateTimeFormat('ar-u-nu-arab', o).format(d);
  const en = o.month ? new Intl.DateTimeFormat('en-US', { month: o.month, timeZone: o.timeZone }).format(d) : '';
  return '⁨' + new Intl.DateTimeFormat('ar-u-nu-latn', o).formatToParts(d).map(p => p.type === 'month' && o.month !== 'numeric' && o.month !== '2-digit' ? en : p.value).join('') + '⁩'; };      // عزل الاتجاه كي لا يختلط ترتيب العربي والإنجليزي
export const nu = () => NUM.latn ? 'latn' : 'arab';
// يحوّل أي رقم عربي مكتوب مباشرة في القوالب إلى إنجليزي ما دام الإعداد مفعّلاً
const fixNode = n => { if (n.nodeType === 3) { if (n.parentElement?.closest(QURAN)) return; if (AR_D.test(n.data)) { AR_D.lastIndex = 0; n.data = toLatn(n.data); } AR_D.lastIndex = 0; return; }
  if (n.nodeType !== 1 || n.closest?.(QURAN)) return; for (const a of ['aria-label', 'placeholder', 'title']) { const v = n.getAttribute?.(a); if (v && /[٠-٩]/.test(v)) n.setAttribute(a, toLatn(v)); }
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) if (/[٠-٩٪]/.test(t.data) && !t.parentElement?.closest(QURAN)) t.data = toLatn(t.data); };
const mo = new MutationObserver(list => { if (!NUM.latn) return; for (const m of list) { if (m.type === 'characterData') fixNode(m.target); else m.addedNodes.forEach(fixNode); } });
export function setDigits(latn) { NUM.latn = !!latn; document.documentElement.dataset.digits = latn ? 'latn' : 'arab'; mo.disconnect(); if (latn) { fixNode(document.body); mo.observe(document.body, { childList: true, subtree: true, characterData: true }); } }
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const vt = fn => document.startViewTransition && !root.classList.contains('calm') ? document.startViewTransition(fn) : (fn(), null);
export const raf2 = fn => requestAnimationFrame(() => requestAnimationFrame(fn));
/** دخول متتابع لأبناء العنصر، مرة واحدة */
export const stagger = el => { el.classList.add('stagger'); [...el.children].forEach((c, i) => c.style.setProperty('--i', i)); raf2(() => { el.classList.add('go'); setTimeout(() => el.classList.remove('stagger', 'go'), 500 + el.children.length * 55); }); };
export const MARK = '<svg class="mark" viewBox="-60 -60 120 120" aria-hidden="true"><path class="s1" pathLength="1" d="M-38-38h76v76h-76z"/><path class="s2" pathLength="1" d="M0-53.7 53.7 0 0 53.7-53.7 0z"/><circle class="s3" pathLength="1" r="24"/><circle class="core" r="6"/></svg>';

let toastT;
export const toast = msg => { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800); };

/** سجل التنقل: كل قسم مفتوح وكل لوحة لها خطوة في سجل المتصفح، فسحب الرجوع في الآيفون وزر الرجوع في أندرويد
 *  يرجعان خطوة واحدة. كان التطبيق يضيف خطوة واحدة عند الإقلاع والشعار ما زال ظاهراً، فيعرض الآيفون صورة الشعار عند السحب. */
export const hist = { marks: [], ignore: 0, queue: [], backs: 0, onPop: null,
  has(m) { return this.marks.includes(m); },
  push(m) { this.marks.push(m); const st = { m: this.marks.slice() }; if (this.ignore || this.backs) this.queue.push(st); else history.pushState(st, ''); },
  drop(m) { if (this.marks[this.marks.length - 1] !== m) return; this.marks.pop(); if (this.queue.length) { this.queue.pop(); return; }
    if (!this.backs++) setTimeout(() => { const n = this.backs; this.backs = 0; this.ignore++; history.go(-n); });   // رجعة واحدة لعدة خطوات (رجعتان متتاليتان قد تُدمجان)
  },
  reset() { this.marks = []; this.ignore = 0; this.queue = []; this.backs = 0; try { history.replaceState(null, ''); } catch { /* */ } } };
addEventListener('popstate', () => {
  if (hist.ignore) { if (--hist.ignore === 0) { const q = hist.queue; hist.queue = []; for (const st of q) history.pushState(st, ''); } return; }
  const now = history.state?.m || [], gone = hist.marks.slice(now.length); hist.marks = now.slice();
  for (const m of gone.reverse()) hist.onPop?.(m);
});

/** لوحة سفلية. تعيد وعداً يُحل عند الإغلاق بالقيمة الممرَّرة لـclose. */
let sheetDone, dragWired = false;
/** سحب اللوحة لتحت يغلقها (من أعلاها، أو من أي مكان إن كان محتواها في أوله)، وإلا ترجع لمكانها */
function wireDrag(s) { if (dragWired) return; dragWired = true; let y0 = 0, x0 = 0, t0 = 0, dy = 0, on = false, decided = false;
  s.addEventListener('touchstart', e => { if (e.touches.length !== 1 || e.target.closest('input[type=range], textarea')) return; y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = performance.now(); dy = 0; decided = false; on = s.scrollTop <= 0 || !!e.target.closest('.grab'); }, { passive: true });
  s.addEventListener('touchmove', e => { if (!on) return; const d = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
    if (!decided) { if (Math.abs(d) < 6 && Math.abs(dx) < 6) return; decided = true; if (d <= 0 || Math.abs(dx) > Math.abs(d)) { on = false; return; } }
    e.preventDefault(); dy = Math.max(0, d); s.style.transition = 'none'; s.style.transform = `translateY(${dy}px)`; }, { passive: false });
  const end = () => { if (!on) return; on = false; const v = dy / Math.max(1, performance.now() - t0); s.style.transition = ''; s.style.transform = '';
    if (dy > Math.min(140, s.offsetHeight * .28) || (dy > 30 && v > .55)) sheetDone?.(); };
  s.addEventListener('touchend', end); s.addEventListener('touchcancel', end); }
export const closeSheet = () => sheetDone?.();
export const sheet = (html, wire) => new Promise(res => {
  const swap = !!sheetDone; sheetDone?.(true); const s = $('sheet'); wireDrag(s); s.style.transform = ''; s.innerHTML = '<div class="grab"></div>' + html; s.scrollTop = 0;
  if (!swap || !hist.has('s')) hist.push('s');
  const close = (v, keep) => { if (sheetDone !== done) return; sheetDone = null; if (keep !== true) { hist.drop('s'); app().classList.remove('sheet-open'); } res(v); }, done = k => close(undefined, k);
  sheetDone = done; $('scrim').onclick = () => done(); wire?.(s, close); raf2(() => { if (sheetDone === done) app().classList.add('sheet-open'); });   // لا تفتحها إن أُغلقت قبل أول إطار
});
export const confirmSheet = (title, text, yes, danger) => sheet(`<h3>${title}</h3><p class="muted">${text}</p><div class="stack"><button class="btn ${danger ? 'danger' : 'gold'} wide" data-y>${yes}</button><button class="btn line wide" data-n>إلغاء</button></div>`,
  (s, close) => { s.querySelector('[data-y]').onclick = () => close(true); s.querySelector('[data-n]').onclick = () => close(false); });
export const promptSheet = (title, text, { value = '', type = 'text', ok = 'حفظ', optional = false } = {}) => sheet(`<h3>${title}</h3><p class="muted">${text}</p><div class="stack"><input class="field" type="${type}" value="${esc(value)}" maxlength="40" autocomplete="off"><button class="btn gold wide" data-y>${ok}</button><button class="btn line wide" data-n>إلغاء</button></div>`,
  (s, close) => { const f = s.querySelector('input'); s.querySelector('[data-y]').onclick = () => { if (f.value.trim() || optional) close(f.value.trim()); else f.focus(); }; s.querySelector('[data-n]').onclick = () => close(null); f.onkeydown = e => { if (e.key === 'Enter') s.querySelector('[data-y]').click(); }; });

/** لوحة أرقام بستة خانات داخل عنصر. check(pin) ← true يقبل. تعيد وعداً بالرمز المقبول. */
export const pinPad = (host, check) => new Promise(res => {
  let pin = '', busy = false; host.innerHTML = '<div class="dots"></div><div class="pad"></div>';
  const dots = host.firstChild, pad = host.lastChild, draw = () => { dots.innerHTML = Array.from({ length: 6 }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join(''); };
  pad.innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(k => k ? `<button data-k="${k}" class="${k === '⌫' ? 'ghost' : ''}" aria-label="${k === '⌫' ? 'مسح' : k}">${k === '⌫' ? '⌫' : ar(k)}</button>` : '<span></span>').join('');
  pad.onclick = async e => { const k = e.target.closest('button')?.dataset.k; if (!k || busy) return; if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k; draw();
    if (pin.length === 6) { busy = true; if (await check(pin)) res(pin); else { dots.classList.add('bad'); setTimeout(() => { dots.classList.remove('bad'); pin = ''; busy = false; draw(); }, 340); } } };
  draw();
});
