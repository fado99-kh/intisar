// المطابقة: تطبيع النص العربي + محاذاة الكلمات المسموعة مع كلمات الآيات المتوقعة.
// ملف مستقل بلا اعتماد على المتصفح، يُختبر من Node أيضاً.

export function normalize(text) {
  return text
    .replace(/ٰ/g, 'ا')                              // الألف الخنجرية
    .replace(/[ً-ٟۖ-ۭـ]/g, '')   // التشكيل وعلامات الوقف والتطويل
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ء/g, '')
    .replace(/[^ء-ي\s]/g, ' ')                  // أي شيء غير الحروف العربية
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokens(text) {
  const n = normalize(text);
  return n ? n.split(' ') : [];
}

function editDistance(a, b) {
  if (a === b) return 0;
  let prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// تشابه بين 0 و1
export function similarity(a, b) {
  if (a === b) return 1;
  const m = Math.max(a.length, b.length);
  return m ? 1 - editDistance(a, b) / m : 1;
}

const OK_SIM = 0.72;       // فوقها تعتبر الكلمة صحيحة (فروق رسم بسيطة)
const COST_EXTRA = 1.2;    // كلمة مسموعة زائدة
const COST_MISSED = 1.0;   // كلمة متوقعة لم تُسمع
const COST_WRONG = 1.0;
const COST_REPEAT = 0.3;   // رجوع وإعادة كلمات قُرئت للتوّ
const REPEAT_MAX = 12;     // أقصى عدد كلمات يُرجَع بها داخل الدفعة الواحدة
const BACK_PENALTY = 0.3;  // مطابقة كلمة سبق قراءتها (إعادة): نفضّل التقدّم للأمام عند التساوي    // كلمة مختلفة

function wordCost(h, w) {
  return similarity(h, w) >= OK_SIM ? 0 : COST_WRONG + (1 - similarity(h, w)) * 0.1;
}

/**
 * يحاذي الكلمات المسموعة hyp مع المتوقعة expected (مفاتيح مطبّعة بلا مسافات).
 * freeUntil: عدد الكلمات في بداية النافذة التي يجوز تخطيها مجاناً (كلمات قُرئت سابقاً وأعادتها القارئة).
 * يرجع: { ops:[{j, type:'ok'|'wrong'|'missed', heard}], end, matched, extras, quality }
 *   end = عدد كلمات النافذة التي غطّتها القراءة (ما بعدها لم يُقرأ بعد).
 */
// كلمة قبل وقفة النَّفَس: حرفها الأخير الساكن خافت ويسمعه النموذج خطأً أو لا يسمعه (قيس: «نوم» في آية الكرسي تُسمع «نور/نوع» عند 4 قرّاء من 12).
// نقبلها إن لم تختلف عن المتوقعة إلا في الحرف الأخير (تبديله أو سقوطه أو زيادة حرف بعده).
export function tailMatch(h, w) {
  // حرف واحد بقي من كلمة تنتهي بمدّ وهمزة («شاء» سُمعت «ش» عند عبد الباسط قبل الوقف)
  if (h.length === 1) return w.length === 3 && w[0] === h && WEAK.has(w[1]) && WEAK.has(w[2]);
  if (w.length < 2) return false;
  if (h.length === w.length) return h.slice(0, -1) === w.slice(0, -1);
  if (h === w.slice(0, -1) || w === h.slice(0, -1)) return true;
  // سقوط حرفين ليّنين من الآخر (مثل «بما شاء» تُسمع «بماش»: المدّ والهمزة يخفتان عند الوقف)
  return h.length >= 3 && w.length - h.length === 2 && w.startsWith(h) && WEAK.has(w[w.length - 1]) && WEAK.has(w[w.length - 2]);
}
const WEAK = new Set('اءويه');

/** soft: فهارس كلمات hyp التي جاءت آخر مقطع قبل وقفة (تُطابَق بتسامح في حرفها الأخير). */
export function alignWords(hyp, expected, freeUntil = 0, soft = null) {
  // تأتأة مدموجة: «شيشيء» = بداية الكلمة ثم الكلمة كاملة (النموذج يلصق الإعادة السريعة بالكلمة)
  const stutter = (h, w) => h.length > w.length && w.length >= 2 && h.endsWith(w) && w.startsWith(h.slice(0, h.length - w.length));
  const isOk = (i, j) => similarity(hyp[i], expected[j]) >= OK_SIM || stutter(hyp[i], expected[j]) || (soft && soft.has(i) && tailMatch(hyp[i], expected[j]));
  // كلمة مسموعة = كلمتان متوقعتان، بشرط ألا تكون المسموعة هي إحداهما وحدها تقريباً
  // (وإلا ابتُلعت كلمة قصيرة محذوفة: «ارءيتم» كانت تُقبل عن «ارءيتم ان» فلا يُكشف حذف «إن»)
  const SOLO = 0.9;
  const w2Ok = (i, j) => (similarity(hyp[i], expected[j] + expected[j + 1]) >= OK_SIM && similarity(hyp[i], expected[j]) < SOLO && similarity(hyp[i], expected[j + 1]) < SOLO) || (soft && soft.has(i) && tailMatch(hyp[i], expected[j] + expected[j + 1]));
  // كلمة قبل الوقفة غطّت كلمتين وسقط آخرها («بماش» = «بما شاء»): تطابق تام الكلفة، بشرط ألا تكون هي الكلمة الأولى نفسها
  const w2Soft = (i, j) => !!soft && soft.has(i) && hyp[i] !== expected[j] && tailMatch(hyp[i], expected[j] + expected[j + 1]);
  const subCost = (i, j) => isOk(i, j) ? 0 : wordCost(hyp[i], expected[j]);
  const n = hyp.length, m = expected.length;
  const INF = 1e9;
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF));
  const B = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
  for (let j = 0; j <= m; j++) {
    D[0][j] = j <= freeUntil ? 0 : (j - freeUntil) * COST_MISSED;
    B[0][j] = j === 0 ? null : (j <= freeUntil ? 'free' : 'del');
  }
  const relax = (i, j, c, op) => { if (c < D[i][j]) { D[i][j] = c; B[i][j] = op; } };
  const S = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));   // مصدر القفزة للخلف
  for (let i = 0; i <= n; i++) {
    // 1) كلمات متوقعة لم تُسمع
    for (let j = 0; j < m; j++) if (D[i][j] < INF) relax(i, j + 1, D[i][j] + COST_MISSED, 'del');
    // 2) إعادة: القارئة رجعت بضع كلمات وأعادت (تردّد أو تصحيح ذاتي). تُسمح فقط بعد كلمة مسموعة فعلاً.
    if (i > 0) {
      const snap = D[i].slice(), ops = B[i].slice();
      for (let j = 1; j <= m; j++) {
        if (snap[j] >= INF || ops[j] === 'del' || ops[j] === 'free') continue;
        for (let k = Math.max(0, j - REPEAT_MAX); k < j; k++) if (snap[j] + COST_REPEAT < D[i][k]) { D[i][k] = snap[j] + COST_REPEAT; B[i][k] = 'back'; S[i][k] = j; }
      }
    }
    // 3) استهلاك كلمة مسموعة
    for (let j = 0; j <= m; j++) {
      const d = D[i][j];
      if (d >= INF) continue;
      if (i < n) relax(i + 1, j, d + COST_EXTRA, 'ins');
      if (i < n && j < m) relax(i + 1, j + 1, d + subCost(i, j) + (j < freeUntil ? BACK_PENALTY : 0), 'sub');
      // كلمتان مسموعتان = كلمة واحدة متوقعة (مثل: يا + أيها).
      // إن كانت إحدى الكلمتين وحدها تطابق المتوقعة فالأخرى كلمة زائدة لا «كلمة مختلفة»: نرفع الكلفة ليفوز مسار (زائدة + صحيحة)
      if (i + 1 < n && j < m) {
        let c2 = wordCost(hyp[i] + hyp[i + 1], expected[j]); const a = similarity(hyp[i], expected[j]), b = similarity(hyp[i + 1], expected[j]);
        if (c2 === 0 && (a >= SOLO || b >= SOLO)) c2 = COST_WRONG + 0.05;     // إحداهما هي الكلمة نفسها: الأخرى زائدة قصيرة لا جزء منها
        const part = c2 > 0 && (a >= OK_SIM || b >= OK_SIM); relax(i + 2, j + 1, d + c2 + (part ? 0.4 : 0.05), 'h2'); }
      // كلمة مسموعة = كلمتان متوقعتان
      if (i < n && j + 1 < m) { if (w2Soft(i, j)) relax(i + 1, j + 2, d, 'w2s'); else relax(i + 1, j + 2, d + (w2Ok(i, j) ? 0 : COST_WRONG + (1 - similarity(hyp[i], expected[j] + expected[j + 1])) * 0.1) + 0.05, 'w2'); }
    }
  }
  // نهاية حرّة: نختار أفضل موضع توقّف في النافذة، ونفضّل ما ينتهي بمطابقة
  let end = 0, best = INF;
  for (let j = 0; j <= m; j++) {
    const op = B[n][j];
    const penalty = op === 'del' || op === 'free' ? 0.5 : 0;
    // عند التساوي نفضّل ما ينتهي بكلمة مسموعة غطّت كلمتين (وإلا عُدّت الثانية ناقصة في الدفعة التالية)
    if (D[n][j] + penalty < best - 1e-9 || (op === 'w2s' && D[n][j] + penalty < best + 1e-9)) { best = D[n][j] + penalty; end = j; }
  }
  const ops = [];
  let i = n, j = end, matched = 0, extras = 0, wrong = 0, repeats = 0;
  while (i > 0 || j > 0) {
    const op = B[i][j];
    if (op === 'sub') {
      const ok = isOk(i - 1, j - 1);
      ops.push({ j: j - 1, type: ok ? 'ok' : 'wrong', heard: hyp[i - 1] });
      ok ? matched++ : wrong++; i--; j--;
    } else if (op === 'h2') {
      const heard = hyp[i - 2] + ' ' + hyp[i - 1];
      const ok = similarity(hyp[i - 2] + hyp[i - 1], expected[j - 1]) >= OK_SIM && similarity(hyp[i - 2], expected[j - 1]) < SOLO && similarity(hyp[i - 1], expected[j - 1]) < SOLO;
      ops.push({ j: j - 1, type: ok ? 'ok' : 'wrong', heard });
      ok ? (matched += 2) : wrong++; i -= 2; j--;
    } else if (op === 'w2' || op === 'w2s') {
      const ok = w2Ok(i - 1, j - 2);
      ops.push({ j: j - 1, type: ok ? 'ok' : 'wrong', heard: hyp[i - 1] });
      ops.push({ j: j - 2, type: ok ? 'ok' : 'wrong', heard: hyp[i - 1] });
      ok ? matched++ : wrong++; i--; j -= 2;
    } else if (op === 'ins') { extras++; ops.push({ j, type: 'extra', heard: hyp[i - 1] }); i--; }
    else if (op === 'del') { ops.push({ j: j - 1, type: 'missed' }); j--; }
    else if (op === 'back') { repeats++; j = S[i][j]; }
    else { j--; }   // free
  }
  ops.reverse();
  return { ops, end, matched, extras, wrong, repeats, quality: n ? matched / n : 0 };
}

// رسم الكلمة كما يكتبه نموذج التعرّف: حروف فقط بلا تشكيل، مع توحيد أشكال الألف والياء والواو والهاء
const FOLD = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ئ': 'ي', 'ؤ': 'و', 'ة': 'ه' };
const LETTERS = new Set('ءابتثجحخدذرزسشصضطظعغفقكلمنهوي');
export function rasm(word) { let o = ''; for (const c of word) { const d = FOLD[c] || c; if (LETTERS.has(d)) o += d; } return o; }
