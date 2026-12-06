// CalendarPatch — lunar Hijri dates as Iran's official calendar gives them.
// The browser's Umm al-Qura calendar (Intl) is the base; month starts taken from Iran's official 1405 calendar replace it where known, because the two often differ by a day (checked 2026-11-21 against the official lunar holidays of 1405: 7 of 16 were one day apart).
// Works in the browser (globalThis.CPHijri) and in Node (module.exports).
(function (root) {
  'use strict';
  const J = root.CPJ || (typeof require === 'function' ? require('./jalali.js') : null);

  const MONTHS = ['محرم', 'صفر', 'ربیع‌الاول', 'ربیع‌الثانی', 'جمادی‌الاول', 'جمادی‌الثانی', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذی‌القعده', 'ذی‌الحجه'];

  // First day of each lunar month in Iran's official calendar, as a Gregorian date, worked out from the official 1405 holidays (holiday date minus its day of the month).
  // Add a year's months here when its official calendar is published.
  const OFFICIAL = {
    '1447/10': [2026, 3, 21], // عید فطر on 1 Farvardin 1405
    '1447/12': [2026, 5, 18], // عید قربان, 10 Dhu al-Hijjah, on 6 Khordad
    '1448/1': [2026, 6, 16], // تاسوعا and عاشورا on 3 and 4 Tir
    '1448/2': [2026, 7, 16], // اربعین, 20 Safar, on 13 Mordad
    '1448/3': [2026, 8, 14], // 8 and 17 Rabi al-Awwal on 30 Mordad and 8 Shahrivar
    '1448/6': [2026, 11, 11], // 3 Jumada al-Thani on 22 Aban
    '1448/7': [2026, 12, 11], // 13 and 27 Rajab on 2 and 16 Dey
    '1448/8': [2027, 1, 10], // 15 Shaban on 4 Bahman
    '1448/9': [2027, 2, 8], // 21 Ramadan on 9 Esfand
    '1448/10': [2027, 3, 10], // عید فطر on 19 Esfand
  };
  const OFFICIAL_N = {};
  for (const k of Object.keys(OFFICIAL)) OFFICIAL_N[k] = J.gDays(...OFFICIAL[k]);
  const officialFrom = Math.min(...Object.values(OFFICIAL_N)) - 60, officialTo = Math.max(...Object.values(OFFICIAL_N)) + 60;

  let fmt = null;
  // Umm al-Qura date of a day number: [hy, hm, hd].
  function umalqura(n) {
    if (!fmt) fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const g = J.fromDays(n);
    const parts = fmt.formatToParts(new Date(Date.UTC(g[0], g[1] - 1, g[2], 12)));
    const get = (t) => +(parts.find((p) => p.type === t) || {}).value;
    return [get('year'), get('month'), get('day')];
  }
  const key = (hy, hm) => hy + '/' + hm;
  const prevM = (hy, hm) => (hm === 1 ? [hy - 1, 12] : [hy, hm - 1]);
  const nextM = (hy, hm) => (hm === 12 ? [hy + 1, 1] : [hy, hm + 1]);

  const cache = new Map();
  // Lunar date of a day number: [hy, hm, hd, official], official being true when Iran's own month start was used.
  function fromDays(n) {
    if (cache.has(n)) return cache.get(n);
    const [hy, hm, hd] = umalqura(n);
    const uCur = n - hd + 1;
    const uPrev = (() => { const p = umalqura(uCur - 1); return uCur - 1 - p[2] + 1; })();
    const uNext = umalqura(uCur + 29)[2] === 1 ? uCur + 29 : uCur + 30;
    const cands = [[...prevM(hy, hm), uPrev], [hy, hm, uCur], [...nextM(hy, hm), uNext]].map(([y, m, u]) => {
      const o = OFFICIAL_N[key(y, m)];
      if (o != null) return [y, m, o, true];
      // A month with no official start of its own still has to fit between official neighbours: 29 or 30 days on each side.
      let s = u;
      const nx = OFFICIAL_N[key(...nextM(y, m))], pv = OFFICIAL_N[key(...prevM(y, m))];
      if (nx != null) s = Math.min(Math.max(s, nx - 30), nx - 29);
      if (pv != null) s = Math.min(Math.max(s, pv + 29), pv + 30);
      return [y, m, s, false];
    });
    let best = null;
    for (const c of cands) if (c[2] <= n && (!best || c[2] > best[2])) best = c;
    const out = [best[0], best[1], n - best[2] + 1, best[3]];
    cache.set(n, out);
    return out;
  }
  const fromG = (y, m, d) => fromDays(J.gDays(y, m, d));
  // Whether this day falls where Iran's official months are known; elsewhere the date can be a day off.
  const isOfficialRange = (n) => n >= officialFrom && n <= officialTo;

  const fmtDay = ([hy, hm, hd]) => J.faDigits(hd) + ' ' + MONTHS[hm - 1] + ' ' + J.faDigits(hy);

  const api = { MONTHS, OFFICIAL, fromDays, fromG, fmtDay, isOfficialRange };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CPHijri = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
