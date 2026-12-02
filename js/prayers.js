/**
 * prayers.js — حساب مواقيت الصلاة فلكيًا بدون إنترنت + اتجاه القبلة + النظام الذكي للتوقيت الروحي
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
  { id: 'cairo', name: 'القاهرة، مصر', lat: 30.0444, lng: 31.2357, method: 'egypt' },
  { id: 'alexandria', name: 'الإسكندرية، مصر', lat: 31.2001, lng: 29.9187, method: 'egypt' },
  { id: 'makkah', name: 'مكة المكرمة، السعودية', lat: 21.4225, lng: 39.8262, method: 'umm_alqura' },
  { id: 'madinah', name: 'المدينة المنورة، السعودية', lat: 24.4672, lng: 39.6112, method: 'umm_alqura' },
  { id: 'riyadh', name: 'الرياض، السعودية', lat: 24.7136, lng: 46.6753, method: 'umm_alqura' },
  { id: 'jeddah', name: 'جدة، السعودية', lat: 21.4858, lng: 39.1925, method: 'umm_alqura' },
  { id: 'dubai', name: 'دبي، الإمارات', lat: 25.2048, lng: 55.2708, method: 'umm_alqura' },
  { id: 'abudhabi', name: 'أبوظبي، الإمارات', lat: 24.4539, lng: 54.3773, method: 'umm_alqura' },
  { id: 'doha', name: 'الدوحة، قطر', lat: 25.2854, lng: 51.531, method: 'umm_alqura' },
  { id: 'kuwait', name: 'مدينة الكويت، الكويت', lat: 29.3759, lng: 47.9774, method: 'umm_alqura' },
  { id: 'amman', name: 'عمّان، الأردن', lat: 31.9454, lng: 35.9284, method: 'mwl' },
  { id: 'jerusalem', name: 'القدس الشريف، فلسطين', lat: 31.7683, lng: 35.2137, method: 'mwl' },
  { id: 'beirut', name: 'بيروت، لبنان', lat: 33.8938, lng: 35.5018, method: 'egypt' },
  { id: 'damascus', name: 'دمشق، سوريا', lat: 33.5138, lng: 36.2765, method: 'egypt' },
  { id: 'baghdad', name: 'بغداد، العراق', lat: 33.3152, lng: 44.3661, method: 'egypt' },
  { id: 'tunis', name: 'تونس العاصمة، تونس', lat: 36.8065, lng: 10.1815, method: 'egypt' },
  { id: 'algiers', name: 'الجزائر العاصمة، الجزائر', lat: 36.7538, lng: 3.0588, method: 'egypt' },
  { id: 'rabat', name: 'الرباط، المغرب', lat: 34.0209, lng: -6.8416, method: 'mwl' },
  { id: 'khartoum', name: 'الخرطوم، السودان', lat: 15.5007, lng: 32.5599, method: 'egypt' },
  { id: 'muscat', name: 'مسقط، عُمان', lat: 23.588, lng: 58.3829, method: 'umm_alqura' },
  { id: 'manama', name: 'المنامة، البحرين', lat: 26.2285, lng: 50.586, method: 'umm_alqura' },
  { id: 'istanbul', name: 'إسطنبول، تركيا', lat: 41.0082, lng: 28.9784, method: 'mwl' },
  { id: 'london', name: 'لندن، المملكة المتحدة', lat: 51.5074, lng: -0.1278, method: 'mwl' },
  { id: 'paris', name: 'باريس، فرنسا', lat: 48.8566, lng: 2.3522, method: 'mwl' },
  { id: 'newyork', name: 'نيويورك، الولايات المتحدة', lat: 40.7128, lng: -74.006, method: 'isna' },
  { id: 'jakarta', name: 'جاكرتا، إندونيسيا', lat: -6.2088, lng: 106.8456, method: 'mwl' },
  { id: 'kualalumpur', name: 'كوالالمبور، ماليزيا', lat: 3.139, lng: 101.6869, method: 'mwl' }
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
  const { declination } = sunPosition(jd + timeHours / 24 - tz / 24);
  const noon = computeMidDay(jd, timeHours, lng, tz);
  const numerator = -dsin(angle) - dsin(decl) * dsin(lat);
  const denominator = dcos(decl) * dcos(lat);
  if (Math.abs(denominator) < 1e-6) return noon;
  const ratio = numerator / denominator;
  if (ratio > 1 || ratio < -1) return noon;
  const t = darccos(ratio) / 15;
  return noon + (isMorning ? -t : t);
}

function computeAsrTime(jd, factor, timeHours, lat, lng, tz) {
  const { declination } = sunPosition(jd + timeHours / 24 - tz / 24);
  const noon = computeMidDay(jd, timeHours, lng, tz);
  const angle = -darccot(factor + dtan(Math.abs(lat - declination)));
  return computeSunAngleTime(jd, angle, timeHours, lat, lng, tz, false);
}

export function getDefaultLocation(settings = null) {
  const saved = settings?.prayerLocation;
  if (saved && Number.isFinite(Number(saved.lat)) && Number.isFinite(Number(saved.lng))) {
    return {
      city: String(saved.city || 'موقعك المحدد'),
      lat: Number(saved.lat),
      lng: Number(saved.lng),
      method: saved.method || 'egypt',
      asrSchool: saved.asrSchool === 'hanafi' ? 'hanafi' : 'shafi',
      source: saved.source || 'manual',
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

  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const tz = -date.getTimezoneOffset() / 60;
  const jd = julianDate(year, month, day);

  // Two-pass iterative refinement for high astronomical accuracy
  let fajr = 5;
  let sunrise = 6;
  let dhuhr = 12;
  let asr = 15.5;
  let maghrib = 18;
  let isha = 19.5;

  for (let pass = 0; pass < 2; pass++) {
    fajr = computeSunAngleTime(jd, method.fajrAngle, fajr, loc.lat, loc.lng, tz, true);
    sunrise = computeSunAngleTime(jd, 0.833, sunrise, loc.lat, loc.lng, tz, true);
    dhuhr = computeMidDay(jd, dhuhr, loc.lat ? loc.lng : loc.lng, tz);
    asr = computeAsrTime(jd, asrFactor, asr, loc.lat, loc.lng, tz);
    maghrib = computeSunAngleTime(jd, 0.833, maghrib, loc.lat, loc.lng, tz, false);
    if (method.ishaMinutes) {
      isha = fixHour(maghrib + method.ishaMinutes / 60);
    } else {
      isha = computeSunAngleTime(jd, method.ishaAngle || 17.5, isha, loc.lat, loc.lng, tz, false);
    }
  }

  function hoursToEntry(id, label, hoursDecimal) {
    const cleanHours = fixHour(hoursDecimal);
    const totalMinutes = Math.round(cleanHours * 60) % 1440;
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    const dObj = new Date(year, month - 1, day, h, m, 0, 0);
    return {
      id,
      label,
      minutes: totalMinutes,
      date: dObj,
      formatted: formatTimeAr12(dObj)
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

export function formatTimeAr12(dateObj) {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }).format(dateObj);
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
  const dLng = (kaabaLng - lng) * DEG2RAD;
  const lat1 = lat * DEG2RAD;
  const lat2 = kaabaLat * DEG2RAD;
  const y = Math.sin(dLng);
  const x = Math.cos(lat1) * Math.tan(lat2) - Math.sin(lat1) * Math.cos(dLng);
  const deg = fixAngle(Math.atan2(y, x) * RAD2DEG);
  const rounded = Math.round(deg);

  const dirs = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'];
  const dirLabel = dirs[Math.round(deg / 45) % 8];
  return { degrees: rounded, directionLabel: dirLabel };
}

/**
 * تحديد الموقع الحالي عبر GPS + محاولة جلب اسم المدينة بالعربية مع مهلة آمنة
 */
