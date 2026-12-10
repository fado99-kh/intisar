// أوقات الصلاة: حساب محلي كامل (adhan-js، MIT). لا شبكة.
import { nu } from './ui.js';
import { Coordinates, CalculationMethod, PrayerTimes, HighLatitudeRule, Madhab, Qibla } from '../vendor/adhan.js';
// [المدينة، العرض، الطول، المنطقة الزمنية، طريقة الحساب، الدولة، المقاطعة]. «استعمال موقعي» يغطي أي مكان آخر.
export const CITIES = [
  ['دمشق', 33.5138, 36.2765, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['ريف دمشق', 33.5167, 36.3, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['حلب', 36.2021, 37.1343, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['حمص', 34.7324, 36.7137, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['حماة', 35.1318, 36.7578, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['اللاذقية', 35.5317, 35.7901, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['طرطوس', 34.889, 35.8866, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['درعا', 32.6189, 36.1021, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['السويداء', 32.7094, 36.5694, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['إدلب', 35.9306, 36.6339, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['دير الزور', 35.3359, 40.1408, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['الرقة', 35.9594, 39.0081, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['الحسكة', 36.5021, 40.7477, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['القامشلي', 37.0517, 41.2276, 'Asia/Damascus', 'MuslimWorldLeague', 'سوريا', ''],
  ['كالغاري', 51.0447, -114.0719, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['تشسترمير', 51.05, -113.8225, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['إيردري', 51.2917, -114.0144, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['كوكرين', 51.189, -114.467, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['أوكوتوكس', 50.7256, -113.9749, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['إدمنتون', 53.5461, -113.4938, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['ريد دير', 52.2681, -113.8112, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['ليثبريدج', 49.6956, -112.8451, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['ميديسن هات', 50.0405, -110.6766, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['فورت ماكموري', 56.7268, -111.381, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['غراند بريري', 55.1707, -118.7947, 'America/Edmonton', 'NorthAmerica', 'كندا', 'ألبرتا'],
  ['فانكوفر', 49.2827, -123.1207, 'America/Vancouver', 'NorthAmerica', 'كندا', 'كولومبيا البريطانية'],
  ['ساري', 49.1913, -122.849, 'America/Vancouver', 'NorthAmerica', 'كندا', 'كولومبيا البريطانية'],
  ['ساسكاتون', 52.1332, -106.67, 'America/Regina', 'NorthAmerica', 'كندا', 'ساسكاتشوان'],
  ['ريجاينا', 50.4452, -104.6189, 'America/Regina', 'NorthAmerica', 'كندا', 'ساسكاتشوان'],
  ['وينيبيغ', 49.8951, -97.1384, 'America/Winnipeg', 'NorthAmerica', 'كندا', 'مانيتوبا'],
  ['تورنتو', 43.6532, -79.3832, 'America/Toronto', 'NorthAmerica', 'كندا', 'أونتاريو'],
  ['ميسيساغا', 43.589, -79.6441, 'America/Toronto', 'NorthAmerica', 'كندا', 'أونتاريو'],
  ['أوتاوا', 45.4215, -75.6972, 'America/Toronto', 'NorthAmerica', 'كندا', 'أونتاريو'],
  ['لندن (أونتاريو)', 42.9849, -81.2453, 'America/Toronto', 'NorthAmerica', 'كندا', 'أونتاريو'],
  ['هاملتون', 43.2557, -79.8711, 'America/Toronto', 'NorthAmerica', 'كندا', 'أونتاريو'],
  ['مونتريال', 45.5017, -73.5673, 'America/Toronto', 'NorthAmerica', 'كندا', 'كيبيك'],
  ['مدينة كيبيك', 46.8139, -71.208, 'America/Toronto', 'NorthAmerica', 'كندا', 'كيبيك'],
  ['هاليفاكس', 44.6488, -63.5752, 'America/Halifax', 'NorthAmerica', 'كندا', 'نوفا سكوشا'],
  ['مكة المكرمة', 21.4225, 39.8262, 'Asia/Riyadh', 'UmmAlQura', 'السعودية', ''],
  ['المدينة المنورة', 24.4686, 39.6142, 'Asia/Riyadh', 'UmmAlQura', 'السعودية', ''],
  ['الرياض', 24.7136, 46.6753, 'Asia/Riyadh', 'UmmAlQura', 'السعودية', ''],
  ['جدة', 21.4858, 39.1925, 'Asia/Riyadh', 'UmmAlQura', 'السعودية', ''],
  ['الدمام', 26.4207, 50.0888, 'Asia/Riyadh', 'UmmAlQura', 'السعودية', ''],
  ['بيروت', 33.8938, 35.5018, 'Asia/Beirut', 'MuslimWorldLeague', 'لبنان', ''],
  ['طرابلس', 34.4367, 35.8497, 'Asia/Beirut', 'MuslimWorldLeague', 'لبنان', ''],
  ['صيدا', 33.5571, 35.3715, 'Asia/Beirut', 'MuslimWorldLeague', 'لبنان', ''],
  ['عمّان', 31.9539, 35.9106, 'Asia/Amman', 'MuslimWorldLeague', 'الأردن', ''],
  ['إربد', 32.5556, 35.85, 'Asia/Amman', 'MuslimWorldLeague', 'الأردن', ''],
  ['الزرقاء', 32.0728, 36.088, 'Asia/Amman', 'MuslimWorldLeague', 'الأردن', ''],
  ['القدس', 31.7683, 35.2137, 'Asia/Jerusalem', 'MuslimWorldLeague', 'فلسطين', ''],
  ['غزة', 31.5017, 34.4668, 'Asia/Jerusalem', 'MuslimWorldLeague', 'فلسطين', ''],
  ['نابلس', 32.2211, 35.2544, 'Asia/Jerusalem', 'MuslimWorldLeague', 'فلسطين', ''],
  ['بغداد', 33.3152, 44.3661, 'Asia/Baghdad', 'MuslimWorldLeague', 'العراق', ''],
  ['الموصل', 36.335, 43.1189, 'Asia/Baghdad', 'MuslimWorldLeague', 'العراق', ''],
  ['أربيل', 36.1911, 44.0092, 'Asia/Baghdad', 'MuslimWorldLeague', 'العراق', ''],
  ['القاهرة', 30.0444, 31.2357, 'Africa/Cairo', 'Egyptian', 'مصر', ''],
  ['الإسكندرية', 31.2001, 29.9187, 'Africa/Cairo', 'Egyptian', 'مصر', ''],
  ['إسطنبول', 41.0082, 28.9784, 'Europe/Istanbul', 'Turkey', 'تركيا', ''],
  ['غازي عنتاب', 37.0662, 37.3833, 'Europe/Istanbul', 'Turkey', 'تركيا', ''],
  ['أنقرة', 39.9334, 32.8597, 'Europe/Istanbul', 'Turkey', 'تركيا', ''],
  ['دبي', 25.2048, 55.2708, 'Asia/Dubai', 'Dubai', 'الإمارات', ''],
  ['أبوظبي', 24.4539, 54.3773, 'Asia/Dubai', 'Dubai', 'الإمارات', ''],
  ['الكويت', 29.3759, 47.9774, 'Asia/Kuwait', 'Kuwait', 'الكويت', ''],
  ['الدوحة', 25.2854, 51.531, 'Asia/Qatar', 'Qatar', 'قطر', ''],
  ['نيويورك', 40.7128, -74.006, 'America/New_York', 'NorthAmerica', 'الولايات المتحدة', ''],
  ['ديترويت', 42.3314, -83.0458, 'America/Detroit', 'NorthAmerica', 'الولايات المتحدة', ''],
  ['لندن', 51.5074, -0.1278, 'Europe/London', 'MuslimWorldLeague', 'بريطانيا', ''],
  ['باريس', 48.8566, 2.3522, 'Europe/Paris', 'MuslimWorldLeague', 'فرنسا', ''],
  ['برلين', 52.52, 13.405, 'Europe/Berlin', 'MuslimWorldLeague', 'ألمانيا', ''],
  ['هامبورغ', 53.5511, 9.9937, 'Europe/Berlin', 'MuslimWorldLeague', 'ألمانيا', ''],
  ['أمستردام', 52.3676, 4.9041, 'Europe/Amsterdam', 'MuslimWorldLeague', 'هولندا', ''],
  ['ستوكهولم', 59.3293, 18.0686, 'Europe/Stockholm', 'MuslimWorldLeague', 'السويد', ''],
  ['فيينا', 48.2082, 16.3738, 'Europe/Vienna', 'MuslimWorldLeague', 'النمسا', '']]
  .map(([name, lat, lng, tz, method, country, region]) => ({ name, lat, lng, tz, method, country, region }));
export const NAMES = ['الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
/** طريقة افتراضية لموقع من GPS (تُضبط يدوياً لاحقاً من قسم الصلاة) */
export const guessMethod = (lat, lng) => lng < -30 ? 'NorthAmerica' : 'MuslimWorldLeague';
export function timesFor(place, date = new Date()) {
  const c = new Coordinates(place.lat, place.lng), params = (CalculationMethod[place.method] || CalculationMethod.MuslimWorldLeague)();
  params.madhab = place.asr === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule = { middle: HighLatitudeRule.MiddleOfTheNight, seventh: HighLatitudeRule.SeventhOfTheNight, angle: HighLatitudeRule.TwilightAngle }[place.high] || HighLatitudeRule.recommended(c);
  const a = place.adj || []; params.adjustments = { fajr: a[0] || 0, sunrise: a[1] || 0, dhuhr: a[2] || 0, asr: a[3] || 0, maghrib: a[4] || 0, isha: a[5] || 0 };
  // اليوم بتقويم المدينة لا الجهاز: مدينة بتوقيت آخر (مكة من كندا) كانت تأخذ أوقات «أمس» فيظهر العدّاد سالباً
  let day = date; if (place.tz) { try { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: place.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date).split('-').map(Number); day = new Date(y, m - 1, d, 12); } catch {} }
  const t = new PrayerTimes(c, day, params);
  return [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha];
}
/** الصلاة القادمة (الشروق ليس صلاة). تعيد {i, at} وقد تكون فجر الغد. */
export function nextPrayer(place, now = new Date()) {
  const T = timesFor(place, now); let i = T.findIndex((t, k) => k !== 1 && t > now);
  if (i >= 0) return { i, at: T[i], today: T };
  const tm = new Date(now.getTime() + 864e5); return { i: 0, at: timesFor(place, tm)[0], today: T };
}
/** الصلاة التي دخل وقتها الآن ومتى ينتهي: الفجر حتى الشروق، الظهر حتى العصر، العصر حتى المغرب، المغرب حتى العشاء، العشاء حتى الفجر.
 *  بين الشروق والظهر لا صلاة حالية فتعيد null. */
export function prayerNow(place, now = new Date()) {
  const T = timesFor(place, now), nx = nextPrayer(place, now);
  if (now < T[0]) return { i: 5, end: T[0] };
  if (now < T[1]) return { i: 0, end: T[1] };
  if (now < T[2]) return null;
  let i = 5; while (T[i] > now) i--; return { i, end: nx.at };
}
export const clock = (d, tz) => new Intl.DateTimeFormat('ar-u-nu-' + nu(), { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: tz || undefined }).format(d);
export const METHODS = [['MuslimWorldLeague', 'رابطة العالم الإسلامي'], ['UmmAlQura', 'أم القرى (مكة المكرمة)'], ['Egyptian', 'الهيئة المصرية العامة للمساحة'], ['Karachi', 'جامعة العلوم الإسلامية بكراتشي'], ['NorthAmerica', 'الجمعية الإسلامية لأمريكا الشمالية (ISNA)'], ['MoonsightingCommittee', 'لجنة رؤية الهلال'],
  ['Dubai', 'دبي'], ['Kuwait', 'الكويت'], ['Qatar', 'قطر'], ['Turkey', 'تركيا (رئاسة الشؤون الدينية)'], ['Tehran', 'طهران'], ['Singapore', 'سنغافورة']];
export const HIGH = [['auto', 'تلقائي حسب الموقع'], ['middle', 'منتصف الليل'], ['seventh', 'سُبع الليل'], ['angle', 'زاوية الشفق']];
/** اتجاه القبلة بالدرجات من الشمال الحقيقي باتجاه عقارب الساعة */
export const qiblaBearing = place => Qibla(new Coordinates(place.lat, place.lng));
