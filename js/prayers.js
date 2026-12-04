/**
 * prayers.js — حساب مواقيت الصلاة فلكيًا بدون إنترنت + اتجاه القبلة + التوقيت اليومي
 * مقرأة ارتقِ
 */

export const PRAYER_METHODS = [
  { id: 'egypt', name: 'الهيئة المصرية العامة للمساحة', fajrAngle: 19.5, ishaAngle: 17.5, ishaMinutes: null },
  { id: 'umm_alqura', name: 'أم القرى — مكة المكرمة', fajrAngle: 18.5, ishaAngle: null, ishaMinutes: 90 },
  { id: 'mwl', name: 'رابطة العالم الإسلامي', fajrAngle: 18, ishaAngle: 17, ishaMinutes: null },
  { id: 'karachi', name: 'جامعة العلوم الإسلامية (كراتشي)', fajrAngle: 18, ishaAngle: 18, ishaMinutes: null },
  { id: 'isna', name: 'الجمعية الإسلامية لأمريكا الشمالية (ISNA)', fajrAngle: 15, ishaAngle: 15, ishaMinutes: null }
];

export const PRESET_CITIES = [
  { id: 'cairo', name: 'القاهرة، مصر', lat: 30.0444, lng: 31.2357, method: 'egypt', ianaTz: 'Africa/Cairo' },
  { id: 'giza', name: 'الجيزة، مصر', lat: 30.0131, lng: 31.2089, method: 'egypt', ianaTz: 'Africa/Cairo' },
  { id: 'alexandria', name: 'الإسكندرية، مصر', lat: 31.2001, lng: 29.9187, method: 'egypt', ianaTz: 'Africa/Cairo' },
  { id: 'mansoura', name: 'المنصورة، مصر', lat: 31.0409, lng: 31.3785, method: 'egypt', ianaTz: 'Africa/Cairo' },
  { id: 'tanta', name: 'طنطا، مصر', lat: 30.7865, lng: 31.0004, method: 'egypt', ianaTz: 'Africa/Cairo' },
  { id: 'asyut', name: 'أسيوط، مصر', lat: 27.1809, lng: 31.1837, method: 'egypt', ianaTz: 'Africa/Cairo' },
  { id: 'aswan', name: 'أسوان، مصر', lat: 24.0889, lng: 32.8998, method: 'egypt', ianaTz: 'Africa/Cairo' },
  { id: 'makkah', name: 'مكة المكرمة، السعودية', lat: 21.4225, lng: 39.8262, method: 'umm_alqura', ianaTz: 'Asia/Riyadh' },
  { id: 'madinah', name: 'المدينة المنورة، السعودية', lat: 24.4672, lng: 39.6112, method: 'umm_alqura', ianaTz: 'Asia/Riyadh' },
  { id: 'riyadh', name: 'الرياض، السعودية', lat: 24.7136, lng: 46.6753, method: 'umm_alqura', ianaTz: 'Asia/Riyadh' },
  { id: 'jeddah', name: 'جدة، السعودية', lat: 21.4858, lng: 39.1925, method: 'umm_alqura', ianaTz: 'Asia/Riyadh' },
  { id: 'dubai', name: 'دبي، الإمارات', lat: 25.2048, lng: 55.2708, method: 'umm_alqura', ianaTz: 'Asia/Dubai' },
  { id: 'abudhabi', name: 'أبوظبي، الإمارات', lat: 24.4539, lng: 54.3773, method: 'umm_alqura', ianaTz: 'Asia/Dubai' },
  { id: 'sharjah', name: 'الشارقة، الإمارات', lat: 25.3463, lng: 55.4209, method: 'umm_alqura', ianaTz: 'Asia/Dubai' },
  { id: 'doha', name: 'الدوحة، قطر', lat: 25.2854, lng: 51.531, method: 'umm_alqura', ianaTz: 'Asia/Qatar' },
  { id: 'kuwait', name: 'مدينة الكويت، الكويت', lat: 29.3759, lng: 47.9774, method: 'umm_alqura', ianaTz: 'Asia/Kuwait' },
  { id: 'amman', name: 'عمّان، الأردن', lat: 31.9454, lng: 35.9284, method: 'mwl', ianaTz: 'Asia/Amman' },
  { id: 'jerusalem', name: 'القدس الشريف، فلسطين', lat: 31.7683, lng: 35.2137, method: 'mwl', ianaTz: 'Asia/Jerusalem' },
  { id: 'beirut', name: 'بيروت، لبنان', lat: 33.8938, lng: 35.5018, method: 'egypt', ianaTz: 'Asia/Beirut' },
  { id: 'damascus', name: 'دمشق، سوريا', lat: 33.5138, lng: 36.2765, method: 'egypt', ianaTz: 'Asia/Damascus' },
  { id: 'baghdad', name: 'بغداد، العراق', lat: 33.3152, lng: 44.3661, method: 'egypt', ianaTz: 'Asia/Baghdad' },
  { id: 'tunis', name: 'تونس العاصمة، تونس', lat: 36.8065, lng: 10.1815, method: 'egypt', ianaTz: 'Africa/Tunis' },
  { id: 'algiers', name: 'الجزائر العاصمة، الجزائر', lat: 36.7538, lng: 3.0588, method: 'egypt', ianaTz: 'Africa/Algiers' },
  { id: 'rabat', name: 'الرباط، المغرب', lat: 34.0209, lng: -6.8416, method: 'mwl', ianaTz: 'Africa/Casablanca' },
  { id: 'tripoli', name: 'طرابلس، ليبيا', lat: 32.8872, lng: 13.1913, method: 'egypt', ianaTz: 'Africa/Tripoli' },
  { id: 'khartoum', name: 'الخرطوم، السودان', lat: 15.5007, lng: 32.5599, method: 'egypt', ianaTz: 'Africa/Khartoum' },
  { id: 'sanaa', name: 'صنعاء، اليمن', lat: 15.3694, lng: 44.191, method: 'umm_alqura', ianaTz: 'Asia/Aden' },
  { id: 'muscat', name: 'مسقط، عُمان', lat: 23.588, lng: 58.3829, method: 'umm_alqura', ianaTz: 'Asia/Muscat' },
  { id: 'manama', name: 'المنامة، البحرين', lat: 26.2285, lng: 50.586, method: 'umm_alqura', ianaTz: 'Asia/Bahrain' },
  { id: 'istanbul', name: 'إسطنبول، تركيا', lat: 41.0082, lng: 28.9784, method: 'mwl', ianaTz: 'Europe/Istanbul' },
  { id: 'london', name: 'لندن، المملكة المتحدة', lat: 51.5074, lng: -0.1278, method: 'mwl', ianaTz: 'Europe/London' },
  { id: 'paris', name: 'باريس، فرنسا', lat: 48.8566, lng: 2.3522, method: 'mwl', ianaTz: 'Europe/Paris' },
  { id: 'newyork', name: 'نيويورك، الولايات المتحدة', lat: 40.7128, lng: -74.006, method: 'isna', ianaTz: 'America/New_York' },
  { id: 'jakarta', name: 'جاكرتا، إندونيسيا', lat: -6.2088, lng: 106.8456, method: 'mwl', ianaTz: 'Asia/Jakarta' },
  { id: 'kualalumpur', name: 'كوالالمبور، ماليزيا', lat: 3.139, lng: 101.6869, method: 'mwl', ianaTz: 'Asia/Kuala_Lumpur' }
];

