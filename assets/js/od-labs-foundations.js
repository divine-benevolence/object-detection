/* ==========================================================================
   Object Detection — foundation labs (Part I)
   iou        the IoU family on two draggable boxes            (Ch 3)
   grid       which grid points can see an object             (Ch 4, 41)
   assign     six assignment rules, side by side              (Ch 5)
   focal      focal loss and where the loss comes from        (Ch 6)
   dfl        distribution focal loss over 16 bins            (Ch 6, 30)
   nms        NMS step by step: greedy, Soft, DIoU            (Ch 7)
   map        a PR curve and AP three ways                    (Ch 8)
   letterbox  resize + pad, and the inverse mapping           (Ch 10, 28)
   tokens     boxes as text: six encodings and their cost     (Ch 21)
   ========================================================================== */
(function () {
  'use strict';
  var K = window.ODK, OD = window.OD;
  if (!K || !OD) return;
  var esc = K.esc, r2 = K.r2, f2 = function (v) { return (Math.round(v * 1000) / 1000).toFixed(3); };

  // ------------------------------------------------------------ shared: draggable boxes
  /** Boxes live in lab state as "x1,y1,x2,y2" strings so a link can carry them. */
  function bx(s) { return String(s).split(',').map(Number); }
  function bs(b) { return b.map(function (v) { return Math.round(v); }).join(','); }
  /**
   * Make boxes in an <svg data-drag> draggable (move by the body, resize by the bottom-right corner).
   * o.boxes(st) → [{k: state key, b: box}] ; o.W, o.H: the domain; o.min: smallest side.
   */
  function draggable(ctx, o) {
    var view = ctx.view, d = null;
    function at(e, r, vb) { return { x: vb.x + (e.clientX - r.left) * vb.width / r.width, y: vb.y + (e.clientY - r.top) * vb.height / r.height, k: vb.width / r.width }; }
    function hit(p, list) {
      var tol = 11 * p.k;
      for (var i = list.length - 1; i >= 0; i--) { var b = list[i].b; if (Math.abs(p.x - b[2]) < tol && Math.abs(p.y - b[3]) < tol) return { i: i, mode: 'size' }; }
      for (var j = list.length - 1; j >= 0; j--) { var q = list[j].b; if (p.x > q[0] - tol / 2 && p.x < q[2] + tol / 2 && p.y > q[1] - tol / 2 && p.y < q[3] + tol / 2) return { i: j, mode: 'move' }; }
      return null;
    }
    view.addEventListener('pointerdown', function (e) {
      var svg = e.target.closest && e.target.closest('svg[data-drag]'); if (!svg) return;
      var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, p = at(e, r, vb), list = o.boxes(ctx.state), h = hit(p, list);
      if (!h) return;
      d = { k: list[h.i].k, mode: h.mode, b0: list[h.i].b.slice(), p0: p, r: r, vb: vb };
      try { view.setPointerCapture(e.pointerId); } catch (x) { /* older browsers */ }
      e.preventDefault();
    });
    view.addEventListener('pointermove', function (e) {
      if (!d) {
        var svg = e.target.closest && e.target.closest('svg[data-drag]'); if (!svg) return;
        var h = hit(at(e, svg.getBoundingClientRect(), svg.viewBox.baseVal), o.boxes(ctx.state));
        svg.style.cursor = h ? (h.mode === 'size' ? 'nwse-resize' : 'move') : 'default';
        return;
      }
      var p = at(e, d.r, d.vb), dx = p.x - d.p0.x, dy = p.y - d.p0.y, b = d.b0.slice(), mn = o.min || 4;
      if (d.mode === 'move') { var w = b[2] - b[0], hh = b[3] - b[1]; b[0] = OD.clamp(b[0] + dx, 0, o.W - w); b[1] = OD.clamp(b[1] + dy, 0, o.H - hh); b[2] = b[0] + w; b[3] = b[1] + hh; }
      else { b[2] = OD.clamp(b[2] + dx, b[0] + mn, o.W); b[3] = OD.clamp(b[3] + dy, b[1] + mn, o.H); }
      var patch = {}; patch[d.k] = bs(b); ctx.set(patch);
    });
    var end = function () { d = null; };
    view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
  }
  function handle(b, k, cls) { var s = 4.5 * k; return K.rect(b[2] - s, b[3] - s, 2 * s, 2 * s, cls || 'k-ink', ' rx="' + r2(1.5 * k) + '"'); }
  function label(x, y, t, k, cls, anchor) { return K.text(x, y, t, (cls || 'k-ink2') + ' k-halo', anchor, ' font-size="' + r2(10.5 * k) + '" font-family="var(--f-mono)"'); }
  function frame(W, H, k) { return K.rect(0.5, 0.5, W - 1, H - 1, 'k-sunk', ' rx="' + r2(6 * k) + '"'); }

  // ============================================================ LAB: iou
  var IOU_ROWS = [['iou', 'IoU', 'overlap / union'], ['giou', 'GIoU', '− empty part of C'], ['diou', 'DIoU', '− centre distance²'], ['ciou', 'CIoU', '− aspect-ratio term'], ['eiou', 'EIoU', '− width and height gaps'], ['nwd', 'NWD', 'Gaussian distance (C = 12.8)']];
  K.lab('iou', {
    title: 'The IoU family on two boxes',
    file: 'iou-family',
    state: { g: '80,70,220,200', p: '170,120,330,240' },
    note: 'Drag a box to move it; drag its corner square to resize. Dashed grey = ground truth, coloured = prediction, thin dashed frame = the smallest enclosing box C.',
    tries: [
      { t: 'Pull them apart: IoU stops at 0', s: { g: '50,90,150,210', p: '260,100,370,230' } },
      { t: 'Same centre, different shape', s: { g: '140,60,260,240', p: '110,110,290,190' } },
      { t: 'Tiny boxes, 4 px apart', s: { g: '200,140,212,152', p: '204,144,216,156' } },
      { t: 'One box inside the other', s: { g: '100,60,340,250', p: '170,110,260,190' } }
    ],
    init: function (st, ctx) { draggable(ctx, { W: 440, H: 300, min: 6, boxes: function (s) { return [{ k: 'g', b: bx(s.g) }, { k: 'p', b: bx(s.p) }]; } }); },
    render: function (st, ctx) {
      var g = bx(st.g), p = bx(st.p), m = OD.ious(p, g), W = ctx.W(300, 900), two = W >= 600, cw = two ? W * 0.56 : W, k = 440 / cw;
      var ix = [Math.max(g[0], p[0]), Math.max(g[1], p[1]), Math.min(g[2], p[2]), Math.min(g[3], p[3])], cg = OD.center(g), cp = OD.center(p);
      var s = frame(440, 300, k);
      s += K.rect(m.enc[0], m.enc[1], m.enc[2] - m.enc[0], m.enc[3] - m.enc[1], 'k-ax', ' stroke-dasharray="' + r2(3 * k) + ' ' + r2(3 * k) + '"' + K.sw(1 * k));
      s += label(m.enc[0] + 3 * k, m.enc[3] - 4 * k, 'C', k, 'k-ink3');
      if (ix[2] > ix[0] && ix[3] > ix[1]) s += K.rect(ix[0], ix[1], ix[2] - ix[0], ix[3] - ix[1], 'fac', ' fill-opacity=".2"');
      s += K.gt(g, 1.6 * k) + '<g class="pk p-free">' + K.box(p, { w: 2.2 * k, style: 'full' }) + '</g>';
      s += K.line(cg[0], cg[1], cp[0], cp[1], 'si3', K.sw(1.1 * k) + ' stroke-dasharray="' + r2(2 * k) + ' ' + r2(3 * k) + '"') + K.circle(cg[0], cg[1], 2.4 * k, 'k-ink3') + K.circle(cp[0], cp[1], 2.4 * k, 'k-ink3');
      s += handle(g, k, 'k-ink3') + '<g class="pk p-free">' + handle(p, k, 'pk-f') + '</g>';
      s += label(g[0] + 3 * k, g[1] + 13 * k, 'ground truth', k) + label(p[0] + 3 * k, p[1] + 13 * k, 'prediction', k, 'k-ink');
      var canvas = '<svg viewBox="0 0 440 300" data-drag role="img" aria-label="Two boxes" xmlns="http://www.w3.org/2000/svg">' + s + '</svg>';
      // bars on a −1…1 axis
      var bw = two ? W - cw - 16 : W, rowH = 34, top = 18, bh = top + rowH * IOU_ROWS.length + 26, L = 84, R = 44, x = K.lin(-1, 1, L, bw - R), b = '';
      [-1, -0.5, 0, 0.5, 1].forEach(function (v) { b += K.line(x(v), top - 6, x(v), bh - 22, v === 0 ? 'k-ax' : 'k-gr') + K.text(x(v), bh - 8, v === 0 ? '0' : String(v), 'k-lab', 'middle'); });
      IOU_ROWS.forEach(function (r, i) {
        var v = m[r[0]], y = top + i * rowH, x0 = x(0), x1 = x(v);
        b += K.text(L - 8, y + 12, r[1], 'k-tit', 'end') + K.text(L - 8, y + 24, r[2].length > 14 && bw < 330 ? '' : r[2], 'k-lab', 'end', ' font-size="8.5"');
        b += K.rect(Math.min(x0, x1), y + 3, Math.abs(x1 - x0), 14, 'fac', ' rx="2"' + (i ? ' fill-opacity=".7"' : ''));
        b += K.text(v >= 0 ? x1 + 5 : x1 - 5, y + 14, f2(v), 'k-ink', v >= 0 ? 'start' : 'end', ' font-size="10.5" font-family="var(--f-mono)"');
      });
      var bars = K.svg(bw, bh, b);
      var html = two ? '<div class="two" style="grid-template-columns:' + r2(cw) + 'px 1fr">' + '<div>' + canvas + '</div><div><p class="vcap">Each overlap measure, −1 to 1</p>' + bars + '</div></div>' : canvas + '<p class="vcap">Each overlap measure, −1 to 1</p>' + bars;
      var note;
      if (m.iou < 1e-9) note = '<b>IoU is 0 and its gradient is 0:</b> it cannot tell a near miss from a far one. GIoU (' + f2(m.giou) + ') and DIoU (' + f2(m.diou) + ') keep falling as the boxes separate, so a loss built on them still says which way to move.';
      else if (Math.hypot(cg[0] - cp[0], cg[1] - cp[1]) < 3 && Math.abs((g[2] - g[0]) / (g[3] - g[1]) - (p[2] - p[0]) / (p[3] - p[1])) > 0.3) note = '<b>Same centre, wrong shape:</b> DIoU’s distance term is 0, so DIoU = IoU. CIoU adds the aspect-ratio penalty v = ' + f2(m.v) + ', which is why YOLO losses use CIoU.';
      else if (OD.area(g) < 1024) note = '<b>Small objects:</b> a few pixels of error is a large share of the box, so IoU drops to ' + f2(m.iou) + '. NWD (' + f2(m.nwd) + ') measures the distance in pixels instead of in overlap, and degrades gently.';
      else note = '<b>IoU ' + f2(m.iou) + '</b> = intersection ' + OD.fmt(Math.round(m.inter)) + ' px² / union ' + OD.fmt(Math.round(m.union)) + ' px². COCO counts a detection as correct at IoU ≥ 0.5 (AP50) and averages over 0.50 … 0.95 for AP.';
      return { html: html, note: note, read: [['IoU', f2(m.iou), 'acc'], ['GIoU', f2(m.giou)], ['DIoU', f2(m.diou)], ['CIoU', f2(m.ciou)], ['NWD', f2(m.nwd)], ['loss 1 − CIoU', f2(1 - m.ciou)]] };
    }
  });

  // ============================================================ LAB: grid
  var GRID_RULES = [['inside', 'centre inside the box (FCOS, TAL)'], ['radius', 'inside or 2.5 strides from the centre (SimOTA)'], ['v5', 'centre cell + 2 neighbours (YOLOv5)']];
  K.lab('grid', {
    title: 'Which grid points can see this object?',
    file: 'grid-candidates',
    state: { b: '150,96,230,160' },
    controls: [
      { k: 'stride', t: 'seg', l: 'Stride', v: '16', o: [['8', '8 (P3)'], ['16', '16 (P4)'], ['32', '32 (P5)']] },
      { k: 'rule', t: 'select', l: 'Candidate rule', v: 'inside', o: GRID_RULES },
      { k: 'stal', t: 'check', l: 'STAL: widen boxes under 16 px (YOLO26)', v: false }
    ],
    note: 'Drag the box, or drag its corner to resize. Filled dots are the points allowed to predict this object; the colour is the paradigm whose rule it is.',
    tries: [
      { t: 'A 20-px object at stride 32', s: { b: '150,100,170,120', stride: '32', rule: 'inside' } },
      { t: 'SimOTA’s radius rescues it', s: { b: '150,100,170,120', stride: '32', rule: 'radius' } },
      { t: 'YOLOv5: always three cells', s: { b: '120,60,260,200', stride: '16', rule: 'v5' } },
      { t: 'A 6-px object at stride 8', s: { b: '181,117,187,123', stride: '8', rule: 'inside', stal: false } },
      { t: 'The same object with STAL', s: { b: '181,117,187,123', stride: '8', rule: 'inside', stal: true } }
    ],
    init: function (st, ctx) { draggable(ctx, { W: 384, H: 256, min: 4, boxes: function (s) { return [{ k: 'b', b: bx(s.b) }]; } }); },
    render: function (st, ctx) {
      var b = bx(st.b), sd = +st.stride, rule = st.rule, W = ctx.W(300, 760), k = 384 / W;
      var pid = st.stal ? 'e2e' : rule === 'v5' ? 'anchor' : 'free';
      var c = OD.candidates(b, sd, rule, 384, 256, { stal: st.stal }), s = frame(384, 256, k);
      for (var x = sd; x < 384; x += sd) s += K.line(x, 0, x, 256, 'k-gr', K.sw(0.6 * k));
      for (var y = sd; y < 256; y += sd) s += K.line(0, y, 384, y, 'k-gr', K.sw(0.6 * k));
      OD.gridPoints(384, 256, sd).forEach(function (p) { s += K.circle(p.x, p.y, Math.max(1, 1.3 * k * Math.min(1.6, sd / 12)), 'dot-c'); });
      var g = '<g class="' + K.pk(pid) + '">';
      if (st.stal) { var cc = OD.cxcywh(b), wb = OD.xyxy([cc[0], cc[1], Math.max(16, cc[2]), Math.max(16, cc[3])]); if (wb[2] - wb[0] > cc[2] || wb[3] - wb[1] > cc[3]) g += K.box(wb, { w: 1.2 * k, dash: r2(3 * k) + ' ' + r2(2 * k) }) + label(wb[2] + 3 * k, wb[1] + 9 * k, 'STAL 16 px', k, 'k-ink2'); }
      if (rule === 'radius') { var ct = OD.center(b), rr = 2.5 * sd; g += K.box([ct[0] - rr, ct[1] - rr, ct[0] + rr, ct[1] + rr], { w: 1 * k, dash: r2(4 * k) + ' ' + r2(3 * k), op: 0.8 }); }
      if (rule === 'v5') { var cv = OD.center(b); g += K.rect(Math.floor(cv[0] / sd) * sd, Math.floor(cv[1] / sd) * sd, sd, sd, 'pk-soft'); }
      c.forEach(function (p) { g += K.circle(p.x, p.y, 3.6 * k, 'pk-f'); });
      g += '</g>';
      s += g + K.gt(b, 1.6 * k) + handle(b, k, 'k-ink3');
      var w0 = b[2] - b[0], h0 = b[3] - b[1], n = c.length;
      if (!n) s += label(b[0], b[3] + 14 * k, '✕ no candidate point: this object cannot be learned at stride ' + sd, k, 'k-ink');
      var html = '<svg viewBox="0 0 384 256" data-drag role="img" aria-label="Grid points and an object" xmlns="http://www.w3.org/2000/svg">' + s + '</svg>';
      var note = n ? '<b>' + n + ' candidate point' + (n === 1 ? '' : 's') + '</b> at stride ' + sd + '. ' + (rule === 'inside' ? 'TAL then keeps the 10 best-aligned candidates (score<sup>0.5</sup> · IoU<sup>6</sup>) as positives; a one-to-one head keeps 1.' : rule === 'radius' ? 'SimOTA also admits points within 2.5 strides of the centre, then picks a dynamic k by cost.' : 'YOLOv5 uses the cell containing the centre plus the two nearest neighbours, at each anchor whose shape ratio fits.')
        : '<b>Zero candidates.</b> The object falls between grid centres, so no point is ever trained to find it. Fixes: a finer stride (a P2 head), a centre radius (SimOTA), or a minimum box size in assignment (STAL).';
      return { html: html, note: note, read: [['object (px)', Math.round(w0) + ' × ' + Math.round(h0)], ['COCO size', OD.cocoSize(b)], ['grid', Math.ceil(384 / sd) + ' × ' + Math.ceil(256 / sd)], ['candidates', String(n), n ? 'good' : 'bad'], ['points at 640², P3–P5', OD.fmt(OD.gridCount(640, 640, [8, 16, 32]))]] };
    }
  });

  // ============================================================ LAB: assign
  var ARULES = [
    { r: 'maxiou', p: 'twostage', t: 'Max IoU ≥ 0.5', m: 'Faster R-CNN, RetinaNet', o2o: false },
    { r: 'atss', p: 'free', t: 'ATSS (mean + std)', m: 'ATSS, PP-YOLOE early', o2o: false },
    { r: 'simota', p: 'free', t: 'SimOTA (dynamic k)', m: 'YOLOX', o2o: false },
    { r: 'tal', p: 'free', t: 'TAL top-10', m: 'TOOD, YOLOv8, YOLO11', o2o: false },
    { r: 'tal1', p: 'e2e', t: 'TAL top-1 (one-to-one)', m: 'YOLOv10, YOLO26 inference head', o2o: true },
    { r: 'hungarian', p: 'query', t: 'Hungarian', m: 'DETR, RT-DETR, D-FINE', o2o: true }
  ];
  function assignScene(gap, small, seed) {
    var W = 320, H = 224, A = [56, 34, 136, 200], B = [56 + gap, 40, 136 + gap, 206], C = [244, 140, 244 + small, 140 + small], gts = [A, B, C];
    var R = OD.rng(seed || 7), pts = [];
    [8, 16, 32].forEach(function (s) {
      OD.gridPoints(W, H, s).forEach(function (pt) {
        var best = 0, bd = 1e9;
        gts.forEach(function (g, k) { var c = OD.center(g), w = g[2] - g[0], h = g[3] - g[1], d = Math.hypot((pt.x - c[0]) / w, (pt.y - c[1]) / h); if (d < bd) { bd = d; best = k; } });
        var g = gts[best], c = OD.center(g), side = Math.sqrt(OD.area(g)), fit = Math.exp(-Math.pow(Math.log(side / (5 * s)), 2) / 1.4), q = Math.exp(-bd * bd / 0.16) * fit;
        var sh = 1 - q, j = function (a) { return (R() * 2 - 1) * a; }, w = g[2] - g[0], h = g[3] - g[1];
        var dx = (pt.x - c[0]) * 0.6 * sh, dy = (pt.y - c[1]) * 0.6 * sh;
        pt.b = [g[0] + dx + j(0.08 * w * sh), g[1] + dy + j(0.08 * h * sh), g[2] + dx + j(0.08 * w * sh), g[3] + dy + j(0.08 * h * sh)];
        pt.p = OD.clamp(0.02 + 0.92 * q * (0.85 + 0.15 * R()), 0.005, 0.99);
        pts.push(pt);
      });
    });
    return { W: W, H: H, gts: gts, pts: pts };
  }
  K.lab('assign', {
    title: 'Six assignment rules on the same three objects',
    wide: true,
    file: 'assignment-rules',
    controls: [
      { k: 'gap', t: 'range', l: 'Offset between the two people', v: 46, min: 10, max: 110, step: 2, f: function (v) { return v + ' px'; } },
      { k: 'small', t: 'range', l: 'Side of the small object', v: 18, min: 6, max: 48, step: 1, f: function (v) { return v + ' px'; } },
      { k: 'stal', t: 'check', l: 'STAL for the TAL rules (16-px floor)', v: false }
    ],
    tries: [
      { t: 'Heavy overlap', s: { gap: 20 } },
      { t: 'A 7-px object', s: { small: 7 } },
      { t: 'STAL gives it a point', s: { small: 7, stal: true } }
    ],
    render: function (st, ctx) {
      var sc = ctx.memo(st.gap + '|' + st.small, function () { return assignScene(+st.gap, +st.small); });
      var W = ctx.W(300, 1400), nc = W >= 980 ? 3 : W >= 520 ? 2 : 1, pw = (W - (nc - 1) * 11) / nc - 2, k = sc.W / pw, fs = 10 * k;
      var rows = [];
      var html = '<div class="cmp cols-' + nc + '">' + ARULES.map(function (A) {
        var res = OD.assign(A.r, sc.pts, sc.gts, { stal: st.stal, norm: 320 }), counts = res.pos.map(function (l) { return l.length; });
        rows.push([A.r, A.p].concat(counts));
        var s = frame(sc.W, sc.H, k), g = '<g class="' + K.pk(A.p) + '">';
        sc.gts.forEach(function (b, i) { s += K.gt(b, 1.4 * k) + label(b[0] + 2 * k, b[1] - 3 * k, 'ABC'[i], k, 'k-ink2'); });
        res.pos.forEach(function (list, gi) {
          var c = OD.center(sc.gts[gi]);
          list.forEach(function (pi) { var p = sc.pts[pi]; g += K.line(p.x, p.y, c[0], c[1], 'pk-s', K.sw(0.8 * k) + ' stroke-opacity=".45"') + K.circle(p.x, p.y, (p.s === 8 ? 2.2 : p.s === 16 ? 3.2 : 4.4) * k, 'pk-f'); });
        });
        g += '</g>';
        sc.gts.forEach(function (b, i) { if (!counts[i]) s += label(b[0], b[3] + 12 * k, '✕ no positive', k, 'k-ink'); });
        var svg = '<svg viewBox="0 0 ' + sc.W + ' ' + sc.H + '" role="img" aria-label="' + esc(A.t) + '" xmlns="http://www.w3.org/2000/svg">' + s + g + '</svg>';
        return '<div class="cmp-p p-' + A.p + '"><div class="cmp-h"><span class="cmp-g"></span><span class="cmp-n">' + esc(A.t) + '<small>' + esc(A.m) + '</small></span><span class="cmp-no">' + (A.o2o ? '1 : 1' : '1 : many') + '</span></div><div class="cmp-fig">' + svg + '</div>' +
          '<div class="cmp-out">' + counts.map(function (n, i) { return '<span class="' + (n ? '' : 'miss') + '">' + 'ABC'[i] + ' <b>' + n + '</b></span>'; }).join('') + '<span>positives</span></div></div>';
      }).join('') + '</div>';
      html += '<p class="vcap">Dot size = stride (8, 16, 32). A spoke joins each positive point to the object it must predict.</p>';
      var note = '<b>One-to-many rules</b> (the first four) make several points responsible for every object, so at inference several of them fire on it and NMS has to remove the extras. <b>One-to-one rules</b> (TAL top-1, Hungarian) make exactly one responsible, so the head learns to fire once and needs no NMS. That single choice is the line between the anchor-free and the NMS-free columns of the comparator.';
      return { html: html, note: note, csv: [['rule', 'paradigm', 'A', 'B', 'C']].concat(rows) };
    }
  });

  // ============================================================ LAB: focal
  K.lab('focal', {
    title: 'Focal loss: who contributes the loss?',
    file: 'focal-loss',
    controls: [
      { k: 'gamma', t: 'range', l: 'Focusing γ', v: 2, min: 0, max: 5, step: 0.5, f: function (v) { return v.toFixed(1); } },
      { k: 'alpha', t: 'range', l: 'Balance α (positives)', v: 0.25, min: 0.05, max: 0.95, step: 0.05, f: function (v) { return v.toFixed(2); } },
      { k: 'nneg', t: 'seg', l: 'Easy negatives per image', v: '100000', o: [['1000', '1k'], ['10000', '10k'], ['100000', '100k']] },
      { k: 'pneg', t: 'range', l: 'Their predicted p (object)', v: 0.01, min: 0.002, max: 0.2, step: 0.002, f: function (v) { return v.toFixed(3); } }
    ],
    tries: [
      { t: 'Plain cross-entropy', s: { gamma: 0, alpha: 0.5 } },
      { t: 'RetinaNet: γ = 2, α = 0.25', s: { gamma: 2, alpha: 0.25 } },
      { t: 'γ = 5: almost only hard examples', s: { gamma: 5 } }
    ],
    render: function (st, ctx) {
      var W = ctx.W(300, 760), H = 230, m = { l: 44, r: 14, t: 14, b: 32 }, x = K.lin(0, 1, m.l, W - m.r), y = K.lin(0, 4, H - m.b, m.t), s = '';
      s += K.rect(x(0.6), m.t, x(1) - x(0.6), H - m.b - m.t, 'k-sunk');
      s += K.text(x(0.8), m.t + 12, 'well classified', 'k-lab', 'middle');
      s += K.axes({ x: x, y: y, w: W, h: H, m: m, xt: [0, 0.2, 0.4, 0.6, 0.8, 1], yt: [0, 1, 2, 3, 4], xf: function (v) { return v.toFixed(1); }, xl: 'p_t (probability of the true class)', yl: 'loss' });
      var gs = [0, 0.5, 1, 2, 5], sel = +st.gamma;
      if (gs.indexOf(sel) < 0) { gs.push(sel); gs.sort(function (a, b) { return a - b; }); }
      gs.forEach(function (gm, gi) {
        var pts = []; for (var i = 1; i <= 120; i++) { var pt = i / 120 * 0.995 + 0.004, l = OD.focal(pt, 1, null, gm); pts.push([x(pt), y(Math.min(4, l))]); }
        var on = gm === sel; s += K.path(pts, 'ln ' + (on ? 'sa bold' : 'si4 thin'));
        // direct label where the curve crosses loss = 0.5 (bisection: the loss falls as p_t rises)
        var lo = 0.001, hi = 0.999; for (var it = 0; it < 40; it++) { var mid = (lo + hi) / 2; if (OD.focal(mid, 1, null, gm) > 0.5) lo = mid; else hi = mid; }
        s += K.circle(x(lo), y(0.5), on ? 3.5 : 2.2, on ? 'fac' : 'k-ink4');
        s += K.text(x(lo) + 4, y(0.5) + (gi % 2 ? 14 : -6), 'γ ' + gm + (gm === 0 ? ' (CE)' : ''), on ? 'k-ink' : 'k-lab', null, on ? ' font-weight="600" font-size="11"' : '');
      });
      var chart = K.svg(W, H, s);
      // share of total loss: 10 positives at p = 0.6 vs n easy negatives
      var nPos = 10, nNeg = +st.nneg, ce = OD.focalBalance(nPos, 0.6, nNeg, st.pneg, null, 0), fl = OD.focalBalance(nPos, 0.6, nNeg, st.pneg, st.alpha, sel);
      var bw = W, bh = 112, L = 112, bx2 = K.lin(0, 1, L, bw - 14), b = '';
      [['Cross-entropy', ce], ['Focal (γ ' + sel + ', α ' + (+st.alpha).toFixed(2) + ')', fl]].forEach(function (r, i) {
        var yy = 6 + i * 44, neg = r[1].negShare, xs = bx2(1 - neg);
        b += K.text(L - 8, yy + 14, r[0], 'k-txt', 'end');
        if (1 - neg > 0.004) b += K.rect(bx2(0), yy + 2, Math.max(1.5, xs - bx2(0) - 1), 18, 'f1', ' rx="2"');
        if (neg > 0.004) b += K.rect(xs + 1, yy + 2, Math.max(1.5, bx2(1) - xs - 1), 18, 'f2', ' rx="2"');
        b += K.rect(L, yy + 26, 8, 8, 'f1', ' rx="1"') + K.text(L + 12, yy + 34, 'positives ' + (100 * (1 - neg)).toFixed(1) + '%', 'k-lab');
        b += K.rect(L + 130, yy + 26, 8, 8, 'f2', ' rx="1"') + K.text(L + 142, yy + 34, 'easy negatives ' + (100 * neg).toFixed(1) + '%', 'k-lab');
      });
      b += K.text(L, bh - 6, 'Share of the total loss: 10 positives at p = 0.6 vs ' + OD.fmt(nNeg) + ' easy negatives', 'k-lab');
      var html = '<p class="vcap">Loss per example vs confidence</p>' + chart + '<p class="vcap">Where the loss comes from</p>' + K.svg(bw, bh, b);
      var ratio = OD.focal(st.pneg, 0, null, 0) / Math.max(1e-12, OD.focal(st.pneg, 0, st.alpha, sel));
      var note = '<b>' + Math.round(ce.negShare * 100) + '% of plain cross-entropy comes from easy background</b> — ' + OD.fmt(nNeg) + ' locations the model already gets right. The (1 − p<sub>t</sub>)<sup>γ</sup> factor scales each easy negative down ' + OD.fmt(Math.round(ratio)) + '×, so with focal loss easy negatives give ' + Math.round(fl.negShare * 100) + '% and the hard examples drive training. This is why one-stage dense detectors could match two-stage ones (RetinaNet, 2017).';
      return { html: html, note: note, read: [['negatives’ share, CE', Math.round(ce.negShare * 100) + '%'], ['negatives’ share, focal', Math.round(fl.negShare * 100) + '%', 'acc'], ['down-weighting of one easy negative', OD.fmt(Math.round(ratio)) + '×']] };
    }
  });

  // ============================================================ LAB: dfl
  K.lab('dfl', {
    title: 'Distribution focal loss: a box edge as 16 probabilities',
    file: 'dfl',
    controls: [
      { k: 'y', t: 'range', l: 'True distance to the edge (strides)', v: 6.3, min: 0, max: 14.9, step: 0.1, f: function (v) { return v.toFixed(1); } },
      { k: 'mu', t: 'range', l: 'Predicted peak', v: 5.4, min: 0, max: 15, step: 0.1, f: function (v) { return v.toFixed(1); } },
      { k: 'sig', t: 'range', l: 'Spread (uncertainty)', v: 0.8, min: 0.25, max: 4, step: 0.05, f: function (v) { return v.toFixed(2); } },
      { k: 'bi', t: 'check', l: 'Ambiguous edge (second peak)', v: false }
    ],
    tries: [
      { t: 'Confident and right', s: { y: 6.3, mu: 6.3, sig: 0.5 } },
      { t: 'Unsure: a blurry edge', s: { y: 6.3, mu: 6.3, sig: 2.5 } },
      { t: 'Occluded: two plausible edges', s: { y: 6.3, mu: 5.8, sig: 0.6, bi: true } }
    ],
    render: function (st, ctx) {
      var R = 16, z = [], i;
      for (i = 0; i < R; i++) { var a = -Math.pow(i - st.mu, 2) / (2 * st.sig * st.sig); if (st.bi) a = Math.log(Math.exp(a) + 0.8 * Math.exp(-Math.pow(i - (st.mu + 4.5), 2) / (2 * st.sig * st.sig)) + 1e-12); z.push(a); }
      var P = OD.softmax(z), t = OD.dflTarget(+st.y, R), E = OD.expectation(P), loss = OD.dfl(P, +st.y), ent = OD.entropy(P);
      var W = ctx.W(300, 760), H = 220, m = { l: 40, r: 12, t: 22, b: 34 }, x = K.lin(-0.5, R - 0.5, m.l, W - m.r), yv = K.lin(0, 1, H - m.b, m.t), s = '', bw = (x(1) - x(0)) * 0.7;
      s += K.axes({ x: x, y: yv, w: W, h: H, m: m, xt: [0, 2, 4, 6, 8, 10, 12, 14], yt: [0, 0.25, 0.5, 0.75, 1], yf: function (v) { return v.toFixed(2); }, xl: 'distance to the edge, in strides (bins 0 … 15)', yl: 'probability' });
      for (i = 0; i < R; i++) {
        s += K.rect(x(i) - bw / 2, yv(P[i]), bw, yv(0) - yv(P[i]), 'fac', ' rx="2" fill-opacity=".8"');
        if (t[i] > 0) s += K.rect(x(i) - bw / 2 - 2, yv(t[i]), bw + 4, yv(0) - yv(t[i]), 'fn0 si', ' stroke-dasharray="3 2" stroke-width="1.4"');
      }
      s += K.line(x(+st.y), m.t - 8, x(+st.y), yv(0), 'si', ' stroke-dasharray="4 3"') + K.text(x(+st.y), m.t - 10, 'true ' + (+st.y).toFixed(1), 'k-ink', 'middle', ' font-size="10.5" font-family="var(--f-mono)"');
      s += K.line(x(E), yv(0) + 4, x(E), yv(0) - 10, 'sa', ' stroke-width="2.4"');
      var html = '<p class="vcap">Predicted distribution (bars) · two-hot target (dashed) · ▲ decoded distance = expectation</p>' + K.svg(W, H, s + '<path d="M' + r2(x(E) - 5) + ',' + r2(yv(0) + 9) + 'L' + r2(x(E)) + ',' + r2(yv(0) + 1) + 'L' + r2(x(E) + 5) + ',' + r2(yv(0) + 9) + 'Z" class="fac"/>');
      var note = '<b>The edge is a distribution, not a number.</b> The decoded distance is the expectation, ' + E.toFixed(2) + ' (true ' + (+st.y).toFixed(1) + '). DFL is the cross-entropy against the two bins either side of the truth, so it pulls probability toward them. The spread is free uncertainty: entropy ' + ent.toFixed(2) + ' nats here' + (st.bi ? '; two peaks mean two plausible edges, as with occlusion' : '') + '. YOLOv8 and YOLO11 use 16 bins per side; YOLO26 dropped DFL for a plain regression to make export simpler.';
      return { html: html, note: note, read: [['decoded distance', E.toFixed(2), 'acc'], ['error (strides)', Math.abs(E - st.y).toFixed(2)], ['DFL loss', loss.toFixed(3)], ['entropy (nats)', ent.toFixed(2)]] };
    }
  });

  // ============================================================ LAB: nms
  function nmsScene(seed) {
    var R = OD.rng(seed), objs = [[64, 58, 154, 250], [86, 62, 176, 252], [262, 150, 410, 252], [300, 36, 360, 100]], names = ['person', 'person', 'car', 'sign'], base = [0.92, 0.8, 0.88, 0.7], dets = [];
    objs.forEach(function (o, k) {
      var w = o[2] - o[0], h = o[3] - o[1], j = function (a) { return (R() * 2 - 1) * a; };
      dets.push({ b: [o[0] + j(w * 0.03), o[1] + j(h * 0.03), o[2] + j(w * 0.03), o[3] + j(h * 0.03)], s: OD.round(base[k] + j(0.03), 2), c: names[k] === 'sign' ? 'sign' : names[k], gt: k, primary: true });
      for (var d = 0; d < 3; d++) dets.push({ b: [o[0] + j(w * 0.2), o[1] + j(h * 0.16), o[2] + j(w * 0.2), o[3] + j(h * 0.16)], s: OD.round(base[k] * (0.6 + 0.3 * R()), 2), c: names[k], gt: k, primary: false });
    });
    return { objs: objs, names: names, dets: dets };
  }
  function nmsReplay(dets, run, kSteps) {
    var alive = dets.map(function () { return true; }), score = dets.map(function (d) { return d.s; }), kept = [], removed = [], pairs = 0, cur = -1, hits = [];
    run.steps.slice(0, kSteps).forEach(function (stp) {
      alive[stp.top] = false; kept.push(stp.top); cur = stp.top; hits = stp.hit;
      stp.hit.forEach(function (h) { pairs++; score[h.i] = h.s; if (h.out) { alive[h.i] = false; removed.push(h.i); } });
    });
    if (kSteps >= run.steps.length) run.removed.forEach(function (i) { if (removed.indexOf(i) < 0 && kept.indexOf(i) < 0) { removed.push(i); alive[i] = false; } });
    return { alive: alive, score: score, kept: kept, removed: removed, pairs: pairs, cur: cur, hits: hits };
  }
  K.lab('nms', {
    title: 'NMS, one step at a time',
    file: 'nms-steps',
    seed: 3,
    state: { k: 99 },
    controls: [
      { k: 'mode', t: 'seg', l: 'Method', v: 'greedy', o: [['greedy', 'Greedy'], ['soft', 'Soft-NMS'], ['diou', 'DIoU-NMS']] },
      { k: 'thr', t: 'range', l: 'IoU threshold', v: 0.45, min: 0.1, max: 0.9, step: 0.05, f: function (v) { return v.toFixed(2); }, show: function (s) { return s.mode !== 'soft'; }, on: function (s) { s.k = 99; } },
      { k: 'sigma', t: 'range', l: 'Soft-NMS σ', v: 0.5, min: 0.1, max: 1.5, step: 0.05, f: function (v) { return v.toFixed(2); }, show: function (s) { return s.mode === 'soft'; }, on: function (s) { s.k = 99; } },
      { k: 'step', t: 'button', l: 'Replay', o: [['first', '⏮'], ['back', '◀ step'], ['next', 'step ▶'], ['last', '⏭ all']] }
    ],
    act: function (a, st, ctx) { var n = ctx.nSteps || 1; st.k = a === 'first' ? 0 : a === 'last' ? 99 : a === 'back' ? Math.max(0, Math.min(st.k, n) - 1) : Math.min(n, (st.k >= n ? 0 : st.k) + 1); },
    tries: [
      { t: 'YOLOv5’s 0.45: the second person goes', s: { mode: 'greedy', thr: 0.45 } },
      { t: '0.5: both people, no duplicates', s: { mode: 'greedy', thr: 0.5 } },
      { t: 'YOLOv8’s 0.7: duplicates survive', s: { mode: 'greedy', thr: 0.7 } },
      { t: 'Soft-NMS lowers scores instead', s: { mode: 'soft' } },
      { t: 'Does DIoU-NMS help here?', s: { mode: 'diou', thr: 0.45 } }
    ],
    render: function (st, ctx) {
      var sc = ctx.memo('s' + st.seed, function () { return nmsScene(+st.seed || 3); }), dets = sc.dets;
      var run = OD.nms(dets, { thr: +st.thr, mode: st.mode, sigma: +st.sigma, classAware: true }), n = run.steps.length; ctx.nSteps = n;
      var kk = Math.min(+st.k, n), rp = nmsReplay(dets, run, kk), done = kk >= n;
      var W = ctx.W(300, 760), k = 440 / W, fs = 10 * k, s = frame(440, 300, k), g = '<g class="pk p-anchor">';
      sc.objs.forEach(function (o) { s += K.gt(o, 1.2 * k); });
      dets.forEach(function (d, i) {
        var isK = rp.kept.indexOf(i) >= 0, isR = rp.removed.indexOf(i) >= 0, cur = i === rp.cur;
        if (isR) { var c = OD.center(d.b); g += K.box(d.b, { w: 1 * k, op: 0.4, dash: r2(2 * k) + ' ' + r2(3 * k) }) + '<path d="M' + r2(c[0] - 4 * k) + ',' + r2(c[1] - 4 * k) + 'L' + r2(c[0] + 4 * k) + ',' + r2(c[1] + 4 * k) + 'M' + r2(c[0] + 4 * k) + ',' + r2(c[1] - 4 * k) + 'L' + r2(c[0] - 4 * k) + ',' + r2(c[1] + 4 * k) + '" class="si3" stroke-width="' + r2(1.4 * k) + '"/>'; }
        else if (isK) g += K.box(d.b, { w: (cur ? 3.2 : 2) * k, style: 'full', op: st.mode === 'soft' ? Math.max(0.25, rp.score[i]) : 1 });
        else g += K.box(d.b, { w: 1 * k, style: 'full', op: 0.4 });
      });
      dets.forEach(function (d, i) { if (rp.removed.indexOf(i) < 0 && (rp.kept.indexOf(i) >= 0 || !done)) g += label(d.b[0] + 2 * k, d.b[1] + 11 * k + (d.primary ? 0 : 0), rp.score[i].toFixed(2), k, rp.kept.indexOf(i) >= 0 ? 'k-ink' : 'k-ink3'); });
      if (rp.cur >= 0 && !done) g += K.tag(dets[rp.cur].b, 'top ' + dets[rp.cur].s.toFixed(2), fs, { W: 440 });
      g += '</g>';
      // did person B survive?
      var keptAbove = rp.kept.filter(function (i) { return rp.score[i] >= 0.25; }), bKept = keptAbove.some(function (i) { return dets[i].gt === 1; }), dupKept = keptAbove.length - sc.objs.filter(function (o, gi) { return keptAbove.some(function (i) { return dets[i].gt === gi; }); }).length;
      if (done && !bKept) { var bb = sc.objs[1]; s += label(bb[0] + 4 * k, bb[3] + 13 * k, '▲ the second person was removed', k, 'k-ink'); }
      var html = '<svg viewBox="0 0 440 300" role="img" aria-label="NMS on a crowd" xmlns="http://www.w3.org/2000/svg">' + s + g + '</svg>';
      var crit = st.mode === 'diou' ? 'DIoU' : 'IoU', pm = OD.ious(sc.objs[0], sc.objs[1]);
      var diouNote = st.mode === 'diou' ? ' DIoU subtracts the centre-distance term ρ²/c² = ' + (pm.rho2 / pm.c2).toFixed(3) + ' for these two people: their centres are close relative to the box enclosing both, so DIoU-NMS acts almost like greedy NMS here. It helps when overlapping boxes have distant centres, such as a person in front of a large car.' : '';
      var note = !done ? (kk === 0 ? '<b>' + dets.length + ' raw boxes.</b> Press “step ▶”: NMS takes the highest score, keeps it, then ' + (st.mode === 'soft' ? 'lowers the score of every overlapping box of the same class.' : 'deletes every box of the same class whose ' + crit + ' with it exceeds ' + (+st.thr).toFixed(2) + '.')
        : '<b>Step ' + kk + ' of ' + n + ':</b> kept ' + dets[rp.cur].c + ' ' + dets[rp.cur].s.toFixed(2) + '; compared it with ' + rp.hits.length + ' box' + (rp.hits.length === 1 ? '' : 'es') + ' of the same class and ' + (st.mode === 'soft' ? 'decayed their scores.' : 'removed ' + rp.hits.filter(function (h) { return h.out; }).length + '.'))
        : (st.mode === 'soft' ? '<b>Soft-NMS kept ' + rp.kept.length + ' boxes, ' + keptAbove.length + ' still above 0.25.</b> Nothing is deleted outright, so the second person survives with a lowered score; the duplicates fade below the confidence threshold.'
          : bKept ? '<b>Both people survive at ' + crit + ' ' + (+st.thr).toFixed(2) + '</b>' + (dupKept > 0 ? ', but ' + dupKept + ' duplicate' + (dupKept === 1 ? '' : 's') + ' got through too: a lenient threshold trades duplicates for crowd recall.' : ' and every duplicate is gone.') + diouNote
            : '<b>NMS deleted a real person.</b> The two people overlap at IoU ' + pm.iou.toFixed(2) + ', more than ' + (+st.thr).toFixed(2) + ', so the lower-scoring one looks like a duplicate. Raise the threshold and duplicates start to survive instead: no threshold fixes both, which is the problem one-to-one heads remove.' + diouNote);
      return { html: html, note: note, read: [['step', kk + ' / ' + n], ['kept', String(rp.kept.length)], ['removed', String(rp.removed.length)], ['IoU pairs computed', String(rp.pairs)], ['worst case n(n−1)/2', String(OD.nmsPairsWorst(dets.length))]] };
    }
  });

  // ============================================================ LAB: map
  function parseDets(s) { return String(s).split(',').filter(Boolean).map(function (x) { var p = x.split(':'); return [+p[0] / 100, +p[1]]; }); }
  function dumpDets(d) { return d.map(function (x) { return Math.round(x[0] * 100) + ':' + x[1]; }).join(','); }
  K.lab('map', {
    title: 'Build a PR curve, compute AP three ways',
    file: 'ap-three-ways',
    state: { d: '95:1,91:1,84:0,80:1,71:0,66:1,52:0,43:1,30:0', r: 1 },
    controls: [
      { k: 'n', t: 'number', l: 'Ground-truth objects', v: 8, min: 1, max: 50, step: 1 },
      { k: 'ops', t: 'button', l: 'Detections', o: [['add', '+ add one'], ['rand', '⟳ random ten'], ['sort', 'all TP']] }
    ],
    act: function (a, st) {
      var R = OD.rng((+st.r || 1) * 7919 + String(st.d).length), d = parseDets(st.d);
      if (a === 'add') d.push([OD.round(0.05 + 0.9 * R(), 2), R() > 0.5 ? 1 : 0]);
      else if (a === 'rand') { d = []; for (var i = 0; i < 10; i++) d.push([OD.round(0.03 + 0.95 * R(), 2), R() > 0.45 ? 1 : 0]); st.r = (+st.r || 1) + 1; }
      else if (a === 'sort') d = d.map(function (x) { return [x[0], 1]; });
      st.d = dumpDets(d);
    },
    note: 'Click a row to flip it between a true positive and a false positive.',
    tries: [
      { t: 'A perfect ranking', s: { d: '95:1,90:1,85:1,80:1,70:1,60:1,50:0,40:0,30:0', n: 6 } },
      { t: 'The best detection is wrong', s: { d: '95:0,91:1,84:1,80:1,71:1,66:1,52:0', n: 6 } },
      { t: 'Recall never reaches 1', s: { d: '95:1,91:1,84:0,80:1', n: 12 } }
    ],
    render: function (st, ctx) {
      var d = parseDets(st.d), nGt = Math.max(1, Math.round(+st.n) || 1), a = OD.ap(d, nGt), c = a.curve;
      var rows = c.d.map(function (x, i) {
        var flipped = c.d.map(function (y, j) { return j === i ? [y[0], 1 - y[1]] : y; });
        return '<tr data-set-state="d=' + dumpDets(flipped) + '" class="k-hit" title="Click to flip"><td class="num">' + (i + 1) + '</td><td class="num">' + x[0].toFixed(2) + '</td><td>' + (x[1] ? '✓ TP' : '✕ FP') + '</td><td class="num">' + c.P[i].toFixed(2) + '</td><td class="num">' + c.R[i].toFixed(2) + '</td></tr>';
      }).join('');
      var table = '<div class="scroll-x" style="max-height:300px;overflow-y:auto"><table class="lt"><thead><tr><th>#</th><th>score</th><th>match</th><th>P</th><th>R</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
      var W = ctx.W(300, 900), two = W >= 600, cw = two ? Math.round(W * 0.56) : W, H = 260, m = { l: 40, r: 14, t: 12, b: 34 }, x = K.lin(0, 1, m.l, cw - m.r), y = K.lin(0, 1.05, H - m.b, m.t), s = '';
      s += K.axes({ x: x, y: y, w: cw, h: H, m: m, xt: [0, 0.2, 0.4, 0.6, 0.8, 1], yt: [0, 0.25, 0.5, 0.75, 1], xf: function (v) { return v.toFixed(1); }, yf: function (v) { return v.toFixed(2); }, xl: 'recall', yl: 'precision' });
      var env = [], px = 0, area = 'M' + r2(x(0)) + ',' + r2(y(0));
      c.R.forEach(function (r, i) { env.push([x(px), y(c.env[i])], [x(r), y(c.env[i])]); area += 'L' + r2(x(px)) + ',' + r2(y(c.env[i])) + 'L' + r2(x(r)) + ',' + r2(y(c.env[i])); px = r; });
      area += 'L' + r2(x(px)) + ',' + r2(y(0)) + 'Z';
      s += '<path d="' + area + '" class="fac" fill-opacity=".14"/>' + K.path(env, 'ln sa');
      for (var t = 0; t <= 10; t++) { var rt = t / 10, mx = 0; c.R.forEach(function (r, i) { if (r >= rt - 1e-12) mx = Math.max(mx, c.P[i]); }); s += '<circle cx="' + r2(x(rt)) + '" cy="' + r2(y(mx)) + '" r="3" class="fn0 si" stroke-width="1.2"/>'; }
      c.R.forEach(function (r, i) { s += K.circle(x(r), y(c.P[i]), 3.2, c.d[i][1] ? 'k-ink2' : 'k-ink4'); });
      s += K.text(cw - m.r - 4, m.t + 10, 'envelope (area = AP)', 'k-ink', 'end', ' font-size="10.5"') + K.text(cw - m.r - 4, m.t + 24, '● raw precision   ○ VOC07 samples', 'k-lab', 'end');
      var chart = K.svg(cw, H, s);
      var html = two ? '<div class="two" style="grid-template-columns:' + cw + 'px 1fr">' + '<div>' + chart + '</div><div>' + table + '</div></div>' : chart + table;
      var note = '<b>AP is the area under the precision envelope</b>, not under the raw zig-zag. The three conventions differ in how they sample it: VOC 2010+ integrates exactly (' + f2(a.allp) + '), VOC 2007 averages 11 recall points (' + f2(a.v11) + '), COCO averages 101 (' + f2(a.c101) + '). COCO’s headline AP then averages this over 10 IoU thresholds and 80 classes.';
      return { html: html, note: note, read: [['AP, all points (VOC10+)', f2(a.allp), 'acc'], ['AP, 11-point (VOC07)', f2(a.v11)], ['AP, 101-point (COCO)', f2(a.c101)], ['TP / ground truth', c.tp + ' / ' + nGt]] };
    }
  });

  // ============================================================ LAB: letterbox
  K.lab('letterbox', {
    title: 'Letterbox: resize, pad, and map back',
    file: 'letterbox',
    controls: [
      { k: 'w', t: 'number', l: 'Frame width', v: 1920, min: 16, max: 8192, step: 1 },
      { k: 'h', t: 'number', l: 'Frame height', v: 1080, min: 16, max: 8192, step: 1 },
      { k: 's', t: 'number', l: 'Network input (square side)', v: 640, min: 32, max: 2048, step: 32 },
      { k: 'auto', t: 'check', l: 'Rectangular (pad only to a multiple of 32)', v: false },
      { k: 'px', t: 'number', l: 'A point in the frame: x', v: 1400, min: 0, max: 8192, step: 1 },
      { k: 'py', t: 'number', l: 'y', v: 300, min: 0, max: 8192, step: 1 }
    ],
    tries: [
      { t: '1080p to 640', s: { w: 1920, h: 1080, s: 640, auto: false } },
      { t: 'The same, rectangular', s: { w: 1920, h: 1080, s: 640, auto: true } },
      { t: 'Portrait phone video', s: { w: 1080, h: 1920, s: 640, px: 540, py: 1500 } },
      { t: '4K into 1280', s: { w: 3840, h: 2160, s: 1280, px: 2600, py: 900 } }
    ],
    render: function (st, ctx) {
      var w = Math.max(16, +st.w), h = Math.max(16, +st.h), S = Math.max(32, +st.s), L = OD.letterbox(w, h, S, !!st.auto), px = OD.clamp(+st.px, 0, w), py = OD.clamp(+st.py, 0, h);
      var qx = px * L.r + L.left, qy = py * L.r + L.top;
      var W = ctx.W(300, 760), gap = 46, side = (W - gap) / 2, H = side + 30, s = '';
      var k1 = side / Math.max(w, h), ow = w * k1, oh = h * k1, ox = 0, oy = 18 + (side - oh) / 2;
      s += K.text(0, 11, 'frame ' + w + ' × ' + h, 'k-lab') + K.rect(ox, oy, ow, oh, 'k-sunk', ' stroke="var(--rule-2)"') + K.circle(ox + px * k1, oy + py * k1, 4.5, 'fac');
      var k2 = side / Math.max(L.ow, L.oh), x0 = side + gap, y0 = 18 + (side - L.oh * k2) / 2;
      s += K.text(x0, 11, 'network input ' + L.ow + ' × ' + L.oh, 'k-lab');
      s += K.rect(x0, y0, L.ow * k2, L.oh * k2, 'k-rule2') + K.rect(x0 + L.left * k2, y0 + L.top * k2, L.uw * k2, L.uh * k2, 'k-sunk', ' stroke="var(--rule-2)"');
      if (L.top > 0) s += K.text(x0 + L.ow * k2 / 2, y0 + L.top * k2 / 2 + 3.5, 'pad ' + L.top + ' px', 'k-lab', 'middle');
      if (L.left > 0) s += '<text class="k-lab" text-anchor="middle" transform="translate(' + r2(x0 + L.left * k2 / 2 + 3.5) + ',' + r2(y0 + L.oh * k2 / 2) + ') rotate(-90)">pad ' + L.left + ' px</text>';
      s += K.circle(x0 + qx * k2, y0 + qy * k2, 4.5, 'fac') + K.path([[side + 8, 18 + side / 2], [side + gap - 10, 18 + side / 2]], 'ln si3') + '<path d="M' + r2(side + gap - 16) + ',' + r2(18 + side / 2 - 4) + 'L' + r2(side + gap - 9) + ',' + r2(18 + side / 2) + 'L' + r2(side + gap - 16) + ',' + r2(18 + side / 2 + 4) + '" class="ln si3"/>';
      s += K.text(side + gap / 2, 18 + side / 2 - 8, '× ' + L.r.toFixed(3), 'k-lab', 'middle');
      var note = '<b>Scale r = min(' + S + '/' + h + ', ' + S + '/' + w + ') = ' + L.r.toFixed(4) + '</b>, then pad ' + L.left + ' / ' + L.right + ' px left / right and ' + L.top + ' / ' + L.bottom + ' px top / bottom with grey (114). Boxes predicted on the input map back with x = (x′ − ' + L.left + ') / r and y = (y′ − ' + L.top + ') / r. Forgetting the padding offset is the most common cause of boxes that are “shifted by a constant”.';
      return { html: K.svg(W, H, s), note: note, read: [['resized', L.uw + ' × ' + L.uh], ['input', L.ow + ' × ' + L.oh], ['padding pixels', (L.pad * 100).toFixed(1) + '%'], ['point maps to', qx.toFixed(1) + ', ' + qy.toFixed(1), 'acc']] };
    }
  });

  // ============================================================ LAB: tokens
  var SCHEMES = [['qwen3', 'Qwen3-VL', 'JSON, 0–1000 relative'], ['qwen25', 'Qwen2.5-VL', 'JSON, absolute pixels'], ['florence', 'Florence-2', '<loc_k>, 1,000 bins'], ['paligemma', 'PaliGemma', '<locNNNN>, 1,024 bins, y first'], ['rex', 'Rex-Omni', '4 coordinate tokens'], ['kosmos', 'Kosmos-2', '32 × 32 patch indices']];
  K.lab('tokens', {
    title: 'Boxes as text: what a generative detector writes',
    file: 'box-tokens',
    state: { b: '118,150,168,318' },
    controls: [
      { k: 'label', t: 'text', l: 'Label', v: 'person', ph: 'person' },
      { k: 'n', t: 'range', l: 'Objects in the image', v: 40, min: 1, max: 200, step: 1 },
      { k: 'rate', t: 'range', l: 'Decoding speed (tokens/s, your hardware)', v: 50, min: 10, max: 300, step: 5 }
    ],
    note: 'Drag the box or its corner. The numbers are exact encodings; token counts for JSON are approximate (digits are single tokens in Qwen-style tokenizers).',
    tries: [
      { t: 'A crowd of 150', s: { n: 150 } },
      { t: 'A small box: quantisation error', s: { b: '500,40,512,52' } }
    ],
    init: function (st, ctx) { draggable(ctx, { W: 640, H: 384, min: 6, boxes: function (s) { return [{ k: 'b', b: bx(s.b) }]; } }); },
    render: function (st, ctx) {
      var b = bx(st.b), lab = (st.label || 'person').trim() || 'person', W = ctx.W(300, 900), two = W >= 640, cw = two ? Math.round(W * 0.46) : W, k = 640 / cw;
      var s = '<g opacity=".6">' + K.sceneSVG(OD.SCENES.street, k) + '</g><g class="pk p-gen">' + K.box(b, { w: 2.4 * k, style: 'full' }) + handle(b, k, 'pk-f') + '</g>';
      var canvas = '<svg viewBox="0 0 640 384" data-drag role="img" aria-label="A box on an image" xmlns="http://www.w3.org/2000/svg">' + s + '</svg>';
      var enc = SCHEMES.map(function (sc) { return { sc: sc, e: OD.boxTokens(b, 640, 384, sc[0], lab) }; });
      var table = '<div class="scroll-x"><table class="lt"><thead><tr><th>Model</th><th>Written as</th><th>tokens</th><th>max err</th></tr></thead><tbody>' + enc.map(function (x) {
        return '<tr><td>' + esc(x.sc[1]) + '<br><small class="k-ink3">' + esc(x.sc[2]) + '</small></td><td class="mono" style="word-break:break-all">' + esc(x.e.text) + '</td><td class="num">' + x.e.tokens + '</td><td class="num">' + x.e.maxErr.toFixed(1) + ' px</td></tr>';
      }).join('') + '</tbody></table></div>';
      // sequential steps vs number of objects
      var N = +st.n, cj = enc[0].e.tokens, cl = enc[2].e.tokens, CW = W, CH = 200, m = { l: 52, r: 120, t: 14, b: 34 }, x = K.lin(0, 200, m.l, CW - m.r), ymax = 200 * cj + 1, y = K.lin(0, ymax, CH - m.b, m.t), c = '';
      c += K.axes({ x: x, y: y, w: CW, h: CH, m: m, xt: [0, 50, 100, 150, 200], xl: 'objects in the image', yl: 'sequential steps' });
      var line = function (per, cls, t, dy) { c += K.path([[x(0), y(1)], [x(200), y(1 + 200 * per)]], 'ln ' + cls); c += K.text(x(200) + 6, y(1 + 200 * per) + 4 + (dy || 0), t, 'k-txt'); };
      line(cj, 'sa', 'JSON boxes (' + cj + '/box)'); line(cl, 'si3', 'location tokens (' + cl + '/box)', 0); c += K.path([[x(0), y(1)], [x(200), y(1)]], 'ln si'); c += K.text(x(200) + 6, y(1) - 2, 'dense detector: 1 pass', 'k-txt');
      c += K.line(x(N), m.t, x(N), CH - m.b, 'k-gr') + K.circle(x(N), y(1 + N * cj), 4, 'fac');
      var chart = K.svg(CW, CH, c), secs = OD.genSeconds(N, cj, +st.rate);
      var html = (two ? '<div class="two" style="grid-template-columns:' + cw + 'px 1fr"><div>' + canvas + '</div><div>' + table + '</div></div>' : canvas + table) + '<p class="vcap">Cost grows with the number of objects (exact step counts, no hardware assumed)</p>' + chart;
      var note = '<b>' + N + ' objects × ' + cj + ' tokens = ' + OD.fmt(N * cj) + ' tokens</b>, each one a full sequential pass of the language model: ' + secs.toFixed(1) + ' s at ' + st.rate + ' tokens/s. A dense or query detector returns all boxes in one pass. Coordinate tokens (Florence-2, Rex-Omni) cut the bill to ' + cl + ' per box, at the cost of a quantisation error of up to ' + enc[2].e.maxErr.toFixed(1) + ' px here.';
      return { html: html, note: note, read: [['tokens per box (JSON)', String(cj)], ['tokens to write', OD.fmt(N * cj), 'acc'], ['seconds at your rate', secs.toFixed(1)]] };
    }
  });
})();
