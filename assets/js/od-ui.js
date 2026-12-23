/* ==========================================================================
   Object Detection — site chrome (vanilla JS, no dependencies)
   preferences · contents rail with per-page TOC · section rail · reading
   progress as IoU(read, page) · read tracking ("detected") · tables, code
   bars · search palette. Everything degrades to plain HTML.
   ========================================================================== */
(function () {
  'use strict';
  var SITE = window.ODSITE || { base: '', path: '/', n: '', home: false, chapter: false, chapters: [] };
  var doc = document.documentElement;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var norm = function (p) { return (p || '/').replace(/\.html$/, '').replace(/\/index$/, '/').replace(/\/$/, '') || '/'; };
  var here = norm(SITE.path);
  var chapterPaths = (SITE.chapters || []).map(norm);
  var UI = window.ODUI = {};

  // ------------------------------------------------------- preferences
  var CODE_THEMES = [
    { v: 'auto', name: 'Match page', bg: 'var(--cd-bg)', fg: 'var(--cd-fg)' },
    { v: 'porcelain', name: 'Porcelain', bg: '#F6F8FA', fg: '#1F2328', k: '#CF222E', s: '#0A3069', c: '#6E7781' },
    { v: 'parchment', name: 'Parchment', bg: '#EFE7D8', fg: '#3B3328', k: '#9A3B2A', s: '#4F7A28', c: '#8C8070' },
    { v: 'solarized', name: 'Solarized', bg: '#FDF6E3', fg: '#586E75', k: '#859900', s: '#2AA198', c: '#93A1A1' },
    { v: 'nord', name: 'Nord', bg: '#2E3440', fg: '#D8DEE9', k: '#81A1C1', s: '#A3BE8C', c: '#6F7B94' },
    { v: 'gruvbox', name: 'Gruvbox', bg: '#282828', fg: '#EBDBB2', k: '#FB4934', s: '#B8BB26', c: '#928374' },
    { v: 'tokyo', name: 'Tokyo Night', bg: '#1A1B26', fg: '#C0CAF5', k: '#BB9AF7', s: '#9ECE6A', c: '#565F89' },
    { v: 'monokai', name: 'Monokai', bg: '#272822', fg: '#F8F8F2', k: '#F92672', s: '#E6DB74', c: '#8F8A70' }
  ];
  var DEFAULTS = { theme: 'field', accent: 'auto', code: 'auto', size: 'm', prose: 'serif', measure: 'normal', boxes: 'corners', motion: 'full', grid: 'on' };
  var saved = store.get('od-prefs', {});
  if (!saved.theme && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) saved.theme = 'slate';
  var prefs = Object.assign({}, DEFAULTS, saved);
  var THEME_COLOR = { field: '#F4F5F7', paper: '#F3EEE4', slate: '#10131A', ink: '#000000', blueprint: '#0E2A4C', phosphor: '#07120A', amber: '#140C03', solder: '#0B2A21', neon: '#0D0720' };
  function applyPrefs() {
    Object.keys(DEFAULTS).forEach(function (k) { doc.setAttribute('data-' + k, prefs[k]); });
    var m = $('meta[name="theme-color"]'); if (m) m.setAttribute('content', THEME_COLOR[prefs.theme] || THEME_COLOR.field);
    $$('[data-pref]').forEach(function (g) {
      $$('[data-v]', g).forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-v') === prefs[g.getAttribute('data-pref')])); });
    });
    $$('.cb-menu button[data-v]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-v') === prefs.code)); });
    document.dispatchEvent(new CustomEvent('od:prefs', { detail: prefs }));
  }
  function setPref(k, v) { prefs[k] = v; var s = store.get('od-prefs', {}); s[k] = v; store.set('od-prefs', s); applyPrefs(); }
  UI.prefs = function () { return prefs; }; UI.setPref = setPref;

  var DOTS = function (c) { return 'radial-gradient(circle at center, ' + c + ' 1px, transparent 1.4px)'; };
  var THEMES = [
    { v: 'field', name: 'Field', bg: '#F4F5F7', ink: '#111418', acc: '#C21F3A', fx: DOTS('rgba(30,40,60,.35)'), fxs: '5px 5px' },
    { v: 'paper', name: 'Paper', bg: '#F3EEE4', ink: '#2A251E', acc: '#C21F3A', fx: DOTS('rgba(110,80,40,.35)'), fxs: '5px 5px' },
    { v: 'slate', name: 'Slate', bg: '#10131A', ink: '#E7EAF0', acc: '#FF7A8C' },
    { v: 'ink', name: 'Ink', bg: '#000000', ink: '#F3F3F3', acc: '#FF7A8C' },
    { v: 'blueprint', name: 'Blueprint', bg: '#0E2A4C', ink: '#EEF4FF', acc: '#FFD27A', fx: 'linear-gradient(rgba(150,190,255,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(150,190,255,.35) 1px, transparent 1px)', fxs: '5px 5px' },
    { v: 'phosphor', name: 'Phosphor', bg: '#07120A', ink: '#C9F5D0', acc: '#4DFF88', fx: 'repeating-linear-gradient(0deg, rgba(0,0,0,.35) 0, rgba(0,0,0,.35) 1px, transparent 1px, transparent 3px)', fxs: 'auto' },
    { v: 'amber', name: 'Amber', bg: '#140C03', ink: '#FFE2A8', acc: '#FFB000', fx: 'repeating-linear-gradient(0deg, rgba(0,0,0,.35) 0, rgba(0,0,0,.35) 1px, transparent 1px, transparent 3px)', fxs: 'auto' },
    { v: 'solder', name: 'Solder', bg: '#0B2A21', ink: '#F0ECDC', acc: '#E3B341', fx: DOTS('rgba(227,179,65,.55)'), fxs: '5px 5px' },
    { v: 'neon', name: 'Neon', bg: '#0D0720', ink: '#F5ECFF', acc: '#FF5FA8', fx: 'radial-gradient(40px 24px at 15% 0%, rgba(255,95,168,.55), transparent 70%), radial-gradient(40px 24px at 100% 0%, rgba(61,235,208,.4), transparent 70%)', fxs: 'auto' }
  ];
  var thBox = $('.themegrid');
  if (thBox) THEMES.forEach(function (t) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'th-opt'; b.setAttribute('role', 'radio'); b.setAttribute('data-v', t.v);
    b.style.setProperty('--pb', t.bg); b.style.setProperty('--pi', t.ink); b.style.setProperty('--pa', t.acc);
    if (t.fx) { b.style.setProperty('--pfx', t.fx); b.style.setProperty('--pfs', t.fxs || 'auto'); }
    b.innerHTML = '<span class="th-pv"><i></i><i></i><b></b></span><span class="th-n">' + t.name + '</span>';
    thBox.appendChild(b);
  });
  var ctBox = $('.codethemes');
  if (ctBox) CODE_THEMES.forEach(function (t) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'ct-opt'; b.setAttribute('role', 'radio'); b.setAttribute('data-v', t.v);
    b.style.setProperty('--ctb', t.bg); b.style.setProperty('--ctf', t.fg);
    b.style.setProperty('--ctk', t.k || 'var(--cd-k)'); b.style.setProperty('--cts', t.s || 'var(--cd-s)'); b.style.setProperty('--ctc', t.c || 'var(--cd-c)');
    b.innerHTML = '<b>def</b> nms(b): <span>"0.7"</span><em>' + t.name + '</em>';
    ctBox.appendChild(b);
  });
  $$('[data-pref]').forEach(function (g) {
    g.addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]'); if (!b || !g.contains(b)) return;
      setPref(g.getAttribute('data-pref'), b.getAttribute('data-v'));
    });
  });
  var pfDefaults = $('#pfDefaults');
  if (pfDefaults) pfDefaults.addEventListener('click', function () { store.del('od-prefs'); prefs = Object.assign({}, DEFAULTS); applyPrefs(); });

  var prefsBtn = $('#prefsOpen'), prefsBox = $('#prefs');
  function openPrefs(open) {
    if (!prefsBox) return;
    prefsBox.hidden = !open; if (prefsBtn) prefsBtn.setAttribute('aria-expanded', String(open));
    if (open) paintMeters();
  }
  if (prefsBtn) prefsBtn.addEventListener('click', function (e) { e.stopPropagation(); openPrefs(prefsBox.hidden); });
  document.addEventListener('click', function (e) {
    if (prefsBox && !prefsBox.hidden && !prefsBox.contains(e.target) && !(prefsBtn && prefsBtn.contains(e.target))) openPrefs(false);
    $$('.cb-menu').forEach(function (m) { if (!m.hidden && !m.parentNode.contains(e.target)) m.hidden = true; });
  });

  // --------------------------------------------------------- navigator
  var navBtn = $('#navToggle'), scrim = $('#scrim');
  var desktop = function () { return window.innerWidth >= 1180; };
  function setNav(open, persist) {
    document.body.classList.toggle('rf-open', open);
    if (scrim) scrim.hidden = !(open && !desktop());
    if (navBtn) navBtn.setAttribute('aria-expanded', String(open));
    if (persist && desktop()) store.set('od-rf-closed', !open);
  }
  setNav(desktop() && !store.get('od-rf-closed', false) && !document.body.classList.contains('is-wide'), false);
  if (navBtn) navBtn.addEventListener('click', function () { setNav(!document.body.classList.contains('rf-open'), true); });
  if (scrim) scrim.addEventListener('click', function () { setNav(false, false); });
  var curItem = $('.rf-item.is-here'), rfList = $('#rfList');
  if (curItem && rfList) rfList.scrollTop = Math.max(0, curItem.offsetTop - 120);
  var filter = $('#navFilter');
  if (filter) {
    filter.addEventListener('input', function () {
      var q = filter.value.trim().toLowerCase(), part = null, hit = false;
      $$('#rfList > li').forEach(function (li) {
        if (li.classList.contains('rf-part')) { if (part) part.classList.toggle('filtered-out', q !== '' && !hit); part = li; hit = false; return; }
        var ok = q === '' || li.textContent.toLowerCase().indexOf(q) !== -1;
        li.classList.toggle('filtered-out', !ok); if (ok) hit = true;
      });
      if (part) part.classList.toggle('filtered-out', q !== '' && !hit);
    });
    filter.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var a = $('#rfList .rf-item:not(.filtered-out) a'); if (a) location.href = a.href; }
      if (e.key === 'Escape') { filter.value = ''; filter.dispatchEvent(new Event('input')); filter.blur(); }
    });
  }

  // ---------------------------------------------------- content polish
  var content = $('#content');
  var slug = function (s) { return s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 64); };
  if (content) {
    $$('p', content).forEach(function (p) { if (/^\[?←\s*Back to (the )?(Table of )?Contents/i.test(p.textContent.trim())) p.classList.add('backlink'); });
    var h1 = $('h1', content);
    if (h1) { var nx = h1.nextElementSibling; if (nx && nx.tagName === 'BLOCKQUOTE') nx.classList.add('epi'); }
    $$('table', content).forEach(function (t) {
      if (t.closest('.lab, .table-wrap, .highlight')) return;
      var w = document.createElement('div'); w.className = 'table-wrap';
      var ths = $$('thead th', t);
      if (ths.length && ths.every(function (th) { return th.textContent.trim() === ''; })) w.classList.add('fact');
      var hd = null, el = t;
      while (el && !hd) { el = el.previousElementSibling; if (el && /^H2$/.test(el.tagName)) hd = el; }
      if (hd && /references|sources/i.test(hd.textContent)) w.classList.add('refs');
      if (ths.length > 6) w.classList.add('wide');
      t.parentNode.insertBefore(w, t); w.appendChild(t);
    });
    $$('h2', content).filter(function (h) { return !h.closest('.tour, .ten'); }).forEach(function (h) {
      if (/key takeaways/i.test(h.textContent)) { h.classList.add('h-end'); var ul = h.nextElementSibling; if (ul && ul.tagName === 'UL') ul.classList.add('takeaways'); }
      if (/^(references|check yourself|sources|further reading)/i.test(h.textContent.trim())) h.classList.add('h-end');
    });
    $$('h2, h3', content).forEach(function (h) {
      if (h.closest('.lab, .hs-head')) return;
      if (!h.id) h.id = slug(h.textContent);
      var a = document.createElement('a'); a.className = 'anchor'; a.href = '#' + h.id; a.setAttribute('aria-label', 'Link to this section'); a.textContent = '#'; h.appendChild(a);
    });
  }

  // ---------------------------------------------- per-page TOC and section rail
  var toc = $('#rfToc'), rail = $('#rail'), secs = [];
  if (content && (toc || rail)) {
    $$('h2', content).filter(function (h) { return !h.closest('.tour, .ten'); }).forEach(function (h) {
      if (h.closest('.lab, .hs-head')) return;
      var t = h.textContent.replace(/#$/, '').trim(), s = { h: h, t: t };
      if (toc) { var li = document.createElement('li'), a = document.createElement('a'); a.href = '#' + h.id; a.textContent = t; li.appendChild(a); toc.appendChild(li); s.a = a; }
      if (rail) { var r = document.createElement('a'); r.href = '#' + h.id; r.className = 'brk'; r.innerHTML = '<i></i><span></span>'; r.querySelector('span').textContent = t; rail.appendChild(r); s.r = r; }
      secs.push(s);
    });
  }

  // ------------------------------------------------- reading state ("detected")
  var READ_KEY = 'od-read';
  function readState() { return store.get(READ_KEY, {}); }
  function saveRead(st) { store.set(READ_KEY, st); }
  var maxP = (readState()[here] || {}).p || 0;
  function paintMeters() {
    var st = readState(), nread = 0;
    $$('.rf-item.is-ch a, .part li a').forEach(function (a) {
      var p = norm(a.getAttribute('data-path') || ''), e = st[p] || {};
      var li = a.closest('li'); if (!li) return;
      li.classList.toggle('is-read', !!e.done);
      li.classList.toggle('is-part', !e.done && (e.p || 0) > 0.15);
    });
    var cells = chapterPaths.map(function (p) { var e = st[p] || {}; if (e.done) nread++; return e.done ? 'on' : ((e.p || 0) > 0.15 ? 'half' : ''); });
    ['#rfWord', '#pfWord'].forEach(function (sel) { var w = $(sel); if (!w) return; w.innerHTML = cells.map(function (c) { return '<i class="' + c + '"></i>'; }).join(''); });
    var c1 = $('#rfCount'); if (c1) c1.textContent = nread + '/' + chapterPaths.length + ' detected';
    var c2 = $('#pfCount'); if (c2) c2.textContent = nread + ' of ' + chapterPaths.length + ' chapters read';
    var mr = $('#markRead'); if (mr) { var d = !!(st[here] || {}).done; mr.setAttribute('aria-pressed', String(d)); $('.mr-t', mr).textContent = d ? 'Detected — click to unmark' : 'Mark chapter as read'; }
  }
  UI.paintMeters = paintMeters;
  function recordProgress(p, done) {
    if (!SITE.chapter) return;
    var st = readState(), e = st[here] || {}, changed = false;
    if (p > (e.p || 0) + 0.02) { e.p = Math.round(p * 100) / 100; changed = true; }
    if (done && !e.done) { e.done = true; changed = true; }
    if (changed) { st[here] = e; saveRead(st); paintMeters(); }
  }
  var mark = $('#markRead');
  if (mark) mark.addEventListener('click', function () { var st = readState(), e = st[here] || {}; e.done = !e.done; st[here] = e; saveRead(st); paintMeters(); });
  function confirmReset(btn) {
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (!btn.classList.contains('confirm')) { btn.classList.add('confirm'); btn.dataset.t = btn.textContent; btn.textContent = 'Click again to clear'; setTimeout(function () { btn.classList.remove('confirm'); btn.textContent = btn.dataset.t; }, 3000); return; }
      store.del(READ_KEY); maxP = 0; btn.classList.remove('confirm'); btn.textContent = btn.dataset.t; paintMeters();
    });
  }
  confirmReset($('#rfReset')); confirmReset($('#pfReset'));

  // --------------------------------------------------- scroll: progress, rail, TOC
  var prog = $('#iouProg'), progBar = prog ? $('i', prog) : null, tag = $('#progTag'), conf = $('#chConf');
  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var y = window.scrollY, vh = window.innerHeight, H = document.documentElement.scrollHeight - vh;
      var p = H > 0 ? Math.min(1, Math.max(0, y / H)) : 0;
      maxP = Math.max(maxP, p);
      if (progBar) progBar.style.setProperty('--p', (p * 100).toFixed(1) + '%');
      if (tag) tag.textContent = 'IoU(read, page) = ' + p.toFixed(2) + (maxP >= 0.5 ? ' · detected at ≥ 0.50' : ' · detected at 0.50');
      if (conf) conf.textContent = maxP.toFixed(2);
      var cur = null;
      secs.forEach(function (s) {
        var top = s.h.getBoundingClientRect().top;
        if (top < vh * 0.35) cur = s;
        if (top < vh * 0.9) { if (s.a) s.a.classList.add('seen'); if (s.r) s.r.classList.add('seen'); }
      });
      secs.forEach(function (s) { if (s.a) s.a.classList.toggle('cur', s === cur); if (s.r) s.r.classList.toggle('cur', s === cur); });
      var end = content ? content.getBoundingClientRect().bottom < vh * 1.02 : false;
      recordProgress(maxP, end && maxP > 0.5);
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  // --------------------------------------------------------- code bars
  var LANG = { python: 'Python', py: 'Python', bash: 'Shell', sh: 'Shell', shell: 'Shell', console: 'Shell', text: 'Output', yaml: 'YAML', json: 'JSON', c: 'C', cpp: 'C++', cuda: 'CUDA', toml: 'TOML', diff: 'Diff', javascript: 'JS', js: 'JS', plaintext: 'Text' };
  $$('#content div.highlighter-rouge').forEach(function (blk) {
    if (blk.closest('.lab')) return;
    var m = /language-(\w+)/.exec(blk.className), lang = m ? m[1] : 'text';
    if (lang === 'text' || lang === 'plaintext') { var prev = blk.previousElementSibling; if (prev && prev.classList.contains('highlighter-rouge')) blk.classList.add('is-output'); }
    var bar = document.createElement('div'); bar.className = 'code-bar';
    bar.innerHTML = '<span class="cb-lang">' + (LANG[lang] || lang) + '</span><button class="cb-btn cb-theme" type="button" aria-label="Code theme"><span class="cb-dot"></span>theme</button><button class="cb-btn cb-copy" type="button">copy</button><div class="cb-menu" hidden></div>';
    blk.insertBefore(bar, blk.firstChild);
    var menu = $('.cb-menu', bar);
    CODE_THEMES.forEach(function (t) { var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-v', t.v); b.innerHTML = '<i class="sw"></i>' + t.name; b.firstChild.style.background = t.bg; menu.appendChild(b); });
    $('.cb-theme', bar).addEventListener('click', function (e) { e.stopPropagation(); menu.hidden = !menu.hidden; });
    menu.addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (b) { setPref('code', b.getAttribute('data-v')); menu.hidden = true; } });
    $('.cb-copy', bar).addEventListener('click', function () {
      var code = $('pre', blk), btn = this; if (!code) return;
      var txt = code.innerText;
      var done = function () { btn.textContent = 'copied'; btn.classList.add('ok'); setTimeout(function () { btn.textContent = 'copy'; btn.classList.remove('ok'); }, 1400); };
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, done); else done();
    });
  });
  $$('details.code-fold > summary').forEach(function (s) {
    if (/\(([^)]*lines?)\)\s*$/.test(s.textContent) && !s.querySelector('span')) s.innerHTML = s.innerHTML.replace(/\(([^)]*lines?)\)\s*$/, '<span>$1</span>');
  });

  // ------------------------------------------------------------ search
  var pal = $('#palette'), palIn = $('#palInput'), palRes = $('#palResults'), idx = null, sel = 0, hits = [];
  function loadIdx(cb) {
    if (idx) return cb();
    var base = SITE.base || '', get = function (u) { return fetch(base + u).then(function (r) { return r.json(); }); };
    // Pages, sections, labs and paradigms come from search.json; the detectors come from the same
    // detectors.json the Atlas plots, so the two can never disagree.
    Promise.all([get('/assets/data/search.json').catch(function () { return []; }), get('/assets/data/detectors.json').catch(function () { return { models: [] }; })]).then(function (r) {
      var P = (window.OD && OD.P) || {};
      idx = r[0].concat((r[1].models || []).map(function (m) {
        var pn = (P[m.paradigm] || {}).name || m.paradigm || '';
        return { kind: 'model', t: m.name, n: String(m.year || ''), u: '/atlas.html#lab-atlas?q=' + encodeURIComponent(m.name),
          s: pn + (m.coco_ap ? ' · ' + m.coco_ap + ' AP' : '') + (m.latency_ms ? ' · ' + m.latency_ms + ' ms ' + (m.latency_hw || '') : '') + (m.license ? ' · ' + m.license : ''),
          k: [m.family, m.org, m.tier, m.paradigm, pn].join(' ') };
      }));
      cb();
    });
  }
  function score(item, terms) {
    var t = (item.t || '').toLowerCase(), s = ((item.s || '') + ' ' + (item.k || '')).toLowerCase(), sc = 0;
    for (var i = 0; i < terms.length; i++) {
      var q = terms[i], ti = t.indexOf(q);
      if (ti === 0) sc += 12; else if (ti > 0) sc += 7; else if (s.indexOf(q) !== -1) sc += 2; else return 0;
    }
    return sc + (item.kind === 'page' ? 3 : item.kind === 'lab' ? 2 : item.kind === 'paradigm' ? 2 : 0);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function runSearch() {
    var q = palIn.value.trim().toLowerCase(), terms = q.split(/\s+/).filter(Boolean);
    if (!terms.length) hits = (idx || []).filter(function (x) { return x.kind === 'page' || x.kind === 'paradigm'; }).slice(0, 16);
    else hits = (idx || []).map(function (x) { return { x: x, s: score(x, terms) }; }).filter(function (h) { return h.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 30).map(function (h) { return h.x; });
    sel = 0; paintHits();
  }
  function paintHits() {
    if (!hits.length) { palRes.innerHTML = '<li class="pal-empty">Nothing matches. Try a model (“RT-DETR”), an idea (“label assignment”, “NMS”) or a number (“8400”).</li>'; return; }
    palRes.innerHTML = hits.map(function (h, i) {
      var kind = { page: 'chapter', sec: 'section', lab: 'lab', model: 'model', paradigm: 'paradigm' }[h.kind] || h.kind;
      return '<li' + (i === sel ? ' class="on"' : '') + ' role="option"><a href="' + (SITE.base || '') + esc(h.u) + '"><span class="pr-k">' + kind + '</span><span><span class="pr-t">' + esc(h.t) + '</span>' + (h.s ? '<span class="pr-s">' + esc(h.s) + '</span>' : '') + '</span><span class="pr-n">' + esc(h.n || '') + '</span></a></li>';
    }).join('');
  }
  function openPal() { if (!pal) return; pal.hidden = false; palIn.value = ''; loadIdx(runSearch); setTimeout(function () { palIn.focus(); }, 10); }
  function closePal() { if (pal) pal.hidden = true; }
  var so = $('#searchOpen'); if (so) so.addEventListener('click', openPal);
  if (pal) {
    pal.addEventListener('click', function (e) { if (e.target === pal) closePal(); });
    palIn.addEventListener('input', function () { loadIdx(runSearch); });
    palIn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { sel = Math.min(hits.length - 1, sel + 1); paintHits(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); paintHits(); e.preventDefault(); }
      else if (e.key === 'Enter') { var a = $$('a', palRes)[sel]; if (a) { location.href = a.href; closePal(); } }
      else if (e.key === 'Escape') closePal();
    });
  }
  document.addEventListener('keydown', function (e) {
    var tg = (e.target.tagName || '').toLowerCase();
    if (tg === 'input' || tg === 'textarea' || tg === 'select' || e.target.isContentEditable) return;
    if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); openPal(); }
    else if (e.key === 'Escape') { closePal(); openPrefs(false); }
    else if (e.key === '[' || e.key === ']') { var pg = $(e.key === '[' ? '.pg-prev' : '.pg-next'); if (pg) location.href = pg.href; }
  });

  // ------------------------------------------------------------- start
  applyPrefs(); paintMeters(); onScroll();
})();
