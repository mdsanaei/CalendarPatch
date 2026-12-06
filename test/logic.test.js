// Run: node test/logic.test.js — tests the pure logic (dates, holidays, phrase parsing) without a browser.
'use strict';
const assert = require('assert');
const J = require('../extension/lib/jalali.js');
const H = require('../extension/lib/holidays.js');
const P = require('../extension/lib/parse.js');

let n = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAIL', name, '\n ', e.message); process.exitCode = 1; } };

// Official Nowruz dates (1 Farvardin), from the Iranian official calendar.
const NOWRUZ = { 1395: [2016, 3, 20], 1396: [2017, 3, 21], 1397: [2018, 3, 21], 1398: [2019, 3, 21], 1399: [2020, 3, 20], 1400: [2021, 3, 21], 1401: [2022, 3, 21], 1402: [2023, 3, 21], 1403: [2024, 3, 20], 1404: [2025, 3, 21], 1405: [2026, 3, 21], 1406: [2027, 3, 21], 1407: [2028, 3, 20], 1408: [2029, 3, 20], 1409: [2030, 3, 21], 1410: [2031, 3, 21] };
t('Nowruz table', () => { for (const [jy, g] of Object.entries(NOWRUZ)) assert.deepStrictEqual(J.toGregorian(+jy, 1, 1), g, 'year ' + jy); });
t('Nowruz reverse', () => { for (const [jy, g] of Object.entries(NOWRUZ)) assert.deepStrictEqual(J.toJalali(...g), [+jy, 1, 1]); });
t('known days', () => {
  assert.deepStrictEqual(J.toJalali(2026, 11, 17), [1405, 8, 26]);
  assert.deepStrictEqual(J.toJalali(2026, 10, 23), [1405, 8, 1]);
  assert.deepStrictEqual(J.toJalali(2025, 3, 20), [1403, 12, 30]);
  assert.deepStrictEqual(J.toJalali(1979, 2, 11), [1357, 11, 22]);
  assert.strictEqual(J.WEEKDAYS[J.weekdayOfDays(J.gDays(2026, 11, 17))], 'سه‌شنبه');
});
t('round trip 1350..1450 every day', () => {
  for (let k = J.jDays(1350, 1, 1); k < J.jDays(1450, 1, 1); k++) {
    const j = J.daysToJ(k);
    assert.strictEqual(J.jDays(...j), k);
    const g = J.toGregorian(...j);
    assert.deepStrictEqual(J.toJalali(...g), j);
  }
});
t('agrees with ICU persian calendar 1395..1420', () => {
  const f = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
  let diff = 0;
  for (let k = J.jDays(1395, 1, 1); k < J.jDays(1420, 1, 1); k++) {
    const p = Object.fromEntries(f.formatToParts(new Date(k * J.DAY)).map((x) => [x.type, x.value]));
    const icu = [parseInt(p.year), +p.month, +p.day];
    if (J.daysToJ(k).join() !== icu.join()) diff++;
  }
  assert.strictEqual(diff, 0);
});
t('month lengths and add months', () => {
  assert.strictEqual(J.monthLength(1403, 12), 30);
  assert.strictEqual(J.monthLength(1404, 12), 29);
  assert.deepStrictEqual(J.addJMonths(1405, 6, 31, 1), [1405, 7, 30]);
  assert.deepStrictEqual(J.addJMonths(1405, 12, 15, 1), [1406, 1, 15]);
  assert.deepStrictEqual(J.addJMonths(1405, 1, 5, -1), [1404, 12, 5]);
});
t('datekey', () => {
  assert.deepStrictEqual(J.decodeDatekey(J.encodeDatekey(2026, 11, 17)), [2026, 11, 17]);
  assert.strictEqual(J.decodeDatekey(J.encodeDatekey(2026, 2, 30)), null);
  assert.strictEqual(J.decodeDatekey('abc'), null);
});
t('format', () => {
  assert.strictEqual(J.fmtRange([1405, 8, 23], [1405, 8, 29]), '۲۳ تا ۲۹ آبان ۱۴۰۵');
  assert.strictEqual(J.fmtRange([1405, 8, 27], [1405, 9, 3]), '۲۷ آبان تا ۳ آذر ۱۴۰۵');
  assert.strictEqual(J.fmtDay([1405, 8, 26], { weekday: true }), 'سه‌شنبه ۲۶ آبان ۱۴۰۵');
});

