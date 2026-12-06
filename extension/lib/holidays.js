// CalendarPatch — official public holidays of Iran, by Jalali date. Ordinary Fridays are not listed; the patch marks every Friday itself.
// 1405: the official calendar of the Supreme Council of Public Culture as published on bahesab.ir (month pages 140501–140512) and cross-checked against time.ir on 2026-11-17; the two agree on every date.
// 1406: bahesab.ir/time/1406 only, read on 2026-11-17. Its lunar holidays are provisional until the official 1406 calendar is announced, and the patch says so in their tooltip. Replace this year's list when the official calendar appears.
(function (root) {
  'use strict';
  const Y1405 = {
    '01/01': 'عید نوروز؛ عید سعید فطر', '01/02': 'عید نوروز؛ تعطیل به مناسبت عید سعید فطر', '01/03': 'عید نوروز', '01/04': 'عید نوروز',
    '01/12': 'روز جمهوری اسلامی ایران', '01/13': 'روز طبیعت', '01/25': 'شهادت امام جعفر صادق (ع)',
    '03/06': 'عید سعید قربان', '03/14': 'رحلت امام خمینی؛ عید سعید غدیر خم', '03/15': 'قیام ۱۵ خرداد',
    '04/03': 'تاسوعای حسینی', '04/04': 'عاشورای حسینی',
    '05/13': 'اربعین حسینی', '05/21': 'رحلت حضرت رسول اکرم (ص)؛ شهادت امام حسن مجتبی (ع)', '05/22': 'شهادت امام رضا (ع)',
    '05/30': 'شهادت امام حسن عسکری (ع)', '06/08': 'ولادت حضرت رسول اکرم (ص)؛ ولادت امام جعفر صادق (ع)',
    '08/22': 'شهادت حضرت فاطمه زهرا (س)', '10/02': 'ولادت امام علی (ع)؛ روز پدر', '10/16': 'مبعث حضرت رسول اکرم (ص)',
    '11/04': 'ولادت حضرت قائم (عج)', '11/22': 'پیروزی انقلاب اسلامی ایران', '12/09': 'شهادت حضرت علی (ع)',
    '12/19': 'عید سعید فطر', '12/20': 'تعطیل به مناسبت عید سعید فطر', '12/29': 'روز ملی شدن صنعت نفت ایران',
  };
  const Y1406 = {
    '01/01': 'عید نوروز', '01/02': 'عید نوروز', '01/03': 'عید نوروز', '01/04': 'عید نوروز',
    '01/12': 'روز جمهوری اسلامی ایران', '01/13': 'روز طبیعت', '01/14': 'شهادت امام جعفر صادق (ع)',
    '02/27': 'عید سعید قربان', '03/04': 'عید سعید غدیر خم', '03/14': 'رحلت امام خمینی', '03/15': 'قیام ۱۵ خرداد',
    '03/24': 'تاسوعای حسینی', '03/25': 'عاشورای حسینی', '05/03': 'اربعین حسینی',
    '05/11': 'رحلت حضرت رسول اکرم (ص)؛ شهادت امام حسن مجتبی (ع)', '05/12': 'شهادت امام رضا (ع)',
    '05/20': 'شهادت امام حسن عسکری (ع)', '05/29': 'ولادت حضرت رسول اکرم (ص)؛ ولادت امام جعفر صادق (ع)',
    '08/11': 'شهادت حضرت فاطمه زهرا (س)', '09/21': 'ولادت امام علی (ع)؛ روز پدر', '10/05': 'مبعث حضرت رسول اکرم (ص)',
    '10/23': 'ولادت حضرت قائم (عج)', '11/22': 'پیروزی انقلاب اسلامی ایران', '11/28': 'شهادت حضرت علی (ع)',
    '12/08': 'عید سعید فطر', '12/09': 'تعطیل به مناسبت عید سعید فطر', '12/29': 'روز ملی شدن صنعت نفت ایران',
  };
  // Solar holidays fall on the same Jalali day every year, so years without a list still get these.
  const SOLAR = { '01/01': 'عید نوروز', '01/02': 'عید نوروز', '01/03': 'عید نوروز', '01/04': 'عید نوروز', '01/12': 'روز جمهوری اسلامی ایران', '01/13': 'روز طبیعت', '03/14': 'رحلت امام خمینی', '03/15': 'قیام ۱۵ خرداد', '11/22': 'پیروزی انقلاب اسلامی ایران', '12/29': 'روز ملی شدن صنعت نفت ایران' };
  const YEARS = { 1405: { list: Y1405, provisional: false }, 1406: { list: Y1406, provisional: true } };
  const pad = (n) => String(n).padStart(2, '0');

  // Returns { name, provisional } for an official holiday, or null.
  const holiday = (jy, jm, jd) => {
    const key = pad(jm) + '/' + pad(jd);
    const y = YEARS[jy];
    if (y) return y.list[key] ? { name: y.list[key], provisional: y.provisional } : null;
    return SOLAR[key] ? { name: SOLAR[key], provisional: false, solarOnly: true } : null;
  };
  const coveredYears = Object.keys(YEARS).map(Number);

  const api = { holiday, coveredYears };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CPHolidays = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
