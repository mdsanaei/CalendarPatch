// CalendarPatch — Jalali (Solar Hijri) date arithmetic, pure and dependency-free. Works in the browser (globalThis.CPJ) and in Node (module.exports) so the tests can run it directly.
(function (root) {
  'use strict';

  const DAY = 86400000;
  // Leap years by the 33-year rule, which agrees with the official astronomical calendar for every year this patch will meet (tested against the official Nowruz dates in test/jalali.test.js).
  const isLeap = (jy) => ((25 * jy + 11) % 33 + 33) % 33 < 8;
  const monthLength = (jy, jm) => (jm <= 6 ? 31 : jm <= 11 ? 30 : isLeap(jy) ? 30 : 29);
  const yearLength = (jy) => (isLeap(jy) ? 366 : 365);

  // Days since 1970-01-01 for a Gregorian date, computed in UTC so time zones and summer time cannot shift a day.
  const gDays = (gy, gm, gd) => Math.round(Date.UTC(gy, gm - 1, gd) / DAY);
  const fromDays = (n) => { const d = new Date(n * DAY); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };

  // Anchor: 1 Farvardin 1404 was 21 March 2025. Every other Nowruz is reached by adding or subtracting whole years from it.
  const ANCHOR_JY = 1404;
  const ANCHOR_DAYS = gDays(2025, 3, 21);
  const nowruzCache = new Map();
  const nowruzDays = (jy) => {
    if (nowruzCache.has(jy)) return nowruzCache.get(jy);
    let n = ANCHOR_DAYS;
    if (jy >= ANCHOR_JY) for (let y = ANCHOR_JY; y < jy; y++) n += yearLength(y);
    else for (let y = ANCHOR_JY - 1; y >= jy; y--) n -= yearLength(y);
    nowruzCache.set(jy, n);
    return n;
  };

  const jDays = (jy, jm, jd) => {
    let n = nowruzDays(jy);
    for (let m = 1; m < jm; m++) n += monthLength(jy, m);
    return n + jd - 1;
  };

  const daysToJ = (n) => {
    let jy = fromDays(n)[0] - 621;
    if (n < nowruzDays(jy)) jy--;
    let rest = n - nowruzDays(jy);
    let jm = 1;
    while (rest >= monthLength(jy, jm)) { rest -= monthLength(jy, jm); jm++; }
    return [jy, jm, rest + 1];
  };

  const toJalali = (gy, gm, gd) => daysToJ(gDays(gy, gm, gd));
  const toGregorian = (jy, jm, jd) => fromDays(jDays(jy, jm, jd));
  // 0 = Saturday … 6 = Friday, the Iranian week.
  const weekdayOfDays = (n) => (((n + 5) % 7) + 7) % 7; // 1970-01-01 was a Thursday (index 5).

  // Adds months to a Jalali date, clamping the day to the target month's length (31 Shahrivar + 1 month = 30 Mehr).
  const addJMonths = (jy, jm, jd, k) => {
    let idx = jy * 12 + (jm - 1) + k;
    const ny = Math.floor(idx / 12), nm = (idx % 12 + 12) % 12 + 1;
    return [ny, nm, Math.min(jd, monthLength(ny, nm))];
  };

  const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
  const WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

  const FA = '۰۱۲۳۴۵۶۷۸۹';
  const faDigits = (s) => String(s).replace(/[0-9]/g, (c) => FA[c]);
  const enDigits = (s) => String(s).replace(/[۰-۹]/g, (c) => FA.indexOf(c)).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660);

  // Google Calendar's day key: (year − 1970) × 512 + month × 32 + day. Decoded defensively; a value that does not decode to a real date returns null.
  const decodeDatekey = (k) => {
    k = Number(k);
    if (!Number.isFinite(k) || k <= 0) return null;
    const gy = Math.floor(k / 512) + 1970, gm = Math.floor((k % 512) / 32), gd = k % 32;
    if (gm < 1 || gm > 12 || gd < 1 || gd > 31) return null;
    const back = fromDays(gDays(gy, gm, gd));
    return back[1] === gm ? [gy, gm, gd] : null;
  };
  const encodeDatekey = (gy, gm, gd) => (gy - 1970) * 512 + gm * 32 + gd;

  const fmtDay = ([jy, jm, jd], { year = true, weekday = false } = {}) => {
    let s = faDigits(jd) + ' ' + MONTHS[jm - 1] + (year ? ' ' + faDigits(jy) : '');
    if (weekday) s = WEEKDAYS[weekdayOfDays(jDays(jy, jm, jd))] + ' ' + s;
    return s;
  };

  // Human title for a span of Jalali dates: «۲۳ تا ۲۹ آبان ۱۴۰۵», «۲۷ آبان تا ۳ آذر ۱۴۰۵», «۲۹ اسفند ۱۴۰۵ تا ۵ فروردین ۱۴۰۶».
  const fmtRange = (a, b) => {
    if (a[0] === b[0] && a[1] === b[1] && a[2] === b[2]) return fmtDay(a, { weekday: true });
    if (a[0] === b[0] && a[1] === b[1]) return faDigits(a[2]) + ' تا ' + faDigits(b[2]) + ' ' + MONTHS[a[1] - 1] + ' ' + faDigits(a[0]);
    if (a[0] === b[0]) return fmtDay(a, { year: false }) + ' تا ' + fmtDay(b);
    return fmtDay(a) + ' تا ' + fmtDay(b);
  };

  const api = {
    DAY, isLeap, monthLength, yearLength, gDays, fromDays, jDays, daysToJ, toJalali, toGregorian, weekdayOfDays, addJMonths,
    MONTHS, WEEKDAYS, WEEKDAYS_SHORT, faDigits, enDigits, decodeDatekey, encodeDatekey, fmtDay, fmtRange,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CPJ = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
