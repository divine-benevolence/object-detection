/* ==========================================================================
   Object Detection — systems labs (Parts III, VI, VII)
   atlas    COCO AP vs latency, coloured by paradigm (T4 TensorRT FP16 rows)   (Atlas, Ch 19, 34)
   nmscost  what NMS adds to the latency budget as boxes grow (modelled)       (Ch 7, 46)
   sram     peak SRAM of the first layer on a microcontroller                   (Ch 15)
   tiling   how big an object is at the network input, with and without tiles (Ch 41)
   ========================================================================== */
(function () {
  'use strict';
  var K = window.ODK, OD = window.OD;
  if (!K || !OD) return;
  var esc = K.esc, r2 = K.r2;

  // ============================================================ LAB: atlas
  var DATA = null, LOADING = false, FAILED = false, waiting = [];
  function load(ctx) {
    if (DATA || FAILED) return;
    waiting.push(ctx);
    if (LOADING) return;
    LOADING = true;
    var base = (window.ODSITE && window.ODSITE.base) || '';
    fetch(base + '/assets/data/detectors.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { DATA = d.models; }).catch(function () { FAILED = true; })
      .then(function () { waiting.forEach(function (c) { c.render(); }); waiting = []; });
  }
  var HW = 'T4 TRT FP16';
  function permissive(l) { return /Apache|MIT|BSD/.test(l || ''); }
  function copyleft(l) { return /GPL/.test(l || ''); }
  function nmsText(v) { return v === 'opt' ? 'optional' : v ? 'required' : 'none'; }
  var COLS = [['name', 'Model'], ['paradigm', 'Paradigm'], ['family', 'Family'], ['year', 'Year'], ['params_m', 'Params (M)'], ['input', 'Input'], ['coco_ap', 'COCO AP'], ['latency_ms', 'Latency (ms)'], ['latency_hw', 'Measured on'], ['license', 'License'], ['nms', 'NMS']];
  /** Upper-left Pareto frontier: models no other model beats on both AP and latency. */
  function frontier(pts) {
    var s = pts.slice().sort(function (a, b) { return a.latency_ms - b.latency_ms || b.coco_ap - a.coco_ap; }), out = [], best = -1;
    s.forEach(function (m) { if (m.coco_ap > best) { out.push(m); best = m.coco_ap; } });
    return out;
  }
  K.lab('atlas', {
    title: 'The Detection Atlas: accuracy vs latency, by paradigm',
    wide: true,
    file: 'detection-atlas',
    state: { sort: 'coco_ap', dir: '-1' },
    controls: [
      { k: 'par', t: 'select', l: 'Paradigm', v: 'all', o: [['all', 'all paradigms']].concat(OD.PARADIGMS.map(function (p) { return [p.id, p.name]; })) },
      { k: 'tier', t: 'select', l: 'Tier', v: 'all', o: [['all', 'all tiers'], ['mcu', 'microcontroller'], ['tiny', 'tiny'], ['edge', 'edge'], ['realtime', 'real-time'], ['large', 'large'], ['open-vocab', 'open-vocabulary'], ['mllm', 'multimodal LLM'], ['classic', 'classic']] },
      { k: 'lic', t: 'select', l: 'License', v: 'any', o: [['any', 'any'], ['perm', 'permissive (Apache, MIT, BSD)'], ['copy', 'copyleft (AGPL, GPL)']] },
      { k: 'nms', t: 'seg', l: 'NMS at inference', v: 'any', o: [['any', 'any'], ['free', 'not needed'], ['needs', 'required']] },
      { k: 'maxlat', t: 'range', l: 'Plot latency up to', v: 20, min: 2, max: 20, step: 0.5, f: function (v) { return v + ' ms'; } },
      { k: 'q', t: 'text', l: 'Search', v: '', ph: 'name, family or organisation' }
    ],
    note: 'Only rows measured the same way (T4 GPU, TensorRT, FP16, batch 1, as published) are plotted; latencies from other hardware never share an axis. The table lists every row. AP is COCO val2017 as reported by each source.',
    tries: [
      { t: 'NMS-free only', s: { nms: 'free' } },
      { t: 'Under 3 ms', s: { maxlat: 3 } },
      { t: 'Permissive licences', s: { lic: 'perm' } },
      { t: 'Query-based (DETR) only', s: { par: 'query' } }
    ],
    init: function (st, ctx) {
      ctx.view.addEventListener('pointermove', function (e) {
        var svg = e.target.closest && e.target.closest('svg[data-atlas]'); if (!svg || !ctx.pts) return;
        var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, x = (e.clientX - r.left) * vb.width / r.width, y = (e.clientY - r.top) * vb.height / r.height, best = null, bd = 18;
        ctx.pts.forEach(function (p) { var d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } });
        var tip = ctx.view.querySelector('.atlas-tip'); if (!tip) return;
        if (!best) { tip.innerHTML = '<span class="k-ink3">Hover or tap a point for its details.</span>'; svg.querySelectorAll('.is-hot').forEach(function (n) { n.classList.remove('is-hot'); }); return; }
        var m = best.m;
        tip.innerHTML = '<span class="pd p-' + m.paradigm + '">' + esc(OD.P[m.paradigm].name) + '</span> <b>' + esc(m.name) + '</b> · ' + m.coco_ap + ' AP at ' + m.latency_ms + ' ms · ' + (m.params_m != null ? m.params_m + ' M params · ' : '') + esc(String(m.input)) + ' px · ' + esc(m.license || '—') + ' · NMS ' + nmsText(m.nms) + (m.pretrain ? ' · pre-trained on ' + esc(m.pretrain) : '');
        svg.querySelectorAll('.is-hot').forEach(function (n) { n.classList.remove('is-hot'); });
        var dot = svg.querySelector('[data-i="' + best.i + '"]'); if (dot) dot.classList.add('is-hot');
      });
    },
    render: function (st, ctx) {
      if (!DATA) { load(ctx); return { html: FAILED ? '<div class="lab-err">Could not load assets/data/detectors.json. Open this page through the published site (or a local Jekyll server), not the raw file.</div>' : '<p class="vcap">Loading 144 detectors…</p>' }; }
      var q = (st.q || '').toLowerCase();
      var rows = DATA.filter(function (m) {
        if (st.par !== 'all' && m.paradigm !== st.par) return false;
        if (st.tier !== 'all' && m.tier !== st.tier) return false;
        if (st.lic === 'perm' && !permissive(m.license)) return false;
        if (st.lic === 'copy' && !copyleft(m.license)) return false;
        if (st.nms === 'free' && m.nms === true) return false;
        if (st.nms === 'needs' && m.nms !== true) return false;
        if (q && (m.name + ' ' + m.family + ' ' + (m.org || '')).toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      var plot = rows.filter(function (m) { return m.latency_hw === HW && m.coco_ap && m.latency_ms && m.latency_ms <= +st.maxlat; });
      var W = ctx.W(300, 1100), H = Math.round(W < 520 ? W * 1.2 : Math.min(440, Math.max(280, W * 0.5))), m = { l: 46, r: 16, t: 16, b: 38 };
      var lo = 0.8, hi = Math.max(2, +st.maxlat), x = K.log(lo, hi, m.l, W - m.r), y = K.lin(20, 62, H - m.b, m.t), s = '';
      s += K.axes({ x: x, y: y, w: W, h: H, m: m, xt: [1, 1.5, 2, 3, 5, 7, 10, 15, 20].filter(function (v) { return v <= hi; }), xf: function (v) { return String(v); }, yt: [25, 30, 35, 40, 45, 50, 55, 60], gridx: true, xl: W < 520 ? 'latency, ms (T4 TRT FP16, log)' : 'latency, ms (T4, TensorRT, FP16, batch 1; log scale)', yl: 'COCO val AP' });
      // family lines (thin, in the family's paradigm colour), then the frontier, then points
      var byFam = {}; plot.forEach(function (d) { (byFam[d.family] = byFam[d.family] || []).push(d); });
      Object.keys(byFam).forEach(function (f) {
        var arr = byFam[f].slice().sort(function (a, b) { return a.latency_ms - b.latency_ms; });
        if (arr.length > 1) s += '<g class="pk p-' + arr[0].paradigm + '">' + K.path(arr.map(function (d) { return [x(d.latency_ms), y(d.coco_ap)]; }), 'ln thin pk-s', ' stroke-opacity=".32"') + '</g>';
      });
      var fr = frontier(plot);
      if (fr.length > 1) s += K.path(fr.map(function (d) { return [x(d.latency_ms), y(d.coco_ap)]; }), 'ln si', ' stroke-dasharray="4 3" stroke-width="1.3"');
      ctx.pts = [];
      plot.forEach(function (d, i) {
        var px = x(d.latency_ms), py = y(d.coco_ap), big = /O365|Objects365|DINOv|VFM|PE-Core/.test(d.pretrain || '');
        s += '<g class="pk p-' + d.paradigm + '"><circle data-i="' + i + '" cx="' + r2(px) + '" cy="' + r2(py) + '" r="' + (big ? 5 : 4) + '" class="pk-f atlas-pt' + (big ? ' ring' : '') + '"/></g>';
        ctx.pts.push({ x: px, y: py, m: d, i: i });
      });
      // Label the frontier. Nothing lies up and to the left of a frontier point (that is what the
      // frontier means), so each name goes there: right-aligned just above-left of its point. Labels are
      // placed from the fastest point up; a label that would collide moves further up, into the empty
      // region, and only falls back to the right of its point when it runs out of room at the top.
      var used = [], hit = function (bx) { return used.some(function (u) { return bx.x < u.x + u.w + 3 && bx.x + bx.w + 3 > u.x && Math.abs(bx.y - u.y) < 11; }); };
      var inPlot = function (bx) { return bx.x > m.l + 2 && bx.x + bx.w < W - m.r && bx.y > m.t + 8 && bx.y < H - m.b - 4; };
      var onPoint = function (bx) { return ctx.pts.some(function (q) { return q.x > bx.x - 4 && q.x < bx.x + bx.w + 4 && q.y > bx.y - 12 && q.y < bx.y + 5; }); };
      fr.forEach(function (d) {
        var cx = x(d.latency_ms), cy = y(d.coco_ap), t = d.name, tw = t.length * 5.6, bx = null, k;
        for (k = 0; k < 4; k++) { var a = { x: cx - 7 - tw, y: cy - 5 - 11 * k, w: tw }; if (inPlot(a) && !hit(a) && !onPoint(a)) { bx = a; break; } }
        if (!bx) for (k = 0; k < 3; k++) { var b = { x: cx + 7, y: cy + 3.5 + 11 * k, w: tw }; if (inPlot(b) && !hit(b) && !onPoint(b)) { bx = b; break; } }
        if (!bx) return;                       // no room: the tooltip and the table still name it
        used.push(bx);
        var lx = bx.x > cx ? bx.x - 1 : bx.x + bx.w + 1, ly = bx.y - 3.5;
        if (Math.abs(ly - cy) > 7) s += '<line x1="' + r2(lx) + '" y1="' + r2(ly) + '" x2="' + r2(cx + (bx.x > cx ? 4 : -4)) + '" y2="' + r2(cy) + '" class="k-lead"/>';
        s += K.text(bx.x, bx.y, t, 'k-ink2 k-halo', null, ' font-size="10"');
      });
      var present = OD.PARADIGMS.filter(function (p) { return plot.some(function (d) { return d.paradigm === p.id; }); });
      var key = '<div class="pkey">' + present.map(function (p) { return '<span class="p-' + p.id + '">' + esc(p.name) + ' (' + plot.filter(function (d) { return d.paradigm === p.id; }).length + ')</span>'; }).join('') + '<span class="pkey-fr">frontier: no model is both faster and more accurate</span><span class="pkey-ring">ringed: extra pre-training (Objects365 or a foundation backbone)</span></div>';
      var chart = '<svg viewBox="0 0 ' + W + ' ' + H + '" data-atlas role="img" aria-label="COCO AP against latency" xmlns="http://www.w3.org/2000/svg">' + s + '</svg>';
      // sortable table of every matching row
      var sk = st.sort, dir = +st.dir || -1;
      rows = rows.slice().sort(function (a, b) { var u = a[sk], v = b[sk]; if (u == null) return 1; if (v == null) return -1; return (u > v ? 1 : u < v ? -1 : 0) * dir; });
      var th = COLS.map(function (c) { return '<th data-set-state="sort=' + c[0] + '&dir=' + (sk === c[0] ? -dir : -1) + '" class="k-hit" aria-sort="' + (sk === c[0] ? (dir > 0 ? 'ascending' : 'descending') : 'none') + '">' + esc(c[1]) + (sk === c[0] ? (dir > 0 ? ' ▲' : ' ▼') : '') + '</th>'; }).join('');
      var body = rows.map(function (d) {
        return '<tr>' + COLS.map(function (c) {
          var v = d[c[0]];
          if (c[0] === 'paradigm') return '<td><span class="pd p-' + v + '">' + esc(OD.P[v].short) + '</span></td>';
          if (c[0] === 'nms') return '<td>' + nmsText(v) + '</td>';
          if (c[0] === 'license') return '<td><span class="badge ' + (permissive(v) ? 'apache' : copyleft(v) ? 'agpl' : 'nc') + '">' + esc(v || '—') + '</span></td>';
          if (c[0] === 'name') return '<td><b>' + esc(v) + '</b>' + (d.note ? ' <span title="' + esc(d.note) + '">ⓘ</span>' : '') + '</td>';
          return '<td' + (typeof v === 'number' ? ' class="num"' : '') + '>' + (v == null ? '—' : esc(String(v))) + '</td>';
        }).join('') + '</tr>';
      }).join('');
      var html = key + chart + '<div class="atlas-tip"><span class="k-ink3">Hover or tap a point for its details.</span></div><p class="vcap">' + rows.length + ' of ' + DATA.length + ' detectors · click a heading to sort</p><div class="scroll-x atlas-table"><table class="lt"><thead><tr>' + th + '</tr></thead><tbody>' + body + '</tbody></table></div>';
      var byP = {}; plot.forEach(function (d) { byP[d.paradigm] = (byP[d.paradigm] || 0) + 1; });
      var frP = {}; fr.forEach(function (d) { frP[d.paradigm] = (frP[d.paradigm] || 0) + 1; });
      var note = plot.length ? '<b>' + plot.length + ' models on one hardware setup; ' + fr.length + ' are on the frontier</b> (' + Object.keys(frP).map(function (p) { return frP[p] + ' ' + OD.P[p].name; }).join(' · ') + '). Open-vocabulary and generative detectors are not on this chart: they are rarely measured this way, and their latency depends on the prompt and the number of objects.' : '<b>No plotted model matches these filters.</b> The table still lists rows measured on other hardware.';
      var csv = [COLS.map(function (c) { return c[0]; })].concat(rows.map(function (d) { return COLS.map(function (c) { return d[c[0]] == null ? '' : d[c[0]]; }); }));
      return { html: html, note: note, csv: csv };
    }
  });

  // ============================================================ LAB: nmscost
  K.lab('nmscost', {
    title: 'What NMS adds to the latency budget',
    file: 'nms-latency',
    controls: [
      { k: 'boxes', t: 'range', l: 'Boxes above the confidence threshold', v: 300, min: 10, max: 8400, step: 10 },
      { k: 'net', t: 'range', l: 'Network (ms)', v: 1.5, min: 0.5, max: 20, step: 0.1, f: function (v) { return v.toFixed(1) + ' ms'; } },
      { k: 'pre', t: 'range', l: 'Pre-processing (ms)', v: 0.6, min: 0, max: 5, step: 0.1, f: function (v) { return v.toFixed(1) + ' ms'; } },
      { k: 'pp', t: 'range', l: 'Cost per IoU pair (ns)', v: 2, min: 0.5, max: 20, step: 0.5, f: function (v) { return v + ' ns'; } }
    ],
    note: 'Modelled, not measured: NMS cost = a fixed launch cost (0.3 ms) + worst-case pairs n(n − 1)/2 × your cost per pair; an NMS-free head pays a constant top-k (0.05 ms). Set the network time from your own benchmark.',
    tries: [
      { t: 'A quiet scene (50 boxes)', s: { boxes: 50 } },
      { t: 'A crowd at a low threshold (3,000)', s: { boxes: 3000 } },
      { t: 'Every point fires (8,400)', s: { boxes: 8400 } }
    ],
    render: function (st, ctx) {
      var us = +st.pp / 1000, a = OD.latencyBudget({ pre: +st.pre, net: +st.net, nBoxes: +st.boxes, perPair: us }), b = OD.latencyBudget({ pre: +st.pre, net: +st.net, nBoxes: +st.boxes, nmsFree: true });
      var W = ctx.W(300, 760), H = 210, m = { l: 58, r: 120, t: 14, b: 36 }, x = K.log(10, 8400, m.l, W - m.r), ymax = Math.max(2, OD.latencyBudget({ pre: 0, net: 0, nBoxes: 8400, perPair: us }).post * 1.05), y = K.lin(0, ymax, H - m.b, m.t), s = '';
      s += K.axes({ x: x, y: y, w: W, h: H, m: m, xt: [10, 100, 1000, 8400], xf: function (v) { return OD.fmt(v); }, xl: 'boxes above the confidence threshold (log scale)', yl: 'post-processing, ms' });
      var pts = []; for (var i = 0; i <= 80; i++) { var n = Math.round(10 * Math.pow(840, i / 80)); pts.push([x(n), y(OD.latencyBudget({ pre: 0, net: 0, nBoxes: n, perPair: us }).post)]); }
      s += '<g class="pk p-free">' + K.path(pts, 'ln pk-s bold') + K.text(W - m.r + 6, pts[pts.length - 1][1] + 4, 'NMS (anchor-free)', 'k-txt') + '</g>';
      s += '<g class="pk p-e2e">' + K.path([[x(10), y(0.05)], [x(8400), y(0.05)]], 'ln pk-s bold') + K.text(W - m.r + 6, y(0.05) + 4, 'NMS-free top-k', 'k-txt') + '</g>';
      s += K.line(x(+st.boxes), m.t, x(+st.boxes), H - m.b, 'k-gr') + '<g class="pk p-free">' + K.circle(x(+st.boxes), y(a.post), 4.5, 'pk-f') + '</g>';
      var chart = K.svg(W, H, s);
      // two stacked bars: pre | net | post
      var bh = 96, L = 112, bx = K.lin(0, Math.max(a.total, b.total) * 1.02, L, W - 60), g = '';
      [['with NMS', a, 'free'], ['NMS-free', b, 'e2e']].forEach(function (r, i) {
        var yy = 6 + i * 40, t = r[1], x0 = bx(0), x1 = bx(t.pre), x2 = bx(t.pre + t.net), x3 = bx(t.total);
        g += K.text(L - 8, yy + 14, r[0], 'k-txt', 'end');
        g += K.rect(x0, yy + 2, Math.max(0, x1 - x0 - 1), 18, 'k-rule2', ' rx="2"') + K.rect(x1, yy + 2, Math.max(0, x2 - x1 - 1), 18, 'k-ink4', ' rx="2"') + '<g class="pk p-' + r[2] + '">' + K.rect(x2, yy + 2, Math.max(1.5, x3 - x2), 18, 'pk-f', ' rx="2"') + '</g>';
        g += K.text(x3 + 6, yy + 15, t.total.toFixed(2) + ' ms', 'k-ink', null, ' font-size="11" font-family="var(--f-mono)"');
      });
      g += K.rect(L, bh - 14, 8, 8, 'k-rule2') + K.text(L + 12, bh - 6, 'pre-processing', 'k-lab') + K.rect(L + 110, bh - 14, 8, 8, 'k-ink4') + K.text(L + 122, bh - 6, 'network', 'k-lab') + K.text(L + 190, bh - 6, '■ coloured: post-processing', 'k-lab');
      var share = a.post / a.total;
      var note = '<b>At ' + OD.fmt(+st.boxes) + ' boxes NMS takes ' + a.post.toFixed(2) + ' ms, ' + Math.round(share * 100) + '% of the total</b>, and the amount depends on the image: a crowd costs more than an empty street, so tail latency grows exactly when the scene is busiest. An NMS-free head (YOLOv10, YOLO26, the DETR family) costs the same on every frame, which is why “end-to-end” latency is the honest comparison.';
      return { html: '<p class="vcap">Post-processing time as the number of boxes grows (modelled)</p>' + chart + '<p class="vcap">Your budget per frame</p>' + K.svg(W, bh, g), note: note, read: [['NMS', a.post.toFixed(2) + ' ms', 'acc'], ['IoU pairs, worst case', OD.fmt(a.pairs)], ['total with NMS', a.total.toFixed(2) + ' ms'], ['total, NMS-free', b.total.toFixed(2) + ' ms']] };
    }
  });

  // ============================================================ LAB: sram
  var MCU = [[256, 'STM32F4 class (256 KB)'], [512, 'STM32H7 / ESP32-S3 (512 KB)'], [1024, '1 MB']];
  K.lab('sram', {
    title: 'Will the first layer fit in SRAM?',
    file: 'sram-peak',
    controls: [
      { k: 'side', t: 'range', l: 'Input side (px, square)', v: 192, min: 32, max: 416, step: 16 },
      { k: 'cin', t: 'seg', l: 'Input channels', v: '3', o: [['1', '1 (grey)'], ['3', '3 (RGB)']] },
      { k: 'cout', t: 'seg', l: 'First-layer channels', v: '16', o: [['8', '8'], ['16', '16'], ['32', '32']] },
      { k: 'stride', t: 'seg', l: 'First-layer stride', v: '2', o: [['1', '1'], ['2', '2'], ['4', '4']] }
    ],
    note: 'INT8 activations, one byte each; peak = the layer’s input plus its output held at the same time (weights live in flash). Real runtimes add scratch buffers, so treat the line as a floor.',
    tries: [
      { t: '320 px RGB: does not fit 512 KB', s: { side: 320, cin: '3', cout: '16', stride: '2' } },
      { t: 'Greyscale, stride 4', s: { side: 320, cin: '1', cout: '16', stride: '4' } },
      { t: 'FOMO-style 96 px', s: { side: 96, cin: '1', cout: '8', stride: '2' } }
    ],
    render: function (st, ctx) {
      var cin = +st.cin, cout = +st.cout, sd = +st.stride, side = +st.side, pk = OD.firstLayerPeak(side, side, cin, cout, sd);
      var W = ctx.W(300, 760), H = 220, m = { l: 56, r: 150, t: 14, b: 36 }, x = K.lin(32, 416, m.l, W - m.r), ymax = 1400, y = K.lin(0, ymax, H - m.b, m.t), s = '';
      s += K.axes({ x: x, y: y, w: W, h: H, m: m, xt: [32, 96, 160, 224, 288, 352, 416], yt: [0, 256, 512, 768, 1024, 1280], yf: function (v) { return v + ' KB'; }, xl: 'input side, px', yl: 'peak SRAM' });
      MCU.forEach(function (b) { s += K.line(m.l, y(b[0]), W - m.r, y(b[0]), 'si3', ' stroke-dasharray="5 4"') + K.text(W - m.r + 6, y(b[0]) + 4, b[1], 'k-lab'); });
      var pts = []; for (var v = 32; v <= 416; v += 4) pts.push([x(v), y(Math.min(ymax, OD.firstLayerPeak(v, v, cin, cout, sd).peak / 1024))]);
      s += K.path(pts, 'ln sa bold') + K.circle(x(side), y(Math.min(ymax, pk.peak / 1024)), 5, 'fac');
      var kb = pk.peak / 1024, fits = MCU.filter(function (b) { return kb <= b[0]; }).map(function (b) { return b[0]; });
      var note = '<b>' + kb.toFixed(0) + ' KB at the first layer</b> (input ' + (pk.input / 1024).toFixed(0) + ' KB + output ' + (pk.output / 1024).toFixed(0) + ' KB). ' + (fits.length ? 'It fits a ' + fits[0] + ' KB budget.' : 'It fits none of these budgets.') + ' The peak sits at the start of the network, where the image is still large: halving the input side quarters it, which is why microcontroller detectors use 96–192 px greyscale inputs and an aggressive first stride.';
      return { html: K.svg(W, H, s), note: note, read: [['peak', kb.toFixed(0) + ' KB', fits.length ? 'good' : 'bad'], ['input tensor', (pk.input / 1024).toFixed(0) + ' KB'], ['output tensor', (pk.output / 1024).toFixed(0) + ' KB']] };
    }
  });

  // ============================================================ LAB: tiling
  K.lab('tiling', {
    title: 'Small objects: shrink the frame, or tile it?',
    file: 'tiling',
    controls: [
      { k: 'fw', t: 'seg', l: 'Frame', v: '3840', o: [['1920', '1920 × 1080'], ['3840', '3840 × 2160'], ['7680', '7680 × 4320']] },
      { k: 'net', t: 'seg', l: 'Network input', v: '640', o: [['640', '640'], ['1280', '1280']] },
      { k: 'obj', t: 'range', l: 'Object size in the frame (px)', v: 40, min: 8, max: 200, step: 2 },
      { k: 'ov', t: 'range', l: 'Tile overlap', v: 0.2, min: 0, max: 0.5, step: 0.05, f: function (v) { return Math.round(v * 100) + '%'; } }
    ],
    tries: [
      { t: 'A 40-px person in 4K', s: { fw: '3840', net: '640', obj: 40 } },
      { t: 'Drone footage, 8K', s: { fw: '7680', net: '640', obj: 30 } },
      { t: 'Bigger input instead', s: { fw: '3840', net: '1280', obj: 40 } }
    ],
    render: function (st, ctx) {
      var FW = +st.fw, FH = Math.round(FW * 9 / 16), N = +st.net, ob = +st.obj, T = N, tl = OD.tiles(FW, FH, T, +st.ov);
      var whole = OD.inputSide(ob, FW, N), tiled = ob; // a tile of side N is fed at its native resolution
      var W = ctx.W(300, 760), H = Math.round(W * 9 / 16) + 24, k = W / FW, s = '';
      s += K.rect(0, 20, FW * k, FH * k, 'k-sunk', ' stroke="var(--rule-2)"') + K.text(0, 12, 'frame ' + FW + ' × ' + FH + ' · ' + tl.n + ' tiles of ' + T + ' px (' + tl.nx + ' × ' + tl.ny + ')', 'k-lab');
      for (var iy = 0; iy < tl.ny; iy++) for (var ix = 0; ix < tl.nx; ix++) {
        var tx = Math.min(ix * tl.step, Math.max(0, FW - T)), ty = Math.min(iy * tl.step, Math.max(0, FH - T));
        s += '<g class="pk p-free">' + K.rect(tx * k, 20 + ty * k, Math.min(T, FW) * k, Math.min(T, FH) * k, 'pk-s', ' stroke-width="1" stroke-opacity=".55"') + '</g>';
      }
      var cx = FW * 0.62, cy = FH * 0.55; s += K.rect((cx - ob / 2) * k, 20 + (cy - ob / 2) * k, Math.max(2, ob * k), Math.max(2, ob * k), 'fac');
      var chart = K.svg(W, H, s);
      // the same object at the network input: whole frame vs a tile, against stride-8 cells
      var bw = W, half = bw / 2, nx = 8, ny = 5, z = Math.min(3, (half - 24) / (nx * 8)), cell = 8 * z, gh = ny * cell, bh = gh + 40, g = '';
      [['whole frame resized to ' + N, whole], ['one tile, native resolution', tiled]].forEach(function (r, i) {
        var x0 = i * half + 4, y0 = 20, side = Math.min(r[1] * z, gh), cxp = x0 + nx * cell / 2, cyp = y0 + gh / 2;
        g += K.text(x0, 12, r[0] + ': ' + r[1].toFixed(1) + ' px', 'k-txt');
        for (var gx = 0; gx <= nx; gx++) g += K.line(x0 + gx * cell, y0, x0 + gx * cell, y0 + gh, 'k-gr');
        for (var gy = 0; gy <= ny; gy++) g += K.line(x0, y0 + gy * cell, x0 + nx * cell, y0 + gy * cell, 'k-gr');
        g += K.rect(cxp - side / 2, cyp - side / 2, Math.max(1.5, side), Math.max(1.5, side), 'fac', ' fill-opacity=".85"');
      });
      g += K.text(4, bh - 4, 'dotted grid: stride-8 cells (the finest P3 head), drawn ' + z.toFixed(1).replace(/\.0$/, '') + '× actual size', 'k-lab');
      var note = '<b>Resizing the whole ' + FW + '-px frame to ' + N + ' shrinks a ' + ob + '-px object to ' + whole.toFixed(1) + ' px</b>' + (whole < 8 ? ', smaller than one stride-8 cell: no anchor-free point may land inside it.' : whole < 16 ? ', about one stride-8 cell: it gets one or two candidate points at most.' : '.') + ' Tiling (SAHI) keeps it at ' + tiled + ' px but runs the network ' + tl.n + ' times, then merges the tiles’ boxes with NMS. A larger input (1280) quadruples the cost of one pass instead.';
      return { html: '<p class="vcap">The frame and its tiles (the filled square is the object)</p>' + chart + '<p class="vcap">The object as the network sees it</p>' + K.svg(bw, bh, g), note: note, read: [['object at input, resized', whole.toFixed(1) + ' px', whole < 8 ? 'bad' : ''], ['object at input, tiled', tiled + ' px', 'good'], ['network passes', String(tl.n)], ['tile step', tl.step + ' px']] };
    }
  });
})();