export const DAILY_PRAYERS_META = [
  { key: 'fajrPrayer', id: 'fajr', name: 'الفجر', short: 'الفجر', adhkarCat: 'sabah' },
  { key: 'dhuhrPrayer', id: 'dhuhr', name: 'الظهر', short: 'الظهر', adhkarCat: 'salah' },
  { key: 'asrPrayer', id: 'asr', name: 'العصر', short: 'العصر', adhkarCat: 'masaa' },
  { key: 'maghribPrayer', id: 'maghrib', name: 'المغرب', short: 'المغرب', adhkarCat: 'masaa' },
  { key: 'ishaPrayer', id: 'isha', name: 'العشاء', short: 'العشاء', adhkarCat: 'nawm' }
];

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function dsin(d) {
  return Math.sin(d * DEG2RAD);
}
function dcos(d) {
  return Math.cos(d * DEG2RAD);
}
function dtan(d) {
  return Math.tan(d * DEG2RAD);
}
function darcsin(x) {
  return Math.asin(Math.max(-1, Math.min(1, x))) * RAD2DEG;
}
function darccos(x) {
  return Math.acos(Math.max(-1, Math.min(1, x))) * RAD2DEG;
}
function darctan2(y, x) {
  return Math.atan2(y, x) * RAD2DEG;
}
function darccot(x) {
  return Math.atan(1 / x) * RAD2DEG;
}
function fixAngle(a) {
  const res = a - 360 * Math.floor(a / 360);
  return res < 0 ? res + 360 : res;
}
function fixHour(h) {
  const res = h - 24 * Math.floor(h / 24);
  return res < 0 ? res + 24 : res;
}