// Holidays: weekdays as published for 1405 (Friday holidays included).
t('holidays 1405 weekdays', () => {
  const expect = { '03/06': 'چهارشنبه', '03/15': 'جمعه', '05/30': 'جمعه', '08/22': 'جمعه', '11/22': 'پنجشنبه', '12/29': 'شنبه', '01/01': 'شنبه' };
  for (const [k, wd] of Object.entries(expect)) {
    const [m, d] = k.split('/').map(Number);
    assert.ok(H.holiday(1405, m, d), 'holiday ' + k);
    assert.strictEqual(J.WEEKDAYS[J.weekdayOfDays(J.jDays(1405, m, d))], wd, k);
  }
  assert.strictEqual(H.holiday(1405, 12, 26), null);
  assert.strictEqual(H.holiday(1406, 1, 13).provisional, true);
  assert.strictEqual(H.holiday(1407, 1, 1).solarOnly, true);
  assert.strictEqual(H.holiday(1407, 5, 1), null);
});

// Persian phrases. «Today» in these tests is Tuesday 26 Aban 1405.
const TODAY = [1405, 8, 26];
const J1 = (s, o) => { const r = P.findJalali(s, TODAY, o); return r && r.date.join('/'); };
t('go-to phrases', () => {
  assert.strictEqual(J1('۱۵ اسفند'), '1405/12/15');
  assert.strictEqual(J1('15 اسفند 1406'), '1406/12/15');
  assert.strictEqual(J1('۱۴۰۵/۱۲/۱۵'), '1405/12/15');
  assert.strictEqual(J1('12/15'), '1405/12/15');
  assert.strictEqual(J1('فردا'), '1405/8/27');
  assert.strictEqual(J1('پس‌فردا'), '1405/8/28');
  assert.strictEqual(J1('پس فردا'), '1405/8/28');
  assert.strictEqual(J1('شنبه'), '1405/8/30');
  assert.strictEqual(J1('سه‌شنبه'), '1405/8/26');
  assert.strictEqual(J1('سه شنبه آینده'), '1405/9/3');
  assert.strictEqual(J1('یکشنبهٔ بعد'), '1405/9/1');
  assert.strictEqual(J1('۳ روز بعد'), '1405/8/29');
  assert.strictEqual(J1('هفته بعد'), '1405/9/3');
  assert.strictEqual(J1('ماه بعد'), '1405/9/26');
  assert.strictEqual(J1('اسفند'), '1405/12/1');
  assert.strictEqual(J1('۵ فروردین'), '1405/1/5');
  assert.strictEqual(J1('۵ فروردین', { future: true }), '1406/1/5');
  assert.strictEqual(J1('۳۱ مهر'), null);
  assert.strictEqual(J1('سلام'), null);
});
t('quick event', () => {
  const q = P.parseQuickEvent('جلسه با علی ۲۸ آبان ساعت ۱۰ تا ۱۱', TODAY);
  assert.strictEqual(q.title, 'جلسه با علی');
  assert.deepStrictEqual(q.day, [1405, 8, 28]);
  assert.deepStrictEqual([q.start, q.end], [[10, 0], [11, 0]]);
  const q2 = P.parseQuickEvent('دندانپزشکی فردا ساعت ۵ عصر', TODAY);
  assert.strictEqual(q2.title, 'دندانپزشکی');
  assert.deepStrictEqual([q2.day, q2.start, q2.end], [[1405, 8, 27], [17, 0], [18, 0]]);
  const q3 = P.parseQuickEvent('تولد مریم ۱۲ اسفند', TODAY);
  assert.deepStrictEqual([q3.title, q3.day, q3.allDay], ['تولد مریم', [1405, 12, 12], true]);
  const q4 = P.parseQuickEvent('کلاس از ساعت 11:30 تا 1 شنبه', TODAY);
  assert.deepStrictEqual([q4.title, q4.day, q4.start, q4.end], ['کلاس', [1405, 8, 30], [11, 30], [13, 0]]);
  const q5 = P.parseQuickEvent('تماس با بانک ساعت ۹ به مدت ۳۰ دقیقه', TODAY);
  assert.deepStrictEqual([q5.title, q5.day, q5.start, q5.end], ['تماس با بانک', TODAY, [9, 0], [9, 30]]);
  const q6 = P.parseQuickEvent('سفر ۵ فروردین', TODAY);
  assert.deepStrictEqual(q6.day, [1406, 1, 5]);
});

