// أوقات الصلاة: حساب محلي كامل (adhan-js، MIT). لا شبكة.
import { Coordinates, CalculationMethod, PrayerTimes, HighLatitudeRule, Madhab, Qibla } from '../vendor/adhan.js';
export const CITIES = [['مكة المكرمة', 21.4225, 39.8262, 'Asia/Riyadh', 'UmmAlQura'], ['المدينة المنورة', 24.4686, 39.6142, 'Asia/Riyadh', 'UmmAlQura'], ['الرياض', 24.7136, 46.6753, 'Asia/Riyadh', 'UmmAlQura'], ['جدة', 21.4858, 39.1925, 'Asia/Riyadh', 'UmmAlQura'],
  ['دمشق', 33.5138, 36.2765, 'Asia/Damascus', 'MuslimWorldLeague'], ['حلب', 36.2021, 37.1343, 'Asia/Damascus', 'MuslimWorldLeague'], ['حمص', 34.7324, 36.7137, 'Asia/Damascus', 'MuslimWorldLeague'], ['بيروت', 33.8938, 35.5018, 'Asia/Beirut', 'MuslimWorldLeague'],
  ['عمّان', 31.9539, 35.9106, 'Asia/Amman', 'MuslimWorldLeague'], ['القدس', 31.7683, 35.2137, 'Asia/Jerusalem', 'MuslimWorldLeague'], ['بغداد', 33.3152, 44.3661, 'Asia/Baghdad', 'MuslimWorldLeague'], ['القاهرة', 30.0444, 31.2357, 'Africa/Cairo', 'Egyptian'],
  ['إسطنبول', 41.0082, 28.9784, 'Europe/Istanbul', 'Turkey'], ['دبي', 25.2048, 55.2708, 'Asia/Dubai', 'Dubai'], ['الكويت', 29.3759, 47.9774, 'Asia/Kuwait', 'Kuwait'], ['الدوحة', 25.2854, 51.531, 'Asia/Qatar', 'Qatar'],
  ['كالغاري', 51.0447, -114.0719, 'America/Edmonton', 'NorthAmerica'], ['إدمنتون', 53.5461, -113.4938, 'America/Edmonton', 'NorthAmerica'], ['فانكوفر', 49.2827, -123.1207, 'America/Vancouver', 'NorthAmerica'], ['تورنتو', 43.6532, -79.3832, 'America/Toronto', 'NorthAmerica'],
  ['أوتاوا', 45.4215, -75.6972, 'America/Toronto', 'NorthAmerica'], ['مونتريال', 45.5017, -73.5673, 'America/Toronto', 'NorthAmerica'], ['نيويورك', 40.7128, -74.006, 'America/New_York', 'NorthAmerica'],
  ['لندن', 51.5074, -0.1278, 'Europe/London', 'MuslimWorldLeague'], ['باريس', 48.8566, 2.3522, 'Europe/Paris', 'MuslimWorldLeague'], ['برلين', 52.52, 13.405, 'Europe/Berlin', 'MuslimWorldLeague'], ['أمستردام', 52.3676, 4.9041, 'Europe/Amsterdam', 'MuslimWorldLeague'], ['ستوكهولم', 59.3293, 18.0686, 'Europe/Stockholm', 'MuslimWorldLeague']]
  .map(([name, lat, lng, tz, method]) => ({ name, lat, lng, tz, method }));
export const NAMES = ['الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
/** طريقة افتراضية لموقع من GPS (تُضبط يدوياً لاحقاً من قسم الصلاة) */
export const guessMethod = (lat, lng) => lng < -30 ? 'NorthAmerica' : 'MuslimWorldLeague';
export function timesFor(place, date = new Date()) {
  const c = new Coordinates(place.lat, place.lng), params = (CalculationMethod[place.method] || CalculationMethod.MuslimWorldLeague)();
  params.madhab = place.asr === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule = { middle: HighLatitudeRule.MiddleOfTheNight, seventh: HighLatitudeRule.SeventhOfTheNight, angle: HighLatitudeRule.TwilightAngle }[place.high] || HighLatitudeRule.recommended(c);
  const a = place.adj || []; params.adjustments = { fajr: a[0] || 0, sunrise: a[1] || 0, dhuhr: a[2] || 0, asr: a[3] || 0, maghrib: a[4] || 0, isha: a[5] || 0 };
  const t = new PrayerTimes(c, date, params);
  return [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha];
}
/** الصلاة القادمة (الشروق ليس صلاة). تعيد {i, at} وقد تكون فجر الغد. */
export function nextPrayer(place, now = new Date()) {
  const T = timesFor(place, now); let i = T.findIndex((t, k) => k !== 1 && t > now);
  if (i >= 0) return { i, at: T[i], today: T };
  const tm = new Date(now); tm.setDate(tm.getDate() + 1); return { i: 0, at: timesFor(place, tm)[0], today: T };
}
export const clock = (d, tz) => new Intl.DateTimeFormat('ar-u-nu-arab', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: tz || undefined }).format(d);
export const METHODS = [['MuslimWorldLeague', 'رابطة العالم الإسلامي'], ['UmmAlQura', 'أم القرى (مكة المكرمة)'], ['Egyptian', 'الهيئة المصرية العامة للمساحة'], ['Karachi', 'جامعة العلوم الإسلامية بكراتشي'], ['NorthAmerica', 'الجمعية الإسلامية لأمريكا الشمالية (ISNA)'], ['MoonsightingCommittee', 'لجنة رؤية الهلال'],
  ['Dubai', 'دبي'], ['Kuwait', 'الكويت'], ['Qatar', 'قطر'], ['Turkey', 'تركيا (رئاسة الشؤون الدينية)'], ['Tehran', 'طهران'], ['Singapore', 'سنغافورة']];
export const HIGH = [['auto', 'تلقائي حسب الموقع'], ['middle', 'منتصف الليل'], ['seventh', 'سُبع الليل'], ['angle', 'زاوية الشفق']];
/** اتجاه القبلة بالدرجات من الشمال الحقيقي باتجاه عقارب الساعة */
export const qiblaBearing = place => Qibla(new Coordinates(place.lat, place.lng));
