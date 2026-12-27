// CalendarPatch — makes the Jalali calendar the main calendar of Google Calendar on the web.
// Runs in the extension's isolated world after lib/jalali.js, lib/holidays.js and lib/parse.js. It reads only dates (from the address bar and Google's day keys), never event content, and sends nothing anywhere.
(() => {
  'use strict';
  const J = window.CPJ, H = window.CPHolidays, P = window.CPParse;
  const CP = (window.CP = { status: {}, version: chrome.runtime.getManifest().version });
  // mode: the main calendar of the page, 'jalali', 'hijri' or 'gregorian' (until 0.4.0 it only switched the side calendar and was stored as miniMode).
  const settings = { tintOther: true, mode: 'jalali' };

  // ---------- small helpers ----------
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
    }
    for (const k of kids) if (k != null) e.append(k);
    return e;
  };
  const fa = J.faDigits;
  const todayG = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()]; };
  const todayJ = () => J.toJalali(...todayG());
  const gN = (g) => J.gDays(...g);
  const jOf = (g) => J.toJalali(...g);
  const isOurs = (n) => !!(n && n.closest && n.closest('.cp-ui, .cp-gwrap'));
  const editable = (n) => !!(n && n.closest && n.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"]'));
  const lang = () => document.documentElement.lang || navigator.language || 'en';
  let NAMES = null, NAMES_LANG = '';
  const names = () => { if (NAMES_LANG !== lang()) { NAMES = P.monthNames(lang()); NAMES_LANG = lang(); } return NAMES; };

  let toastTimer = 0;
  const toast = (msg, ms = 4000) => {
    let t = document.querySelector('.cp-toast');
    if (!t) { t = el('div', { class: 'cp-ui cp-toast', dir: 'rtl', role: 'status' }); document.body.append(t); }
    t.textContent = msg; t.classList.add('cp-show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('cp-show'), ms);
  };

  // ---------- where we are ----------
  // Google's addresses look like /calendar/u/0/r/month/2026/11/17. The date part is missing on the first load of a view, which means today.
  const VIEW_RE = /^(\/calendar(?:\/u\/\d+)?)\/r(?:\/([a-z]+))?(?:\/(\d{4})\/(\d{1,2})\/(\d{1,2}))?/;
  const view = () => {
    const m = location.pathname.match(VIEW_RE);
    if (!m) return { prefix: '/calendar/u/0', type: null, g: todayG() };
    return { prefix: m[1], type: m[2] || null, g: m[3] ? [+m[3], +m[4], +m[5]] : todayG() };
  };

  // Every element that stands for one day: Google's day key first, and day cells whose label carries a full date as a fallback.
  const dayElements = () => {
    const out = [];
    for (const e of $$('[data-datekey]')) { const g = J.decodeDatekey(e.getAttribute('data-datekey')); if (g && !isOurs(e)) out.push({ e, g }); }
    if (out.length) return out;
    for (const e of $$('[role="gridcell"][aria-label],[role="columnheader"][aria-label]')) {
      if (isOurs(e)) continue;
      const f = P.findGregorian(e.getAttribute('aria-label'), names(), view().g).find((x) => x.hasYear);
      if (f) out.push({ e, g: f.date });
    }
    return out;
  };
  const inMain = (e) => !!e.closest('[role="main"]') || !document.querySelector('[role="main"]');

  // The visible element that writes the Gregorian day number inside a day element.
  const numberElement = (cell, g) => {
    const d = String(g[2]);
    // The first match in page order: the day number comes before the event chips, whose text («10am Meeting») can also hold the same digits.
    let best = null;
    const walk = (n, depth) => {
      if (best || depth > 6 || isOurs(n) || (n.matches && n.matches('[data-eventid],[data-eventchip]'))) return;
      const own = Array.from(n.childNodes).filter((c) => c.nodeType === 3).map((c) => c.data).join('').trim();
      if (own) {
        const digits = J.enDigits(own).replace(/[^\d]+/g, ' ').trim().split(' ');
        if (digits.includes(d) && J.enDigits(own).replace(/\d+/g, '').trim().length <= 12) { best = n; return; }
      }
      for (const c of n.children) walk(c, depth + 1);
    };
    walk(cell, 0);
    return best;
  };

  // ---------- the main calendar ----------
  // The owner picks one of three calendars as the page's main one (2026-11-21): its dates are written large and its months drive the title, the month boundary,
  // the tint, the side calendar and Alt+←/→; the other two are written small beside it. 'gregorian' is Google's own page with the two others added in small print.
  const HJ = window.CPHijri;
  const MODES = ['jalali', 'hijri', 'gregorian'];
  const MODE_NAMES = { jalali: 'شمسی', hijri: 'قمری', gregorian: 'میلادی' };
  const mode = () => (MODES.includes(settings.mode) ? settings.mode : 'jalali');
  const hOf = (n) => HJ.fromDays(n);
  // Gregorian dates we write ourselves keep latin digits, like the rest of Google's numbers, whatever the page language.
  const gFormat = (opts) => new Intl.DateTimeFormat(lang(), Object.assign({ timeZone: 'UTC', calendar: 'gregory', numberingSystem: 'latn' }, opts));
  const gDate = (n) => { const g = J.fromDays(n); return Date.UTC(g[0], g[1] - 1, g[2]); };
  const gFmt = (n, opts) => { try { return gFormat(opts).format(gDate(n)); } catch (e) { return J.fromDays(n).join('-'); } };
  const gRange = (a, b, opts) => { try { return a === b ? gFormat(opts).format(gDate(a)) : gFormat(opts).formatRange(gDate(a), gDate(b)); } catch (e) { return gFmt(a, opts) + ' – ' + gFmt(b, opts); } };
  const hRange = (a, b) => {
    const x = hOf(a), y = hOf(b);
    if (a === b) return HJ.fmtDay(x);
    if (x[0] === y[0] && x[1] === y[1]) return fa(x[2]) + ' تا ' + fa(y[2]) + ' ' + HJ.MONTHS[x[1] - 1] + ' ' + fa(x[0]);
    if (x[0] === y[0]) return fa(x[2]) + ' ' + HJ.MONTHS[x[1] - 1] + ' تا ' + HJ.fmtDay(y);
    return HJ.fmtDay(x) + ' تا ' + HJ.fmtDay(y);
  };
  // The three calendars by day number (days since 1970-01-01): the date as [y, m, d], a month's length from its first day, one day in full, and a span of days.
  const CAL = {
    jalali: {
      ymd: (n) => J.daysToJ(n), MONTHS: J.MONTHS,
      len: (start) => { const j = J.daysToJ(start); return J.monthLength(j[0], j[1]); },
      day: (n) => J.fmtDay(J.daysToJ(n), { weekday: true }),
      range: (a, b) => J.fmtRange(J.daysToJ(a), J.daysToJ(b)),
    },
    hijri: {
      ymd: hOf, MONTHS: HJ.MONTHS,
      len: (start) => (hOf(start + 29)[2] === 1 ? 29 : 30),
      // «؟» where Iran's official month starts are not known yet and the date can be a day off.
      day: (n) => { const h = hOf(n); return HJ.fmtDay(h) + (h[3] || HJ.isOfficialRange(n) ? '' : '؟'); },
      range: hRange,
    },
    gregorian: {
      ymd: (n) => J.fromDays(n), MONTHS: null,
      len: (start) => { const g = J.fromDays(start); return (g[1] === 12 ? J.gDays(g[0] + 1, 1, 1) : J.gDays(g[0], g[1] + 1, 1)) - start; },
      day: (n) => gFmt(n, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
      range: (a, b) => gRange(a, b, { month: 'short', day: 'numeric', year: 'numeric' }),
    },
  };
  const monthStart = (cal, n) => n - CAL[cal].ymd(n)[2] + 1;
  const monthTitle = (cal, start) => {
    if (cal === 'gregorian') return gFmt(start, { month: 'long', year: 'numeric' });
    const d = CAL[cal].ymd(start);
    return CAL[cal].MONTHS[d[1] - 1] + ' ' + fa(d[0]);
  };
  // The months a span of days touches, by name: «آبان – آذر ۱۴۰۵».
  const monthsSpan = (cal, a, b) => {
    if (monthStart(cal, a) === monthStart(cal, b)) return monthTitle(cal, a);
    if (cal === 'gregorian') return gRange(a, b, { month: 'short', year: 'numeric' });
    const x = CAL[cal].ymd(a), y = CAL[cal].ymd(b), M = CAL[cal].MONTHS;
    return x[0] === y[0] ? M[x[1] - 1] + ' – ' + M[y[1] - 1] + ' ' + fa(y[0]) : M[x[1] - 1] + ' ' + fa(x[0]) + ' – ' + M[y[1] - 1] + ' ' + fa(y[0]);
  };
  // All three dates of one day, the main calendar first: tooltips of day numbers and of the side calendar.
  const allThree = (n) => [mode(), ...MODES.filter((c) => c !== mode())].map((c) => CAL[c].day(n)).join(' · ');

  // ---------- 1. title, 2. day numbers, 3. month boundary, 5. holidays and Fridays ----------
  let focus = null; // the month of the main calendar that the month view is about: { cal, start, len }
  const FOCUS_KEY = 'cp-focus2';
  const readFocus = () => { try { return JSON.parse(sessionStorage.getItem(FOCUS_KEY) || 'null'); } catch (e) { return null; } };
  const writeFocus = (f) => { try { sessionStorage.setItem(FOCUS_KEY, JSON.stringify(f)); } catch (e) { /* storage blocked */ } };

  const kindOf = (days) => {
    const v = view();
    if (v.type === 'month' || v.type === 'day' || v.type === 'week' || v.type === 'year' || v.type === 'agenda') return v.type;
    const span = days.length ? (Math.max(...days.map((d) => gN(d.g))) - Math.min(...days.map((d) => gN(d.g)))) : 0;
    return span >= 27 ? 'month' : span === 0 && days.length ? 'day' : 'week';
  };

  // Google's month view always shows a Gregorian month; the Jalali or lunar month it is about is the one remembered when we went there, or else the one that owns most of it.
  const monthFocus = (days) => {
    const v = view(), cal = mode();
    const mk = (start) => ({ cal, start, len: CAL[cal].len(start) });
    const saved = readFocus();
    if (saved && saved.cal === cal && typeof saved.start === 'number') {
      const mid = J.fromDays(saved.start + 14);
      if (mid[0] === v.g[0] && mid[1] === v.g[1]) return mk(saved.start);
    }
    let n;
    // For Jalali the month the 10th falls in; lunar months start on any day, so the one the middle of the grid falls in.
    if (cal === 'jalali') n = gN([v.g[0], v.g[1], 10]);
    else if (days.length) { const ns = days.map((d) => gN(d.g)); n = Math.floor((Math.min(...ns) + Math.max(...ns)) / 2); }
    else n = gN([v.g[0], v.g[1], 15]);
    return mk(monthStart(cal, n));
  };

  function paintDays() {
    const days = dayElements().filter((d) => inMain(d.e));
    const cal = mode();
    CP.status.dayCells = days.length;
    CP.status.mode = cal;
    for (const m of MODES) document.documentElement.classList.toggle('cp-m-' + m, m === cal);
    const kind = kindOf(days);
    // In Gregorian mode Google's month view already greys the other month and names the first day, so there is no focus of ours.
    focus = kind === 'month' && cal !== 'gregorian' ? monthFocus(days) : null;
    const tN = gN(todayG());
    let labelled = 0;
    days.forEach(({ e, g }, i) => {
      const n = gN(g), j = jOf(g), h = hOf(n);
      const main = cal === 'jalali' ? j : cal === 'hijri' ? h : g;
      const wd = J.weekdayOfDays(n);
      const hol = H.holiday(...j);
      e.classList.toggle('cp-fri', wd === 6);
      e.classList.toggle('cp-hol', !!hol);
      e.classList.toggle('cp-jstart', cal !== 'gregorian' && main[2] === 1);
      e.classList.toggle('cp-other', !!(focus && settings.tintOther && (n < focus.start || n >= focus.start + focus.len)));
      e.classList.toggle('cp-today', n === tN);
      const num = numberElement(e, g);
      if (!num) return;
      labelled++;
      // Month names only in the month view, whose cells are wide: the main calendar's on its first day and on the first cell, the small one's on its first day.
      // In week and day views the number sits in a small circle and the title already names the months.
      const named = (c, d) => kind === 'month' && (d[2] === 1 || (c === cal && i === 0));
      const jl = fa(j[2]) + (named('jalali', j) ? ' ' + J.MONTHS[j[1] - 1] : '');
      const hl = fa(h[2]) + (named('hijri', h) ? ' ' + HJ.MONTHS[h[1] - 1] : '');
      if (num.getAttribute('data-cp-j') !== jl) num.setAttribute('data-cp-j', jl);
      if (num.getAttribute('data-cp-h') !== hl) num.setAttribute('data-cp-h', hl);
      num.classList.add('cp-num');
      hideAlternate(num, [j[2], h[2]]);
      const tip = allThree(n) + (hol ? ' — ' + hol.name + (hol.provisional ? ' (پیش‌بینی؛ تقویم رسمی هنوز اعلام نشده)' : '') : '');
      if (num.getAttribute('data-cp-tip') !== tip) { num.setAttribute('data-cp-tip', tip); num.title = tip; }
    });
    CP.status.dayLabels = labelled;
    hideAlternateLabels();
    paintWeekdays();
    paintTitle(days, kind);
    checkWeekStart(days, kind);
  }

  // Google's own «Alternate calendar» (Settings → View options) writes the Persian or lunar date a second time: a small number under each day circle,
  // a «هجری» label in the time gutter and a line such as «Aban – Azar 1405» under the title. The owner saw the day twice on 2026-11-21, so these are hidden
  // whatever that setting is; nothing else of Google's is touched.
  const sameNumber = (n, wants) => {
    const t = J.enDigits(n.textContent || '').trim();
    if (!t || t.replace(/\d+/g, '').trim().length > 12) return false;
    const got = t.replace(/[^\d]+/g, ' ').trim().split(' ');
    return wants.some((w) => got.includes(String(w)));
  };
  function hideAlternate(num, wants) {
    const box = num.parentElement;
    if (!box) return;
    for (const c of box.querySelectorAll('*')) {
      if (c === num || c.contains(num) || num.contains(c) || c.children.length || isOurs(c) || c.closest('[data-eventid],[data-eventchip]')) continue;
      if (sameNumber(c, wants)) c.classList.add('cp-alt');
    }
  }
  const ALT_LABEL = /^(?:هجری|هجری شمسی|هجری قمری|شمسی|قمری|Persian|Solar Hijri|Hijri|Islamic)$/i;
  function hideAlternateLabels() {
    for (const root of $$('[role="main"]')) {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let t = w.nextNode(); t; t = w.nextNode()) {
        const p = t.parentElement;
        if (p && !p.children.length && !isOurs(p) && ALT_LABEL.test(t.data.trim())) p.classList.add('cp-alt');
      }
    }
  }
  // Weekday names in Google's grid («SAT», «Sunday») are written in Persian in Jalali and lunar modes (owner's request of 2026-11-21); Gregorian mode
  // keeps Google's. Like the day numbers, Google's text stays in the page: it gets data-cp-wd and the CSS shows that instead. Only a leaf whose whole text is
  // a weekday name of the page language counts, and never inside an event chip.
  let WD_MAP = null, WD_MAP_LANG = '';
  const weekdayMap = () => {
    if (WD_MAP_LANG !== lang()) {
      WD_MAP = new Map();
      for (const style of ['long', 'short']) {
        try {
          const f = new Intl.DateTimeFormat(lang(), { weekday: style, timeZone: 'UTC' });
          // 15 November 2026 is a Sunday; the Persian week starts on Saturday, so index = (JS day + 1) mod 7.
          for (let d = 0; d < 7; d++) { const dt = new Date(Date.UTC(2026, 10, 15 + d)); WD_MAP.set(P.norm(f.format(dt)).toLowerCase().replace(/\.$/, ''), (dt.getUTCDay() + 1) % 7); }
        } catch (e) { /* unknown language */ }
      }
      WD_MAP_LANG = lang();
    }
    return WD_MAP;
  };
  function paintWeekdays() {
    const m = weekdayMap();
    for (const root of $$('[role="main"]')) {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let t = w.nextNode(); t; t = w.nextNode()) {
        const p = t.parentElement;
        if (!p || p.children.length || isOurs(p) || p.closest('[data-eventid],[data-eventchip],[role="dialog"]')) continue;
        const k = P.norm(t.data.trim()).toLowerCase().replace(/\.$/, '');
        if (!m.has(k)) continue;
        const i = m.get(k), name = J.WEEKDAYS[i];
        if (p.getAttribute('data-cp-wd') !== name) p.setAttribute('data-cp-wd', name);
        p.classList.add('cp-wd');
        p.classList.toggle('cp-wd-fri', i === 6);
      }
    }
  }
  function hideAlternateTitle(t) {
    const g = view().g, n = gN(g), jy = jOf(g)[0], hy = hOf(n)[0];
    for (const s of t.parentElement ? t.parentElement.children : []) {
      if (s === t || isOurs(s)) continue;
      const txt = J.enDigits(s.textContent || '');
      if (txt.length < 40 && !txt.includes(String(g[0])) && [jy - 1, jy, jy + 1, hy - 1, hy, hy + 1].some((y) => txt.includes(String(y)))) s.classList.add('cp-alt');
    }
  }

  // The title in each calendar. The main calendar names its month in the month view; the other two name the months that month touches; other views give the span of days shown.
  function titleTexts(days, kind) {
    const v = view(), cal = mode();
    const ns = days.map((d) => gN(d.g));
    let a, b;
    if (kind === 'month') {
      if (focus) { a = focus.start; b = focus.start + focus.len - 1; }
      else { a = gN([v.g[0], v.g[1], 1]); b = a + CAL.gregorian.len(a) - 1; }
    } else if (kind === 'year') { a = gN([v.g[0], 1, 1]); b = gN([v.g[0], 12, 31]); }
    else if (ns.length) { a = Math.min(...ns); b = Math.max(...ns); }
    else a = b = gN(v.g);
    const text = (c) => (kind === 'month' && c === cal ? monthTitle(c, a) : kind === 'month' || kind === 'year' ? monthsSpan(c, a, b) : CAL[c].range(a, b));
    const sub = kind === 'month' && focus && ns.length ? 'از ' + CAL[cal].range(Math.min(...ns), Math.max(...ns)) : '';
    return { jalali: text('jalali'), hijri: text('hijri'), sub };
  }

  // Google's own title (e.g. «November 2026», «Nov – Dec 2026») is the largest short text near the top of the page that names the year being shown.
  const visible = (n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  function findTitle() {
    const year = String(view().g[0]);
    const textOf = (n) => J.enDigits(n.textContent || '').replace(/\s+/g, ' ').trim();
    // Once found, keep the same element while it stays on the page: our class shrinks its font, so ranking by size again would pick another one.
    const prev = $$('.cp-title').find((n) => n.isConnected && visible(n) && textOf(n).includes(year));
    if (prev) return prev;
    const monthRe = new RegExp('(?:' + names().map(([n]) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'iu');
    let best = null, bestScore = -1;
    for (const n of $$('body *')) {
      if (n.children.length > 3 || isOurs(n) || n.closest('[role="main"],[role="dialog"],[role="grid"],button,a,input,textarea,select,script,style')) continue;
      const t = textOf(n);
      if (!t || t.length > 40 || !t.includes(year)) continue;
      const r = n.getBoundingClientRect();
      if (!r.width || !r.height || r.top > 140 || r.top < -5) continue;
      // Prefer text with a month name, then the larger font, then the element with fewer children (the leaf rather than its wrapper).
      const size = parseFloat(getComputedStyle(n).fontSize) || 0;
      const score = (monthRe.test(t) ? 1000 : 0) + size * 10 - n.children.length;
      if (score > bestScore) { best = n; bestScore = score; }
    }
    return best;
  }

  // Google's title text stays where it is. In Jalali and lunar modes the main calendar's title goes before it, large, and Google's own text is shrunk to
  // nothing, with no other calendar beside it: the owner found the small «December 2026  ۲۵ جمادی‌الثانی تا ۱ رجب ۱۴۴۸» unneeded (2026-12-09), since the
  // switch beside the title already shows today in all three. In Gregorian mode Google's title stays the main one and the two others follow it, small.
  let titleEl = null;
  function paintTitle(days, kind) {
    const t = findTitle();
    titleEl = t;
    CP.status.title = !!t;
    if (!t) return;
    const x = titleTexts(days, kind), cal = mode();
    const before = cal === 'gregorian' ? '' : x[cal];
    const after = cal === 'gregorian' ? x.jalali + '  ·  ' + x.hijri : '';
    t.classList.add('cp-title');
    hideAlternateTitle(t);
    if (t.getAttribute('data-cp-a') !== before) t.setAttribute('data-cp-a', before);
    if (t.getAttribute('data-cp-b') !== after) t.setAttribute('data-cp-b', after);
    if (x.sub) t.setAttribute('title', x.sub); else t.removeAttribute('title');
  }

  let weekStartWarned = false;
  function checkWeekStart(days, kind) {
    if (weekStartWarned || kind !== 'week' || days.length < 7) return;
    const first = days.map((d) => gN(d.g)).sort((a, b) => a - b)[0];
    if (J.weekdayOfDays(first) === 0) return;
    weekStartWarned = true;
    const key = 'cp-weekstart-' + new Date().toDateString();
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) { /* ignore */ }
    toast('هفته در Google Calendar از شنبه شروع نمی‌شود. برای شنبه‌اول شدن: Settings ← View options ← Start week on ← Saturday', 9000);
  }

  // ---------- 4. Jalali (or lunar) mini calendar ----------
  // Under its title, the span of the month in the two other calendars, so they can be matched at a glance.
  const gridSub = (cal, a, b) => (cal === 'hijri' ? [J.fmtRange(J.daysToJ(a), J.daysToJ(b)), CAL.gregorian.range(a, b)] : [monthsSpan('hijri', a, b), CAL.gregorian.range(a, b)]);
  // Draws one month, Saturday first. Used both in the side bar and in the date picker of the event editor.
  // state.n is any day of the month shown; state.cal is 'jalali' (the default) or 'hijri'. A month is reached through any day inside it, so the lunar months,
  // whose starts come from a table, need no arithmetic of their own.
  function monthGrid(state, { onPick, selected }) {
    const box = el('div', { class: 'cp-ui cp-mini', dir: 'rtl' });
    const draw = () => {
      box.textContent = '';
      const cal = state.cal === 'hijri' ? 'hijri' : 'jalali';
      const start = monthStart(cal, state.n), len = CAL[cal].len(start);
      // The two arrows sit together at the far end, as in Google's own pickers, and mean what they mean there: ‹ the month before, › the month after.
      // They are kept left-to-right, so the right-to-left box neither swaps nor mirrors them (the owner found them confusing on 2026-11-21).
      const head = el('div', { class: 'cp-mini-head' },
        el('span', { class: 'cp-mini-title', text: monthTitle(cal, start) }),
        el('span', { class: 'cp-mini-navs', dir: 'ltr' },
          el('button', { class: 'cp-mini-nav', type: 'button', title: 'ماه قبل', 'aria-label': 'ماه قبل', onclick: (e) => { e.preventDefault(); e.stopPropagation(); state.n = start - 1; draw(); } }, '‹'),
          el('button', { class: 'cp-mini-nav', type: 'button', title: 'ماه بعد', 'aria-label': 'ماه بعد', onclick: (e) => { e.preventDefault(); e.stopPropagation(); state.n = start + len; draw(); } }, '›')));
      const grid = el('div', { class: 'cp-mini-grid', role: 'grid' });
      for (const w of J.WEEKDAYS_SHORT) grid.append(el('span', { class: 'cp-mini-wd' + (w === 'ج' ? ' cp-red' : ''), text: w }));
      const lead = J.weekdayOfDays(start);
      for (let i = 0; i < lead; i++) grid.append(el('span', { class: 'cp-mini-pad' }));
      const tN = gN(todayG());
      const selN = selected ? selected() : null;
      for (let d = 1; d <= len; d++) {
        const n = start + d - 1, g = J.fromDays(n), hol = H.holiday(...J.daysToJ(n));
        const cls = ['cp-mini-day'];
        if (J.weekdayOfDays(n) === 6 || hol) cls.push('cp-red');
        if (n === tN) cls.push('cp-mini-today');
        if (n === selN) cls.push('cp-mini-sel');
        grid.append(el('button', { class: cls.join(' '), type: 'button', title: allThree(n) + (hol ? ' — ' + hol.name : ''), onclick: (e) => { e.preventDefault(); e.stopPropagation(); onPick(g); } }, fa(d)));
      }
      box.append(head);
      for (const s of gridSub(cal, start, start + len - 1)) box.append(el('div', { class: 'cp-mini-sub', dir: 'auto', text: s }));
      box.append(grid);
      // Keep the side bar's «امروز» button, which lives in the head, before the arrows.
      if (box.extraHead) head.lastChild.before(box.extraHead);
    };
    box.redraw = draw;
    draw();
    return box;
  }

  // Google's mini calendar is found by its shape, not by roles: the smallest block outside the main area that holds at least 28 visible day numbers (its week numbers, if shown, only add to them).
  let mini = null, side = null, miniHidden = null, miniKey = '';
  function findGoogleMini() {
    // The real page (diagnostics of 2026-11-21) names the whole block, heading, arrows and table, with this id.
    const named = document.getElementById('drawerMiniMonthNavigator');
    if (named && visible(named)) return named;
    const counts = new Map();
    for (const n of $$('body *')) {
      if (n.children.length || isOurs(n) || n.closest('[role="main"],[role="dialog"],[role="banner"],header')) continue;
      const t = J.enDigits(n.textContent || '').trim();
      if (!/^\d{1,2}$/.test(t) || +t < 1 || +t > 53 || !visible(n)) continue;
      let a = n.parentElement;
      for (let k = 0; a && a !== document.body && k < 8; k++, a = a.parentElement) counts.set(a, (counts.get(a) || 0) + 1);
    }
    let grid = null;
    // A side-bar width only, so the big month grid can never be taken for it even where Google's main area has no role.
    for (const [a, c] of counts) if (c >= 28 && c <= 120 && (!grid || c < counts.get(grid) || (c === counts.get(grid) && grid.contains(a))) && a.getBoundingClientRect().width < 360) grid = a;
    if (!grid) return null;
    // Never stop inside a table: the real mini is a <table>, and our block put before its <tbody> broke the whole side bar (2026-11-21).
    grid = grid.closest('table') || grid;
    // Google's date popup under a date field has the same shape (seen on the mock's editor page, 2026-11-21): a block that floats over the page, or one we
    // have already set aside as that popup, is never the side calendar.
    if (grid.closest('.cp-gpick')) return null;
    for (let a = grid; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') return null;
    // Climb to the block that also holds Google's own month name and arrows, but not the rest of the side bar: a step up may add only a short label («November 2026») and little height.
    // Text decides first, because heights can be zero while the page is still laying out, and hiding the whole side bar is the one thing this must never do.
    const gh = grid.getBoundingClientRect().height;
    // Only text a person can see counts: Google's screen-reader labels sit in 1×1 boxes and would stop the climb.
    const len = (root) => {
      let c = 0;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let t = w.nextNode(); t; t = w.nextNode()) { const r = t.parentElement.getBoundingClientRect(); if (r.width > 2 && r.height > 2) c += t.data.replace(/\s+/g, '').length; }
      return c;
    };
    let block = grid;
    for (let k = 0; k < 4 && block.parentElement && block.parentElement !== document.body; k++) {
      const p = block.parentElement;
      if (p.querySelector('[role="main"]') || len(p) - len(block) > 30) break;
      const ph = p.getBoundingClientRect().height;
      if (!gh || !ph || ph > gh + 64) break;
      block = p;
    }
    return block;
  }
  // The side calendar follows the main calendar; in Gregorian mode Google's own comes back untouched.
  function applyMiniMode() {
    const greg = mode() === 'gregorian';
    const cal = mode() === 'hijri' ? 'hijri' : 'jalali';
    if (mini.state.cal !== cal) { mini.state.cal = cal; miniKey = ''; }
    side.classList.toggle('cp-greg', greg);
    miniHidden.classList.toggle('cp-hide', !greg);
  }
  function paintMini() {
    if (side && side.isConnected && miniHidden && miniHidden.isConnected && side.nextElementSibling === miniHidden) {
      applyMiniMode();
      // Redraw only when something it shows has changed: a redraw is itself a change to the page and would wake the observer again.
      const key = mini.state.cal + '|' + mini.state.n + '|' + gN(view().g) + '|' + gN(todayG());
      if (key !== miniKey) { miniKey = key; mini.redraw(); }
      return;
    }
    if (side) { side.remove(); side = null; }
    if (miniHidden) { miniHidden.classList.remove('cp-hide'); miniHidden = null; }
    const block = findGoogleMini();
    CP.status.mini = !!block;
    if (!block) return;
    const v = view();
    const state = { n: gN(v.g), cal: mode() === 'hijri' ? 'hijri' : 'jalali' };
    mini = monthGrid(state, {
      onPick: (g) => { const t = view().type || kindOf(dayElements()); go(t === 'year' || t === 'agenda' || t === 'month' ? t : t || 'day', g); },
      selected: () => gN(view().g),
    });
    mini.state = state;
    mini.classList.add('cp-side');
    mini.extraHead = el('button', { class: 'cp-mini-todaybtn', type: 'button', onclick: (e) => { e.stopPropagation(); state.n = gN(todayG()); mini.redraw(); go(view().type || 'day', todayG()); } }, 'امروز');
    mini.redraw();
    side = el('div', { class: 'cp-ui cp-side-wrap', dir: 'rtl' }, mini);
    block.before(side);
    miniHidden = block;
    miniKey = '';
    applyMiniMode();
    mini.syncTo = () => { state.n = gN(view().g); miniKey = ''; };
  }

  // ---------- the switch between the three calendars ----------
  // In the top bar, right after Google's title: each button names its calendar and today's date in it. If the title's row is not found, it goes above the side calendar.
  let modes = null;
  const TODAY_IN = {
    jalali: () => { const j = todayJ(); return fa(j[2]) + ' ' + J.MONTHS[j[1] - 1]; },
    hijri: () => { const h = hOf(gN(todayG())); return fa(h[2]) + ' ' + HJ.MONTHS[h[1] - 1]; },
    gregorian: () => gFmt(gN(todayG()), { month: 'short', day: 'numeric' }),
  };
  function setMode(m) {
    if (m === mode()) return;
    settings.mode = m;
    chrome.storage.local.set({ mode: m });
    try { sessionStorage.removeItem(FOCUS_KEY); } catch (e) { /* storage blocked */ }
    if (mini && mini.syncTo) mini.syncTo();
    pass();
    toast('تقویم اصلی: ' + MODE_NAMES[m], 1500);
  }
  function buildModes() {
    const box = el('div', { class: 'cp-ui cp-modes', role: 'group', dir: 'rtl', 'aria-label': 'تقویم اصلی' });
    for (const m of MODES) {
      box.append(el('button', { type: 'button', 'data-mode': m, title: 'تقویم اصلی: ' + MODE_NAMES[m], onclick: (e) => { e.preventDefault(); e.stopPropagation(); setMode(m); } },
        el('span', { class: 'cp-mode-name', text: MODE_NAMES[m] }), el('span', { class: 'cp-mode-today' })));
    }
    return box;
  }
  // The title's ancestor that sits directly in a row of the top bar: a flex row no taller than 80px.
  function modesAnchor(t) {
    for (let a = t, k = 0; a && a.parentElement && a.parentElement !== document.body && k < 6; a = a.parentElement, k++) {
      const p = a.parentElement, cs = getComputedStyle(p), r = p.getBoundingClientRect();
      if (cs.display.includes('flex') && !cs.flexDirection.startsWith('column') && r.height > 0 && r.height <= 80) return a;
    }
    return null;
  }
  function paintModes() {
    if (!modes) modes = buildModes();
    const a = titleEl && titleEl.isConnected ? modesAnchor(titleEl) : null;
    if (a) {
      if (a.nextElementSibling !== modes) a.after(modes);
      modes.classList.remove('cp-modes-side');
    } else if (side && side.isConnected) {
      if (side.firstElementChild !== modes) side.prepend(modes);
      modes.classList.add('cp-modes-side');
    }
    CP.status.modes = modes.isConnected ? (a ? 'bar' : 'side') : '';
    for (const b of modes.querySelectorAll('button')) {
      const on = String(b.dataset.mode === mode());
      if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on);
      const t = b.querySelector('.cp-mode-today'), txt = TODAY_IN[b.dataset.mode]();
      if (t.textContent !== txt) t.textContent = txt;
    }
  }

  // ---------- 6. Jalali dates in the event window and the editor ----------
  const NOTE_ROOTS = () => {
    const roots = $$('[role="dialog"]');
    if (/\/eventedit|\/r\/event/.test(location.pathname)) roots.push(...$$('[role="main"]'));
    return roots.filter((r) => !isOurs(r));
  };

  // The main calendar's date first and the two others in brackets (2026-11-21): in Jalali mode «یکشنبه ۱ آذر ۱۴۰۵ (Sunday, November 22 · ۱۲ جمادی‌الثانی ۱۴۴۸)»,
  // in lunar mode «۱۲ جمادی‌الثانی ۱۴۴۸ (Sunday, November 22 · یکشنبه ۱ آذر ۱۴۰۵)», in Gregorian mode «Sunday, November 22 (یکشنبه ۱ آذر ۱۴۰۵ · ۱۲ جمادی‌الثانی ۱۴۴۸)».
  // When a text node holds nothing but the date, Google's own node is moved, unchanged, inside our wrapper, so Google keeps the node it owns.
  // When it holds more (a time, a title), it is left in place and the Jalali and Hijri dates follow it in brackets, as before.
  const jalaliText = (found) => found.map((f) => J.fmtDay(jOf(f.date), { weekday: found.length === 1 })).join(' تا ');
  const hijriText = (found) => found.map((f) => CAL.hijri.day(gN(f.date))).join(' تا ');
  // Puts the three parts of a wrapper in the order of the current mode. Google's own node stays inside gtext throughout.
  function fillWrap(w, gtext, found) {
    const cal = mode();
    const jt = el('span', { class: 'cp-ui cp-jt', dir: 'rtl', text: jalaliText(found) });
    const ht = el('span', { class: 'cp-ui cp-ht', dir: 'rtl', text: hijriText(found) });
    const order = cal === 'hijri' ? [ht, gtext, jt] : cal === 'gregorian' ? [gtext, jt, ht] : [jt, gtext, ht];
    order.forEach((x, k) => { x.classList.toggle('cp-first', k === 0); x.classList.toggle('cp-second', k > 0); });
    // Stacked, not in one line: the main date, then the two others small beneath it (0.6.1). In one line a start and an end date made Google's
    // quick-create box about twice its width (owner's screenshot of 2026-12-09), since the box grows to fit its widest line.
    w.textContent = '';
    w.append(order[0], order[1], order[2]);
    w.setAttribute('data-cp-mode', cal);
  }
  // Weekday names of the page language («Sunday», «Sun», «یکشنبه»), which may stand beside the date without making the text more than a date.
  let WD_RE = null, WD_LANG = '';
  const weekdayRe = () => {
    if (WD_LANG !== lang()) {
      const list = new Set();
      for (const style of ['long', 'short']) {
        const f = new Intl.DateTimeFormat(lang(), { weekday: style, timeZone: 'UTC' });
        for (let d = 0; d < 7; d++) list.add(f.format(new Date(Date.UTC(2026, 10, 15 + d))));
      }
      WD_RE = new RegExp([...list].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'giu');
      WD_LANG = lang();
    }
    return WD_RE;
  };
  const onlyDates = (text, found) => {
    let rest = J.enDigits(text);
    for (const f of [...found].sort((a, b) => b.index - a.index)) rest = rest.slice(0, f.index) + rest.slice(f.index + f.length);
    return rest.replace(weekdayRe(), '').replace(/[\s,،–—\-⋅·.]/g, '').length <= 2;
  };

  function annotateDates() {
    let notes = 0;
    // Wrappers made earlier: refresh them from Google's node inside, or undo them if Google emptied it.
    for (const w of $$('.cp-gwrap')) {
      const gtext = w.querySelector('.cp-gtext');
      const node = Array.from(gtext ? gtext.childNodes : []).find((c) => c.nodeType === 3);
      const found = node ? P.findGregorian(node.data, names(), view().g) : [];
      if (!found.length) { if (node) w.before(node); w.remove(); continue; }
      notes++;
      if (w.getAttribute('data-cp-mode') !== mode()) { fillWrap(w, gtext, found); continue; }
      const jm = jalaliText(found), hj = hijriText(found);
      const a = w.querySelector('.cp-jt'), b = w.querySelector('.cp-ht');
      if (a.textContent !== jm) a.textContent = jm;
      if (b.textContent !== hj) b.textContent = hj;
    }
    for (const root of NOTE_ROOTS()) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const todo = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.data.trim() || isOurs(n.parentElement) || editable(n.parentElement)) continue;
        const found = P.findGregorian(n.data, names(), view().g);
        if (found.length) todo.push([n, found]);
      }
      for (const [n, found] of todo) {
        notes++;
        if (onlyDates(n.data, found)) {
          const gtext = el('span', { class: 'cp-gtext' });
          const wrap = el('span', { class: 'cp-gwrap' });
          fillWrap(wrap, gtext, found);
          n.before(wrap);
          gtext.append(n);
          continue;
        }
        const note = ' (' + (mode() === 'hijri' ? hijriText(found) + ' · ' + jalaliText(found) : jalaliText(found) + ' · ' + hijriText(found)) + ')';
        const next = n.nextSibling;
        if (next && next.nodeType === 1 && next.classList.contains('cp-jnote')) { if (next.textContent !== note) next.textContent = note; continue; }
        n.after(el('span', { class: 'cp-ui cp-jnote', dir: 'rtl', text: note }));
      }
    }
    CP.status.dateNotes = notes;
  }

  // A small «شمسی» button after every date field of the editor. It shows the Jalali date and opens a Jalali picker that writes the chosen day back into Google's field.
  function datePickers() {
    let count = 0;
    for (const root of NOTE_ROOTS()) {
      for (const input of $$('input[type="text"], input:not([type])', root)) {
        if (isOurs(input)) continue;
        const f = P.findGregorian(input.value, names(), view().g)[0];
        let btn = input.nextElementSibling && input.nextElementSibling.classList.contains('cp-pickbtn') ? input.nextElementSibling : null;
        if (!f) { if (btn) btn.remove(); continue; }
        count++;
        const label = (mode() === 'hijri' ? CAL.hijri.day(gN(f.date)) : J.fmtDay(jOf(f.date))) + ' ▾';
        if (!btn) {
          btn = el('button', { class: 'cp-ui cp-pickbtn', type: 'button', dir: 'rtl', title: 'انتخاب تاریخ شمسی' });
          btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openPicker(input, btn, null); });
          input.after(btn);
        }
        if (btn.textContent !== label) btn.textContent = label;
      }
    }
    CP.status.datePickers = count;
  }

  let picker = null, hiddenGPick = null, handledField = null, quietUntil = 0;
  const closePicker = () => {
    if (picker) { picker.remove(); picker = null; }
    if (hiddenGPick) { hiddenGPick.classList.remove('cp-gpick'); hiddenGPick = null; }
  };
  // Puts a fixed box at (x, y) on the screen, correcting for an ancestor with a transform, which makes «fixed» relative to itself.
  const placeAt = (box, x, y) => {
    box.style.left = x + 'px'; box.style.top = y + 'px';
    const r = box.getBoundingClientRect();
    if (Math.abs(r.left - x) > 1 || Math.abs(r.top - y) > 1) { box.style.left = (2 * x - r.left) + 'px'; box.style.top = (2 * y - r.top) + 'px'; }
  };
  // Opens our picker under `anchor`, or exactly where Google's own date popup `over` was.
  function openPicker(input, anchor, over) {
    closePicker();
    const f = P.findGregorian(input.value, names(), view().g)[0];
    if (!f) return;
    const state = { n: gN(f.date), cal: mode() === 'hijri' ? 'hijri' : 'jalali' };
    const grid = monthGrid(state, { selected: () => gN(f.date), onPick: (g) => { closePicker(); writeDate(input, f, g); } });
    picker = el('div', { class: 'cp-ui cp-popover' }, grid);
    // Google's event dialog closes on a press outside itself and its own popups: with our picker in the page's body, the month arrows made the whole dialog
    // vanish (owner's report of 2026-11-21). So the picker goes inside Google's popup, which Google counts as part of the dialog and which keeps the field's
    // focus on a press; without the popup, inside the dialog; only failing both, in the body, where it stops the press from travelling further.
    const host = over || input.closest('[role="dialog"]') || document.body;
    if (host === document.body) for (const t of ['mousedown', 'pointerdown', 'mouseup', 'pointerup']) picker.addEventListener(t, (e) => e.stopPropagation());
    host.append(picker);
    const place = () => {
      if (!picker || !picker.isConnected) return;
      const r = (over || anchor).getBoundingClientRect();
      if (over) picker.style.width = Math.max(240, Math.round(r.width)) + 'px';
      placeAt(picker, Math.max(8, Math.min(window.innerWidth - picker.offsetWidth - 8, r.left)), Math.max(8, Math.min(window.innerHeight - picker.offsetHeight - 8, over ? r.top : r.bottom + 4)));
    };
    place();
    // Google's popup may still be growing into place; look again once it has settled.
    const mine = picker;
    setTimeout(() => { if (picker === mine) place(); }, 300);
  }

  // Clicking a date field opens Google's own Gregorian popup (the owner saw it while making an event in Jalali mode, 2026-11-21).
  // In Jalali and lunar modes that popup is hidden and ours takes its place. It is found by its shape: the smallest block below the field
  // with at least 28 visible day numbers, climbed to take in its month title and arrows.
  function findGooglePicker(input) {
    const ir = input.getBoundingClientRect();
    const counts = new Map();
    for (const n of $$('body *')) {
      if (n.children.length || isOurs(n) || (n.closest('[role="main"]') && !n.closest('[role="dialog"]'))) continue;
      const t = J.enDigits(n.textContent || '').trim();
      if (!/^\d{1,2}$/.test(t) || !visible(n)) continue;
      const r = n.getBoundingClientRect();
      if (r.top < ir.top || r.top > ir.bottom + 420) continue;
      let a = n.parentElement;
      for (let k = 0; a && a !== document.body && k < 8; k++, a = a.parentElement) counts.set(a, (counts.get(a) || 0) + 1);
    }
    let grid = null;
    for (const [a, c] of counts) {
      if (c < 28 || c > 120 || a.contains(input) || a.getBoundingClientRect().width > 420) continue;
      if (!grid || c < counts.get(grid) || (c === counts.get(grid) && grid.contains(a))) grid = a;
    }
    if (!grid) return null;
    let box = grid.closest('table') || grid;
    for (let k = 0; k < 5 && box.parentElement && box.parentElement !== document.body; k++) {
      const p = box.parentElement, pr = p.getBoundingClientRect(), br = box.getBoundingClientRect();
      if (p.contains(input) || p.querySelector('[role="main"]') || pr.width > 420 || pr.height > br.height + 90) break;
      box = p;
    }
    return box;
  }
  function replaceGooglePicker(input) {
    let tries = 0;
    const attempt = () => {
      if (!input.isConnected) return;
      const g = findGooglePicker(input);
      // Google may open its popup a moment after the click.
      if (!g && ++tries < 4) { setTimeout(attempt, 120); return; }
      if (Date.now() < quietUntil) return;
      openPicker(input, input, g);
      if (g && picker) { g.classList.add('cp-gpick'); hiddenGPick = g; }
    };
    setTimeout(attempt, 60);
  }
  // A date field of Google's: a text box in the event dialog or editor that holds a date and nothing more. Known by its text rather than by our button
  // beside it, because Google opens its popup on the first click, before our button is there (owner's report of 2026-11-21).
  const isDateField = (n) => {
    if (!n || n.tagName !== 'INPUT' || isOurs(n) || (n.type && n.type !== 'text') || !NOTE_ROOTS().some((r) => r.contains(n))) return false;
    const f = P.findGregorian(n.value, names(), view().g);
    return f.length === 1 && onlyDates(n.value, f);
  };
  // Called on every pass: when a date field has the focus and Google's popup has opened under it, ours takes its place, once per visit to the field.
  function watchDateField() {
    if (picker && !picker.isConnected) { picker = null; if (hiddenGPick) { hiddenGPick.classList.remove('cp-gpick'); hiddenGPick = null; } }
    const a = document.activeElement;
    if (!isDateField(a)) { handledField = null; return; }
    if (mode() === 'gregorian' || picker || a === handledField || Date.now() < quietUntil || !findGooglePicker(a)) return;
    handledField = a;
    replaceGooglePicker(a);
  }

  // Rewrites the date inside the field in the same shape Google wrote it (same month-name style, same digits), as if typed.
  function writeDate(input, f, g) {
    // Writing focuses the field again, which would open Google's popup and with it ours.
    quietUntil = Date.now() + 1500;
    handledField = input;
    const old = input.value;
    const piece = old.substr(f.index, f.length);
    const persianDigits = /[۰-۹]/.test(piece);
    const nm = names();
    const oldName = nm.find(([n, i]) => i === f.date[1] && J.enDigits(piece).toLowerCase().includes(n.toLowerCase()));
    let newName = null;
    if (oldName) {
      // Pick the name for the new month that has the same style (long or short) as the old one, by matching its length class.
      const styles = ['long', 'short'].map((style) => { try { return new Intl.DateTimeFormat(lang(), { month: style, calendar: 'gregory', timeZone: 'UTC' }); } catch (e) { return null; } }).filter(Boolean);
      for (const fmt of styles) {
        const o = P.norm(fmt.format(Date.UTC(2021, f.date[1] - 1, 15))).replace(/\.$/, '');
        if (o.toLowerCase() === oldName[0].toLowerCase()) newName = P.norm(fmt.format(Date.UTC(2021, g[1] - 1, 15))).replace(/\.$/, '');
      }
      if (!newName) newName = (nm.find(([n, i]) => i === g[1] && n.length === oldName[0].length) || nm.find(([, i]) => i === g[1]))[0];
    }
    let s = J.enDigits(piece);
    if (oldName) s = s.replace(new RegExp(oldName[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), newName);
    s = s.replace(new RegExp('(^|\\D)' + f.date[2] + '(?!\\d)'), '$1' + g[2]);
    if (f.hasYear) s = s.replace(String(f.date[0]), String(g[0]));
    if (persianDigits) s = J.faDigits(s);
    const text = old.slice(0, f.index) + s + old.slice(f.index + f.length);
    input.focus();
    input.select();
    const ok = document.execCommand('insertText', false, text);
    if (!ok) { input.value = text; input.dispatchEvent(new Event('input', { bubbles: true })); }
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.blur();
    setTimeout(() => {
      const back = P.findGregorian(input.value, names(), g)[0];
      if (!back || gN(back.date) !== gN(g)) {
        toast('گوگل این تاریخ را نپذیرفت. آن را دستی بنویسید: ' + text, 8000);
        try { navigator.clipboard.writeText(text); } catch (e) { /* ignore */ }
      }
    }, 600);
  }

  // ---------- navigation ----------
  // Moves Google Calendar to a view and day. Tries Google's own in-page routing first; if the page did not follow within a second, loads the address.
  function go(type, g) {
    const v = view();
    const url = v.prefix + '/r/' + (type || 'week') + '/' + g[0] + '/' + g[1] + '/' + g[2] + location.search;
    if (location.pathname + location.search === url) return;
    history.pushState(history.state, '', url);
    window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    const target = gN(g);
    setTimeout(() => {
      const ns = dayElements().filter((d) => inMain(d.e)).map((d) => gN(d.g));
      const shown = ns.length && Math.min(...ns) <= target && Math.max(...ns) >= target;
      if (!shown && type !== 'year' && type !== 'agenda') location.assign(url);
    }, 1000);
  }

  // Month view of a Jalali or lunar month: Google's month that holds most of it (the one its 15th day falls in), remembered so the boundary and the tint follow it.
  function goMonth(cal, start) {
    writeFocus({ cal, start });
    go('month', J.fromDays(start + 14));
  }
  const goJalaliMonth = (jy, jm) => goMonth('jalali', J.jDays(jy, jm, 1));

  function stepMonth(k) {
    const v = view();
    const kind = kindOf(dayElements().filter((d) => inMain(d.e)));
    const cal = mode();
    // Alt+←/→ steps by a month of the main calendar.
    if (kind === 'month' && cal === 'gregorian') {
      const m0 = v.g[1] - 1 + k, y = v.g[0] + Math.floor(m0 / 12), m = ((m0 % 12) + 12) % 12 + 1;
      go('month', [y, m, 1]);
      toast(monthTitle('gregorian', gN([y, m, 1])), 1500);
    } else if (kind === 'month') {
      const f = focus || monthFocus([]);
      const s = k > 0 ? f.start + f.len : monthStart(cal, f.start - 1);
      goMonth(cal, s);
      toast(monthTitle(cal, s), 1500);
    } else {
      // The same day of the next or previous month, or its last day if that month is shorter.
      const n = gN(v.g), d = CAL[cal].ymd(n)[2], s0 = n - d + 1;
      const s = k > 0 ? s0 + CAL[cal].len(s0) : monthStart(cal, s0 - 1);
      const t = s + Math.min(d, CAL[cal].len(s)) - 1;
      go(v.type || kind, J.fromDays(t));
      toast(CAL[cal].day(t), 1500);
    }
  }

  // ---------- 9. go to a Jalali date, 10. quick event ----------
  let palette = null;
  function openPalette(mode) {
    if (palette) palette.close();
    const isGo = mode === 'go';
    const input = el('input', { class: 'cp-pal-input', dir: 'rtl', type: 'text', autocomplete: 'off', spellcheck: 'false',
      placeholder: isGo ? 'مثلاً ۱۵ اسفند، ۱۴۰۵/۱۲/۱۵، پس‌فردا، شنبهٔ آینده' : 'مثلاً جلسه با علی ۲۸ آبان ساعت ۱۰ تا ۱۱' });
    const preview = el('div', { class: 'cp-pal-preview' });
    const hint = el('div', { class: 'cp-pal-hint', text: isGo ? 'Enter: رفتن · Esc: بستن' : 'Enter: باز کردن صفحهٔ ساختن رویداد گوگل با همین مشخصات · Esc: بستن' });
    const box = el('div', { class: 'cp-ui cp-pal', dir: 'rtl', role: 'dialog', 'aria-label': isGo ? 'رفتن به تاریخ شمسی' : 'رویداد سریع' },
      el('div', { class: 'cp-pal-title', text: isGo ? 'رفتن به تاریخ شمسی' : 'رویداد سریع با تاریخ شمسی' }), input, preview, hint);
    const shade = el('div', { class: 'cp-ui cp-shade', onclick: () => close() });
    document.body.append(shade, box);
    let result = null;
    const pad2 = (x) => String(x).padStart(2, '0');
    const hm = (m) => fa(pad2(Math.floor(m / 60) % 24) + ':' + pad2(m % 60));
    const update = () => {
      const s = input.value.trim();
      result = null;
      if (!s) { preview.textContent = ''; return; }
      if (isGo) {
        const r = P.findJalali(s, todayJ());
        if (!r) { preview.textContent = 'تاریخی پیدا نشد.'; preview.classList.add('cp-bad'); return; }
        preview.classList.remove('cp-bad');
        const g = J.toGregorian(...r.date);
        result = { g, monthOnly: r.monthOnly, j: r.date };
        preview.textContent = (r.monthOnly ? J.MONTHS[r.date[1] - 1] + ' ' + fa(r.date[0]) : J.fmtDay(r.date, { weekday: true })) + '  ·  ' + g.join('-');
      } else {
        const q = P.parseQuickEvent(s, todayJ());
        preview.classList.toggle('cp-bad', !q.title);
        const startMin = q.start ? q.start[0] * 60 + q.start[1] : 0;
        let endMin = q.end ? q.end[0] * 60 + q.end[1] : 0;
        if (q.start && endMin <= startMin) endMin += 24 * 60;
        result = { q, startMin, endMin };
        preview.textContent = (q.title ? '«' + q.title + '»' : 'عنوان ندارد') + '  ·  ' + J.fmtDay(q.day, { weekday: true }) + '  ·  ' + (q.allDay ? 'تمام روز' : 'ساعت ' + hm(startMin) + ' تا ' + hm(endMin));
      }
    };
    const run = () => {
      if (!result) return;
      if (isGo) {
        close();
        if (result.monthOnly) goJalaliMonth(result.j[0], result.j[1]);
        else go(view().type && view().type !== 'agenda' ? view().type : 'day', result.g);
      } else {
        const { q, startMin, endMin } = result;
        if (!q.title) return;
        const g0 = J.toGregorian(...q.day);
        const stamp = (dayOffsetMin) => { const dd = J.fromDays(gN(g0) + Math.floor(dayOffsetMin / 1440)); const m = dayOffsetMin % 1440; return dd[0] + pad2(dd[1]) + pad2(dd[2]) + (q.allDay ? '' : 'T' + pad2(Math.floor(m / 60)) + pad2(m % 60) + '00'); };
        const dates = q.allDay ? stamp(0) + '/' + stamp(1440) : stamp(startMin) + '/' + stamp(endMin);
        const params = new URLSearchParams({ text: q.title, dates, ctz: Intl.DateTimeFormat().resolvedOptions().timeZone });
        close();
        location.assign(view().prefix + '/r/eventedit?' + params.toString());
      }
    };
    input.addEventListener('input', update);
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(); }
    });
    box.addEventListener('keyup', (e) => e.stopPropagation());
    box.addEventListener('keypress', (e) => e.stopPropagation());
    function close() { shade.remove(); box.remove(); palette = null; }
    palette = { close };
    input.focus();
  }

  // ---------- keyboard ----------
  window.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const typing = editable(document.activeElement) && !document.activeElement.classList.contains('cp-pal-input');
    if (e.shiftKey) return; // Alt+Shift+D belongs to the diagnostics file.
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      if (typing) return;
      e.preventDefault(); e.stopPropagation();
      stepMonth(e.code === 'ArrowRight' ? 1 : -1);
    } else if (e.code === 'KeyG') {
      e.preventDefault(); e.stopPropagation(); openPalette('go');
    } else if (e.code === 'KeyN') {
      e.preventDefault(); e.stopPropagation(); openPalette('new');
    }
  }, true);
  document.addEventListener('click', (e) => {
    if (picker && !picker.contains(e.target)) closePicker();
    const input = e.target && e.target.closest ? e.target.closest('input') : null;
    if (mode() !== 'gregorian' && isDateField(input) && Date.now() >= quietUntil) { handledField = input; replaceGooglePicker(input); }
  }, true);
  document.addEventListener('keydown', (e) => { if (picker && e.key === 'Escape') { quietUntil = Date.now() + 1000; closePicker(); } }, true);

  // ---------- running ----------
  let lastHref = location.href;
  const pass = () => {
    try { paintDays(); } catch (e) { CP.status.error = 'days: ' + e.message; }
    try { paintMini(); } catch (e) { CP.status.error = 'mini: ' + e.message; }
    try { paintModes(); } catch (e) { CP.status.error = 'switch: ' + e.message; }
    try { annotateDates(); datePickers(); watchDateField(); } catch (e) { CP.status.error = 'notes: ' + e.message; }
    if (location.href !== lastHref) { lastHref = location.href; if (mini && mini.syncTo) mini.syncTo(); }
  };
  // A timer rather than requestAnimationFrame, so a tab in the background still catches up.
  let queued = 0;
  const schedule = () => { if (!queued) queued = setTimeout(() => { queued = 0; pass(); }, 150); };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('popstate', schedule);
  setInterval(() => { if (location.href !== lastHref) schedule(); }, 500);

  // miniMode is read once for owners coming from 0.4.0, whose choice of side calendar becomes the main calendar.
  chrome.storage.local.get({ tintOther: true, mode: null, miniMode: null }, (s) => { settings.tintOther = s.tintOther; settings.mode = s.mode || s.miniMode || 'jalali'; schedule(); });
  chrome.storage.onChanged.addListener((ch) => { for (const k of ['tintOther', 'mode']) if (ch[k]) settings[k] = ch[k].newValue; schedule(); });
  chrome.runtime.onMessage.addListener((msg, _s, reply) => { if (msg && msg.type === 'cp-status') { pass(); reply({ version: CP.version, status: CP.status, view: view().type, lang: lang() }); } });
  CP.pass = pass;
  pass();
})();