// Gregorian dates as Google writes them.
t('google dates en', () => {
  const names = P.monthNames('en');
  const r = P.findGregorian('Thursday, November 19 ⋅ 10:00 – 11:00am', names, [2026, 11, 17]);
  assert.deepStrictEqual(r.map((x) => x.date), [[2026, 11, 19]]);
  const r2 = P.findGregorian('Jan 3, 2027 – Jan 5, 2027', names, [2026, 11, 17]);
  assert.deepStrictEqual(r2.map((x) => x.date), [[2027, 1, 3], [2027, 1, 5]]);
  const r3 = P.findGregorian('Mar 2', names, [2026, 11, 17]);
  assert.deepStrictEqual(r3[0].date, [2027, 3, 2]);
  assert.strictEqual(P.findGregorian('Room 19 is free', names, [2026, 11, 17]).length, 0);
  assert.strictEqual(P.findGregorian('Mayday 5', names, [2026, 11, 17]).length, 0);
});
t('google dates fa', () => {
  const names = P.monthNames('fa');
  const r = P.findGregorian('پنجشنبه، ۱۹ نوامبر ۲۰۲۶', names, [2026, 11, 17]);
  assert.deepStrictEqual(r.map((x) => x.date), [[2026, 11, 19]]);
});

// Lunar dates must match Iran's official 1405 calendar on every lunar holiday, and months must stay 29 or 30 days long.
const HJ = require('../extension/lib/hijri.js');
t('hijri official 1405', () => {
  const want = { '01/01': [1447, 10, 1], '01/25': [1447, 10, 25], '03/06': [1447, 12, 10], '03/14': [1447, 12, 18], '04/03': [1448, 1, 9], '04/04': [1448, 1, 10], '05/13': [1448, 2, 20], '05/21': [1448, 2, 28], '05/30': [1448, 3, 8], '06/08': [1448, 3, 17], '08/22': [1448, 6, 3], '10/02': [1448, 7, 13], '10/16': [1448, 7, 27], '11/04': [1448, 8, 15], '12/09': [1448, 9, 21], '12/19': [1448, 10, 1] };
  for (const [k, h] of Object.entries(want)) {
    const [jm, jd] = k.split('/').map(Number);
    assert.deepStrictEqual(HJ.fromG(...J.toGregorian(1405, jm, jd)).slice(0, 3), h, '1405/' + k);
  }
  assert.strictEqual(HJ.fmtDay(HJ.fromG(2026, 11, 22)), '۱۲ جمادی‌الثانی ۱۴۴۸');
  // Walk 1404–1407 day by day: the day of the month either grows by one or restarts at 1 after day 29 or 30.
  let prev = null;
  for (let n = J.jDays(1404, 1, 1); n < J.jDays(1407, 1, 1); n++) {
    const h = HJ.fromDays(n);
    if (prev) {
      if (h[2] === 1) assert.ok(prev[2] === 29 || prev[2] === 30, 'month length ' + prev.join('/') + ' at ' + J.fromDays(n).join('-'));
      else assert.strictEqual(h[2], prev[2] + 1, 'continuity at ' + J.fromDays(n).join('-'));
    }
    prev = h;
  }
});

console.log(n + ' test groups passed' + (process.exitCode ? ', with failures above' : ''));
