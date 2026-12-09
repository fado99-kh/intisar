// بيانات المصحف والفهرس من ملفات النسخة الحالية (لا نسخ ولا تعديل): تُحمَّل عند الحاجة مرة واحدة.
let p;
export const quran = () => p || (p = (async () => { const [{ buildQuran }, m] = await Promise.all([import('../../js/quran.js'), fetch('../data/mushaf.json').then(r => r.json())]); return buildQuran(m); })());