export async function detectUserLocationGPS() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('المتصفح الحالي لا يدعم تحديد الموقع الجغرافي');
  }

  const pos = await new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 300000
    });
  });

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
 * محرك التوقيت الذكي المرتبط فعليًا بمواقيت الصلاة اليومية وحالة إنجاز المستخدم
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
  let nextPrayer = times.fajr;
  let nextDate = new Date(times.fajr.date.getTime() + 86400000);

  for (let i = 0; i < points.length; i++) {
    if (nowMs < points[i].date.getTime()) {
      nextPrayer = points[i];
      nextDate = points[i].date;
      currentPrayer = i === 0 ? times.isha : points[i - 1];
      break;
    }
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
    badge = 'بعد الفجر · وقت أذكار الصباح';
    title = 'الآن وقت الفجر وأذكار الصباح المباركة';
    subtitle = sabahDone
      ? `بارك الله فيك! أتممت أذكار الصباح — يتبقى على الشروق ${formatCountdownAr(tSunrise - nowMs)}، واصل ورد التلاوة أو التسميع.`
      : `السنة الآن بدء اليوم بأذكار الصباح ووردك القرآني قبل شروق الشمس (${times.sunrise.formatted}).`;
    adhkarHref = '/adhkar-details.html?category=sabah';
    adhkarLabel = sabahDone ? 'مراجعة أذكار الصباح' : 'ابدأ أذكار الصباح الآن';
    if (!sabahDone) reminderAction = { title: 'الآن وقت أذكار الصباح (بعد الفجر)', desc: `الشروق الساعة ${times.sunrise.formatted}`, href: adhkarHref };
  } else if (nowMs >= tSunrise && nowMs < tDuhaEnd) {
    if (!sabahDone && nowMs < tSunrise + 3 * 3600000) {
      badge = 'الصباح · أذكار الصباح والضحى';
      title = 'وقت أذكار الصباح وصلاة الضحى';
      subtitle = `لم تُسجَّل أذكار الصباح بعد؛ يمكنك قراءتها الآن ثم تثبيت وردك اليومي حتى صلاة الظهر (${times.dhuhr.formatted}).`;
      adhkarHref = '/adhkar-details.html?category=sabah';
      adhkarLabel = 'قراءة أذكار الصباح';
      reminderAction = { title: 'أذكار الصباح متاحة الآن', desc: 'أضف حصن الصباح لروتينك قبل الظهر', href: adhkarHref };
    } else {
      badge = 'وقت الضحى · الحفظ والتثبيت';
      title = 'وقت صلاة الضحى ومراجعة الحفظ';
      subtitle = `أصفى أوقات التثبيت وتكرار التسميع (٣٣ مرة) قبل أذان الظهر الساعة ${times.dhuhr.formatted}.`;
      adhkarHref = '/tasmee3.html';
      adhkarLabel = 'بدء ورد التسميع';
    }
  } else if (nowMs >= tDuhaEnd && nowMs < tAsr) {
    badge = nowMs < tDhuhr ? 'قُبيل الظهر' : 'وقت الظهر · التلاوة والتدبر';
    title = nowMs < tDhuhr ? `اقترب أذان الظهر (${times.dhuhr.formatted})` : 'وقت الظهر وأذكار بعد الصلاة';
    subtitle = `خصّص دقائق الآن لتلاوة وجه من المصحف أو تدوين فائدة تدبرية قبل أذان العصر (${times.asr.formatted}).`;
    adhkarHref = nowMs >= tDhuhr ? '/adhkar-details.html?category=salah' : '/surah.html';
    adhkarLabel = nowMs >= tDhuhr ? 'أذكار بعد الصلاة' : 'تلاوة وجه من المصحف';
  } else if (nowMs >= tAsr && nowMs < tMaghrib) {
    badge = 'بعد العصر · وقت أذكار المساء';
    title = 'الآن وقت أذكار المساء والمراجعة';
    subtitle = masaaDone
      ? `أتممت أذكار المساء بحمد الله — يتبقى على المغرب ${formatCountdownAr(tMaghrib - nowMs)}.`
      : `السنة الآن قراءة أذكار المساء قبل غروب الشمس وأذان المغرب (${times.maghrib.formatted}).`;
    adhkarHref = '/adhkar-details.html?category=masaa';
    adhkarLabel = masaaDone ? 'مراجعة أذكار المساء' : 'ابدأ أذكار المساء الآن';
    if (!masaaDone) reminderAction = { title: 'الآن وقت أذكار المساء (بعد العصر)', desc: `المغرب الساعة ${times.maghrib.formatted}`, href: adhkarHref };
  } else if (nowMs >= tMaghrib && nowMs < tIsha) {
    badge = 'وقت المغرب · حصّن مساءك';
    title = masaaDone ? 'ما بين المغرب والعشاء · تلاوة وتدبر' : 'وقت المغرب وأذكار المساء';
    subtitle = masaaDone
      ? `استثمر ما بين المغرب والعشاء في تلاوة هادئة قبل أذان العشاء (${times.isha.formatted}).`
      : `بادر بإتمام أذكار المساء الآن قبل صلاة العشاء (${times.isha.formatted}).`;
    adhkarHref = masaaDone ? '/surah.html' : '/adhkar-details.html?category=masaa';
    adhkarLabel = masaaDone ? 'فتح المصحف' : 'فتح أذكار المساء';
    if (!masaaDone) reminderAction = { title: 'تذكير أذكار المساء', desc: `أتمّها قبل العشاء (${times.isha.formatted})`, href: adhkarHref };
  } else if (nowMs >= tLastThird && nowMs < tFajr) {
    badge = 'ثلث الليل الآخر · السَّحَر';
    title = 'وقت السَّحَر والاستغفار وقرب الفجر';
    subtitle = `مناجاة ومراجعة هادئة لوردك قبل أذان الفجر بعد ${countdownText}.`;
    adhkarHref = '/surah.html';
    adhkarLabel = 'فتح المصحف للتلاوة';
  } else {
    badge = 'بعد العشاء · سكون الليل';
    title = 'الوتر وأذكار النوم والمراجعة الهادئة';
    subtitle = 'اختم يومك بصلاة العشاء والوتر وقراءة أذكار النوم وتلاوة وجهٍ مطمئن قبل المنام.';
    adhkarHref = '/adhkar-details.html?category=nawm';
    adhkarLabel = 'فتح أذكار النوم';
  }

  const prayersDoneCount = DAILY_PRAYERS_META.filter((p) => Boolean(routine?.[p.key])).length;

  return {
    location: loc,
    calc,
    times,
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
