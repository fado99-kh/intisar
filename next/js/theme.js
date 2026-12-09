// المظهر: وضع (النظام/داكن/فاتح) + ثيم داكن مختار. الفاتح = العاجي.
import { root, vt, setDigits, NUM } from './ui.js';
import { profiles } from './profile.js';
export const THEMES = [['emerald', 'زمرّد ملكي', '#06140F', '#2FA57A', '#D8B76C'], ['midnight', 'ذهب الليل', '#08080A', '#1F1F26', '#E2BE70'], ['navy', 'كحلي ملكي', '#060E20', '#5B8DEF', '#DDBB74'], ['amethyst', 'بنفسجي', '#120C1F', '#9A78E0', '#DDBB78'], ['ivory', 'عاجي', '#F3EAD6', '#1F6B50', '#A8822F']];
const mq = matchMedia('(prefers-color-scheme: dark)');
export const effective = (s = profiles.settings) => (s.mode === 'light' || (s.mode === 'system' && !mq.matches)) ? 'ivory' : s.theme;
const weak = navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4;
/** يطبّق كل إعدادات العرض. at = موضع اللمسة لكشف دائري. */
export function applyLook(at) {
  const s = profiles.settings, name = effective(s);
  if (NUM.latn !== (s.digits === 'latn')) setDigits(s.digits === 'latn');
  root.style.setProperty('--scale', s.scale); root.classList.toggle('calm', !!s.calm); root.classList.toggle('lite', s.lite ?? weak);
  if (root.dataset.theme === name) return;
  const set = () => { root.dataset.theme = name; document.querySelector('meta[name=theme-color]').content = THEMES.find(t => t[0] === name)[2]; };
  if (!at) return set();
  root.style.setProperty('--x', at.x + 'px'); root.style.setProperty('--y', at.y + 'px'); root.classList.add('vt-theme');
  const t = vt(set); (t ? t.finished : Promise.resolve()).finally(() => root.classList.remove('vt-theme'));
}
mq.addEventListener('change', () => applyLook());
export const swatches = () => THEMES.map((t, i) => `<button class="sw" data-t="${t[0]}" aria-pressed="${effective() === t[0]}" style="--i:${i};--c1:${t[2]};--c2:${t[3]};--c3:${t[4]}"><span></span>${t[1]}</button>`).join('');
/** يربط أزرار الألوان: العاجي = الوضع الفاتح، وأي لون آخر = داكن بذلك الثيم */
export function wireSwatches(host, after) {
  host.onclick = async e => { const b = e.target.closest('.sw'); if (!b) return; const t = b.dataset.t;
    await profiles.saveSettings(t === 'ivory' ? { mode: 'light' } : { mode: 'dark', theme: t }); applyLook({ x: e.clientX, y: e.clientY });
    for (const x of host.querySelectorAll('.sw')) x.setAttribute('aria-pressed', x === b); after?.(); };
}
