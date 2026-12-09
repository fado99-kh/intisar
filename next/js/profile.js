// الملفات الشخصية العائلية: محلية على الجهاز. الرمز الشخصي يُخزَّن مشتقاً (PBKDF2) لا نصاً.
// تنبيه صريح: التطبيق مستضاف علناً، فهذه الرموز حاجز استخدام بين أفراد العائلة لا حماية أمنية.
import { db } from './db.js';
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), unhex = s => new Uint8Array(s.match(/../g).map(h => parseInt(h, 16)));
const FAMILY = '9dc436603a5bb8ef1d59960c4032223dfcb8835a2fc22ddf584f552691a8c800';   // بصمة رمز العائلة (نفس النسخة المستقرة؛ الرمز نفسه لا يُنشر)
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode('intisar:' + s)));
const derive = async (pin, salt, usage) => { const k = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
  const p = { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150000 };
  return usage === 'key' ? crypto.subtle.deriveKey(p, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) : hex(await crypto.subtle.deriveBits(p, k, 256)); };
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }, unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export const DEFAULTS = { mode: 'dark', theme: 'emerald', scale: 1, calm: false, lite: null, lockOnOpen: false, hijriAdj: 0, place: null, goal: 10 };
export const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

export const profiles = {
  list: [], me: null, settings: { ...DEFAULTS },
  async load() { this.list = (await db.profiles()).sort((a, b) => a.created - b.created); const cur = await db.device('current'); this.me = this.list.find(p => p.id === cur) || null; if (this.me) await this.readSettings(); return this; },
  async readSettings() { this.settings = { ...DEFAULTS, ...(await db.get(this.me.id, 'settings') || {}) }; },
  async saveSettings(patch) { Object.assign(this.settings, patch); if (this.me) await db.set(this.me.id, 'settings', { ...this.settings }); },
  familyOk: async () => local || !!(await db.device('family')),
  async checkFamily(code) { const ok = (await sha(code)) === FAMILY; if (ok) await db.setDevice('family', 1); return ok; },
  async create(name, pin, settings = {}) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name.trim(), created: Date.now(), salt: hex(salt), pin: await derive(pin, salt) };
    await db.putProfile(p); this.list.push(p); await this.enter(p); await this.saveSettings(settings); return p;
  },
  async verify(p, pin) { return (await derive(pin, unhex(p.salt))) === p.pin; },
  async enter(p) { this.me = p; await db.setDevice('current', p.id); await this.readSettings(); },
  async leave() { this.me = null; this.settings = { ...DEFAULTS }; await db.setDevice('current', null); },
  async rename(name) { this.me.name = name.trim(); await db.putProfile(this.me); },
  async setPin(pin) { const salt = crypto.getRandomValues(new Uint8Array(16)); this.me.salt = hex(salt); this.me.pin = await derive(pin, salt); await db.putProfile(this.me); },
  async remove(p) { await db.delProfile(p.id); this.list = this.list.filter(x => x.id !== p.id); if (this.me?.id === p.id) await this.leave(); },
  get: k => db.get(profiles.me.id, k), set: (k, v) => db.set(profiles.me.id, k, v),

  /** نسخة احتياطية لملف واحد. بكلمة سر ← AES-GCM، بدونها ← JSON مقروء. */
  async export(password) {
    const body = { name: this.me.name, created: this.me.created, data: await db.all(this.me.id) };
    const out = { app: 'intisar', v: 1, at: Date.now() };
    if (password) { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await derive(password, salt, 'key'), enc.encode(JSON.stringify(body)));
      Object.assign(out, { enc: 1, salt: hex(salt), iv: hex(iv), ct: b64(new Uint8Array(ct)) }); } else out.body = body;
    return new Blob([JSON.stringify(out)], { type: 'application/json' });
  },
  /** يقرأ نص ملف النسخة. يرمي 'password' إن كان مشفّراً بلا كلمة سر، و'bad' إن كان تالفاً أو الكلمة خاطئة. */
  async readBackup(text, password) {
    let f; try { f = JSON.parse(text); } catch { throw new Error('bad'); }
    if (f?.app !== 'intisar' || f.v !== 1) throw new Error('bad');
    if (!f.enc) return f.body;
    if (!password) throw new Error('password');
    try { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unhex(f.iv) }, await derive(password, unhex(f.salt), 'key'), unb64(f.ct)); return JSON.parse(new TextDecoder().decode(pt)); } catch { throw new Error('bad'); }
  },
  /** يستبدل بيانات الملف الحالي بمحتوى النسخة (الاسم والرمز الحاليان يبقيان). */
  async restore(body) { const id = this.me.id; await db.clear(id); for (const [k, v] of Object.entries(body.data || {})) await db.set(id, k, v); await this.readSettings(); },
  async wipe() { const s = { ...this.settings }; await db.clear(this.me.id); await this.saveSettings(s); },
  /** تقدّم النسخة المستقرة على هذا الجهاز (قراءة فقط؛ لا نلمس مفتاحها). */
  legacy() { try { const d = JSON.parse(localStorage.getItem('intisar.v2')); return d && (d.sessions?.length || d.days?.length || d.last?.page > 1) ? d : null; } catch { return null; } },
  async importLegacy() { const d = this.legacy(); if (!d) return false; const { settings, ...progress } = d; await this.set('progress', progress); if (d.goal?.n) await this.saveSettings({ goal: d.goal.n }); return true; },
};
