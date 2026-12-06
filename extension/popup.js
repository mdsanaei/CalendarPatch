// CalendarPatch settings popup: the main calendar, the tint switch, and what the patch found on the open Google Calendar tab.
// miniMode is the 0.4.0 name of the setting, read only when mode has never been set.
const DEFAULTS = { tintOther: true, mode: null, miniMode: null };
chrome.storage.local.get(DEFAULTS, (s) => {
  const mode = s.mode || s.miniMode || 'jalali';
  const box = document.getElementById('tintOther');
  box.checked = !!s.tintOther;
  box.addEventListener('change', () => chrome.storage.local.set({ tintOther: box.checked }));
  for (const r of document.querySelectorAll('input[name="mode"]')) {
    r.checked = r.value === mode;
    r.addEventListener('change', () => { if (r.checked) chrome.storage.local.set({ mode: r.value }); });
  }
});

const fa = (n) => String(n).replace(/[0-9]/g, (c) => '۰۱۲۳۴۵۶۷۸۹'[c]);
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (!tab) return;
  chrome.tabs.sendMessage(tab.id, { type: 'cp-status' }, (r) => {
    if (chrome.runtime.lastError || !r) return;
    const s = r.status || {};
    const rows = [
      [s.title, 'عنوان بالای صفحه'],
      [!!s.modes, 'کلید تقویم اصلی' + (s.modes === 'side' ? ' (در نوار کناری)' : '')],
      [s.dayLabels > 0, 'شمارهٔ روزها (' + fa(s.dayLabels || 0) + ' از ' + fa(s.dayCells || 0) + ')'],
      [s.mini, 'تقویم کوچک کناری'],
    ];
    const ul = document.getElementById('status');
    ul.textContent = '';
    for (const [ok, text] of rows) { const li = document.createElement('li'); li.className = ok ? 'ok' : 'no'; li.textContent = text; ul.append(li); }
    if (s.error) { const li = document.createElement('li'); li.className = 'no'; li.textContent = 'خطا: ' + s.error; ul.append(li); }
    const li = document.createElement('li'); li.style.opacity = '.6'; li.textContent = 'نسخهٔ ' + fa(r.version) + ' · نما: ' + (r.view || 'نامعلوم'); ul.append(li);
  });
});
