// CalendarPatch — reading dates out of text, pure and dependency-free (globalThis.CPParse in the browser, module.exports in Node).
// Two jobs: (1) the owner's Persian phrases in the «go to date» and «quick event» boxes, (2) Gregorian dates that Google Calendar writes into its own pages, in whatever language the page is in.
(function (root) {
  'use strict';
  const J = typeof module === 'object' && module.exports ? require('./jalali.js') : root.CPJ;

  // Arabic yeh/kaf to Persian, every digit to Latin, the many spellings of a half-space to one.
  const norm = (s) => J.enDigits(String(s)).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[‌‏‎]/g, '‌').replace(/\s+/g, ' ');
  const SP = '[\\s\\u200c]*';

  const MONTH_ALT = J.MONTHS.map((m) => m.replace(/\s/g, '')).join('|');
  // Longest first, so «سه‌شنبه» and «یکشنبه» are not read as «شنبه».
  const WD = [['چهارشنبه', 4], ['پنجشنبه', 5], ['سه' + SP + 'شنبه', 3], ['یک' + SP + 'شنبه', 1], ['دو' + SP + 'شنبه', 2], ['شنبه', 0], ['جمعه', 6]];
  const B = '(?:^|(?<=[\\s،,.]))'; // a word start
  const E = '(?=$|[\\s،,.])';       // a word end

  const daysOf = (j) => J.jDays(j[0], j[1], j[2]);
  const fromN = (n) => J.daysToJ(n);

  // Finds one Jalali date expression in the text. Returns { date: [jy,jm,jd], monthOnly, start, end } or null.
  // today: [jy,jm,jd]. future: when no year is written and the date has already passed this year, take next year (used when creating events).
  function findJalali(text, today, { future = false } = {}) {
    const s = norm(text);
    const tN = daysOf(today);
    const pickYear = (jm, jd) => {
      let jy = today[0];
      if (future && J.jDays(jy, jm, Math.min(jd, J.monthLength(jy, jm))) < tN) jy++;
      return jy;
    };
    const valid = (jy, jm, jd) => jm >= 1 && jm <= 12 && jd >= 1 && jd <= J.monthLength(jy, jm);
    let m;

    // 1405/12/15, 1405-12-15, 1405.12.15
    if ((m = s.match(new RegExp(B + '(1[2-5]\\d\\d)[/\\-.](\\d{1,2})[/\\-.](\\d{1,2})' + E)))) {
      const d = [+m[1], +m[2], +m[3]];
      if (valid(...d)) return { date: d, start: m.index, end: m.index + m[0].length };
    }
    // ۱۵ اسفند ۱۴۰۶, ۱۵ام اسفند, ۱۵ اسفند ماه
    if ((m = s.match(new RegExp(B + '(\\d{1,2})(?:' + SP + '(?:ام|م))?' + SP + '(' + MONTH_ALT + ')(?:' + SP + 'ماه)?(?:' + SP + '(1[2-5]\\d\\d))?' + E)))) {
      const jm = J.MONTHS.findIndex((x) => x.replace(/\s/g, '') === m[2]) + 1;
      const jy = m[3] ? +m[3] : pickYear(jm, +m[1]);
      // A day the month does not have («۳۱ مهر») is an error, not a reason to fall through to «مهر» alone.
      return valid(jy, jm, +m[1]) ? { date: [jy, jm, +m[1]], start: m.index, end: m.index + m[0].length } : null;
    }
    // 12/15 (month/day)
    if ((m = s.match(new RegExp(B + '(\\d{1,2})/(\\d{1,2})' + E)))) {
      const jm = +m[1], jd = +m[2], jy = pickYear(jm, jd);
      if (valid(jy, jm, jd)) return { date: [jy, jm, jd], start: m.index, end: m.index + m[0].length };
    }
    // Relative words.
    const REL = [['پس' + SP + 'فردا', 2], ['پریروز', -2], ['امروز', 0], ['فردا', 1], ['دیروز', -1]];
    for (const [w, k] of REL) {
      if ((m = s.match(new RegExp(B + w + E)))) return { date: fromN(tN + k), start: m.index, end: m.index + m[0].length };
    }
    // «۳ روز بعد», «۲ هفته دیگر», «۱ ماه بعد»
    if ((m = s.match(new RegExp(B + '(\\d{1,3})' + SP + '(روز|هفته|ماه)' + SP + '(بعد|دیگر|آینده|قبل|پیش)' + E)))) {
      const sign = /قبل|پیش/.test(m[3]) ? -1 : 1, k = +m[1] * sign;
      const date = m[2] === 'ماه' ? J.addJMonths(today[0], today[1], today[2], k) : fromN(tN + k * (m[2] === 'هفته' ? 7 : 1));
      return { date, start: m.index, end: m.index + m[0].length };
    }
    // «هفتهٔ بعد», «ماه بعد»
    if ((m = s.match(new RegExp(B + '(هفته|ماه)(?:ٔ|' + SP + 'ی)?' + SP + '(بعد|آینده|دیگر)' + E)))) {
      const date = m[1] === 'ماه' ? J.addJMonths(today[0], today[1], today[2], 1) : fromN(tN + 7);
      return { date, start: m.index, end: m.index + m[0].length };
    }
    // Weekday, optionally «شنبهٔ آینده»: the next such day; a bare weekday name may be today.
    for (const [w, idx] of WD) {
      if ((m = s.match(new RegExp(B + w + '(?:ٔ|' + SP + 'ی)?(?:' + SP + '(آینده|بعد|دیگر))?' + E)))) {
        const cur = J.weekdayOfDays(tN);
        let k = (idx - cur + 7) % 7;
        if (k === 0 && m[1]) k = 7;
        return { date: fromN(tN + k), start: m.index, end: m.index + m[0].length };
      }
    }
    // A month name alone: the first of that month.
    if ((m = s.match(new RegExp(B + '(' + MONTH_ALT + ')(?:' + SP + 'ماه)?(?:' + SP + '(1[2-5]\\d\\d))?' + E)))) {
      const jm = J.MONTHS.findIndex((x) => x.replace(/\s/g, '') === m[1]) + 1;
      const jy = m[2] ? +m[2] : pickYear(jm, J.monthLength(today[0], jm));
      return { date: [jy, jm, 1], monthOnly: true, start: m.index, end: m.index + m[0].length };
    }
    return null;
  }

  // Finds a time or a time range. Returns { start: [h,m], end: [h,m] | null, durationMin | null, from, to } or null.
  function findTime(text) {
    const s = norm(text);
    const PM = 'بعد' + SP + 'از' + SP + 'ظهر|بعدازظهر|عصر|شب|ظهر';
    const AM = 'صبح|بامداد';
    const hm = '(\\d{1,2})(?::(\\d{2}))?';
    const re = new RegExp(B + '(?:(?:ساعت|از' + SP + 'ساعت|از)' + SP + ')' + hm + '(?:' + SP + '(' + AM + '|' + PM + '))?(?:' + SP + '(?:تا|الی|-|–)' + SP + '(?:ساعت' + SP + ')?' + hm + '(?:' + SP + '(' + AM + '|' + PM + '))?)?' + E);
    let m = s.match(re);
    if (!m) m = s.match(new RegExp(B + '(\\d{1,2}):(\\d{2})()(?:' + SP + '(?:تا|-|–)' + SP + '(\\d{1,2}):(\\d{2})())?' + E)) || null;
    if (!m) return null;
    const adj = (h, mod, ref) => {
      if (mod && new RegExp('^(' + PM + ')$').test(mod) && h < 12 && !(mod === 'ظهر' && h >= 11)) return h + 12;
      if (!mod && ref != null && h < ref) return h + 12; // «۱۱ تا ۱» means until 13:00
      return h;
    };
    const h1 = adj(+m[1], m[3]);
    if (h1 > 23 || (m[2] && +m[2] > 59)) return null;
    let end = null;
    if (m[4] != null && m[4] !== '') {
      const h2 = adj(+m[4], m[6] || m[3], h1);
      if (h2 <= 23) end = [h2, m[5] ? +m[5] : 0];
    }
    let from = m.index, to = m.index + m[0].length;
    let durationMin = null;
    const rest = s.slice(to);
    const d = rest.match(new RegExp('^' + SP + 'به' + SP + 'مدت' + SP + '(\\d{1,3}|نیم)' + SP + '(ساعت|دقیقه)'));
    if (d) { durationMin = d[1] === 'نیم' ? 30 : +d[1] * (d[2] === 'ساعت' ? 60 : 1); to += d[0].length; }
    return { start: [h1, m[2] ? +m[2] : 0], end, durationMin, from, to };
  }

  // The owner's quick-event sentence: «جلسه با علی ۲۸ آبان ساعت ۱۰ تا ۱۱».
  function parseQuickEvent(text, today) {
    let s = norm(text).trim();
    const time = findTime(s);
    // Re-collapse spaces after each cut: findJalali normalises its input, and its positions must index the same string.
    if (time) s = (s.slice(0, time.from) + ' ' + s.slice(time.to)).replace(/\s+/g, ' ').trim();
    const date = findJalali(s, today, { future: true });
    if (date) s = (s.slice(0, date.start) + ' ' + s.slice(date.end)).trim();
    // Leftover joining words at the edges: «در», «روز», a comma.
    const title = s.replace(/\s+/g, ' ').replace(/^(?:[،,\-–]|در|روز|برای)\s+/, '').replace(/\s+(?:در|روز|،|,|-|–)$/, '').replace(/^[،,\s]+|[،,\s]+$/g, '').trim();
    const day = date ? date.date : today;
    let start = null, end = null;
    if (time) {
      start = time.start;
      if (time.end) end = time.end;
      else { const mins = start[0] * 60 + start[1] + (time.durationMin || 60); end = [Math.floor(mins / 60), mins % 60]; }
    }
    // start/end are [hour, minute]; an end at or before the start, or past 23:59, belongs to the next day and the caller adds it in minutes.
    return { title, day, allDay: !time, start, end };
  }

  // Month names of a page language, from the browser's own Intl data, for reading Google's Gregorian dates.
  function monthNames(lang) {
    const out = [];
    const add = (l) => {
      for (const style of ['long', 'short']) {
        let f; try { f = new Intl.DateTimeFormat(l, { month: style, calendar: 'gregory', timeZone: 'UTC' }); } catch (e) { continue; }
        for (let i = 0; i < 12; i++) {
          const name = norm(f.format(Date.UTC(2021, i, 15))).replace(/\.$/, '');
          if (name && !/^\d+$/.test(name)) out.push([name, i + 1]);
        }
      }
    };
    add(lang || 'en'); add('en'); add('fa');
    // Longest names first so «Sept» wins over «Sep» and «ژوئیه» over «ژوئن».
    const seen = new Set();
    return out.filter(([n]) => (seen.has(n.toLowerCase()) ? false : seen.add(n.toLowerCase()))).sort((a, b) => b[0].length - a[0].length);
  }

  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Every Gregorian date written in the text: «Thursday, November 19», «19 Nov 2026», «۱۹ نوامبر ۲۰۲۶», «Nov 19, 2026».
  // ref: [gy,gm,gd] used to choose the year when the text omits it. Returns [{ index, length, date: [gy,gm,gd] }].
  function findGregorian(text, names, ref) {
    const s = J.enDigits(String(text));
    const alt = names.map(([n]) => esc(n)).join('|');
    const re = new RegExp('(?:(' + alt + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?|(\\d{1,2})(?:st|nd|rd|th)?\\.?\\s+(?:de\\s+)?(' + alt + ')\\.?(?:,?\\s+(?:de\\s+)?(\\d{4}))?)(?![\\p{L}\\d])', 'giu');
    const lookup = new Map(names.map(([n, i]) => [n.toLowerCase(), i]));
    const out = [];
    let m;
    while ((m = re.exec(s))) {
      const name = (m[1] || m[5]).toLowerCase();
      const gm = lookup.get(name);
      const gd = +(m[2] || m[4]);
      let gy = m[3] || m[6] ? +(m[3] || m[6]) : null;
      if (!gm || gd < 1 || gd > 31) continue;
      if (gy == null) {
        const refN = J.gDays(...ref);
        gy = [ref[0] - 1, ref[0], ref[0] + 1].sort((a, b) => Math.abs(J.gDays(a, gm, gd) - refN) - Math.abs(J.gDays(b, gm, gd) - refN))[0];
      }
      const back = J.fromDays(J.gDays(gy, gm, gd));
      if (back[1] !== gm) continue;
      out.push({ index: m.index, length: m[0].length, date: [gy, gm, gd], hasYear: !!(m[3] || m[6]) });
    }
    return out;
  }

  const api = { norm, findJalali, findTime, parseQuickEvent, monthNames, findGregorian };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CPParse = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
