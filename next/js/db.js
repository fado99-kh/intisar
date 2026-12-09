// تخزين المعاينة/المرحلة الثانية: IndexedDB باسم مستقل عن النسخة المستقرة (التي تستعمل localStorage['intisar.v2']).
// مخزنان: profiles (سجل لكل فرد) و data (مفتاحه «معرّف الملف:المفتاح») فبيانات كل فرد معزولة ببادئة معرّفه.
const NAME = 'intisar-next';
let dbp;
const open = () => dbp || (dbp = new Promise((res, rej) => {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('profiles', { keyPath: 'id' }); r.result.createObjectStore('data'); r.result.createObjectStore('device'); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const run = async (store, mode, fn) => { const db = await open(); return new Promise((res, rej) => { const tx = db.transaction(store, mode), out = fn(tx.objectStore(store)); tx.oncomplete = () => res(out instanceof IDBRequest ? out.result : out); tx.onerror = tx.onabort = () => rej(tx.error); }); };

export const db = {
  profiles: () => run('profiles', 'readonly', s => s.getAll()),
  putProfile: p => run('profiles', 'readwrite', s => s.put(p)),
  delProfile: async id => { await run('profiles', 'readwrite', s => s.delete(id)); await db.clear(id); },
  device: k => run('device', 'readonly', s => s.get(k)),
  setDevice: (k, v) => run('device', 'readwrite', s => s.put(v, k)),
  get: (pid, k) => run('data', 'readonly', s => s.get(`${pid}:${k}`)),
  set: (pid, k, v) => run('data', 'readwrite', s => s.put(v, `${pid}:${k}`)),
  /** كل بيانات ملف واحد ككائن {مفتاح: قيمة} */
  all: (pid) => run('data', 'readonly', s => { const out = {}, r = s.openCursor(IDBKeyRange.bound(pid + ':', pid + ':￿')); r.onsuccess = () => { const c = r.result; if (c) { out[c.key.slice(pid.length + 1)] = c.value; c.continue(); } }; return out; }),
  clear: (pid) => run('data', 'readwrite', s => s.delete(IDBKeyRange.bound(pid + ':', pid + ':￿'))),
};
