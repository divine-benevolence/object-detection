/* ==========================================================================
   Object Detection — the guide's arithmetic, as pure functions.
   Every lab and figure draws from here; tools/test_labs.js checks these
   functions against the numbers printed in the chapters. No DOM access.
   Browser: window.OD.   Node: require('./od-core.js').
   Conventions follow PROMPT.md §3.1: boxes are [x1, y1, x2, y2] in pixels,
   continuous coordinates (no +1).
   ========================================================================== */
(function (root) {
  'use strict';
  var OD = {};

  // ------------------------------------------------------------ utilities
  /** Deterministic PRNG (mulberry32). Returns a function in [0, 1). */
  OD.rng = function (seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  /** Stable string hash → 32-bit seed. */
  OD.hash = function (s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  OD.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  OD.round = function (v, d) { var k = Math.pow(10, d || 0); return Math.round(v * k) / k; };
  /** Number formatting with thin grouping: 8400 → "8,400". */
  OD.fmt = function (v, d) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    if (!isFinite(v)) return v > 0 ? '∞' : '−∞';
    var s = (d === undefined ? (Math.abs(v) >= 100 || v === Math.round(v) ? Math.round(v) : +v.toPrecision(3)) : v.toFixed(d)).toString();
    var neg = s.charAt(0) === '-'; if (neg) s = s.slice(1);
    var p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '−' : '') + p.join('.');
  };
  OD.sum = function (a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; };
  OD.mean = function (a) { return a.length ? OD.sum(a) / a.length : 0; };
  /** Unbiased standard deviation, as torch.std. */
  OD.std = function (a) { if (a.length < 2) return 0; var m = OD.mean(a), s = 0; for (var i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return Math.sqrt(s / (a.length - 1)); };

  // ------------------------------------------------------------ boxes (odlab/boxes.py)
  OD.area = function (b) { return Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]); };
  OD.inter = function (a, b) {
    var w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
    var h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    return w * h;
  };
  OD.iou = function (a, b) { var i = OD.inter(a, b), u = OD.area(a) + OD.area(b) - i; return u > 0 ? i / u : 0; };
  OD.center = function (b) { return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
  OD.cxcywh = function (b) { return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1]]; };
  OD.xyxy = function (c) { return [c[0] - c[2] / 2, c[1] - c[3] / 2, c[0] + c[2] / 2, c[1] + c[3] / 2]; };
  /** The IoU family for one pair (Chapter 3). nwd uses C = 12.8 as in the NWD paper. */
  OD.ious = function (a, b) {
    var eps = 1e-9, i = OD.inter(a, b), u = OD.area(a) + OD.area(b) - i, iou = i / (u + eps);
    var e = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
    var cw = e[2] - e[0], ch = e[3] - e[1], cA = cw * ch, c2 = cw * cw + ch * ch + eps;
    var giou = iou - (cA - u) / (cA + eps);
    var dx = (a[0] + a[2] - b[0] - b[2]) / 2, dy = (a[1] + a[3] - b[1] - b[3]) / 2, rho2 = dx * dx + dy * dy;
    var diou = iou - rho2 / c2;
    var w1 = a[2] - a[0], h1 = a[3] - a[1], w2 = b[2] - b[0], h2 = b[3] - b[1];
    var v = 4 / (Math.PI * Math.PI) * Math.pow(Math.atan(w2 / (h2 + eps)) - Math.atan(w1 / (h1 + eps)), 2);
    var alpha = v / (1 - iou + v + eps);
    var ciou = diou - alpha * v;
    var eiou = diou - (w1 - w2) * (w1 - w2) / (cw * cw + eps) - (h1 - h2) * (h1 - h2) / (ch * ch + eps);
    var w2d = dx * dx + dy * dy + Math.pow((w1 - w2) / 2, 2) + Math.pow((h1 - h2) / 2, 2);
    var nwd = Math.exp(-Math.sqrt(w2d) / 12.8);
    return { iou: iou, giou: giou, diou: diou, ciou: ciou, eiou: eiou, nwd: nwd, inter: i, union: u, enc: e, rho2: rho2, c2: c2, v: v, alpha: alpha };
  };
  /** COCO size bucket by area (px²): small < 32², medium < 96². */
  OD.cocoSize = function (b) { var a = OD.area(b); return a < 1024 ? 'small' : a < 9216 ? 'medium' : 'large'; };

  // ------------------------------------------------------------ NMS family (Chapter 7, odlab/nms.py)
  /**
   * Greedy, Soft (Gaussian) or DIoU NMS over dets [{b, s, c}] with a full trace for step-through.
   * o: {thr, mode: 'greedy'|'soft'|'diou', sigma (soft, default 0.5), minScore (soft, 0.05), classAware (default true)}
   * Returns {keep: [index], removed: [index], score: [final score], steps: [{top, hit: [{i, crit, out}]}], pairs}
   */
  OD.nms = function (dets, o) {
    o = o || {};
    var thr = o.thr === undefined ? 0.5 : o.thr, mode = o.mode || 'greedy', sigma = o.sigma || 0.5, minS = o.minScore === undefined ? 0.05 : o.minScore;
    var classAware = o.classAware !== false;
    var score = dets.map(function (d) { return d.s; }), alive = dets.map(function () { return true; });
    var keep = [], removed = [], steps = [], pairs = 0;
    for (;;) {
      var top = -1;
      for (var i = 0; i < dets.length; i++) if (alive[i] && (top < 0 || score[i] > score[top] || (score[i] === score[top] && i < top))) top = i;
      if (top < 0) break;
      if (mode === 'soft' && score[top] < minS) { for (var r = 0; r < dets.length; r++) if (alive[r]) { alive[r] = false; removed.push(r); } break; }
      alive[top] = false; keep.push(top);
      var hit = [];
      for (var j = 0; j < dets.length; j++) {
        if (!alive[j]) continue;
        if (classAware && dets[j].c !== dets[top].c) continue;
        pairs++;
        var m = OD.ious(dets[top].b, dets[j].b), crit = mode === 'diou' ? m.diou : m.iou, out = false;
        if (mode === 'soft') { score[j] *= Math.exp(-m.iou * m.iou / sigma); if (score[j] < minS) { out = true; } }
        else if (crit > thr) out = true;
        if (out) { alive[j] = false; removed.push(j); }
        hit.push({ i: j, crit: crit, out: out, s: score[j] });
      }
      steps.push({ top: top, hit: hit });
    }
    return { keep: keep, removed: removed, score: score, steps: steps, pairs: pairs };
  };
  /** Worst-case pairwise IoU evaluations of greedy NMS on n boxes. */
  OD.nmsPairsWorst = function (n) { return n * (n - 1) / 2; };

  // ------------------------------------------------------------ AP (Chapter 8, odlab/metrics.py)
  /** dets: [[score, isTP]] (any order). Returns precision/recall arrays in score order and their envelope. */
  OD.prCurve = function (dets, nGt) {
    var d = dets.slice().sort(function (a, b) { return b[0] - a[0]; }), tp = 0, fp = 0, R = [], P = [];
    d.forEach(function (x) { if (x[1]) tp++; else fp++; R.push(Math.min(tp / Math.max(1, nGt), 1)); P.push(tp / (tp + fp)); });
    var env = P.slice(); for (var i = env.length - 2; i >= 0; i--) env[i] = Math.max(env[i], env[i + 1]);
    return { d: d, R: R, P: P, env: env, tp: tp, fp: fp };
  };
  /** AP three ways: VOC2010+ all-points, VOC2007 11-point, COCO 101-point. */
  OD.ap = function (dets, nGt) {
    var c = OD.prCurve(dets, nGt), R = c.R, P = c.P;
    var r = [0].concat(R, [1]), p = [0].concat(P, [0]), pe = p.slice();
    for (var k = pe.length - 2; k >= 0; k--) pe[k] = Math.max(pe[k], pe[k + 1]);
    var allp = 0; for (var j = 0; j < r.length - 1; j++) if (r[j + 1] !== r[j]) allp += (r[j + 1] - r[j]) * pe[j + 1];
    var v11 = 0; for (var t = 0; t <= 10; t++) { var mx = 0; for (var q = 0; q < R.length; q++) if (R[q] >= t / 10 - 1e-12) mx = Math.max(mx, P[q]); v11 += mx / 11; }
    var c101 = 0; for (var s = 0; s <= 100; s++) { var th = s / 100, idx = -1; for (var z = 0; z < R.length; z++) if (R[z] >= th - 1e-12) { idx = z; break; } if (idx >= 0) c101 += c.env[idx] / 101; }
    return { allp: allp, v11: v11, c101: c101, curve: c };
  };

  // ------------------------------------------------------------ grids, strides, anchors (Chapter 4)
  /** Number of dense locations for an input W×H at the given strides (ceil, as Ultralytics' grids). */
  OD.gridCount = function (W, H, strides) { return strides.reduce(function (n, s) { return n + Math.ceil(W / s) * Math.ceil(H / s); }, 0); };
  /** Dense points of one stride: [{x, y, s, gx, gy}]. */
  OD.gridPoints = function (W, H, s) { var out = []; for (var gy = 0; gy < Math.ceil(H / s); gy++) for (var gx = 0; gx < Math.ceil(W / s); gx++) out.push({ x: (gx + 0.5) * s, y: (gy + 0.5) * s, s: s, gx: gx, gy: gy }); return out; };
  /** YOLOv5's default anchors (w, h) per stride, from models/yolov5s.yaml. */
  OD.V5_ANCHORS = { 8: [[10, 13], [16, 30], [33, 23]], 16: [[30, 61], [62, 45], [59, 119]], 32: [[116, 90], [156, 198], [373, 326]] };
  /**
   * Which grid points at stride s are candidates for box b under a rule (the "grid" lab).
   * rule: 'inside' (FCOS / TAL centre-in-box), 'radius' (SimOTA: inside or within 2.5 strides of the centre),
   *       'v5' (YOLOv5: the centre cell plus its two nearest neighbours). o.stal: YOLO26's 16-px side floor.
   */
  OD.candidates = function (b, s, rule, W, H, o) {
    o = o || {};
    var bb = b.slice();
    if (o.stal) { var c = OD.cxcywh(b), w = Math.max(o.floor || 16, c[2]), h = Math.max(o.floor || 16, c[3]); bb = OD.xyxy([c[0], c[1], w, h]); }
    var ctr = OD.center(b), out = [];
    var cgx = Math.floor(ctr[0] / s), cgy = Math.floor(ctr[1] / s), fx = ctr[0] / s - cgx, fy = ctr[1] / s - cgy;
    OD.gridPoints(W, H, s).forEach(function (p) {
      var on;
      if (rule === 'radius') { var r = 2.5 * s; on = (p.x > bb[0] && p.x < bb[2] && p.y > bb[1] && p.y < bb[3]) || (Math.abs(p.x - ctr[0]) < r && Math.abs(p.y - ctr[1]) < r); }
      else if (rule === 'v5') on = (p.gx === cgx && p.gy === cgy) || (p.gy === cgy && p.gx === cgx + (fx < 0.5 ? -1 : 1)) || (p.gx === cgx && p.gy === cgy + (fy < 0.5 ? -1 : 1));
      else on = p.x > bb[0] && p.x < bb[2] && p.y > bb[1] && p.y < bb[3];
      if (on) out.push(p);
    });
    return out;
  };

  // ------------------------------------------------------------ letterbox (Chapters 10, 28; odlab/augment.py)
  OD.letterbox = function (w, h, s, auto, stride) {
    stride = stride || 32;
    var r = Math.min(s / h, s / w), uw = Math.round(w * r), uh = Math.round(h * r), dw = s - uw, dh = s - uh;
    if (auto) { dw = dw % stride; dh = dh % stride; }
    dw /= 2; dh /= 2;
    var top = Math.round(dh - 0.1), bottom = Math.round(dh + 0.1), left = Math.round(dw - 0.1), right = Math.round(dw + 0.1);
    var ow = uw + left + right, oh = uh + top + bottom;
    return { r: r, uw: uw, uh: uh, left: left, right: right, top: top, bottom: bottom, ow: ow, oh: oh, pad: 1 - uw * uh / (ow * oh) };
  };

  // ------------------------------------------------------------ losses (Chapter 6, odlab/losses.py)
  /** Focal loss for one example. y in {0,1}; p = predicted probability of the positive class. */
  OD.focal = function (p, y, alpha, gamma) {
    var pt = y ? p : 1 - p, at = alpha === null || alpha === undefined ? 1 : (y ? alpha : 1 - alpha);
    return -at * Math.pow(1 - pt, gamma) * Math.log(Math.max(pt, 1e-12));
  };
  /** Share of the total loss coming from negatives: nPos at pPos, nNeg at pNeg. */
  OD.focalBalance = function (nPos, pPos, nNeg, pNeg, alpha, gamma) {
    var lp = nPos * OD.focal(pPos, 1, alpha, gamma), ln = nNeg * OD.focal(pNeg, 0, alpha, gamma);
    return { pos: lp, neg: ln, negShare: ln / (lp + ln) };
  };
  /** Two-hot DFL target over R bins for a continuous distance y (in stride units). */
  OD.dflTarget = function (y, R) {
    var t = new Array(R).fill(0), yl = Math.floor(OD.clamp(y, 0, R - 1 - 1e-6)), f = OD.clamp(y, 0, R - 1 - 1e-6) - yl;
    t[yl] = 1 - f; if (yl + 1 < R) t[yl + 1] = f; return t;
  };
  OD.softmax = function (z) { var m = Math.max.apply(null, z), e = z.map(function (v) { return Math.exp(v - m); }), s = OD.sum(e); return e.map(function (v) { return v / s; }); };
  OD.expectation = function (p) { var s = 0; for (var i = 0; i < p.length; i++) s += i * p[i]; return s; };
  OD.entropy = function (p) { var s = 0; for (var i = 0; i < p.length; i++) if (p[i] > 0) s -= p[i] * Math.log(p[i]); return s; };
  /** DFL loss given a predicted distribution P and target y. */
  OD.dfl = function (P, y) { var R = P.length, t = OD.dflTarget(y, R), s = 0; for (var i = 0; i < R; i++) if (t[i] > 0) s -= t[i] * Math.log(Math.max(P[i], 1e-12)); return s; };
  /** TAL alignment metric t = s^alpha * u^beta (Chapter 5). */
  OD.talMetric = function (s, u, alpha, beta) { return Math.pow(s, alpha) * Math.pow(u, beta); };

  // ------------------------------------------------------------ Hungarian matching (Chapter 18)
  /**
   * Minimum-cost assignment for an n×m cost matrix (n ≤ m), Kuhn–Munkres with potentials, O(n²m).
   * Returns rowToCol [n] (column index for each row) and the total cost.
   */
  OD.hungarian = function (C) {
    var n = C.length, m = n ? C[0].length : 0, transposed = false;
    if (n > m) { transposed = true; var T = []; for (var j0 = 0; j0 < m; j0++) { T.push([]); for (var i0 = 0; i0 < n; i0++) T[j0].push(C[i0][j0]); } C = T; var t = n; n = m; m = t; }
    var INF = 1e18, u = new Array(n + 1).fill(0), v = new Array(m + 1).fill(0), p = new Array(m + 1).fill(0), way = new Array(m + 1).fill(0);
    for (var i = 1; i <= n; i++) {
      p[0] = i; var j0b = 0, minv = new Array(m + 1).fill(INF), used = new Array(m + 1).fill(false);
      do {
        used[j0b] = true; var i0b = p[j0b], delta = INF, j1 = 0;
        for (var j = 1; j <= m; j++) if (!used[j]) {
          var cur = C[i0b - 1][j - 1] - u[i0b] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0b; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
        for (var k = 0; k <= m; k++) { if (used[k]) { u[p[k]] += delta; v[k] -= delta; } else minv[k] -= delta; }
        j0b = j1;
      } while (p[j0b] !== 0);
      do { var j2 = way[j0b]; p[j0b] = p[j2]; j0b = j2; } while (j0b);
    }
    var rowToCol = new Array(n).fill(-1);
    for (var jj = 1; jj <= m; jj++) if (p[jj]) rowToCol[p[jj] - 1] = jj - 1;
    var total = 0; rowToCol.forEach(function (c, r) { total += C[r][c]; });
    if (transposed) { var back = new Array(m).fill(-1); rowToCol.forEach(function (c, r) { back[c] = r; }); return { rowToCol: back, total: total }; }
    return { rowToCol: rowToCol, total: total };
  };

  // ------------------------------------------------------------ assigners side by side (Chapter 5)
  /**
   * Run one assignment rule on synthetic predictions over a dense grid.
   * pts: [{x, y, s, b: predicted box, p: predicted score}] ; gts: [[x1,y1,x2,y2]]
   * rule: 'maxiou' (anchors = square boxes of 4·stride at each point, IoU ≥ 0.5, best-anchor fallback),
   *       'atss' (k = 9 nearest per level, mean + std), 'simota' (radius 2.5, dynamic k),
   *       'tal' (top-10 by p^0.5·u^6, centre inside), 'tal1' (one-to-one: top-1), 'hungarian' (one-to-one, cost = −log p + 5·L1 + 2·(1−GIoU)).
   * Returns {pos: [[point index]] per gt, owner: [gt index or -1] per point}.
   */
  OD.assign = function (rule, pts, gts, o) {
    o = o || {};
    var G = gts.length, N = pts.length, owner = new Array(N).fill(-1), pos = gts.map(function () { return []; });
    function inside(p, g) { return p.x > g[0] && p.x < g[2] && p.y > g[1] && p.y < g[3]; }
    if (rule === 'maxiou') {
      var aBox = pts.map(function (p) { var h = 2 * p.s; return [p.x - h, p.y - h, p.x + h, p.y + h]; });
      var best = gts.map(function () { return { i: -1, u: 0 }; });
      pts.forEach(function (p, i) {
        var bu = 0, bg = -1;
        gts.forEach(function (g, k) { var u = OD.iou(aBox[i], g); if (u > bu) { bu = u; bg = k; } if (u > best[k].u) best[k] = { i: i, u: u }; });
        if (bu >= (o.posThr || 0.5)) owner[i] = bg;
      });
      best.forEach(function (bt, k) { if (bt.i >= 0) owner[bt.i] = k; });
    } else if (rule === 'atss') {
      var levels = {}; pts.forEach(function (p, i) { (levels[p.s] = levels[p.s] || []).push(i); });
      var claim = new Array(N).fill(-1), claimU = new Array(N).fill(-1);
      gts.forEach(function (g, k) {
        var gc = OD.center(g), cand = [];
        Object.keys(levels).forEach(function (s) {
          var idx = levels[s].slice().sort(function (a, b) { var pa = pts[a], pb = pts[b]; return Math.hypot(pa.x - gc[0], pa.y - gc[1]) - Math.hypot(pb.x - gc[0], pb.y - gc[1]); });
          cand = cand.concat(idx.slice(0, o.k || 9));
        });
        var us = cand.map(function (i) { var h = 2 * pts[i].s; return OD.iou([pts[i].x - h, pts[i].y - h, pts[i].x + h, pts[i].y + h], g); });
        var thr = OD.mean(us) + OD.std(us);
        cand.forEach(function (i, c) { if (us[c] >= thr && inside(pts[i], g) && us[c] > claimU[i]) { claim[i] = k; claimU[i] = us[c]; } });
      });
      for (var a = 0; a < N; a++) owner[a] = claim[a];
    } else if (rule === 'simota') {
      var costs = [], match = [];
      gts.forEach(function (g, k) {
        var gc = OD.center(g), list = [];
        pts.forEach(function (p, i) {
          var inB = inside(p, g), r = 2.5 * p.s, inC = Math.abs(p.x - gc[0]) < r && Math.abs(p.y - gc[1]) < r;
          if (!inB && !inC) return;
          var u = OD.iou(p.b, g), cost = -Math.log(Math.max(p.p, 1e-7)) + 3 * (-Math.log(u + 1e-8)) + (inB && inC ? 0 : 1e5);
          list.push({ i: i, u: u, cost: cost });
        });
        var topU = list.map(function (x) { return x.u; }).sort(function (a, b) { return b - a; }).slice(0, 10);
        var k_ = Math.max(1, Math.floor(OD.sum(topU)));
        list.sort(function (a, b) { return a.cost - b.cost; });
        match.push(list.slice(0, k_)); costs.push(list);
      });
      var bestCost = new Array(N).fill(Infinity);
      match.forEach(function (lst, k) { lst.forEach(function (x) { if (x.cost < bestCost[x.i]) { bestCost[x.i] = x.cost; owner[x.i] = k; } }); });
    } else if (rule === 'tal' || rule === 'tal1') {
      var topk = rule === 'tal1' ? 1 : (o.topk || 10), alpha = o.alpha === undefined ? 0.5 : o.alpha, beta = o.beta === undefined ? 6 : o.beta;
      var chosenU = new Array(N).fill(-1);
      gts.forEach(function (g, k) {
        var gg = g;
        if (o.stal) { var c = OD.cxcywh(g); gg = OD.xyxy([c[0], c[1], Math.max(16, c[2]), Math.max(16, c[3])]); }
        var list = [];
        pts.forEach(function (p, i) { if (!inside(p, gg)) return; var u = Math.max(0, OD.ious(g, p.b).ciou); list.push({ i: i, u: u, t: OD.talMetric(p.p, u, alpha, beta) }); });
        list.sort(function (a, b) { return b.t - a.t; });
        list.slice(0, topk).forEach(function (x) { if (x.u > chosenU[x.i]) { chosenU[x.i] = x.u; owner[x.i] = k; } });
      });
    } else if (rule === 'hungarian') {
      var C = gts.map(function (g) { return pts.map(function (p) { var l1 = (Math.abs(p.b[0] - g[0]) + Math.abs(p.b[1] - g[1]) + Math.abs(p.b[2] - g[2]) + Math.abs(p.b[3] - g[3])) / (o.norm || 640); return -Math.log(Math.max(p.p, 1e-7)) + 5 * l1 + 2 * (1 - OD.ious(p.b, g).giou); }); });
      if (G) OD.hungarian(C).rowToCol.forEach(function (c, k) { if (c >= 0) owner[c] = k; });
    }
    owner.forEach(function (k, i) { if (k >= 0) pos[k].push(i); });
    return { pos: pos, owner: owner };
  };

  // ------------------------------------------------------------ boxes as tokens (Chapter 21)
  /**
   * Encode a box the way a generative detector writes it.
   * scheme: 'florence' (<loc_k>, 1,000 bins/axis, x1 y1 x2 y2), 'paligemma' (<locNNNN>, 1,024 bins, y first),
   * 'qwen3' (JSON bbox_2d, relative 0–1000), 'qwen25' (JSON bbox_2d, absolute pixels of the resized input),
   * 'kosmos' (32×32 patch-index tokens for the two corners), 'rex' (four tokens 0–999).
   * Returns {text, tokens (approximate count), decoded box, maxErr (px)}.
   */
  OD.boxTokens = function (b, W, H, scheme, label) {
    label = label || 'person';
    function bin(v, n, size) { return OD.clamp(Math.floor(v / size * n), 0, n - 1); }
    function ctr(k, n, size) { return (k + 0.5) / n * size; }
    var text, tokens, dec;
    if (scheme === 'florence') {
      var f = [bin(b[0], 1000, W), bin(b[1], 1000, H), bin(b[2], 1000, W), bin(b[3], 1000, H)];
      text = label + '<loc_' + f.join('><loc_') + '>'; tokens = 4 + 1;
      dec = [ctr(f[0], 1000, W), ctr(f[1], 1000, H), ctr(f[2], 1000, W), ctr(f[3], 1000, H)];
    } else if (scheme === 'paligemma') {
      var q = [bin(b[1], 1024, H), bin(b[0], 1024, W), bin(b[3], 1024, H), bin(b[2], 1024, W)];
      text = q.map(function (k) { return '<loc' + ('000' + k).slice(-4) + '>'; }).join('') + ' ' + label; tokens = 4 + 1;
      dec = [ctr(q[1], 1024, W), ctr(q[0], 1024, H), ctr(q[3], 1024, W), ctr(q[2], 1024, H)];
    } else if (scheme === 'kosmos') {
      var g = 32, p1 = bin(b[1], g, H) * g + bin(b[0], g, W), p2 = bin(b[3], g, H) * g + bin(b[2], g, W);
      text = '<phrase>' + label + '</phrase><object><patch_index_' + ('000' + p1).slice(-4) + '><patch_index_' + ('000' + p2).slice(-4) + '></object>'; tokens = 6;
      dec = [ctr(p1 % g, g, W), ctr(Math.floor(p1 / g), g, H), ctr(p2 % g, g, W), ctr(Math.floor(p2 / g), g, H)];
    } else if (scheme === 'qwen25') {
      var a = b.map(function (v) { return Math.round(v); });
      text = '{"bbox_2d": [' + a.join(', ') + '], "label": "' + label + '"}'; tokens = OD.jsonTokens(a, label);
      dec = a.slice();
    } else if (scheme === 'rex') {
      var r = [bin(b[0], 1000, W), bin(b[1], 1000, H), bin(b[2], 1000, W), bin(b[3], 1000, H)];
      text = label + ': ' + r.map(function (k) { return '<' + k + '>'; }).join(''); tokens = 4 + 2;
      dec = [ctr(r[0], 1000, W), ctr(r[1], 1000, H), ctr(r[2], 1000, W), ctr(r[3], 1000, H)];
    } else { // qwen3: relative 0–1000 integers
      var q3 = [Math.round(b[0] / W * 1000), Math.round(b[1] / H * 1000), Math.round(b[2] / W * 1000), Math.round(b[3] / H * 1000)];
      text = '{"bbox_2d": [' + q3.join(', ') + '], "label": "' + label + '"}'; tokens = OD.jsonTokens(q3, label);
      dec = [q3[0] / 1000 * W, q3[1] / 1000 * H, q3[2] / 1000 * W, q3[3] / 1000 * H];
    }
    var err = Math.max(Math.abs(dec[0] - b[0]), Math.abs(dec[1] - b[1]), Math.abs(dec[2] - b[2]), Math.abs(dec[3] - b[3]));
    return { text: text, tokens: tokens, box: dec, maxErr: err };
  };
  /**
   * Approximate BPE token count of a JSON box: structural tokens plus digits (Qwen-style tokenizers
   * split numbers into single digits). {"bbox_2d": [412, 233, 618, 507], "label": "cup"} → about 20.
   */
  OD.jsonTokens = function (nums, label) {
    var digits = nums.reduce(function (n, v) { return n + String(Math.abs(v)).length; }, 0);
    return 8 + digits + Math.max(1, Math.ceil(label.length / 6));
  };
  /** Seconds of decoding for M objects at c tokens per object and r tokens/s (Chapter 21). */
  OD.genSeconds = function (M, c, r) { return M * c / r; };

  // ------------------------------------------------------------ memory, tiling, latency (Chapters 15, 41, 46)
  /** Peak SRAM (bytes, INT8) at a first layer: input H×W×Cin plus output (H/s)×(W/s)×Cout. */
  OD.firstLayerPeak = function (H, W, cin, cout, stride) { var inB = H * W * cin, outB = Math.ceil(H / stride) * Math.ceil(W / stride) * cout; return { input: inB, output: outB, peak: inB + outB }; };
  /** SAHI-style tiling: tiles of side T with overlap ratio o over a W×H frame. */
  OD.tiles = function (W, H, T, o) {
    var step = Math.max(1, Math.round(T * (1 - o)));
    function n(L) { return L <= T ? 1 : Math.ceil((L - T) / step) + 1; }
    var nx = n(W), ny = n(H);
    return { nx: nx, ny: ny, n: nx * ny, step: step };
  };
  /** How many pixels an object of side `obj` (in the original frame) spans at the network input. */
  OD.inputSide = function (obj, frameLong, netSize) { return obj * netSize / frameLong; };
  /**
   * End-to-end latency budget (Chapter 46): preprocess + network + decode + NMS. NMS cost grows with the
   * number of boxes that survive the confidence threshold; an NMS-free head pays only a top-k.
   * o: {pre, net, nBoxes, perPair (µs per IoU pair), nmsFree, topk (µs)}
   */
  OD.latencyBudget = function (o) {
    var pairs = o.nmsFree ? 0 : OD.nmsPairsWorst(o.nBoxes), nms = o.nmsFree ? (o.topk || 0.05) : pairs * (o.perPair || 0.002) / 1000 + (o.nmsBase || 0.3);
    return { pre: o.pre, net: o.net, post: nms, pairs: pairs, total: o.pre + o.net + nms };
  };

  // ============================================================ PARADIGMS
  /**
   * The seven ways to turn an image into a set of boxes. `slot` is the paradigm's fixed colour slot
   * (CSS --p1 … --p7, validated by the data-viz palette checks; see PROMPT.md §4.6).
   */
  OD.PARADIGMS = [
    { id: 'twostage', slot: 1, name: 'Two-stage', short: '2-stage', tag: 'Propose regions, then look again.',
      models: 'Faster R-CNN, Cascade R-CNN, Mask R-CNN', era: '2015–', ch: '14_classic_detectors',
      cand: 'anchors at every location → ~1,000 proposals', assign: 'IoU thresholds (RPN 0.7 / 0.3, head 0.5)', box: 'deltas to an anchor, then to the proposal',
      dup: 'NMS twice: after the RPN, then per class', vocab: 'closed', passes: 2 },
    { id: 'anchor', slot: 2, name: 'Dense, anchor-based', short: 'anchors', tag: 'Every cell refines template boxes.',
      models: 'SSD, RetinaNet, YOLOv2–v5, YOLOv7', era: '2016–', ch: '04_anchors_points_queries',
      cand: '3 anchor boxes per cell, 3 strides', assign: 'IoU or shape ratio to the anchors', box: 'offsets and log-scales to an anchor',
      dup: 'NMS', vocab: 'closed', passes: 1 },
    { id: 'free', slot: 3, name: 'Dense, anchor-free', short: 'points', tag: 'Every cell points at the four edges.',
      models: 'FCOS, YOLOX, YOLOv8, YOLO11, RTMDet', era: '2019–', ch: '05_label_assignment',
      cand: 'one point per cell, 3 strides', assign: 'centre prior + TAL / SimOTA / ATSS (one-to-many)', box: 'distances l, t, r, b (DFL distributions)',
      dup: 'NMS', vocab: 'closed', passes: 1 },
    { id: 'e2e', slot: 4, name: 'Dense, NMS-free', short: 'NMS-free', tag: 'Every cell competes; one wins per object.',
      models: 'YOLOv10, YOLO26', era: '2024–', ch: '26_yolo_v8_to_yolo26',
      cand: 'one point per cell, 3 strides', assign: 'one-to-one (TAL top-1), one-to-many head for training', box: 'distances (YOLO26: no DFL)',
      dup: 'none: the one-to-one head fires once', vocab: 'closed', passes: 1 },
    { id: 'query', slot: 5, name: 'Query set prediction', short: 'queries', tag: 'A fixed set of slots; each claims one object.',
      models: 'DETR, DINO, RT-DETR, D-FINE, RF-DETR', era: '2020–', ch: '18_detr_family',
      cand: '100–300 learned queries', assign: 'Hungarian matching, one-to-one', box: 'normalised cx, cy, w, h refined by each decoder layer',
      dup: 'none: the set loss forbids duplicates', vocab: 'closed', passes: 1 },
    { id: 'open', slot: 6, name: 'Open-vocabulary', short: 'open-vocab', tag: 'Name what you want; regions are matched to words.',
      models: 'OWL-ViT, GLIP, Grounding DINO, YOLO-World, YOLOE', era: '2021–', ch: '20_open_vocabulary',
      cand: 'queries or points, plus a text prompt', assign: 'Hungarian or TAL, with region–text alignment', box: 'as its base detector',
      dup: 'NMS (dense) or none (query)', vocab: 'any noun phrase in the prompt', passes: 1 },
    { id: 'gen', slot: 7, name: 'Generative (VLM)', short: 'tokens', tag: 'Write the boxes down, one token at a time.',
      models: 'Kosmos-2, Florence-2, PaliGemma, Qwen3-VL, Rex-Omni', era: '2023–', ch: '21_llm_based_detection',
      cand: 'a token budget', assign: 'next-token loss, then RL rewards on matched boxes', box: 'quantised coordinate tokens (0–999)',
      dup: 'none by construction (repeats are a known failure)', vocab: 'any text', passes: 'one per token' }
  ];
  OD.P = {}; OD.PARADIGMS.forEach(function (p) { OD.P[p.id] = p; });

  // ============================================================ the shared scene
  /** COCO's 80 class names (closed-set detectors can only say one of these). */
  OD.COCO = ['person', 'bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat', 'traffic light', 'fire hydrant', 'stop sign', 'parking meter', 'bench', 'bird', 'cat', 'dog', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe', 'backpack', 'umbrella', 'handbag', 'tie', 'suitcase', 'frisbee', 'skis', 'snowboard', 'sports ball', 'kite', 'baseball bat', 'baseball glove', 'skateboard', 'surfboard', 'tennis racket', 'bottle', 'wine glass', 'cup', 'fork', 'knife', 'spoon', 'bowl', 'banana', 'apple', 'sandwich', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'chair', 'couch', 'potted plant', 'bed', 'dining table', 'toilet', 'tv', 'laptop', 'mouse', 'remote', 'keyboard', 'cell phone', 'microwave', 'oven', 'toaster', 'sink', 'refrigerator', 'book', 'clock', 'vase', 'scissors', 'teddy bear', 'hair drier', 'toothbrush'];
  OD.SCENE_W = 640; OD.SCENE_H = 384;
  function obj(cls, b) { return { cls: cls, b: b }; }
  OD.SCENES = {
    street: { name: 'Street', note: 'Six everyday objects, two of them small.', bg: 'street',
      prompt: 'person, bicycle, dog, car, traffic light',
      objs: [obj('person', [118, 150, 168, 318]), obj('bicycle', [178, 236, 300, 322]), obj('dog', [318, 276, 384, 322]), obj('car', [392, 206, 586, 318]), obj('traffic light', [600, 96, 614, 132]), obj('person', [346, 196, 360, 232])] },
    crowd: { name: 'Crowd', note: 'Seven people; three pairs overlap at IoU 0.52–0.67.', bg: 'street',
      prompt: 'person, dog',
      objs: [obj('person', [60, 118, 130, 330]), obj('person', [80, 124, 150, 328]), obj('person', [210, 130, 272, 320]), obj('person', [300, 110, 372, 334]), obj('person', [322, 122, 390, 330]), obj('person', [440, 126, 506, 326]), obj('person', [452, 140, 514, 330]), obj('dog', [548, 288, 606, 330])] },
    tiny: { name: 'Tiny objects', note: 'Birds of 10–13 px, a kite, a far-away person and a boat.', bg: 'shore',
      prompt: 'bird, kite, person, boat',
      objs: [obj('bird', [90, 60, 101, 68]), obj('bird', [130, 48, 140, 56]), obj('bird', [176, 72, 188, 81]), obj('bird', [420, 40, 430, 48]), obj('bird', [470, 64, 483, 73]), obj('kite', [300, 90, 322, 114]), obj('person', [540, 250, 549, 272]), obj('boat', [200, 250, 290, 286])] },
    novel: { name: 'Unseen class', note: 'Three traffic cones: not one of COCO’s 80 classes.', bg: 'street',
      prompt: 'person, car, traffic cone',
      objs: [obj('traffic cone', [150, 268, 184, 322]), obj('traffic cone', [250, 272, 282, 322]), obj('person', [330, 150, 382, 322]), obj('car', [404, 200, 512, 296]), obj('traffic cone', [530, 272, 560, 322])] },
    shelf: { name: 'Dense shelf', note: 'Forty bottles: count matters for queries and tokens.', bg: 'shelf',
      prompt: 'bottle',
      objs: (function () { var o = []; for (var r = 0; r < 4; r++) for (var c = 0; c < 10; c++) { var x = 26 + 60 * c, y = 18 + 92 * r; o.push(obj('bottle', [x + 8, y + 10, x + 44, y + 82])); } return o; })() }
  };
  OD.SCENE_IDS = ['street', 'crowd', 'tiny', 'novel', 'shelf'];
  /** Synonyms an open-vocabulary or generative model would accept for a class. */
  OD.SYNONYMS = { person: ['person', 'people', 'pedestrian', 'man', 'woman', 'human', 'worker'], bicycle: ['bicycle', 'bike', 'cycle'], car: ['car', 'vehicle', 'automobile'], dog: ['dog', 'puppy'],
    'traffic light': ['traffic light', 'signal', 'stoplight'], 'traffic cone': ['traffic cone', 'cone', 'pylon'], bird: ['bird', 'gull', 'seagull'], kite: ['kite'], boat: ['boat', 'ship', 'sailboat'], bottle: ['bottle', 'drink'] };
  /** Parse a comma- or period-separated prompt into lower-case phrases. */
  OD.parsePrompt = function (s) { return (s || '').toLowerCase().split(/[,.;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean); };
  OD.promptHits = function (cls, phrases) {
    var syn = OD.SYNONYMS[cls] || [cls];
    return phrases.some(function (ph) { return syn.some(function (w) { return ph === w || ph.indexOf(w) >= 0 || (w.length > 3 && w.indexOf(ph) >= 0 && ph.length > 3); }); });
  };

  // ============================================================ paradigm simulator
  /**
   * Per-paradigm settings used by the simulation. Every value is either a documented default
   * (NMS thresholds, query counts, strides, patch size) or a stated simplification (dupK, earlyStop).
   */
  OD.SIM = {
    twostage: { finest: 4, lo: 1, span: 1.5, minAnchor: 32, strides: [4, 8, 16, 32, 64], anchorsPer: 3, proposals: 1000, nms: 0.5, dupK: 3, closed: true,
      speed: 'tens of ms per image (V100, 800 × 1333, Ch 14)' },
    anchor: { finest: 8, lo: 1, span: 1.5, strides: [8, 16, 32], anchorsPer: 3, nms: 0.45, dupK: 4, closed: true, speed: 'YOLOv7: 6.21 ms (V100 FP16, excl. NMS)' },
    free: { finest: 8, lo: 1, span: 1.5, strides: [8, 16, 32], nms: 0.7, dupK: 4, closed: true, speed: 'YOLO11n: 1.5 ms (T4 TRT FP16, excl. NMS)' },
    e2e: { finest: 8, lo: 1, span: 1.5, strides: [8, 16, 32], nms: null, dupK: 3, closed: true, stal: true, speed: 'YOLO26n: 1.7 ms (T4 TRT FP16, end to end)' },
    query: { finest: 8, lo: 1, span: 1.5, strides: [8, 16, 32], queries: 300, layers: 6, nms: null, closed: true, speed: 'RT-DETR-R18: 4.61 ms; D-FINE-N 2.12 ms (T4 TRT FP16)' },
    open: { finest: 8, lo: 1, span: 1.5, strides: [8, 16, 32], queries: 900, layers: 6, nms: null, closed: false, speed: 'Grounding DINO: not real-time; YOLO-World-L 52 FPS (V100)' },
    gen: { finest: 28, lo: 0.5, span: 1, patch: 28, tokPerObj: 20, rate: 50, earlyStop: 24, nms: null, closed: false, speed: '~20 tokens per box at ~50 tokens/s; Rex-Omni ≈ 5 boxes/s' }
  };
  function jitterBox(b, amt, R) {
    var w = b[2] - b[0], h = b[3] - b[1];
    function j(s) { return (R() * 2 - 1) * s; }
    var nb = [b[0] + j(amt * w), b[1] + j(amt * h), b[2] + j(amt * w), b[3] + j(amt * h)];
    if (nb[2] - nb[0] < 3) nb[2] = nb[0] + 3; if (nb[3] - nb[1] < 3) nb[3] = nb[1] + 3;
    return nb.map(function (v) { return Math.round(v * 10) / 10; });
  }
  /**
   * How well a paradigm's finest feature grid can see an object (0 = invisible, 1 = clearly): the short
   * side measured in units of the finest stride (one image patch for a VLM). Two-stage RPNs also need an
   * anchor to overlap the object (smallest anchor 32 px on P2), and YOLO26's STAL gives objects under
   * 16 px extra positives.
   */
  OD.visibility = function (pid, b) {
    var S = OD.SIM[pid], side = Math.min(b[2] - b[0], b[3] - b[1]), v = OD.clamp((side / S.finest - S.lo) / S.span, 0, 1);
    if (S.stal && side < 16) v = Math.min(1, v + 0.2);
    if (S.minAnchor) { var a = OD.area(b), cover = Math.min(1, a / (S.minAnchor * S.minAnchor)); v *= OD.clamp(cover / 0.3, 0.2, 1); }
    return v;
  };
  /** Greedy one-to-one matching of detections to ground truth at IoU ≥ thr with matching class. */
  OD.match = function (dets, gts, thr) {
    thr = thr || 0.5;
    var order = dets.map(function (d, i) { return i; }).sort(function (a, b) { return dets[b].s - dets[a].s; });
    var used = gts.map(function () { return false; }), tp = [], fp = [], hitBy = gts.map(function () { return -1; });
    order.forEach(function (i) {
      var best = -1, bu = thr;
      gts.forEach(function (g, k) { if (used[k] || g.cls !== dets[i].c) return; var u = OD.iou(dets[i].b, g.b); if (u >= bu) { bu = u; best = k; } });
      if (best >= 0) { used[best] = true; tp.push(i); hitBy[best] = i; } else fp.push(i);
    });
    var fn = []; used.forEach(function (u, k) { if (!u) fn.push(k); });
    return { tp: tp, fp: fp, fn: fn, hitBy: hitBy };
  };
  /**
   * Simulate one paradigm on one scene. Deterministic for a given (paradigm, scene, prompt).
   * The mechanics are real (grid counts, NMS, one-to-one heads, token counts); the per-object scores are a
   * stated simplification: score grows with how well the finest feature grid sees the object, plus
   * seeded noise. Returns everything the comparator draws at each of its four stages.
   */
  OD.simulate = function (pid, sid, o) {
    o = o || {};
    var P = OD.P[pid], S = OD.SIM[pid], sc = OD.SCENES[sid], W = OD.SCENE_W, H = OD.SCENE_H;
    var R = OD.rng(OD.hash(pid + '|' + sid + '|' + (o.seed || 0)));
    var phrases = OD.parsePrompt(o.prompt === undefined ? sc.prompt : o.prompt);
    var conf = o.conf || 0.25, res = { pid: pid, sid: sid, paradigm: P, sim: S, W: W, H: H, gts: sc.objs, phrases: phrases };
    // ---- stage 1: candidates
    var cand = { kind: pid };
    if (pid === 'twostage') { cand.count = OD.gridCount(W, H, S.strides) * S.anchorsPer; cand.second = S.proposals; cand.label = OD.fmt(cand.count) + ' anchors → ' + OD.fmt(S.proposals) + ' proposals'; }
    else if (pid === 'anchor') { cand.count = OD.gridCount(W, H, S.strides) * S.anchorsPer; cand.label = OD.fmt(cand.count) + ' anchor boxes'; }
    else if (pid === 'free' || pid === 'e2e') { cand.count = OD.gridCount(W, H, S.strides); cand.label = OD.fmt(cand.count) + ' points'; }
    else if (pid === 'query') { cand.count = S.queries; cand.label = S.queries + ' queries'; }
    else if (pid === 'open') { cand.count = S.queries; cand.label = S.queries + ' queries + ' + phrases.length + ' prompt phrase' + (phrases.length === 1 ? '' : 's'); }
    else { cand.patches = Math.ceil(W / S.patch) * Math.ceil(H / S.patch); cand.count = cand.patches; cand.label = cand.patches + ' image tokens in, boxes out as text'; }
    cand.at640 = pid === 'free' || pid === 'e2e' ? OD.gridCount(640, 640, [8, 16, 32]) : pid === 'anchor' ? 3 * OD.gridCount(640, 640, [8, 16, 32]) : null;
    // sample geometry for drawing
    var samples = [];
    if (pid === 'query' || pid === 'open') {
      sc.objs.forEach(function (g) { var c = OD.center(g.b); for (var q = 0; q < 6; q++) samples.push([c[0] + (R() - 0.5) * (g.b[2] - g.b[0]) * 1.4, c[1] + (R() - 0.5) * (g.b[3] - g.b[1]) * 1.4]); });
      while (samples.length < (pid === 'open' ? 150 : 110)) samples.push([R() * W, R() * H]);
    } else if (pid === 'twostage') {
      sc.objs.forEach(function (g) { for (var q = 0; q < 5; q++) samples.push(jitterBox(g.b, 0.28, R)); });
      while (samples.length < Math.min(90, sc.objs.length * 5 + 34)) { var cx = R() * W, cy = R() * H, w = 24 + R() * 140, h = 24 + R() * 140; samples.push([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]); }
    }
    cand.samples = samples;
    res.cand = cand;
    // ---- stage 2: scores (raw responses, before duplicate removal)
    var raw = [], phrasesOk = function (cls) { return S.closed ? OD.COCO.indexOf(cls) >= 0 : OD.promptHits(cls, phrases); };
    var gen = [];
    sc.objs.forEach(function (g, k) {
      var v = OD.visibility(pid, g.b), known = phrasesOk(g.cls), base = 0.05 + 0.9 * v * (0.86 + 0.14 * R());
      var label = g.cls, s = base;
      if (!known) {
        if (S.closed && k === OD.largestNovel(sc)) { label = 'fire hydrant'; s = 0.31; } // closed set: nearest known class
        else s = 0.04 + 0.08 * R();
      }
      var primary = { b: jitterBox(g.b, 0.035, R), s: OD.round(s, 3), c: label, gt: k, primary: true };
      raw.push(primary);
      if (pid === 'gen') { gen.push(primary); return; }
      var nd = S.dupK || 3;
      for (var d = 0; d < nd; d++) {
        var oneToMany = pid === 'twostage' || pid === 'anchor' || pid === 'free';
        var ds = oneToMany ? s * (0.72 + 0.24 * R()) : 0.03 + 0.12 * R() * Math.max(0.3, s);
        raw.push({ b: jitterBox(g.b, oneToMany ? 0.1 : 0.16, R), s: OD.round(ds, 3), c: label, gt: k, primary: false });
      }
    });
    if (pid === 'query' || pid === 'open') { for (var z = 0; z < 8; z++) { var bx = R() * (W - 80), by = R() * (H - 80); raw.push({ b: [bx, by, bx + 30 + R() * 60, by + 30 + R() * 60], s: OD.round(0.02 + 0.08 * R(), 3), c: 'background', gt: -1, primary: false }); } }
    res.raw = raw;
    var above = raw.filter(function (d) { return d.s >= conf; });
    res.above = above;
    // ---- stage 3: duplicates
    var out, dedup = { kind: S.nms ? 'nms' : pid === 'gen' ? 'sequence' : 'one-to-one' };
    if (S.nms) {
      var n = OD.nms(above, { thr: S.nms, mode: 'greedy', classAware: true });
      dedup.thr = S.nms; dedup.pairs = n.pairs; dedup.kept = n.keep.length; dedup.removed = n.removed.length; dedup.nms = n;
      out = n.keep.map(function (i) { return above[i]; });
      // which true objects did NMS remove? (a primary that was suppressed while its gt had no other kept box)
      dedup.killedTrue = above.filter(function (d, i) { return d.primary && n.removed.indexOf(i) >= 0 && !out.some(function (x) { return x.gt === d.gt; }); }).length;
    } else if (pid === 'gen') {
      // raster order: top-to-bottom, left-to-right; the decoder may stop early in dense scenes (simulated)
      var emitted = gen.filter(function (d) { return d.s >= conf; }).sort(function (a, b) { var ra = Math.round(a.b[1] / 60), rb = Math.round(b.b[1] / 60); return ra - rb || a.b[0] - b.b[0]; });
      var stop = S.earlyStop, cut = emitted.slice(0, stop);
      dedup.emitted = cut.length; dedup.stoppedEarly = emitted.length > stop; dedup.tokens = cut.length * S.tokPerObj + 1;
      dedup.seconds = OD.genSeconds(cut.length, S.tokPerObj, S.rate);
      dedup.stream = cut.map(function (d) { var q = d.b.map(function (v, i) { return Math.round(v / (i % 2 ? H : W) * 1000); }); return '{"bbox_2d": [' + q.join(', ') + '], "label": "' + d.c + '"}'; });
      out = cut;
    } else {
      dedup.below = above.length - above.filter(function (d) { return d.primary; }).length;
      out = above.filter(function (d) { return d.primary || d.s >= conf; });
      dedup.cap = S.queries || null;
    }
    res.dedup = dedup;
    res.out = out;
    // ---- stage 4: evaluation against the scene
    var m = OD.match(out.map(function (d) { return { b: d.b, s: d.s, c: d.c }; }), sc.objs, 0.5);
    res.match = m;
    res.found = m.tp.length; res.total = sc.objs.length; res.falseAlarms = m.fp.length;
    // ---- cost: sequential network steps to get the boxes
    res.steps = pid === 'gen' ? 1 + dedup.tokens : pid === 'twostage' ? 2 : 1;
    res.speed = S.speed;
    return res;
  };
  /** Index of the largest object whose class is not one of COCO's 80 (or -1). */
  OD.largestNovel = function (sc) { var best = -1, ba = 0; sc.objs.forEach(function (g, k) { if (OD.COCO.indexOf(g.cls) < 0 && OD.area(g.b) > ba) { ba = OD.area(g.b); best = k; } }); return best; };
  /** Every paradigm on one scene. */
  OD.simulateAll = function (sid, o) { return OD.PARADIGMS.map(function (p) { return OD.simulate(p.id, sid, o); }); };

  // ============================================================ DESIGNS: the six decisions per model
  /**
   * The six design decisions of Chapter 0, encoded per model. Each decision's options carry the paradigm
   * that introduced them (`p`), so a model's row reads as its lineage. Facts come from the fact blocks in
   * Chapters 14, 18–21, 24–26 (each row names its chapter).
   */
  OD.DECISIONS = [
    { k: 'cand', n: 1, name: 'Candidates', q: 'Where do predictions come from?', opts: {
      proposals: { t: 'anchors → proposals', p: 'twostage' }, anchors: { t: 'anchor boxes', p: 'anchor' }, cells: { t: 'grid cells', p: 'anchor' },
      points: { t: 'points', p: 'free' }, heatmap: { t: 'centre heat-map', p: 'free' }, queries: { t: 'learned queries', p: 'query' }, tqueries: { t: 'text-guided queries', p: 'open' }, tokens: { t: 'token budget', p: 'gen' } } },
    { k: 'assign', n: 2, name: 'Assignment', q: 'Who is responsible for which object?', opts: {
      iou: { t: 'IoU thresholds', p: 'twostage' }, cell: { t: 'responsible cell', p: 'anchor' }, shape: { t: 'shape ratio + 3 cells', p: 'anchor' }, lead: { t: 'lead-guided', p: 'anchor' },
      inbox: { t: 'points in box + ranges', p: 'free' }, gauss: { t: 'Gaussian at centre', p: 'free' }, simota: { t: 'SimOTA (dynamic k)', p: 'free' }, tal: { t: 'TAL top-k', p: 'free' },
      dual: { t: 'TAL one-to-many + one-to-one', p: 'e2e' }, hung: { t: 'Hungarian', p: 'query' }, hungtext: { t: 'Hungarian + region–text', p: 'open' }, taltext: { t: 'TAL + region–text', p: 'open' }, seq: { t: 'next-token loss (+ RL)', p: 'gen' } } },
    { k: 'box', n: 3, name: 'Box encoding', q: 'What is the box, numerically?', opts: {
      deltas: { t: 'deltas to anchor', p: 'twostage' }, offsets: { t: 'offsets to anchor', p: 'anchor' }, direct: { t: 'direct x, y, √w, √h', p: 'anchor' }, ltrb: { t: 'distances l, t, r, b', p: 'free' }, dfl: { t: 'distance distributions (DFL)', p: 'free' },
      size: { t: 'size + offset at peak', p: 'free' }, cxcywh: { t: 'cx, cy, w, h refined per layer', p: 'query' }, fdr: { t: 'fine-grained distributions (FDR)', p: 'query' }, tok: { t: 'coordinate tokens', p: 'gen' }, json: { t: 'numbers as text', p: 'gen' } } },
    { k: 'dup', n: 4, name: 'Duplicates', q: 'How are duplicates removed?', opts: {
      nms2: { t: 'NMS × 2', p: 'twostage' }, nms: { t: 'NMS', p: 'anchor' }, diounms: { t: 'DIoU-NMS', p: 'anchor' }, maxpool: { t: '3×3 max-pool peaks', p: 'free' }, opt: { t: 'NMS optional (o2o head)', p: 'e2e' }, none: { t: 'none (one-to-one)', p: 'e2e' }, set: { t: 'none (set loss)', p: 'query' }, text: { t: 'parse text', p: 'gen' } } },
    { k: 'feat', n: 5, name: 'Features', q: 'What features feed the head?', opts: {
      cnnfpn: { t: 'CNN + FPN', p: 'twostage' }, cnn: { t: 'CNN, multi-scale', p: 'anchor' }, csp: { t: 'CSP / ELAN + PAN', p: 'anchor' }, c2f: { t: 'C2f / C3k2 + PAN', p: 'free' }, attn: { t: 'CNN + attention blocks', p: 'free' },
      hybrid: { t: 'hybrid encoder (CNN + attention)', p: 'query' }, vfm: { t: 'foundation ViT (DINOv2/v3)', p: 'query' }, fusion: { t: 'image–text fusion', p: 'open' }, llm: { t: 'vision tower + LLM', p: 'gen' } } },
    { k: 'vocab', n: 6, name: 'Vocabulary', q: 'What can it name?', opts: {
      closed: { t: 'fixed classes', p: 'twostage' }, prompt: { t: 'text prompt', p: 'open' }, lang: { t: 'any text', p: 'gen' } } }
  ];
  OD.DESIGNS = [
    { id: 'fasterrcnn', name: 'Faster R-CNN', year: 2015, org: 'Microsoft Research', p: 'twostage', ch: '14_classic_detectors', d: { cand: 'proposals', assign: 'iou', box: 'deltas', dup: 'nms2', feat: 'cnnfpn', vocab: 'closed' }, pre: 'ImageNet', lic: 'BSD-3 / Apache-2.0', ap: 'R50-FPN 37.0', loss: 'softmax CE + smooth L1' },
    { id: 'yolov1', name: 'YOLOv1', year: 2016, org: 'U. Washington', p: 'anchor', ch: '24_yolo_v1_to_v3', d: { cand: 'cells', assign: 'cell', box: 'direct', dup: 'nms', feat: 'cnn', vocab: 'closed' }, pre: 'ImageNet', lic: 'Darknet', ap: 'VOC only', loss: 'sum of squared errors' },
    { id: 'ssd', name: 'SSD', year: 2016, org: 'UNC / Google', p: 'anchor', ch: '14_classic_detectors', d: { cand: 'anchors', assign: 'iou', box: 'offsets', dup: 'nms', feat: 'cnn', vocab: 'closed' }, pre: 'ImageNet', lic: 'BSD-3 (torchvision)', ap: 'SSD300 25.1', loss: 'softmax CE + smooth L1, 3:1 hard negatives' },
    { id: 'retinanet', name: 'RetinaNet', year: 2017, org: 'FAIR', p: 'anchor', ch: '14_classic_detectors', d: { cand: 'anchors', assign: 'iou', box: 'deltas', dup: 'nms', feat: 'cnnfpn', vocab: 'closed' }, pre: 'ImageNet', lic: 'Apache-2.0 / BSD-3', ap: 'R50-FPN v2 41.5', loss: 'focal + smooth L1 / GIoU' },
    { id: 'yolov3', name: 'YOLOv3', year: 2018, org: 'U. Washington', p: 'anchor', ch: '24_yolo_v1_to_v3', d: { cand: 'anchors', assign: 'cell', box: 'offsets', dup: 'nms', feat: 'cnn', vocab: 'closed' }, pre: 'ImageNet', lic: 'Darknet', ap: '33.0 (608, test-dev)', loss: 'BCE + SSE on offsets' },
    { id: 'fcos', name: 'FCOS', year: 2019, org: 'U. Adelaide', p: 'free', ch: '14_classic_detectors', d: { cand: 'points', assign: 'inbox', box: 'ltrb', dup: 'nms', feat: 'cnnfpn', vocab: 'closed' }, pre: 'ImageNet', lic: 'BSD', ap: 'R50-FPN 39.2', loss: 'focal + IoU + centre-ness' },
    { id: 'centernet', name: 'CenterNet', year: 2019, org: 'UT Austin', p: 'free', ch: '14_classic_detectors', d: { cand: 'heatmap', assign: 'gauss', box: 'size', dup: 'maxpool', feat: 'cnn', vocab: 'closed' }, pre: 'ImageNet', lic: 'MIT', ap: '28.1 (R18) – 45.1 (HG-104 MS)', loss: 'penalty-reduced focal + L1' },
    { id: 'yolov4', name: 'YOLOv4', year: 2020, org: 'Academia Sinica / AlexeyAB', p: 'anchor', ch: '25_yolo_v4_to_v7', d: { cand: 'anchors', assign: 'iou', box: 'offsets', dup: 'diounms', feat: 'csp', vocab: 'closed' }, pre: 'ImageNet', lic: 'Darknet', ap: '43.5 (test-dev)', loss: 'BCE + CIoU' },
    { id: 'yolov5', name: 'YOLOv5', year: 2020, org: 'Ultralytics', p: 'anchor', ch: '25_yolo_v4_to_v7', d: { cand: 'anchors', assign: 'shape', box: 'offsets', dup: 'nms', feat: 'csp', vocab: 'closed' }, pre: 'none (COCO from scratch)', lic: 'AGPL-3.0', ap: 'v5s 37.4', loss: 'BCE + CIoU' },
    { id: 'detr', name: 'DETR', year: 2020, org: 'Meta AI', p: 'query', ch: '18_detr_family', d: { cand: 'queries', assign: 'hung', box: 'cxcywh', dup: 'set', feat: 'hybrid', vocab: 'closed' }, pre: 'ImageNet', lic: 'Apache-2.0', ap: 'R50 42.0 (500 epochs)', loss: 'CE + L1 + GIoU' },
    { id: 'yolox', name: 'YOLOX', year: 2021, org: 'Megvii', p: 'free', ch: '25_yolo_v4_to_v7', d: { cand: 'points', assign: 'simota', box: 'ltrb', dup: 'nms', feat: 'csp', vocab: 'closed' }, pre: 'none', lic: 'Apache-2.0', ap: 'YOLOX-S 40.5', loss: 'BCE + IoU' },
    { id: 'yolov7', name: 'YOLOv7', year: 2022, org: 'Academia Sinica', p: 'anchor', ch: '25_yolo_v4_to_v7', d: { cand: 'anchors', assign: 'lead', box: 'offsets', dup: 'nms', feat: 'csp', vocab: 'closed' }, pre: 'none', lic: 'GPL-3.0', ap: '51.2', loss: 'BCE + CIoU' },
    { id: 'dino', name: 'DINO (DETR)', year: 2022, org: 'IDEA', p: 'query', ch: '18_detr_family', d: { cand: 'queries', assign: 'hung', box: 'cxcywh', dup: 'set', feat: 'hybrid', vocab: 'closed' }, pre: 'ImageNet / Objects365', lic: 'Apache-2.0', ap: 'Swin-L (O365) 63.2', loss: 'focal + L1 + GIoU, denoising groups' },
    { id: 'yolov8', name: 'YOLOv8', year: 2023, org: 'Ultralytics', p: 'free', ch: '26_yolo_v8_to_yolo26', d: { cand: 'points', assign: 'tal', box: 'dfl', dup: 'nms', feat: 'c2f', vocab: 'closed' }, pre: 'none (COCO from scratch)', lic: 'AGPL-3.0', ap: 'v8n 37.3 · 1.77 ms T4', loss: 'BCE + CIoU + DFL' },
    { id: 'rtdetr', name: 'RT-DETR', year: 2023, org: 'Baidu', p: 'query', ch: '19_realtime_detrs_and_vit', d: { cand: 'queries', assign: 'hung', box: 'cxcywh', dup: 'set', feat: 'hybrid', vocab: 'closed' }, pre: 'ImageNet (+ O365 variants)', lic: 'Apache-2.0', ap: 'R18 46.5 · 4.61 ms T4', loss: 'VFL + L1 + GIoU' },
    { id: 'gdino', name: 'Grounding DINO', year: 2023, org: 'IDEA', p: 'open', ch: '20_open_vocabulary', d: { cand: 'tqueries', assign: 'hungtext', box: 'cxcywh', dup: 'set', feat: 'fusion', vocab: 'prompt' }, pre: 'O365 + GoldG + Cap4M', lic: 'Apache-2.0', ap: 'T: 48.4 zero-shot', loss: 'contrastive region–token + L1 + GIoU' },
    { id: 'kosmos2', name: 'Kosmos-2', year: 2023, org: 'Microsoft', p: 'gen', ch: '21_llm_based_detection', d: { cand: 'tokens', assign: 'seq', box: 'tok', dup: 'text', feat: 'llm', vocab: 'lang' }, pre: 'GRIT grounded pairs', lic: 'MIT', ap: 'not reported as COCO AP', loss: 'next-token' },
    { id: 'yolov10', name: 'YOLOv10', year: 2024, org: 'Tsinghua', p: 'e2e', ch: '26_yolo_v8_to_yolo26', d: { cand: 'points', assign: 'dual', box: 'dfl', dup: 'none', feat: 'attn', vocab: 'closed' }, pre: 'none', lic: 'AGPL-3.0', ap: 'N 38.5 · 1.84 ms T4', loss: 'BCE + CIoU + DFL, two heads' },
    { id: 'yolo11', name: 'YOLO11', year: 2024, org: 'Ultralytics', p: 'free', ch: '26_yolo_v8_to_yolo26', d: { cand: 'points', assign: 'tal', box: 'dfl', dup: 'nms', feat: 'attn', vocab: 'closed' }, pre: 'none', lic: 'AGPL-3.0', ap: 'n 39.5 · 1.5 ms T4', loss: 'BCE + CIoU + DFL' },
    { id: 'yoloworld', name: 'YOLO-World', year: 2024, org: 'Tencent AI Lab', p: 'open', ch: '20_open_vocabulary', d: { cand: 'points', assign: 'taltext', box: 'dfl', dup: 'nms', feat: 'fusion', vocab: 'prompt' }, pre: 'O365 + GoldG + CC3M', lic: 'GPL-3.0 / AGPL-3.0', ap: 'v2-L 45.8 zero-shot', loss: 'region–text contrastive + CIoU + DFL' },
    { id: 'florence2', name: 'Florence-2', year: 2024, org: 'Microsoft', p: 'gen', ch: '21_llm_based_detection', d: { cand: 'tokens', assign: 'seq', box: 'tok', dup: 'text', feat: 'llm', vocab: 'lang' }, pre: 'FLD-5B', lic: 'MIT', ap: 'reported after fine-tuning', loss: 'next-token' },
    { id: 'dfine', name: 'D-FINE', year: 2024, org: 'USTC', p: 'query', ch: '19_realtime_detrs_and_vit', d: { cand: 'queries', assign: 'hung', box: 'fdr', dup: 'set', feat: 'hybrid', vocab: 'closed' }, pre: 'ImageNet (+ O365)', lic: 'Apache-2.0', ap: 'N 42.8 · 2.12 ms T4', loss: 'VFL + FGL + GIoU' },
    { id: 'rfdetr', name: 'RF-DETR', year: 2025, org: 'Roboflow', p: 'query', ch: '19_realtime_detrs_and_vit', d: { cand: 'queries', assign: 'hung', box: 'cxcywh', dup: 'set', feat: 'vfm', vocab: 'closed' }, pre: 'DINOv2 + Objects365', lic: 'Apache-2.0 (N–L)', ap: 'N 48.4 · 2.3 ms T4', loss: 'IoU-aware BCE + L1 + GIoU' },
    { id: 'deimv2', name: 'DEIMv2', year: 2025, org: 'Intellindust', p: 'query', ch: '19_realtime_detrs_and_vit', d: { cand: 'queries', assign: 'hung', box: 'fdr', dup: 'set', feat: 'vfm', vocab: 'closed' }, pre: 'DINOv3', lic: 'Apache-2.0', ap: 'see Atlas', loss: 'MAL + FGL + GIoU, dense O2O' },
    { id: 'qwen3vl', name: 'Qwen3-VL', year: 2025, org: 'Alibaba Qwen', p: 'gen', ch: '21_llm_based_detection', d: { cand: 'tokens', assign: 'seq', box: 'json', dup: 'text', feat: 'llm', vocab: 'lang' }, pre: 'web-scale multimodal', lic: 'Apache-2.0 (most sizes)', ap: 'ODinW-13 48.6 (235B)', loss: 'next-token' },
    { id: 'rexomni', name: 'Rex-Omni', year: 2025, org: 'IDEA', p: 'gen', ch: '21_llm_based_detection', d: { cand: 'tokens', assign: 'seq', box: 'tok', dup: 'text', feat: 'llm', vocab: 'lang' }, pre: 'Qwen2.5-VL + 22 M grounding samples', lic: 'see repository', ap: 'F1, not AP', loss: 'next-token, then GRPO' },
    { id: 'yolo26', name: 'YOLO26', year: 2026, org: 'Ultralytics', p: 'e2e', ch: '26_yolo_v8_to_yolo26', d: { cand: 'points', assign: 'dual', box: 'ltrb', dup: 'opt', feat: 'attn', vocab: 'closed' }, pre: 'Objects365v1 then COCO', lic: 'AGPL-3.0 / Enterprise', ap: 'n 40.9 (o2o 40.1) · 1.7 ms T4', loss: 'BCE + CIoU + L1, STAL, ProgLoss' }
  ];
  OD.D = {}; OD.DESIGNS.forEach(function (m) { OD.D[m.id] = m; });
  /** One representative design per paradigm: the row the comparator's decision table shows. */
  OD.REP = { twostage: 'fasterrcnn', anchor: 'yolov5', free: 'yolov8', e2e: 'yolo26', query: 'rtdetr', open: 'gdino', gen: 'qwen3vl' };
  OD.optionOf = function (decisionKey, optKey) { var dk = OD.DECISIONS.filter(function (x) { return x.k === decisionKey; })[0]; return dk && dk.opts[optKey]; };
  /** Field-by-field comparison of two designs. Returns {rows, differ: number of the six decisions that differ}. */
  OD.diff = function (a, b) {
    var A = OD.D[a], B = OD.D[b], rows = [], differ = 0;
    OD.DECISIONS.forEach(function (dk) {
      var oa = dk.opts[A.d[dk.k]], ob = dk.opts[B.d[dk.k]], same = A.d[dk.k] === B.d[dk.k];
      if (!same) differ++;
      rows.push({ k: dk.k, n: dk.n, label: dk.name, q: dk.q, a: oa, b: ob, same: same, decision: true });
    });
    [['p', 'Paradigm'], ['loss', 'Losses'], ['pre', 'Pre-training'], ['lic', 'License'], ['ap', 'COCO AP (as reported)'], ['year', 'Year'], ['org', 'Organisation']].forEach(function (f) {
      var va = f[0] === 'p' ? OD.P[A.p].name : A[f[0]], vb = f[0] === 'p' ? OD.P[B.p].name : B[f[0]];
      rows.push({ k: f[0], label: f[1], a: { t: String(va) }, b: { t: String(vb) }, same: String(va) === String(vb), decision: false });
    });
    return { rows: rows, differ: differ, A: A, B: B };
  };

  // ------------------------------------------------------------ export
  if (typeof module === 'object' && module.exports) module.exports = OD;
  else root.OD = OD;
})(typeof window !== 'undefined' ? window : this);
