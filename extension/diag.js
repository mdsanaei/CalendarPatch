// CalendarPatch diagnostics: Alt+Shift+D saves the page's structure to a text file in Downloads, with every letter and digit of visible text and of every attribute that could hold event content masked, so the patch can be fixed against the real page without anyone seeing the calendar. Nothing leaves the browser except the file the owner saves.
(() => {
  'use strict';
  // Persian letters become «ف», Latin letters «a», digits «0»: length and direction survive, the words and numbers do not.
  const mask = (s) => String(s).replace(/[؀-ۿﭐ-﷿ﹰ-﻿]/g, 'ف').replace(/[A-Za-zÀ-ɏ]/g, 'a').replace(/[0-9۰-۹٠-٩]/g, '0');
  // Only these are written as they are. They describe structure or the calendar grid's own dates, never an event's title, time, people or place.
  const STRUCTURAL = /^(role|type|tabindex|dir|lang|draggable|aria-(selected|expanded|hidden|haspopup|checked|level|colindex|rowindex|colcount|rowcount|current|pressed|modal|orientation|multiselectable|readonly)|data-datekey|data-cp-.+)$/;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META', 'svg', 'SVG', 'PATH', 'path']);

  const dump = () => {
    const lines = [];
    const visit = (el, depth) => {
      if (SKIP.has(el.tagName)) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none') return;
      let line = '  '.repeat(depth) + '<' + el.tagName.toLowerCase();
      if (el.classList.length) line += ' class="' + [...el.classList].join(' ') + '"';
      for (const a of el.attributes) {
        if (a.name === 'class' || a.name === 'style') continue;
        let v;
        if (STRUCTURAL.test(a.name)) v = a.value;
        else if (a.name === 'id' && /^[A-Za-z_-]{1,40}$/.test(a.value)) v = a.value;
        else v = mask(a.value);
        line += ' ' + a.name + '="' + v.slice(0, 60) + '"';
      }
      line += '>';
      const r = el.getBoundingClientRect();
      if (r.width || r.height) line += '  {' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + (cs.direction === 'rtl' ? ' rtl' : '') + '}';
      const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).filter(Boolean).join(' ');
      if (text) line += '  "' + mask(text).slice(0, 60) + '"';
      lines.push(line);
      // Long runs of look-alike siblings (day cells, event chips) are cut to the first six, with a count of the rest.
      const kids = [...el.children];
      let run = 0, prev = '';
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        const key = k.tagName + '|' + k.className;
        run = key === prev ? run + 1 : 1; prev = key;
        if (run <= 6) visit(k, depth + 1);
        else if (run === 7) {
          let n = 0; for (let j = i; j < kids.length && kids[j].tagName + '|' + kids[j].className === key; j++) n++;
          lines.push('  '.repeat(depth + 1) + '… ' + n + ' more <' + k.tagName.toLowerCase() + ' class="' + k.className + '">');
        }
      }
    };
    if (window.CP && window.CP.pass) window.CP.pass();
    const head = [
      'CalendarPatch diagnostics ' + new Date().toISOString(),
      'version: ' + (window.CP ? window.CP.version : '?'),
      // Only the view and date of the address, never its query (a search would carry what was searched for).
      'path: ' + location.pathname.replace(/\/eventedit\/[^/]+/, '/eventedit/…').replace(/\/r\/event\/[^/]+/, '/r/event/…'),
      'lang: ' + document.documentElement.lang + '  dir: ' + document.dir + '  viewport: ' + innerWidth + 'x' + innerHeight,
      'status: ' + JSON.stringify(window.CP ? window.CP.status : null),
      'counts: datekey=' + document.querySelectorAll('[data-datekey]').length + ' grid=' + document.querySelectorAll('[role="grid"]').length + ' gridcell=' + document.querySelectorAll('[role="gridcell"]').length + ' columnheader=' + document.querySelectorAll('[role="columnheader"]').length + ' main=' + document.querySelectorAll('[role="main"]').length + ' banner=' + document.querySelectorAll('[role="banner"]').length + ' dialog=' + document.querySelectorAll('[role="dialog"]').length,
      '',
    ];
    visit(document.body, 0);
    return head.concat(lines).join('\n');
  };

  window.addEventListener('keydown', (e) => {
    if (!(e.altKey && e.shiftKey && e.code === 'KeyD')) return;
    e.preventDefault(); e.stopPropagation();
    const blob = new Blob([dump()], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'calendarpatch-diag-' + new Date().toISOString().replace(/[:.]/g, '-') + '.txt';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, true);
})();
