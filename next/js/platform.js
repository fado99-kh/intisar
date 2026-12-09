// كل ما يختلف بين الويب والتطبيق الأصلي (Capacitor لاحقاً) يمرّ من هنا، ليُستبدل دون تغيير الأقسام.
export const platform = {
  native: false,
  haptic(kind = 'light') { try { navigator.vibrate?.(kind === 'success' ? [18, 40, 18] : 10); } catch { /* iOS Safari: غير مدعوم */ } },
  /** يحفظ ملفاً للمستخدم: مشاركة النظام إن توفرت للملفات، وإلا تنزيل عادي. */
  async saveFile(blob, name) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
  },
  position: () => new Promise((res, rej) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), rej, { timeout: 12000, maximumAge: 6e5 }) : rej(new Error('none'))),
  persist: () => navigator.storage?.persist?.().catch(() => false),
};
