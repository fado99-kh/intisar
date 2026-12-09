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
export function alignWords(hyp, expected, freeUntil = 0) {
  const n = hyp.length, m = expected.length;
  const INF = 1e9;
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(INF));
  const B = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
  for (let j = 0; j <= m; j++) {
    D[0][j] = j <= freeUntil ? 0 : (j - freeUntil) * COST_MISSED;
    B[0][j] = j === 0 ? null : (j <= freeUntil ? 'free' : 'del');
  }
  const relax = (i, j, c, op) => { if (c < D[i][j]) { D[i][j] = c; B[i][j] = op; } };
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const d = D[i][j];
      if (d >= INF) continue;
      if (i < n) relax(i + 1, j, d + COST_EXTRA, 'ins');
      if (j < m) relax(i, j + 1, d + COST_MISSED, 'del');
      if (i < n && j < m) relax(i + 1, j + 1, d + wordCost(hyp[i], expected[j]) + (j < freeUntil ? BACK_PENALTY : 0), 'sub');
      // كلمتان مسموعتان = كلمة واحدة متوقعة (مثل: يا + أيها)
      if (i + 1 < n && j < m) relax(i + 2, j + 1, d + wordCost(hyp[i] + hyp[i + 1], expected[j]) + 0.05, 'h2');
      // كلمة مسموعة = كلمتان متوقعتان
      if (i < n && j + 1 < m) relax(i + 1, j + 2, d + wordCost(hyp[i], expected[j] + expected[j + 1]) + 0.05, 'w2');
    }
  }
  // نهاية حرّة: نختار أفضل موضع توقّف في النافذة، ونفضّل ما ينتهي بمطابقة
  let end = 0, best = INF;
  for (let j = 0; j <= m; j++) {
    const op = B[n][j];
    const penalty = op === 'del' || op === 'free' ? 0.5 : 0;
    if (D[n][j] + penalty < best - 1e-9) { best = D[n][j] + penalty; end = j; }
  }
  const ops = [];
  let i = n, j = end, matched = 0, extras = 0, wrong = 0;
  while (i > 0 || j > 0) {
    const op = B[i][j];
    if (op === 'sub') {
      const ok = similarity(hyp[i - 1], expected[j - 1]) >= OK_SIM;
      ops.push({ j: j - 1, type: ok ? 'ok' : 'wrong', heard: hyp[i - 1] });
      ok ? matched++ : wrong++; i--; j--;
    } else if (op === 'h2') {
      const heard = hyp[i - 2] + ' ' + hyp[i - 1];
      const ok = similarity(hyp[i - 2] + hyp[i - 1], expected[j - 1]) >= OK_SIM;
      ops.push({ j: j - 1, type: ok ? 'ok' : 'wrong', heard });
      ok ? (matched += 2) : wrong++; i -= 2; j--;
    } else if (op === 'w2') {
      const ok = similarity(hyp[i - 1], expected[j - 2] + expected[j - 1]) >= OK_SIM;
      ops.push({ j: j - 1, type: ok ? 'ok' : 'wrong', heard: hyp[i - 1] });
      ops.push({ j: j - 2, type: ok ? 'ok' : 'wrong', heard: hyp[i - 1] });
      ok ? matched++ : wrong++; i--; j -= 2;
    } else if (op === 'ins') { extras++; i--; }
    else if (op === 'del') { ops.push({ j: j - 1, type: 'missed' }); j--; }
    else { j--; }   // free
  }
  ops.reverse();
  return { ops, end, matched, extras, wrong, quality: n ? matched / n : 0 };
}