function julianDate(year, month, day) {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function sunPosition(jd) {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = darctan2(dcos(e) * dsin(L), dcos(L)) / 15;
  const eqt = q / 15 - fixHour(RA);
  const decl = darcsin(dsin(e) * dsin(L));
  return { declination: decl, equation: eqt };
}

function computeMidDay(jd, timeHours, lng, tz) {
  const { equation } = sunPosition(jd + timeHours / 24 - tz / 24);
  return fixHour(12 - equation + tz - lng / 15);
}

function computeSunAngleTime(jd, angle, timeHours, lat, lng, tz, isMorning) {
  const { declination: decl } = sunPosition(jd + timeHours / 24 - tz / 24);
  const noon = computeMidDay(jd, timeHours, lng, tz);
  const numerator = -dsin(angle) - dsin(decl) * dsin(lat);
  const denominator = dcos(decl) * dcos(lat);
  if (Math.abs(denominator) < 1e-6) return null;
  const ratio = numerator / denominator;
  if (ratio > 1 || ratio < -1) return null;
  const t = darccos(ratio) / 15;
  return noon + (isMorning ? -t : t);
}

function computeAsrTime(jd, factor, timeHours, lat, lng, tz) {
  const { declination } = sunPosition(jd + timeHours / 24 - tz / 24);
  const angle = -darccot(factor + dtan(Math.abs(lat - declination)));
  return computeSunAngleTime(jd, angle, timeHours, lat, lng, tz, false);
}

function getTimezonePartsAndOffset(date, ianaTz = null) {
  if (ianaTz) {
    try {
      const dtf = new Intl.DateTimeFormat('en-US', {
        timeZone: ianaTz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
      const parts = Object.fromEntries(dtf.formatToParts(date).map((p) => [p.type, p.value]));
      const year = Number(parts.year);
      const month = Number(parts.month);
      const day = Number(parts.day);
      const hour = Number(parts.hour) % 24;
      const minute = Number(parts.minute);
      const second = Number(parts.second);
      const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
      const tz = (asUtc - Math.floor(date.getTime() / 1000) * 1000) / 3600000;
      if (Number.isFinite(year) && Number.isFinite(tz)) {
        return { year, month, day, tz, ianaTz };
      }
    } catch {
      // Fallback to browser timezone below
    }
  }
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    tz: -date.getTimezoneOffset() / 60,
    ianaTz: null
  };
}

export function getDefaultLocation(settings = null) {
  const saved = settings?.prayerLocation;
  const parsedLat = Number(saved?.lat);
  const parsedLng = Number(saved?.lng);
  if (
    saved &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180
  ) {
    const lat = parsedLat;
    const lng = parsedLng;
    const source = saved.source || 'manual';
    const matchedPreset =
      source !== 'gps'
        ? PRESET_CITIES.find((c) => Math.abs(c.lat - lat) < 0.05 && Math.abs(c.lng - lng) < 0.05)
        : null;
    return {
      city: String(saved.city || 'موقعك المحدد'),
      lat,
      lng,
      method: saved.method || 'egypt',
      asrSchool: saved.asrSchool === 'hanafi' ? 'hanafi' : 'shafi',
      ianaTz: saved.ianaTz || matchedPreset?.ianaTz || null,
      source,
      updatedAt: saved.updatedAt || null
    };
  }

  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    tz = '';
  }

  let fallbackId = 'cairo';
  if (/Riyadh|Asia\/Dubai|Asia\/Qatar|Asia\/Kuwait/i.test(tz)) fallbackId = 'makkah';
  else if (/Amman/i.test(tz)) fallbackId = 'amman';
  else if (/Jerusalem/i.test(tz)) fallbackId = 'jerusalem';
  else if (/Baghdad/i.test(tz)) fallbackId = 'baghdad';
  else if (/Tunis/i.test(tz)) fallbackId = 'tunis';
  else if (/Algiers/i.test(tz)) fallbackId = 'algiers';
  else if (/Casablanca/i.test(tz)) fallbackId = 'rabat';
  else if (/Istanbul/i.test(tz)) fallbackId = 'istanbul';
  else if (/London/i.test(tz)) fallbackId = 'london';
  else if (/New_York/i.test(tz)) fallbackId = 'newyork';

  const preset = PRESET_CITIES.find((c) => c.id === fallbackId) || PRESET_CITIES[0];
  return {
    city: preset.name,
    lat: preset.lat,
    lng: preset.lng,
    method: preset.method,
    asrSchool: 'shafi',
    ianaTz: preset.ianaTz || null,
    source: 'default',
    updatedAt: null
  };
}

/**
 * يحسب مواقيت الصلاة ليوم معين ويعود بدقائق اليوم (من منتصف الليل 0..1440) وكائنات Date
 */
export function computePrayerTimes(date = new Date(), locationInput = null) {
  const loc = locationInput || getDefaultLocation();
  const method = PRAYER_METHODS.find((m) => m.id === loc.method) || PRAYER_METHODS[0];
  const asrFactor = loc.asrSchool === 'hanafi' ? 2 : 1;

  const { year, month, day, tz, ianaTz } = getTimezonePartsAndOffset(date, loc.ianaTz || null);
  const jd = julianDate(year, month, day);

  // Two-pass iterative refinement for high astronomical accuracy
  let fajr = 5;
  let sunrise = 6;
  let dhuhr = 12;
  let asr = 15.5;
  let maghrib = 18;
  let isha = 19.5;

  for (let pass = 0; pass < 2; pass++) {
    dhuhr = computeMidDay(jd, dhuhr, loc.lng, tz);
    const nextSunrise = computeSunAngleTime(jd, 0.833, sunrise, loc.lat, loc.lng, tz, true);
    sunrise = nextSunrise !== null ? nextSunrise : fixHour(dhuhr - 6);
    const nextAsr = computeAsrTime(jd, asrFactor, asr, loc.lat, loc.lng, tz);
    asr = nextAsr !== null ? nextAsr : fixHour(dhuhr + 3);
    const nextMaghrib = computeSunAngleTime(jd, 0.833, maghrib, loc.lat, loc.lng, tz, false);
    maghrib = nextMaghrib !== null ? nextMaghrib : fixHour(dhuhr + 6);

    const nightHours = fixHour(sunrise - maghrib);
    const rawFajr = computeSunAngleTime(jd, method.fajrAngle, fajr, loc.lat, loc.lng, tz, true);
    if (rawFajr !== null && rawFajr < sunrise) {
      fajr = rawFajr;
    } else {
      fajr = sunrise - (method.fajrAngle / 60) * nightHours;
    }

    if (method.ishaMinutes) {
      isha = maghrib + method.ishaMinutes / 60;
    } else {
      const rawIsha = computeSunAngleTime(jd, method.ishaAngle || 17.5, isha, loc.lat, loc.lng, tz, false);
      if (rawIsha !== null && rawIsha > maghrib) {
        isha = rawIsha;
      } else {
        isha = maghrib + ((method.ishaAngle || 17.5) / 60) * nightHours;
      }
    }
  }

  function hoursToEntry(id, label, hoursDecimal) {
    const cleanHours = fixHour(hoursDecimal);
    const totalMinutes = Math.round(cleanHours * 60) % 1440;
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    const dayDelta = Math.floor(hoursDecimal / 24);
    const dObj = ianaTz
      ? new Date(Date.UTC(year, month - 1, day + dayDelta, h, m, 0, 0) - Math.round(tz * 3600000))
      : new Date(year, month - 1, day + dayDelta, h, m, 0, 0);
    return {
      id,
      label,
      minutes: totalMinutes,
      date: dObj,
      formatted: formatTimeAr12(dObj, ianaTz)
    };
  }

  const times = {
    fajr: hoursToEntry('fajr', 'الفجر', fajr),
    sunrise: hoursToEntry('sunrise', 'الشروق', sunrise),
    dhuhr: hoursToEntry('dhuhr', 'الظهر', dhuhr),
    asr: hoursToEntry('asr', 'العصر', asr),
    maghrib: hoursToEntry('maghrib', 'المغرب', maghrib),
    isha: hoursToEntry('isha', 'العشاء', isha)
  };

  return {
    location: loc,
    method,
    times,
    orderedPrayers: [times.fajr, times.dhuhr, times.asr, times.maghrib, times.isha],
    allPoints: [times.fajr, times.sunrise, times.dhuhr, times.asr, times.maghrib, times.isha]
  };
}

export function formatTimeAr12(dateObj, ianaTz = null) {
  try {
    const opts = {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    };
    if (ianaTz) opts.timeZone = ianaTz;
    return new Intl.DateTimeFormat('ar-EG', opts).format(dateObj);
  } catch {
    const h = dateObj.getHours();
    const m = String(dateObj.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }
}

export function formatCountdownAr(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  const arabicDigits = (str) => String(str).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  return h > 0
    ? arabicDigits(`${h}:${pad(m)}:${pad(s)}`)
    : arabicDigits(`${pad(m)}:${pad(s)}`);
}

/**
 * حساب زاوية القبلة من الموقع الحالي نحو الكعبة المشرفة (21.4225° N, 39.8262° E)
 */
export function computeQiblaBearing(lat, lng) {
  const kaabaLat = 21.422487;
  const kaabaLng = 39.826206;
  if (Math.hypot(lat - kaabaLat, lng - kaabaLng) < 0.015) {
    return { degrees: 0, directionLabel: 'داخل الحرم المكي الشريف', atKaaba: true };
  }
  const dLng = (kaabaLng - lng) * DEG2RAD;
  const lat1 = lat * DEG2RAD;
  const lat2 = kaabaLat * DEG2RAD;
  const y = Math.sin(dLng);
  const x = Math.cos(lat1) * Math.tan(lat2) - Math.sin(lat1) * Math.cos(dLng);
  const deg = fixAngle(Math.atan2(y, x) * RAD2DEG);
  const rounded = Math.round(deg);

  const dirs = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'];
  const dirLabel = dirs[Math.round(deg / 45) % 8];
  return { degrees: rounded, directionLabel: dirLabel, atKaaba: false };
}

/**
 * تحديد الموقع الحالي عبر GPS + محاولة جلب اسم المدينة بالعربية مع مهلة آمنة
 */
export async function detectUserLocationGPS() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('المتصفح الحالي لا يدعم تحديد الموقع الجغرافي؛ اختر مدينتك من القائمة بالأسفل.');
  }

  let pos;
  try {
    pos = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000
      });
    });
  } catch (geoErr) {
    const code = geoErr?.code;
    if (code === 1) {
      throw new Error('لم يُمنح إذن الموقع الجغرافي (أو تم حظره في نافذة المعاينة)؛ يمكنك اختيار مدينتك من القائمة بالأسفل.');
    }
    if (code === 2) {
      throw new Error('تعذر تحديد الإحداثيات تلقائيًا من المتصفح حاليًا؛ اختر مدينتك من القائمة بالأسفل.');
    }
    if (code === 3) {
      throw new Error('انتهت مهلة تحديد الموقع؛ يمكنك المحاولة مجددًا أو اختيار مدينتك من القائمة.');
    }
    throw new Error('تعذر تحديد الموقع حاليًا؛ اختر مدينتك من القائمة بالأسفل.');
  }

  const lat = Number(pos.coords.latitude.toFixed(4));
  const lng = Number(pos.coords.longitude.toFixed(4));

  // Auto-pick best method based on rough coordinates (Egypt vs Gulf vs Rest)
  let suggestedMethod = 'mwl';
  if (lat >= 22 && lat <= 32 && lng >= 24 && lng <= 37) suggestedMethod = 'egypt';
  else if (lat >= 16 && lat <= 32 && lng >= 34 && lng <= 60) suggestedMethod = 'umm_alqura';
  else if (lng < -30) suggestedMethod = 'isna';

  // Nearest preset city check within ~40km for instant offline name fallback
  let nearestCity = null;
  let bestDist = Infinity;
  for (const c of PRESET_CITIES) {
    const dist = Math.hypot(c.lat - lat, c.lng - lng);
    if (dist < bestDist) {
      bestDist = dist;
      nearestCity = c;
    }
  }

  let cityName =
    bestDist < 0.45 && nearestCity
      ? nearestCity.name
      : `موقعك (${lat.toFixed(2)}°، ${lng.toFixed(2)}°)`;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3200);
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=ar`,
      { signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
      const geo = await res.json();
      const cityPart = geo.city || geo.locality || geo.principalSubdivision;
      const countryPart = geo.countryName;
      if (cityPart) {
        cityName = countryPart ? `${cityPart}، ${countryPart}` : cityPart;
      }
    }
  } catch {
    // Fallback name already set cleanly
  }

  return {
    city: cityName,
    lat,
    lng,
    method: suggestedMethod,
    source: 'gps',
    updatedAt: new Date().toISOString()
  };
}

/**
 * محرك التوقيت المرتبط بمواقيت الصلاة اليومية وحالة إنجاز المستخدم
 */
export function getSmartSpiritualContext({
  now = new Date(),
  settings = null,
  routine = {},
  adhkarProgressMap = null
} = {}) {
  const loc = getDefaultLocation(settings);
  const calc = computePrayerTimes(now, loc);
  const { times } = calc;

  const nowMs = now.getTime();
  const points = calc.orderedPrayers;
  let currentPrayer = times.isha;
  let nextPrayer = null;
  let nextDate = null;

  for (let i = 0; i < points.length; i++) {
    if (nowMs < points[i].date.getTime()) {
      nextPrayer = points[i];
      nextDate = points[i].date;
      currentPrayer = i === 0 ? times.isha : points[i - 1];
      break;
    }
  }

  if (!nextPrayer || !nextDate) {
    const tomorrowCalc = computePrayerTimes(new Date(nowMs + 86400000), loc);
    nextPrayer = tomorrowCalc.times.fajr;
    nextDate = tomorrowCalc.times.fajr.date;
    currentPrayer = times.isha;
  }

  const timeToNextMs = Math.max(0, nextDate.getTime() - nowMs);
  const countdownText = formatCountdownAr(timeToNextMs);

  const sabahDone = Boolean(
    routine?.morningAdhkar ||
      (adhkarProgressMap?.sabah?.completedAt)
  );
  const masaaDone = Boolean(
    routine?.eveningAdhkar ||
      (adhkarProgressMap?.masaa?.completedAt)
  );

  const tFajr = times.fajr.date.getTime();
  const tSunrise = times.sunrise.date.getTime();
  const tDuhaEnd = times.dhuhr.date.getTime() - 10 * 60000;
  const tDhuhr = times.dhuhr.date.getTime();
  const tAsr = times.asr.date.getTime();
  const tMaghrib = times.maghrib.date.getTime();
  const tIsha = times.isha.date.getTime();
  const tLastThird = new Date(times.fajr.date.getTime() - 2 * 3600000).getTime();

  let badge = '';
  let title = '';
  let subtitle = '';
  let adhkarHref = '/surah.html';
  let adhkarLabel = 'فتح المصحف الآن';
  let reminderAction = null;

  if (nowMs >= tFajr && nowMs < tSunrise) {
    badge = 'بعد الفجر · أذكار الصباح';
    title = 'وقت الفجر وأذكار الصباح';
    subtitle = sabahDone
      ? `أُتمّت أذكار الصباح — يتبقى على الشروق ${formatCountdownAr(tSunrise - nowMs)}.`
      : `السنة الآن أذكار الصباح وورد التلاوة قبل الشروق (${times.sunrise.formatted}).`;
    adhkarHref = '/adhkar-details.html?category=sabah';
    adhkarLabel = sabahDone ? 'مراجعة أذكار الصباح' : 'أذكار الصباح';
    if (!sabahDone) reminderAction = { title: 'وقت أذكار الصباح (بعد الفجر)', desc: `الشروق الساعة ${times.sunrise.formatted}`, href: adhkarHref };
  } else if (nowMs >= tSunrise && nowMs < tDuhaEnd) {
    if (!sabahDone && nowMs < tSunrise + 3 * 3600000) {
      badge = 'الصباح · الأذكار والضحى';
      title = 'وقت أذكار الصباح وصلاة الضحى';
      subtitle = `أذكار الصباح متاحة قبل صلاة الظهر (${times.dhuhr.formatted}).`;
      adhkarHref = '/adhkar-details.html?category=sabah';
      adhkarLabel = 'أذكار الصباح';
      reminderAction = { title: 'أذكار الصباح', desc: `متاحة قبل الظهر (${times.dhuhr.formatted})`, href: adhkarHref };
    } else {
      badge = 'الضحى · المراجعة والحفظ';
      title = 'وقت الضحى ومراجعة الحفظ';
      subtitle = `مراجعة التسميع وتثبيت الورد قبل أذان الظهر (${times.dhuhr.formatted}).`;
      adhkarHref = '/tasmee3.html';
      adhkarLabel = 'بدء التسميع';
    }
  } else if (nowMs >= tDuhaEnd && nowMs < tAsr) {
    badge = nowMs < tDhuhr ? 'قُبيل الظهر' : 'الظهر · التلاوة والتدبر';
    title = nowMs < tDhuhr ? `اقترب أذان الظهر (${times.dhuhr.formatted})` : 'وقت الظهر وأذكار الصلاة';
    subtitle = `وقت مناسب لتلاوة وجه من المصحف قبل أذان العصر (${times.asr.formatted}).`;
    adhkarHref = nowMs >= tDhuhr ? '/adhkar-details.html?category=salah' : '/surah.html';
    adhkarLabel = nowMs >= tDhuhr ? 'أذكار بعد الصلاة' : 'فتح المصحف';
  } else if (nowMs >= tAsr && nowMs < tMaghrib) {
    badge = 'بعد العصر · أذكار المساء';
    title = 'وقت أذكار المساء';
    subtitle = masaaDone
      ? `أُتمّت أذكار المساء — يتبقى على المغرب ${formatCountdownAr(tMaghrib - nowMs)}.`
      : `السنة الآن أذكار المساء قبل غروب الشمس (${times.maghrib.formatted}).`;
    adhkarHref = '/adhkar-details.html?category=masaa';
    adhkarLabel = masaaDone ? 'مراجعة أذكار المساء' : 'أذكار المساء';
    if (!masaaDone) reminderAction = { title: 'وقت أذكار المساء (بعد العصر)', desc: `المغرب الساعة ${times.maghrib.formatted}`, href: adhkarHref };
  } else if (nowMs >= tMaghrib && nowMs < tIsha) {
    badge = 'المغرب · أذكار المساء';
    title = masaaDone ? 'ما بين المغرب والعشاء' : 'وقت المغرب وأذكار المساء';
    subtitle = masaaDone
      ? `وقت تلاوة ومراجعة قبل أذان العشاء (${times.isha.formatted}).`
      : `أذكار المساء متاحة قبل صلاة العشاء (${times.isha.formatted}).`;
    adhkarHref = masaaDone ? '/surah.html' : '/adhkar-details.html?category=masaa';
    adhkarLabel = masaaDone ? 'فتح المصحف' : 'أذكار المساء';
    if (!masaaDone) reminderAction = { title: 'أذكار المساء', desc: `قبل العشاء (${times.isha.formatted})`, href: adhkarHref };
  } else if (nowMs >= tLastThird && nowMs < tFajr) {
    badge = 'ثلث الليل الآخر';
    title = 'وقت السَّحَر والاستغفار';
    subtitle = `مراجعة هادئة قبل أذان الفجر بعد ${countdownText}.`;
    adhkarHref = '/surah.html';
    adhkarLabel = 'فتح المصحف';
  } else {
    badge = 'بعد العشاء · أذكار النوم';
    title = 'الوتر وأذكار النوم';
    subtitle = 'صلاة الوتر وأذكار النوم وورد التلاوة المسائي.';
    adhkarHref = '/adhkar-details.html?category=nawm';
    adhkarLabel = 'أذكار النوم';
  }

  const prayersDoneCount = DAILY_PRAYERS_META.filter((p) => Boolean(routine?.[p.key])).length;

  return {
    location: loc,
    method: calc.method,
    calc,
    times,
    orderedPrayers: calc.orderedPrayers,
    allPoints: calc.allPoints,
    currentPrayer,
    nextPrayer: {
      ...nextPrayer,
      date: nextDate,
      countdownText,
      remainingMs: timeToNextMs
    },
    window: {
      badge,
      title,
      subtitle,
      adhkarHref,
      adhkarLabel
    },
    reminderAction,
    prayersDoneCount,
    totalPrayers: DAILY_PRAYERS_META.length
  };
}
