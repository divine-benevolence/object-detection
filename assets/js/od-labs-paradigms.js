/* ==========================================================================
   Object Detection — the paradigm labs
   paradigms  one scene, seven detectors, four stages (the book's centrepiece)
   genome     27 detectors × the six design decisions, coloured by lineage
   diff       two detectors side by side, decision by decision
   All arithmetic lives in od-core.js (OD.simulate, OD.DESIGNS, OD.diff).
   ========================================================================== */
(function () {
  'use strict';
  var K = window.ODK, OD = window.OD;
  if (!K || !OD) return;
  var esc = K.esc, r2 = K.r2;
  var W0 = OD.SCENE_W, H0 = OD.SCENE_H;
  var STAGES = [
    { n: 1, k: 'cand', t: 'Candidates', d: 'where predictions come from' },
    { n: 2, k: 'raw', t: 'Raw boxes', d: 'what fires, before clean-up' },
    { n: 3, k: 'dup', t: 'Duplicates', d: 'how repeats are removed' },
    { n: 4, k: 'out', t: 'Result', d: 'found, missed, false alarms' }
  ];
  /** What each paradigm does at each stage, in one or two sentences. */
  var SAY = {
    twostage: ['A region proposal network scores anchors at five strides and keeps about a thousand proposals after its own NMS.',
      'Each proposal is cropped (RoIAlign) and classified a second time; every proposal near an object scores high.',
      'Per-class NMS at IoU 0.5 keeps the best box of each cluster, and deletes a real neighbour that overlaps more than that.',
      'Two passes: precise on medium and large objects, slower, and blind to classes it was not trained on.'],
    anchor: ['Every cell of three grids carries three template boxes (anchors): 25,200 at 640 × 640. Drawn: the three templates that fit each object best.',
      'Several anchors near each object fire, each nudging its template; duplicates are expected.',
      'NMS at IoU 0.45 removes the duplicates; in a crowd it also removes the second of two overlapping people.',
      'One pass. Objects smaller than the smallest anchors get few positives in training and are found late or not at all.'],
    free: ['No templates: every cell centre is a point that predicts its distance to the four edges (8,400 at 640 × 640). Filled dots are stride-8 points inside an object; a 10-pixel bird may contain none.',
      'TAL makes the ten best-aligned points per object positives, so about ten neighbours fire on every object.',
      'NMS at IoU 0.7 is lenient: it keeps overlapping people but lets a few duplicates through.',
      'Fast and accurate; NMS is a separate, data-dependent step outside the network.'],
    e2e: ['The same points as anchor-free. YOLO26’s STAL widens tiny boxes to 16 px in training, so a bird gets at least one point.',
      'A one-to-one head was trained to give one high score per object (TAL top-1); its neighbours learned to stay low.',
      'Nothing to remove: the losers already score below the threshold. With no NMS, the network output is the answer.',
      'One pass, end to end. In a crowd both people survive, because no IoU rule deletes anything.'],
    query: ['300 learned queries attend to the whole image; each is a slot that can claim at most one object. Drawn: where queries look.',
      'Hungarian matching in training gave every object exactly one query; unmatched queries learned to say “no object”.',
      'The set loss forbids duplicates, so there is nothing to remove; low-scoring slots are dropped by the threshold.',
      'One pass and NMS-free; the query budget caps how many objects can ever be found.'],
    open: ['Queries plus your text prompt: every phrase is embedded, and regions are scored against the words.',
      'Region–text similarity is the class score; an object whose name is not in the prompt gets no box.',
      'Query-based open-vocabulary models need no NMS (dense ones such as YOLO-World still use it).',
      'It finds the traffic cone because you asked for “traffic cone”, and nothing you did not ask for.'],
    gen: ['No candidate boxes at all: the image becomes patch tokens and a language model reads them.',
      'Boxes are written as text, one token at a time: about 20 tokens per box in Qwen-style JSON.',
      'Nothing to de-duplicate, because each box is written once (a repeated box is a known failure); long lists may stop early.',
      'Any phrase works, but cost grows with the number of objects, and objects smaller than a patch are often missed.']
  };
  var SCENE_OPTS = OD.SCENE_IDS.map(function (id) { return [id, OD.SCENES[id].name]; });

  // ------------------------------------------------------------ scene drawing
  function sceneSVG(sc, k) {
    var s = '', W = W0, H = H0, bg = sc.bg;
    if (bg === 'shore') { s += K.rect(0, 0, W, 236, 'scn-sky') + K.rect(0, 236, W, H - 236, 'scn-ground') + K.line(0, 236, W, 236, 'scn-line', K.sw(1.2 * k)); }
    else if (bg === 'shelf') { s += K.rect(0, 0, W, H, 'scn-sky'); for (var r = 0; r < 4; r++) { var y = 18 + 92 * r + 84; s += K.rect(8, y, W - 16, 5, 'scn-ground') + K.line(8, y, W - 8, y, 'scn-line', K.sw(1.2 * k)); } }
    else { s += K.rect(0, 0, W, 210, 'scn-sky') + K.rect(0, 210, W, H - 210, 'scn-ground') + K.line(0, 210, W, 210, 'scn-line', K.sw(1.1 * k)) + K.line(0, 330, W, 330, 'scn-line', K.sw(0.9 * k) + ' stroke-dasharray="' + r2(14 * k) + ' ' + r2(10 * k) + '"'); }
    sc.objs.forEach(function (o) { s += glyph(o.cls, o.b, k); });
    return s;
  }
  /** A schematic silhouette of an object inside its box (neutral ink, so colour stays reserved for detectors). */
  function glyph(cls, b, k) {
    var x1 = b[0], y1 = b[1], x2 = b[2], y2 = b[3], w = x2 - x1, h = y2 - y1, cx = (x1 + x2) / 2, sw = K.sw(Math.max(0.8, 1 * k)), s = '';
    var F = 'obj-f', S = 'obj-s';
    if (cls === 'person') { var r = Math.min(w * 0.3, h * 0.12); s += K.circle(cx, y1 + r, r, F) + '<rect x="' + r2(cx - w * 0.33) + '" y="' + r2(y1 + 2.15 * r) + '" width="' + r2(w * 0.66) + '" height="' + r2(h - 2.15 * r) + '" rx="' + r2(w * 0.22) + '" class="' + F + '"/>'; }
    else if (cls === 'bicycle') { var rr = h * 0.33; s += K.circle(x1 + rr, y2 - rr, rr, 'fn0 ' + S, sw) + K.circle(x2 - rr, y2 - rr, rr, 'fn0 ' + S, sw) + K.path([[x1 + rr, y2 - rr], [cx, y1 + h * 0.35], [x2 - rr, y2 - rr]], S, sw) + K.line(cx, y1 + h * 0.35, cx - w * 0.05, y1 + h * 0.1, S, sw); }
    else if (cls === 'dog') { s += '<ellipse cx="' + r2(x1 + w * 0.45) + '" cy="' + r2(y1 + h * 0.58) + '" rx="' + r2(w * 0.38) + '" ry="' + r2(h * 0.27) + '" class="' + F + '"/>' + K.circle(x2 - w * 0.16, y1 + h * 0.3, Math.min(w, h) * 0.2, F) + K.rect(x1 + w * 0.15, y1 + h * 0.7, w * 0.08, h * 0.3, F) + K.rect(x1 + w * 0.62, y1 + h * 0.7, w * 0.08, h * 0.3, F); }
    else if (cls === 'car') { s += '<rect x="' + r2(x1) + '" y="' + r2(y1 + h * 0.4) + '" width="' + r2(w) + '" height="' + r2(h * 0.45) + '" rx="' + r2(h * 0.12) + '" class="' + F + '"/>' + K.path([[x1 + w * 0.2, y1 + h * 0.42], [x1 + w * 0.32, y1], [x1 + w * 0.7, y1], [x1 + w * 0.84, y1 + h * 0.42]], F) + K.circle(x1 + w * 0.22, y2 - h * 0.14, h * 0.14, 'k-ink3') + K.circle(x2 - w * 0.22, y2 - h * 0.14, h * 0.14, 'k-ink3'); }
    else if (cls === 'traffic light') { s += '<rect x="' + r2(x1) + '" y="' + r2(y1) + '" width="' + r2(w) + '" height="' + r2(h) + '" rx="' + r2(w * 0.25) + '" class="' + F + '"/>' + K.line(cx, y2, cx, y2 + 60, S, sw); for (var i = 0; i < 3; i++) s += K.circle(cx, y1 + h * (0.2 + 0.3 * i), w * 0.26, 'k-ink4'); }
    else if (cls === 'bird') { s += K.path([[x1, y1 + h * 0.2], [cx, y1 + h * 0.75], [x2, y1 + h * 0.2]], S, K.sw(Math.max(1.2, 1.6 * k))); }
    else if (cls === 'kite') { s += K.path([[cx, y1], [x2, y1 + h * 0.45], [cx, y2], [x1, y1 + h * 0.45], [cx, y1]], F) + K.path([[cx, y2], [cx - 8, y2 + 16], [cx + 4, y2 + 30]], S, sw); }
    else if (cls === 'boat') { s += K.path([[x1, y1 + h * 0.6], [x2, y1 + h * 0.6], [x2 - w * 0.12, y2], [x1 + w * 0.12, y2], [x1, y1 + h * 0.6]], F) + K.line(cx, y1, cx, y1 + h * 0.6, S, sw) + K.path([[cx + 2, y1 + 2], [cx + w * 0.3, y1 + h * 0.55], [cx + 2, y1 + h * 0.55]], F); }
    else if (cls === 'traffic cone') { s += K.path([[cx, y1], [x2 - w * 0.12, y2 - h * 0.12], [x1 + w * 0.12, y2 - h * 0.12], [cx, y1]], F) + K.rect(x1, y2 - h * 0.12, w, h * 0.12, F) + K.line(x1 + w * 0.32, y1 + h * 0.45, x2 - w * 0.32, y1 + h * 0.45, 'k-ax', K.sw(2.2 * k)); }
    else if (cls === 'bottle') { s += K.rect(cx - w * 0.14, y1, w * 0.28, h * 0.24, F) + '<rect x="' + r2(x1 + w * 0.12) + '" y="' + r2(y1 + h * 0.22) + '" width="' + r2(w * 0.76) + '" height="' + r2(h * 0.78) + '" rx="' + r2(w * 0.2) + '" class="' + F + '"/>'; }
    else s += '<rect x="' + r2(x1) + '" y="' + r2(y1) + '" width="' + r2(w) + '" height="' + r2(h) + '" rx="3" class="' + F + '"/>';
    return s;
  }
  K.sceneSVG = sceneSVG;
  K.glyph = glyph;

  // ------------------------------------------------------------ one panel
  var uid = 0;
  /** Draw paradigm `res` at stage n (1–4) into a 640×384 SVG; k = user units per screen pixel. */
  function panelSVG(res, n, k, conf) {
    var pid = res.pid, sc = OD.SCENES[res.sid], hid = 'h' + (++uid), fs = 10.5 * k, s = K.defs(hid, k), S = res.sim;
    s += sceneSVG(sc, k);
    var g = '<g class="' + K.pk(pid) + '">', many = res.out.length > 12 || sc.objs.length > 12;
    if (n === 1) {
      if (pid === 'twostage') res.cand.samples.forEach(function (b) { g += K.box(b, { w: 1 * k, op: 0.5, style: 'full' }); });
      else if (pid === 'anchor') {
        g += dots(16 * 2, k, 0.55);
        sc.objs.forEach(function (o) {
          var c = OD.center(o.b), side = Math.sqrt(OD.area(o.b)), best = 8, bd = 1e9;
          [8, 16, 32].forEach(function (st) { var m = OD.V5_ANCHORS[st].reduce(function (a, wh) { return a + Math.sqrt(wh[0] * wh[1]); }, 0) / 3, d = Math.abs(Math.log(m / side)); if (d < bd) { bd = d; best = st; } });
          var gx = (Math.floor(c[0] / best) + 0.5) * best, gy = (Math.floor(c[1] / best) + 0.5) * best;
          OD.V5_ANCHORS[best].forEach(function (wh) { g += K.box([gx - wh[0] / 2, gy - wh[1] / 2, gx + wh[0] / 2, gy + wh[1] / 2], { w: 1.1 * k, op: 0.85, style: 'full' }); });
          g += K.circle(gx, gy, 2.2 * k, 'pk-f');
        });
      } else if (pid === 'free' || pid === 'e2e') {
        g += dots(16, k, 0.5);
        // each object is assigned on the pyramid level that suits its size (FPN-style): stride 8 below 64 px, 16 below 128, else 32
        sc.objs.forEach(function (o) {
          var side = Math.min(o.b[2] - o.b[0], o.b[3] - o.b[1]), sd = side < 64 ? 8 : side < 128 ? 16 : 32, rr = Math.min(2.1 * k, sd * 0.28);
          OD.candidates(o.b, sd, 'inside', W0, H0, { stal: pid === 'e2e' }).forEach(function (p) { g += K.circle(p.x, p.y, rr, 'pk-f'); });
        });
      } else if (pid === 'query' || pid === 'open') {
        res.cand.samples.forEach(function (p) { var r = 3.2 * k; g += '<path d="M' + r2(p[0]) + ',' + r2(p[1] - r) + 'L' + r2(p[0] + r) + ',' + r2(p[1]) + 'L' + r2(p[0]) + ',' + r2(p[1] + r) + 'L' + r2(p[0] - r) + ',' + r2(p[1]) + 'Z" class="pk-f" fill-opacity=".7"/>'; });
        if (pid === 'open') g += promptChips(res.phrases, k);
      } else if (pid === 'gen') {
        for (var x = 0; x <= W0; x += S.patch) g += K.line(x, 0, x, H0, 'pk-s', K.sw(0.7 * k) + ' stroke-opacity=".45"');
        for (var y = 0; y <= H0; y += S.patch) g += K.line(0, y, W0, y, 'pk-s', K.sw(0.7 * k) + ' stroke-opacity=".45"');
        g += promptChips(res.phrases, k);
      }
    } else if (n === 2) {
      var shown = res.raw.filter(function (d) { return d.s >= 0.05 && d.c !== 'background'; });
      if (pid === 'gen') {
        var order = shown.filter(function (d) { return d.s >= conf; }).sort(function (a, b) { var ra = Math.round(a.b[1] / 60), rb = Math.round(b.b[1] / 60); return ra - rb || a.b[0] - b.b[0]; });
        order.forEach(function (d, i) { g += K.box(d.b, { w: 1.6 * k }); if (i < 24 && !many) g += K.text(d.b[0] + 2 * k, d.b[3] - 3 * k, String(i + 1), 'k-ink k-halo', null, ' font-size="' + r2(fs * 0.9) + '" font-family="var(--f-mono)"'); });
      } else shown.forEach(function (d) { var hi = d.s >= conf; g += K.box(d.b, { w: (hi ? 1.5 : 0.9) * k, op: hi ? 0.35 + 0.6 * d.s : 0.22, style: 'full' }); });
    } else if (n === 3) {
      var dd = res.dedup;
      if (dd.kind === 'nms') {
        var rem = dd.nms.removed;
        res.above.forEach(function (d, i) { if (rem.indexOf(i) >= 0) { g += K.box(d.b, { w: 1 * k, op: 0.5, dash: r2(3 * k) + ' ' + r2(3 * k) }); var c = OD.center(d.b); g += cross(c[0], c[1], 3.5 * k, k); } });
        res.out.forEach(function (d) { g += K.box(d.b, { w: 2 * k }); });
        var lost = []; res.above.forEach(function (d, i) { if (d.primary && rem.indexOf(i) >= 0 && !res.out.some(function (x) { return x.gt === d.gt; })) lost.push(d); });
        lost.forEach(function (d) { var b = sc.objs[d.gt].b; g += K.miss(b, 1.3 * k, hid) + warnMark((b[0] + b[2]) / 2, b[1] - 3 * k, k); });
        if (lost.length) g += warnTag('NMS deleted ' + lost.length + ' real ' + (lost.length === 1 ? lost[0].c : lost[0].c === 'person' ? 'people' : 'objects'), fs, k);
      } else if (dd.kind === 'sequence') {
        res.out.forEach(function (d, i) { g += K.box(d.b, { w: 1.8 * k }); if (!many) g += K.text(d.b[0] + 2 * k, d.b[3] - 3 * k, String(i + 1), 'k-ink k-halo', null, ' font-size="' + r2(fs * 0.9) + '" font-family="var(--f-mono)"'); });
        if (dd.stoppedEarly) g += K.text(W0 - 6 * k, H0 - 6 * k, 'stopped after ' + dd.emitted + ' boxes', 'k-ink k-halo', 'end', ' font-size="' + r2(fs) + '" font-family="var(--f-mono)"');
      } else {
        res.raw.forEach(function (d) { if (d.s < conf && d.c !== 'background') g += K.box(d.b, { w: 0.8 * k, op: 0.3, dash: r2(1.5 * k) + ' ' + r2(3 * k) }); });
        res.out.forEach(function (d) { g += K.box(d.b, { w: 2 * k }); });
      }
    } else {
      var m = res.match, placed = [], tags = '';
      m.fn.forEach(function (gi) { g += K.miss(sc.objs[gi].b, 1.2 * k, hid); });
      // false alarms first, so their tags win the space: they are the news
      res.out.forEach(function (d, i) {
        if (m.tp.indexOf(i) >= 0) return;
        g += K.box(d.b, { w: 1.6 * k, dash: r2(4 * k) + ' ' + r2(3 * k) }); var c = OD.center(d.b); g += cross(c[0], c[1], 4 * k, k, true);
        if (!many || d.c !== (sc.objs[d.gt] || {}).cls) tags += tagAt(d.b, '✕ ' + d.c + ' ' + d.s.toFixed(2).replace(/^0/, ''), fs, placed);
      });
      res.out.forEach(function (d, i) {
        if (m.tp.indexOf(i) < 0) return;
        g += K.box(d.b, { w: 2.2 * k }); if (!many) tags += tagAt(d.b, d.c + ' ' + d.s.toFixed(2).replace(/^0/, ''), fs, placed);
      });
      if (!many) m.fn.forEach(function (gi) { tags += missTag(sc.objs[gi].b, 'missed', fs, k, placed); });
      g += tags;
    }
    g += '</g>';
    return '<svg viewBox="0 0 ' + W0 + ' ' + H0 + '" role="img" aria-label="' + esc(res.paradigm.name + ', ' + STAGES[n - 1].t) + '" xmlns="http://www.w3.org/2000/svg">' + s + g + '</svg>';
  }
  /** A label tag placed above, inside or below its box, whichever collides least; skipped if all collide. */
  function tagAt(b, label, fs, placed) {
    var pad = fs * 0.35, tw = label.length * fs * 0.56 + pad * 2, th = fs * 1.35, x = Math.max(0, Math.min(W0 - tw, b[0]));
    var ys = [b[1] - th, b[1] + 1, b[3] + 1, b[3] - th - 1].filter(function (y) { return y >= 0 && y + th <= H0; });
    var hit = function (y) { return placed.some(function (r) { return x < r[0] + r[2] && x + tw > r[0] && y < r[1] + r[3] && y + th > r[1]; }); };
    for (var i = 0; i < ys.length; i++) if (!hit(ys[i])) { placed.push([x, ys[i], tw, th]); return '<g><rect x="' + r2(x) + '" y="' + r2(ys[i]) + '" width="' + r2(tw) + '" height="' + r2(th) + '" class="pk-tag" stroke-width="' + r2(fs * 0.12) + '" rx="' + r2(fs * 0.15) + '"/><text x="' + r2(x + pad) + '" y="' + r2(ys[i] + th * 0.74) + '" class="k-ink" font-family="var(--f-mono)" font-size="' + r2(fs) + '">' + esc(label) + '</text></g>'; }
    return '';
  }
  function dots(step, k, op) { var s = ''; for (var y = step / 2; y < H0; y += step) for (var x = step / 2; x < W0; x += step) s += '<circle cx="' + x + '" cy="' + y + '" r="' + r2(1.1 * k) + '" class="dot-c" fill-opacity="' + op + '"/>'; return s; }
  function cross(x, y, r, k, strong) { return '<path d="M' + r2(x - r) + ',' + r2(y - r) + 'L' + r2(x + r) + ',' + r2(y + r) + 'M' + r2(x + r) + ',' + r2(y - r) + 'L' + r2(x - r) + ',' + r2(y + r) + '" class="' + (strong ? 'sb' : 'si3') + '" stroke-width="' + r2(1.6 * k) + '" fill="none"/>'; }
  /** One summary line, bottom-left, and a ▲ status mark over each object NMS deleted. */
  function warnTag(t, fs, k) { var w = (t.length + 2) * fs * 0.62 + 10 * k, h = fs * 1.6; return '<rect x="' + r2(4 * k) + '" y="' + r2(H0 - h - 4 * k) + '" width="' + r2(w) + '" height="' + r2(h) + '" rx="' + r2(3 * k) + '" class="k-surf" stroke="var(--bad)" stroke-width="' + r2(1 * k) + '"/><text x="' + r2(8 * k) + '" y="' + r2(H0 - 4 * k - h * 0.3) + '" class="k-ink" font-size="' + r2(fs) + '" font-family="var(--f-mono)"><tspan class="fb">▲</tspan> ' + esc(t) + '</text>'; }
  function warnMark(x, y, k) { var a = 6 * k; return '<path d="M' + r2(x) + ',' + r2(y - a * 1.6) + 'L' + r2(x + a) + ',' + r2(y) + 'L' + r2(x - a) + ',' + r2(y) + 'Z" class="fb" stroke="var(--surface)" stroke-width="' + r2(1.2 * k) + '"/>'; }
  function missTag(b, t, fs, k, placed) {
    var tw = (t.length + 2) * fs * 0.56, th = fs * 1.2, x = Math.max(2, Math.min(W0 - tw, b[0]));
    var ys = [b[3] + 2 * k, b[1] - th - 2 * k].filter(function (y) { return y >= 0 && y + th <= H0; });
    for (var q = 0; q < ys.length; q++) {
      var y = ys[q], clash = (placed || []).some(function (r) { return x < r[0] + r[2] && x + tw > r[0] && y < r[1] + r[3] && y + th > r[1]; });
      if (!clash) { if (placed) placed.push([x, y, tw, th]); return '<text x="' + r2(x) + '" y="' + r2(y + th * 0.8) + '" class="k-ink3 k-halo" font-size="' + r2(fs * 0.92) + '" font-family="var(--f-mono)">○ ' + esc(t) + '</text>'; }
    }
    return '';
  }
  function promptChips(phrases, k) {
    var s = '', x = 6 * k, y = 6 * k, fs = 10 * k;
    var txt = '“' + phrases.join(' · ') + '”';
    var w = txt.length * fs * 0.55 + 10 * k;
    s += '<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(Math.min(W0 - 12 * k, w)) + '" height="' + r2(fs * 1.6) + '" rx="' + r2(3 * k) + '" class="pk-tag" stroke-width="' + r2(1 * k) + '"/>';
    s += '<text x="' + r2(x + 5 * k) + '" y="' + r2(y + fs * 1.15) + '" class="k-ink" font-size="' + r2(fs) + '" font-family="var(--f-mono)">' + esc(txt.length > 70 ? txt.slice(0, 68) + '…”' : txt) + '</text>';
    return s;
  }

  // ------------------------------------------------------------ chain and outcome lines
  function chain(res, n, conf) {
    var c = res.cand, dd = res.dedup, nAbove = res.above.length, parts = [];
    parts.push(['<b>' + esc(c.label) + '</b>', 1]);
    if (res.pid === 'gen') parts.push(['<b>' + nAbove + '</b> boxes to write', 2]);
    else parts.push(['<b>' + nAbove + '</b> ≥ ' + conf.toFixed(2), 2]);
    if (dd.kind === 'nms') parts.push(['NMS@' + dd.thr + ' −<b>' + dd.removed + '</b>', 3]);
    else if (dd.kind === 'sequence') parts.push(['<b>' + dd.tokens + '</b> tokens, ' + dd.seconds.toFixed(1) + ' s' + (dd.stoppedEarly ? ' (stopped)' : ''), 3]);
    else parts.push(['no NMS', 3]);
    parts.push(['<b>' + res.out.length + '</b> boxes', 4]);
    return parts.map(function (p) { return '<span class="' + (p[1] === n ? 'on' : '') + '">' + p[0] + '</span>'; }).join('<i>→</i>');
  }
  function outcome(res) {
    var steps = res.pid === 'gen' ? '1 + ' + OD.fmt(res.dedup.tokens) + ' token steps' : res.steps === 2 ? '2 passes' : '1 pass';
    return '<span class="ok"><b>' + res.found + '/' + res.total + '</b> found</span><span class="fa"><b>' + res.falseAlarms + '</b> false</span><span><b>' + steps + '</b></span>';
  }
  function cols(W) { return W >= 1040 ? 4 : W >= 720 ? 3 : W >= 440 ? 2 : 1; }

  // ------------------------------------------------------------ the decision table
  function optCell(pid, decKey) {
    var dk = OD.DECISIONS.filter(function (d) { return d.k === decKey; })[0], key = OD.D[OD.REP[pid]].d[decKey], o = dk.opts[key];
    var isNew = o.p === pid;
    return '<span class="opt p-' + o.p + (isNew ? ' new' : ' same') + '" title="' + esc((isNew ? 'Introduced by ' : 'Inherited from ') + OD.P[o.p].name) + '">' + esc(o.t) + '</span>';
  }
  function decisionTable(results, focus) {
    var head = ['Paradigm (example)'].concat(OD.DECISIONS.map(function (d) { return d.n + ' · ' + d.name; }));
    var rows = results.map(function (r) {
      var P = r.paradigm, rep = OD.D[OD.REP[P.id]];
      return '<tr class="' + (P.id === focus ? 'is-focus' : '') + '"><td><span class="dn"><span class="cmp-g p-' + P.id + '"></span><span>' + esc(P.name) + '<small>' + esc(rep.name) + '</small></span></span></td>' +
        OD.DECISIONS.map(function (d) { return '<td>' + optCell(P.id, d.k) + '</td>'; }).join('') + '</tr>';
    }).join('');
    return '<div class="scroll-x"><table class="dtab"><colgroup><col class="c-name">' + OD.DECISIONS.map(function () { return '<col>'; }).join('') + '</colgroup><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  // ------------------------------------------------------------ the insight sentence
  function insight(results, stage, sid, conf) {
    var by = {}; results.forEach(function (r) { by[r.pid] = r; });
    var names = function (ids) { return ids.map(function (id) { return OD.P[id].name; }).join(' · '); };
    if (stage === 1) return '<b>Same image, four kinds of candidate.</b> Template boxes (two-stage, anchors), points (anchor-free, NMS-free), learned slots (queries, open-vocabulary) or no candidates at all (a VLM writes boxes as text). Count them: ' +
      results.map(function (r) { return OD.P[r.pid].short + ' ' + OD.fmt(r.cand.count); }).join(' · ') + '.';
    if (stage === 2) {
      var o2m = ['twostage', 'anchor', 'free'].map(function (id) { return by[id].above.length; }), o2o = ['e2e', 'query'].map(function (id) { return by[id].above.length; });
      return '<b>One-to-many vs one-to-one.</b> Paradigms trained one-to-many fire several boxes per object (' + o2m.join(', ') + ' boxes above ' + conf.toFixed(2) + ' for two-stage, anchors, anchor-free); one-to-one heads fire about once (' + o2o.join(', ') + ' for NMS-free and queries). That single training choice decides whether NMS is needed.';
    }
    if (stage === 3) {
      var killed = results.filter(function (r) { return r.dedup.kind === 'nms' && r.dedup.killedTrue > 0; }).map(function (r) { return r.pid; });
      var dups = results.filter(function (r) { return r.dedup.kind === 'nms' && r.falseAlarms > 0; }).map(function (r) { return r.pid; });
      var t = '<b>NMS is a fixed IoU rule, applied after the network.</b> ';
      if (killed.length) t += 'Here it deleted real objects for ' + names(killed) + ' (their overlap exceeded the threshold). ';
      if (dups.length) t += 'It let duplicates through for ' + names(dups) + '. ';
      if (!killed.length && !dups.length) t += 'On this scene it removed only duplicates. ';
      var g = by.gen.dedup;
      t += 'One-to-one paradigms have nothing to remove; the VLM pays in time instead: ' + g.tokens + ' tokens ≈ ' + g.seconds.toFixed(1) + ' s' + (g.stoppedEarly ? ', and it stopped after ' + g.emitted + ' boxes' : '') + '.';
      return t;
    }
    var best = results.slice().sort(function (a, b) { return b.found - a.found || a.falseAlarms - b.falseAlarms; }), top = best.filter(function (r) { return r.found === best[0].found && r.falseAlarms === best[0].falseAlarms; }).map(function (r) { return r.pid; });
    var notes = {
      street: 'Everyday objects: every paradigm does well; the far-away person and the traffic light separate them.',
      crowd: 'Overlapping people: strict NMS (0.45–0.5) deletes the person behind; one-to-one heads keep both.',
      tiny: 'Ten-pixel birds: they fall between stride-8 points and inside one 28-px VLM patch. STAL gives YOLO26 a point on them.',
      novel: 'Traffic cones are not a COCO class: closed-set paradigms miss them or call one a fire hydrant; prompt-driven ones find them by name.',
      shelf: 'Forty bottles: dense heads handle counts easily; a generative detector writes about 20 tokens per bottle and may stop early.'
    };
    return '<b>' + notes[sid] + '</b> Best here: ' + names(top) + ' (' + best[0].found + '/' + best[0].total + ' found, ' + best[0].falseAlarms + ' false).';
  }

  /** What happened to one paradigm on this scene, in one sentence per stage that mattered. */
  function focusNote(r, sc) {
    var P = r.paradigm, d = r.dedup, t = '<b>' + esc(P.name) + ' on “' + esc(sc.name) + '”: ' + r.found + ' of ' + r.total + ' found, ' + r.falseAlarms + ' false alarm' + (r.falseAlarms === 1 ? '' : 's') + '.</b> ';
    if (d.kind === 'nms') t += r.above.length + ' boxes passed the threshold and NMS at IoU ' + d.thr + ' removed ' + d.removed + (d.killedTrue ? ', including ' + d.killedTrue + ' real object' + (d.killedTrue === 1 ? '' : 's') : '') + '. ';
    else if (d.kind === 'sequence') t += 'It wrote ' + d.emitted + ' boxes as ' + OD.fmt(d.tokens) + ' tokens, about ' + d.seconds.toFixed(1) + ' s of decoding' + (d.stoppedEarly ? ', and stopped before the last objects' : '') + '. ';
    else t += 'Its one-to-one training left one high score per object, so nothing needed removing. ';
    var miss = r.match.fn.map(function (gi) { return sc.objs[gi].cls; });
    if (miss.length) { var c = {}; miss.forEach(function (m) { c[m] = (c[m] || 0) + 1; }); t += 'Missed: ' + Object.keys(c).map(function (m) { return c[m] + ' ' + (c[m] === 1 ? m : m === 'person' ? 'people' : m + 's'); }).join(', ') + '. '; }
    return t + 'Click a chip above to switch paradigm, or “All seven” to compare.';
  }

  // ------------------------------------------------------------ key card
  function keyCard() {
    var g = function (inner) { return '<svg viewBox="0 0 44 26" aria-hidden="true">' + inner + '</svg>'; };
    return '<div class="cmp-key"><h4>How to read a panel</h4><ul>' +
      '<li>' + g('<rect x="6" y="4" width="32" height="18" class="gt-s" stroke-width="1.4"/>') + 'object (ground truth)</li>' +
      '<li>' + g('<g class="pk p-free">' + K.box([6, 4, 38, 22], { w: 2, style: 'full' }) + '</g>') + 'detection, in its paradigm’s colour</li>' +
      '<li>' + g('<defs><pattern id="kh" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" class="hatch-l"/></pattern></defs><rect x="6" y="4" width="32" height="18" fill="url(#kh)" class="gt-s" stroke-width="1.4" fill-opacity=".55"/>') + 'missed object</li>' +
      '<li>' + g('<g class="pk p-anchor"><rect x="6" y="4" width="32" height="18" class="pk-s" stroke-width="1.6" stroke-dasharray="4 3"/></g><path d="M18,9L26,17M26,9L18,17" class="sb" stroke-width="1.6"/>') + 'false alarm, or a box NMS removed (stage 3)</li>' +
      '<li>' + g('<g class="pk p-free"><circle cx="12" cy="13" r="2.4" class="pk-f"/><circle cx="22" cy="13" r="2.4" class="pk-f"/><circle cx="32" cy="13" r="2.4" class="pk-f"/></g>') + 'candidate points or query positions</li>' +
      '</ul><p>Simulated scene; the mechanics are real: grid counts, NMS thresholds, one-to-one heads, query budgets, token counts. Per-object scores are modelled from how well each paradigm’s finest grid sees the object.</p></div>';
  }

  // ============================================================ LAB: paradigms
  K.lab('paradigms', {
    title: 'One scene, seven detectors',
    wide: true,
    file: 'paradigm-comparator',
    state: { stage: '4', view: 'grid', focus: 'free' },
    controls: [
      { k: 'scene', t: 'seg', l: 'Scene', v: 'street', o: SCENE_OPTS, span: true, on: function (s) { s.prompt = ''; } },
      { k: 'conf', t: 'range', l: 'Confidence threshold', v: 0.25, min: 0.05, max: 0.9, step: 0.05, f: function (v) { return v.toFixed(2); } },
      { k: 'prompt', t: 'text', l: 'Prompt (open-vocab and VLM read it)', v: '', ph: 'the scene’s default prompt' },
      { k: 'view', t: 'seg', l: 'View', v: 'grid', o: [['grid', 'All seven'], ['focus', 'One, step by step']] },
      { k: 'focus', t: 'select', l: 'Paradigm in focus', v: 'free', o: OD.PARADIGMS.map(function (p) { return [p.id, p.name]; }), show: function (s) { return s.view === 'focus'; } }
    ],
    tries: [
      { t: 'Where predictions come from', s: { scene: 'street', stage: '1', view: 'grid' } },
      { t: 'Crowd: watch NMS delete a person', s: { scene: 'crowd', stage: '3', view: 'grid' } },
      { t: 'An unseen class: only a prompt can name a cone', s: { scene: 'novel', stage: '4', view: 'grid' } },
      { t: 'Ten-pixel birds', s: { scene: 'tiny', stage: '4', view: 'grid' } },
      { t: 'Forty bottles: the token bill', s: { scene: 'shelf', stage: '3', view: 'focus', focus: 'gen' } },
      { t: 'NMS-free, step by step', s: { scene: 'crowd', view: 'focus', focus: 'e2e' } }
    ],
    render: function (st, ctx) {
      var sc = OD.SCENES[st.scene] || OD.SCENES.street, sid = OD.SCENES[st.scene] ? st.scene : 'street', conf = +st.conf, stage = Math.max(1, Math.min(4, +st.stage || 4));
      var prompt = st.prompt && st.prompt.trim() ? st.prompt : sc.prompt;
      var inp = ctx.el.querySelector('.ctl[data-k="prompt"] input'); if (inp) inp.placeholder = sc.prompt;
      var results = ctx.memo(sid + '|' + prompt + '|' + conf, function () { return OD.simulateAll(sid, { prompt: prompt, conf: conf }); });
      var W = ctx.W(300, 1600), html = '';
      var ribbon = '<div class="stages" role="group" aria-label="Pipeline stage">' + STAGES.map(function (s) { return '<button type="button" data-set-state="stage=' + s.n + '" aria-pressed="' + (s.n === stage && st.view === 'grid') + '"><b>STAGE ' + s.n + '</b><span>' + esc(s.t) + '</span><small>' + esc(s.d) + '</small></button>'; }).join('') + '</div>';
      if (st.view === 'focus') {
        var r = results.filter(function (x) { return x.pid === st.focus; })[0] || results[2], P = r.paradigm, nc = W >= 860 ? 4 : W >= 440 ? 2 : 1, pw = (W - (nc - 1) * 11) / nc - 14, k = W0 / Math.max(120, pw);
        html += '<div class="pkey" role="group" aria-label="Paradigm">' + OD.PARADIGMS.map(function (p) { return '<button type="button" class="pd p-' + p.id + '" data-set-state="focus=' + p.id + '"' + (p.id === P.id ? ' aria-pressed="true"' : '') + '>' + esc(p.name) + '</button>'; }).join('') + '</div>';
        html += '<div class="cmp cols-' + nc + '">' + STAGES.map(function (s) {
          return '<div class="cmp-p p-' + P.id + '"><div class="cmp-h"><span class="cmp-g"></span><span class="cmp-n">' + s.n + ' · ' + esc(s.t) + '<small>' + esc(P.name) + '</small></span></div><div class="cmp-fig">' + panelSVG(r, s.n, k, conf) + '</div><div class="cmp-chain">' + chain(r, s.n, conf) + '</div><p class="cmp-say">' + esc(SAY[P.id][s.n - 1]) + '</p></div>';
        }).join('') + '</div>';
        html += '<div class="cmp-out">' + outcome(r) + '<span>' + esc(P.tag) + ' Examples: ' + esc(P.models) + '. Speed (reported): ' + esc(r.speed) + '.</span></div>';
      } else {
        var n2 = cols(W), pw2 = (W - (n2 - 1) * 11) / n2 - 14, k2 = W0 / Math.max(120, pw2);
        html += ribbon + '<div class="cmp cols-' + n2 + '">' + results.map(function (r, i) {
          var P = r.paradigm;
          return '<div class="cmp-p p-' + P.id + '"><button type="button" class="cmp-h" data-set-state="view=focus&focus=' + P.id + '" title="Step through ' + esc(P.name) + '"><span class="cmp-g"></span><span class="cmp-n">' + esc(P.name) + '<small>' + esc(P.tag) + '</small></span><span class="cmp-no">P' + (i + 1) + '</span></button>' +
            '<div class="cmp-fig">' + panelSVG(r, stage, k2, conf) + '</div><div class="cmp-chain">' + chain(r, stage, conf) + '</div><div class="cmp-out">' + outcome(r) + '</div></div>';
        }).join('') + keyCard() + '</div>';
      }
      html += '<p class="vcap">What each paradigm decided · the bar’s colour is the paradigm that introduced the choice · a tinted chip was introduced by that row’s paradigm</p>' + decisionTable(results, st.view === 'focus' ? st.focus : null);
      var csv = [['paradigm', 'candidates', 'raw_above_conf', 'dedup', 'boxes_out', 'found', 'total', 'false_alarms', 'sequential_steps']].concat(results.map(function (r) { return [r.pid, r.cand.count, r.above.length, r.dedup.kind, r.out.length, r.found, r.total, r.falseAlarms, r.steps]; }));
      var note = st.view === 'focus' ? focusNote(results.filter(function (x) { return x.pid === st.focus; })[0] || results[2], sc) : insight(results, stage, sid, conf);
      return { html: html, note: note, csv: csv };
    }
  });

  // ============================================================ diff (shared)
  function diffHTML(a, b) {
    var df = OD.diff(a, b), A = df.A, B = df.B, s = '<div class="diff">';
    s += '<div class="dh">Decision</div><div class="dh"><span class="pd p-' + A.p + '">' + esc(A.name) + ' · ' + A.year + '</span></div><div class="dh"></div><div class="dh"><span class="pd p-' + B.p + '">' + esc(B.name) + ' · ' + B.year + '</span></div>';
    df.rows.forEach(function (r, i) {
      if (i === OD.DECISIONS.length) s += '<div class="sep">Facts</div>';
      var cls = r.same ? '' : ' is-chg';
      var cell = function (o) { return r.decision ? '<span class="opt p-' + o.p + '" title="' + esc('Introduced by ' + OD.P[o.p].name) + '">' + esc(o.t) + '</span>' : esc(o.t); };
      s += '<div class="dk' + cls + '">' + (r.decision ? r.n + ' · ' : '') + esc(r.label) + (r.q ? '<small>' + esc(r.q) + '</small>' : '') + '</div><div class="' + cls + '">' + cell(r.a) + '</div><div class="' + (r.same ? 'eq' : 'ne') + cls + '">' + (r.same ? '=' : '≠') + '</div><div class="' + cls + '">' + cell(r.b) + '</div>';
    });
    return { html: s + '</div>', df: df };
  }
  function diffNote(df) {
    var ch = df.rows.filter(function (r) { return r.decision && !r.same; }).map(function (r) { return r.label.toLowerCase(); });
    if (!ch.length) return '<b>' + esc(df.A.name) + ' → ' + esc(df.B.name) + ': none of the six decisions differ.</b> The difference is engineering inside the same design: backbone, training recipe, pre-training, speed.';
    return '<b>' + esc(df.A.name) + ' → ' + esc(df.B.name) + ': ' + ch.length + ' of six decisions differ</b> (' + ch.join(', ') + '). ' + (df.A.p !== df.B.p ? 'That moves it from ' + esc(OD.P[df.A.p].name) + ' to ' + esc(OD.P[df.B.p].name) + '.' : 'Both stay ' + esc(OD.P[df.A.p].name) + '.');
  }
  var MODEL_OPTS = OD.DESIGNS.map(function (m) { return [m.id, m.name + ' (' + m.year + ')']; });

  // ============================================================ LAB: genome
  K.lab('genome', {
    title: 'The detector genome: 27 detectors × six decisions',
    wide: true,
    file: 'detector-genome',
    controls: [
      { k: 'sort', t: 'seg', l: 'Order', v: 'year', o: [['year', 'By year'], ['paradigm', 'By paradigm']] },
      { k: 'hl', t: 'select', l: 'Highlight a decision', v: 'dup', o: [['none', 'none']].concat(OD.DECISIONS.map(function (d) { return [d.k, d.n + ' · ' + d.name]; })) },
      { k: 'a', t: 'select', l: 'Compare A', v: 'yolov8', o: MODEL_OPTS },
      { k: 'b', t: 'select', l: 'with B', v: 'yolo26', o: MODEL_OPTS }
    ],
    tries: [
      { t: 'How duplicates disappeared', s: { hl: 'dup', sort: 'year' } },
      { t: 'Anchors → points → queries → tokens', s: { hl: 'cand', sort: 'year' } },
      { t: 'Who can name new things', s: { hl: 'vocab', sort: 'paradigm' } },
      { t: 'DETR → RT-DETR (same decisions)', s: { a: 'detr', b: 'rtdetr' } }
    ],
    render: function (st) {
      var ms = OD.DESIGNS.slice(), order = OD.PARADIGMS.map(function (p) { return p.id; });
      if (st.sort === 'paradigm') ms.sort(function (x, y) { return order.indexOf(x.p) - order.indexOf(y.p) || x.year - y.year; });
      var hl = st.hl, s = '<div class="pkey">' + OD.PARADIGMS.map(function (p) { return '<span class="p-' + p.id + '">' + esc(p.name) + '</span>'; }).join('') + '</div>';
      s += '<div class="scroll-x"><div class="genome' + (hl !== 'none' ? ' hl-col' : '') + '" role="table" aria-label="Detectors by design decision">';
      s += '<div class="gh" role="columnheader">Detector<small>click: compare with A</small></div>' + OD.DECISIONS.map(function (d) { return '<div class="gh' + (d.k === hl ? ' on' : '') + '" role="columnheader" data-set-state="hl=' + (d.k === hl ? 'none' : d.k) + '">' + d.n + ' · ' + esc(d.name) + '<small>' + esc(d.q) + '</small></div>'; }).join('');
      var prev = null;
      ms.forEach(function (m) {
        var rc = m.id === st.a ? ' row-a' : m.id === st.b ? ' row-b' : '';
        s += '<div class="gm' + rc + '" role="rowheader" data-set-state="b=' + m.id + '"><span class="cmp-g p-' + m.p + '"></span>' + esc(m.name) + ' <small>' + m.year + '</small>' + (m.id === st.a ? ' <span class="gsel">A</span>' : m.id === st.b ? ' <span class="gsel b">B</span>' : '') + '</div>';
        OD.DECISIONS.forEach(function (d) {
          var o = d.opts[m.d[d.k]], chg = st.sort === 'year' && prev && prev.d[d.k] !== m.d[d.k] && d.k === hl;
          s += '<div class="gc p-' + o.p + (d.k === hl ? ' hl' : '') + (chg ? ' chg' : '') + rc + '" role="cell" title="' + esc(d.name + ': ' + o.t + ' — introduced by ' + OD.P[o.p].name) + '">' + esc(o.t) + '</div>';
        });
        prev = m;
      });
      s += '</div></div>';
      var d = diffHTML(st.a, st.b);
      s += '<p class="vcap">A vs B</p>' + d.html;
      var csv = [['model', 'year', 'paradigm'].concat(OD.DECISIONS.map(function (x) { return x.k; }))].concat(ms.map(function (m) { return [m.name, m.year, m.p].concat(OD.DECISIONS.map(function (x) { return m.d[x.k]; })); }));
      var note = hl !== 'none' ? (function () {
        var dk = OD.DECISIONS.filter(function (x) { return x.k === hl; })[0], seen = {}, first = [];
        OD.DESIGNS.slice().sort(function (x, y) { return x.year - y.year; }).forEach(function (m) { var k2 = m.d[hl]; if (!seen[k2]) { seen[k2] = 1; first.push(dk.opts[k2].t + ' (' + m.name + ', ' + m.year + ')'); } });
        return '<b>' + esc(dk.name) + ' — ' + esc(dk.q) + '</b> First appearances: ' + esc(first.join(' → ')) + '. ' + diffNote(d.df);
      })() : diffNote(d.df);
      return { html: s, note: note, csv: csv };
    }
  });

  // ============================================================ LAB: diff
  K.lab('diff', {
    title: 'Two detectors, decision by decision',
    controls: [
      { k: 'a', t: 'select', l: 'Detector A', v: 'yolov8', o: MODEL_OPTS },
      { k: 'b', t: 'select', l: 'Detector B', v: 'yolo26', o: MODEL_OPTS },
      { k: 'swap', t: 'button', l: 'Order', o: [['swap', '⇄ swap A and B']] }
    ],
    act: function (a, st) { if (a === 'swap') { var t = st.a; st.a = st.b; st.b = t; } },
    tries: [
      { t: 'YOLOv8 → YOLO26', s: { a: 'yolov8', b: 'yolo26' } },
      { t: 'RetinaNet → FCOS: drop the anchors', s: { a: 'retinanet', b: 'fcos' } },
      { t: 'DETR → RT-DETR', s: { a: 'detr', b: 'rtdetr' } },
      { t: 'RT-DETR → Grounding DINO', s: { a: 'rtdetr', b: 'gdino' } },
      { t: 'Grounding DINO → Qwen3-VL', s: { a: 'gdino', b: 'qwen3vl' } },
      { t: 'Faster R-CNN → YOLOv1', s: { a: 'fasterrcnn', b: 'yolov1' } }
    ],
    render: function (st) {
      var d = diffHTML(st.a, st.b);
      return { html: d.html, note: diffNote(d.df), read: [['decisions that differ', d.df.differ + ' of 6', d.df.differ ? 'acc' : ''], ['paradigm', d.df.A.p === d.df.B.p ? 'same' : OD.P[d.df.A.p].short + ' → ' + OD.P[d.df.B.p].short]] };
    }
  });
})();
