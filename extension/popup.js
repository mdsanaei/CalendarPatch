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

// New-version strip: asks the background worker (no network here) and shows one line when a newer release exists.
(function () {
  const box = document.getElementById('upstrip');
  if (!box) return;
  const fa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]).replace(/\./g, '٫');
  try {
    chrome.runtime.sendMessage({ type: 'patch-update' }, (r) => {
      void chrome.runtime.lastError;
      if (!r || r.show !== true || !r.latest || typeof r.page !== 'string' || !r.page.startsWith('https://mdsanaei.github.io/')) return;
      document.getElementById('upver').textContent = fa(String(r.latest).slice(0, 24));
      box.hidden = false;
      document.getElementById('upgo').addEventListener('click', () => { chrome.tabs.create({ url: r.page + '#update' }); window.close(); });
      document.getElementById('upx').addEventListener('click', () => { chrome.runtime.sendMessage({ type: 'patch-update-skip' }, () => void chrome.runtime.lastError); box.hidden = true; });
    });
  } catch (_) { /* no worker: show nothing */ }
})();
