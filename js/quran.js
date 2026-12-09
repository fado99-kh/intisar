// بيانات المصحف في الذاكرة: فهرس مسطّح (كلمات + علامات نهاية الآيات) بترتيب المصحف، ومفاتيح المطابقة، وفهرس للبحث عن موضع التلاوة.
import { rasm } from './align.js';

export function buildQuran(m) {
  const V = m.verses.length;
  let N = 0, W = 0; for (const v of m.verses) { N += v[2].length + 1; W += v[2].length; }
  const verseFlat = new Int32Array(V + 1), verseWord = new Int32Array(V + 1);
  const flatWord = new Int32Array(N).fill(-1), flatVerse = new Int32Array(N), wordFlat = new Int32Array(W), wordVerse = new Int32Array(W);
  const keys = new Array(W), text = new Array(N);
  let f = 0, g = 0;
  m.verses.forEach((v, vi) => {
    verseFlat[vi] = f; verseWord[vi] = g;
    for (const t of v[2]) { flatWord[f] = g; flatVerse[f] = vi; wordFlat[g] = f; wordVerse[g] = vi; keys[g] = rasm(t) || t; text[f] = t; f++; g++; }
    flatVerse[f] = vi; text[f] = null; f++;
  });
  verseFlat[V] = f; verseWord[V] = g;
  const flatPage = new Int16Array(N); const pageFirst = new Int32Array(m.pages.length + 1);
  m.pages.forEach((lines, p) => { let first = -1; for (const l of lines) if (l && typeof l[0] === 'number') { if (first < 0) first = l[0]; for (let i = l[0]; i <= l[1]; i++) flatPage[i] = p + 1; } pageFirst[p] = first; });
  pageFirst[m.pages.length] = N;
  // أول آية من كل سورة
  const suraVerse = new Int32Array(115); m.verses.forEach((v, vi) => { if (v[1] === 1) suraVerse[v[0]] = vi; }); suraVerse[0] = 0;
  const suraStartWord = new Set(); for (let s = 1; s <= 114; s++) suraStartWord.add(verseWord[suraVerse[s]]);
  // فهرس ثلاثيات وثنائيات الكلمات
  const tri = new Map(), bi = new Map();
  const add = (map, k, i) => { const a = map.get(k); if (a) a.push(i); else map.set(k, [i]); };
  for (let i = 0; i + 1 < W; i++) { add(bi, keys[i] + ' ' + keys[i + 1], i); if (i + 2 < W) add(tri, keys[i] + ' ' + keys[i + 1] + ' ' + keys[i + 2], i); }
  const Q = {
    m, N, W, V, suras: m.suras, verses: m.verses, pages: m.pages, keys, text,
    verseFlat, verseWord, flatWord, flatVerse, wordFlat, wordVerse, flatPage, pageFirst, suraVerse, suraStartWord, tri, bi,
    verseIndex: (s, a) => suraVerse[s] + a - 1,
    verseOfWord: g => { const v = m.verses[wordVerse[g]]; return { s: v[0], a: v[1], w: g - verseWord[wordVerse[g]], vi: wordVerse[g] }; },
    pageOfWord: g => flatPage[wordFlat[g]],
    pageOfVerse: vi => flatPage[verseFlat[vi]],
    firstWordOfPage: p => { let i = pageFirst[p - 1]; while (flatWord[i] < 0) i++; return flatWord[i]; },
    juzOfFlat: i => { let j = 0; while (j + 1 < m.juz.length && m.juz[j + 1] <= i) j++; return j + 1; },
    suraOfPage: p => m.verses[flatVerse[pageFirst[p - 1]]][0],
  };
  return Q;
}
