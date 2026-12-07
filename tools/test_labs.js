#!/usr/bin/env node
/* Lab arithmetic checked against the numbers printed in the chapters, the paradigm simulator's
   documented behaviour, and registry consistency (labs.yml ↔ lab renderers ↔ pages).
   Usage: node tools/test_labs.js            (from the repository root) */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OD = require('../assets/js/od-core.js');
let pass = 0, fail = 0;
function check(name, cond, got) { if (cond) pass++; else { fail++; console.log('FAIL', name, got === undefined ? '' : '→ ' + JSON.stringify(got)); } }
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---------------------------------------------------------------- Chapter 3 — IoU family
const A = [0, 0, 4, 4], B = [2, 2, 6, 6], m = OD.ious(A, B);
check('ch3 IoU([0,0,4,4],[2,2,6,6]) = 1/7', near(m.iou, 1 / 7, 1e-6), m.iou);
check('ch3 GIoU = 1/7 - 8/36', near(m.giou, 1 / 7 - 8 / 36, 1e-6), m.giou);
check('ch3 DIoU = 1/7 - 8/72 ≈ 0.032', near(m.diou, 0.0317, 5e-4), m.diou);
check('ch3 CIoU = DIoU for two squares', near(m.ciou, m.diou, 1e-9));
check('ch3 COCO small < 32²', OD.cocoSize([0, 0, 31, 33]) === 'small' && OD.cocoSize([0, 0, 40, 40]) === 'medium' && OD.cocoSize([0, 0, 100, 100]) === 'large');

// ---------------------------------------------------------------- Chapter 4 — grids
check('ch4 8,400 points at 640', OD.gridCount(640, 640, [8, 16, 32]) === 8400);
check('ch4 25,200 YOLOv5 anchors at 640', 3 * OD.gridCount(640, 640, [8, 16, 32]) === 25200);
check('ch4 5,040 points at 640×384', OD.gridCount(640, 384, [8, 16, 32]) === 5040);
const cands = (b, s, r, o) => OD.candidates(b, s, r, 320, 320, o).length;
check('grid lab: 20-px box between stride-32 centres has 0 candidates', cands([20, 20, 40, 40], 32, 'inside') === 0);
check('grid lab: STAL floor gives it candidates back? (centre (30,30), 16-px floor, still none at stride 32)', cands([20, 20, 40, 40], 32, 'inside', { stal: true }) === 0);
check('grid lab: SimOTA radius always finds candidates', cands([20, 20, 40, 40], 32, 'radius') > 0);
check('grid lab: YOLOv5 rule gives exactly 3 cells away from the border', cands([100, 100, 140, 140], 16, 'v5') === 3);

// ---------------------------------------------------------------- Chapter 5 — assignment
const ious = [0.64, 0.60, 0.57, 0.41, 0.33, 0.20, 0.15, 0.11, 0.05];
check('ch5 ATSS mean 0.340', near(OD.mean(ious), 0.340, 5e-4), OD.mean(ious));
check('ch5 ATSS std 0.226 (unbiased)', near(OD.std(ious), 0.226, 5e-4), OD.std(ious));
check('ch5 ATSS threshold 0.566 → 3 positives', ious.filter(u => u >= OD.mean(ious) + OD.std(ious)).length === 3);
check('ch5 TAL t(A: p .9, u .6) = 0.044', near(OD.talMetric(0.9, 0.6, 0.5, 6), 0.044, 5e-4), OD.talMetric(0.9, 0.6, 0.5, 6));
check('ch5 TAL t(B: p .6, u .8) = 0.203', near(OD.talMetric(0.6, 0.8, 0.5, 6), 0.203, 5e-4), OD.talMetric(0.6, 0.8, 0.5, 6));
check('ch5 TAL B wins by 4.6×', near(OD.talMetric(0.6, 0.8, 0.5, 6) / OD.talMetric(0.9, 0.6, 0.5, 6), 4.6, 0.05));
// assigners on a tiny synthetic grid: one-to-one rules give exactly one positive per object
(function () {
  const gts = [[40, 40, 120, 110], [150, 60, 230, 180]], pts = [];
  [8, 16, 32].forEach(s => OD.gridPoints(256, 256, s).forEach(p => {
    const R = OD.rng(OD.hash(p.x + ',' + p.y + ',' + s)), g = gts.find(g => p.x > g[0] && p.x < g[2] && p.y > g[1] && p.y < g[3]);
    const b = g ? g.map((v, i) => v + (R() - 0.5) * 12) : [p.x - s, p.y - s, p.x + s, p.y + s];
    pts.push({ x: p.x, y: p.y, s: s, b: b, p: g ? 0.3 + 0.6 * R() : 0.02 });
  }));
  const one = r => OD.assign(r, pts, gts).pos.map(x => x.length);
  check('assign: Hungarian gives one positive per object', JSON.stringify(one('hungarian')) === '[1,1]', one('hungarian'));
  check('assign: TAL top-1 gives one positive per object', JSON.stringify(one('tal1')) === '[1,1]', one('tal1'));
  check('assign: TAL top-10 gives 10 per object', JSON.stringify(one('tal')) === '[10,10]', one('tal'));
  check('assign: SimOTA dynamic k ≥ 1 per object', one('simota').every(n => n >= 1), one('simota'));
  check('assign: ATSS ≥ 1 per object', one('atss').every(n => n >= 1), one('atss'));
  check('assign: max-IoU ≥ 1 per object (best-anchor fallback)', one('maxiou').every(n => n >= 1), one('maxiou'));
})();

// ---------------------------------------------------------------- Chapter 6 — losses
const bce = OD.focalBalance(10, 0.3, 100000, 0.01, null, 0), fl = OD.focalBalance(10, 0.3, 100000, 0.01, 0.25, 2);
check('ch6 BCE: background is 98.8% of the loss', near(bce.negShare, 0.988, 5e-4), bce.negShare);
check('ch6 focal: background is 4.9% of the loss', near(fl.negShare, 0.049, 5e-4), fl.negShare);
check('ch6 focal positives total 1.47', near(fl.pos, 1.47, 0.01), fl.pos);
const t33 = OD.dflTarget(3.3, 16);
check('ch6 DFL two-hot for 3.3: 0.7 on bin 3, 0.3 on bin 4', near(t33[3], 0.7, 1e-9) && near(t33[4], 0.3, 1e-9));
check('ch6 DFL expectation reproduces 3.3', near(OD.expectation(t33), 3.3, 1e-9));
check('ch6 DFL floor = entropy 0.611 nats', near(OD.entropy(t33), 0.611, 5e-4), OD.entropy(t33));
check('ch6 DFL loss at the optimum equals the floor', near(OD.dfl(t33, 3.3), 0.611, 5e-4));

// ---------------------------------------------------------------- Chapter 7 — NMS
(function () {
  const d = [{ b: [0, 0, 10, 10], s: 0.9, c: 'a' }, { b: [1, 1, 11, 11], s: 0.8, c: 'a' }, { b: [20, 20, 30, 30], s: 0.7, c: 'a' }, { b: [1, 1, 11, 11], s: 0.95, c: 'b' }];
  const g = OD.nms(d, { thr: 0.5 });
  check('ch7 greedy NMS keeps 3, removes the overlapping same-class box', g.keep.length === 3 && g.removed[0] === 1, g);
  const ag = OD.nms(d, { thr: 0.5, classAware: false });
  check('ch7 class-agnostic NMS also removes across classes', ag.keep.length === 2, ag.keep);
  const sn = OD.nms(d, { mode: 'soft' });
  check('ch7 Soft-NMS decays instead of deleting', sn.keep.length === 4 && sn.score[1] < 0.8, sn.score);
  check('ch7 worst-case pairs n(n−1)/2', OD.nmsPairsWorst(300) === 44850);
})();

// ---------------------------------------------------------------- Chapter 8 — AP three ways
const ap = OD.ap([[0.9, 1], [0.8, 0], [0.7, 1], [0.6, 1], [0.5, 0]], 4);
check('ch8 all-points AP 0.625', near(ap.allp, 0.625, 1e-9), ap.allp);
check('ch8 VOC07 11-point AP 0.614', near(ap.v11, 6.75 / 11, 1e-9), ap.v11);
check('ch8 COCO 101-point AP 0.629', near(ap.c101, 63.5 / 101, 1e-9), ap.c101);

// ---------------------------------------------------------------- Chapters 10/28 — letterbox
const lb = OD.letterbox(1920, 1080, 640, true);
check('ch28 1920×1080 → 640×384 with auto=True', lb.ow === 640 && lb.oh === 384, lb);
check('ch28 40% fewer pixels than 640×640', near(1 - lb.ow * lb.oh / (640 * 640), 0.4, 1e-9));
const lb2 = OD.letterbox(1920, 1080, 640, false);
check('letterbox: full padding to 640×640, 140 px top and bottom', lb2.oh === 640 && lb2.top === 140 && lb2.bottom === 140, lb2);

// ---------------------------------------------------------------- Chapter 15 — peak SRAM
const pk = (h, c) => OD.firstLayerPeak(h, h, c, 16, 2).peak;
check('ch15 96×96×1 → 46 KB peak', pk(96, 1) === 46080, pk(96, 1));
check('ch15 96×96×3 → 64.5 KB peak', pk(96, 3) === 64512, pk(96, 3));
check('ch15 160×160×3 → 179 KB peak', pk(160, 3) === 179200, pk(160, 3));
check('ch15 320×320×3 → 717 KB peak', pk(320, 3) === 716800, pk(320, 3));

// ---------------------------------------------------------------- Chapter 18 — Hungarian
const hm = OD.hungarian([[4, 1, 3], [2, 0, 5], [3, 2, 2]]);
check('ch18 Hungarian optimum 5 on the textbook 3×3', hm.total === 5 && JSON.stringify(hm.rowToCol) === '[1,0,2]', hm);
const hr = OD.hungarian([[1, 9, 9, 9], [9, 9, 1, 9]]);
check('ch18 Hungarian with more queries than objects', JSON.stringify(hr.rowToCol) === '[0,2]', hr);
const ht = OD.hungarian([[1, 9], [9, 1], [5, 5]]);
check('ch18 Hungarian with more rows than columns', ht.rowToCol.filter(c => c >= 0).length === 2 && ht.rowToCol[0] === 0 && ht.rowToCol[1] === 1, ht);

// ---------------------------------------------------------------- Chapter 21 — boxes as tokens
const jt = OD.jsonTokens([412, 233, 618, 507], 'cup');
check('ch21 JSON box ≈ 20 tokens', jt >= 18 && jt <= 22, jt);
check('ch21 20 objects × 20 tokens at 50 tok/s = 8 s', near(OD.genSeconds(20, 20, 50), 8, 1e-9));
check('ch21 20 objects × 6 tokens at 50 tok/s = 2.4 s', near(OD.genSeconds(20, 6, 50), 2.4, 1e-9));
check('ch21 check-yourself: 40 × 6 tokens at 60 tok/s = 4 s', near(OD.genSeconds(40, 6, 60), 4, 1e-9));
const fb = OD.boxTokens([100, 50, 300, 250], 640, 384, 'florence', 'dog');
check('ch21 Florence-2: 1,000 bins, <loc_156><loc_130><loc_468><loc_651>', fb.text === 'dog<loc_156><loc_130><loc_468><loc_651>', fb.text);
check('ch21 Florence-2 quantisation error < 1 bin', fb.maxErr <= 0.64, fb.maxErr);
const pg = OD.boxTokens([100, 50, 300, 250], 640, 384, 'paligemma', 'dog');
check('ch21 PaliGemma writes y first', pg.text.indexOf('<loc0133>') === 0, pg.text);
check('ch21 Kosmos-2 32×32 grid error up to a cell', OD.boxTokens([100, 50, 300, 250], 640, 384, 'kosmos').maxErr <= 640 / 32, OD.boxTokens([100, 50, 300, 250], 640, 384, 'kosmos'));
check('ch21 Qwen3-VL relative 0–1000', OD.boxTokens([320, 192, 640, 384], 640, 384, 'qwen3').text.indexOf('[500, 500, 1000, 1000]') > 0);

// ---------------------------------------------------------------- Chapter 41 — tiling
const tl = OD.tiles(3840, 2160, 640, 0.2);
check('ch41 4K frame, 640 tiles, 20% overlap', tl.nx === 8 && tl.ny === 4 && tl.n === 32, tl);
check('ch41 30-px object in a 4K frame is 5 px at 640', near(OD.inputSide(30, 3840, 640), 5, 1e-9));

// ---------------------------------------------------------------- the paradigm comparator
check('paradigms: seven, slots 1–7 in order', OD.PARADIGMS.length === 7 && OD.PARADIGMS.every((p, i) => p.slot === i + 1));
const sim = (p, s, o) => OD.simulate(p, s, o);
check('sim is deterministic', JSON.stringify(sim('free', 'crowd').out) === JSON.stringify(sim('free', 'crowd').out));
check('sim: anchor-based NMS at 0.45 deletes real people in the crowd', sim('anchor', 'crowd').dedup.killedTrue >= 1, sim('anchor', 'crowd').dedup.killedTrue);
check('sim: two-stage NMS at 0.5 deletes a real person in the crowd', sim('twostage', 'crowd').dedup.killedTrue >= 1);
['e2e', 'query', 'open'].forEach(p => check('sim: ' + p + ' finds every person in the crowd', sim(p, 'crowd').found === 8, sim(p, 'crowd').found));
check('sim: NMS at 0.7 leaves duplicate false alarms somewhere', ['street', 'tiny', 'shelf'].some(s => sim('free', s).falseAlarms > 0));
['twostage', 'anchor', 'free', 'e2e', 'query'].forEach(p => {
  const r = sim(p, 'novel'), cones = r.gts.map((g, k) => g.cls === 'traffic cone' ? k : -1).filter(k => k >= 0);
  check('sim: closed-set ' + p + ' finds no traffic cone', cones.every(k => r.match.hitBy[k] < 0));
  check('sim: closed-set ' + p + ' mislabels the largest cone as a COCO class', r.out.some(d => d.c === 'fire hydrant'));
});
['open', 'gen'].forEach(p => {
  check('sim: ' + p + ' finds all three cones when prompted', sim(p, 'novel').found === 5, sim(p, 'novel').found);
  check('sim: ' + p + ' ignores cones that are not in the prompt', sim(p, 'novel', { prompt: 'person, car' }).found === 2);
  check('sim: ' + p + ' accepts a synonym (pylon)', sim(p, 'novel', { prompt: 'person, car, pylon' }).found === 5);
});
check('sim: closed-set detectors ignore the prompt', sim('free', 'street', { prompt: 'dog' }).found === sim('free', 'street').found);
const gs = sim('gen', 'shelf');
check('sim: VLM on the shelf stops early (simulated) at 24 of 40', gs.found === 24 && gs.dedup.stoppedEarly, gs.found);
check('sim: VLM tokens = 24 × 20 + EOS', gs.dedup.tokens === 481 && near(gs.dedup.seconds, 9.6, 1e-9), gs.dedup);
check('sim: VLM misses objects smaller than a patch', sim('gen', 'street').found < sim('free', 'street').found);
check('sim: YOLO26 STAL recovers some tiny objects', sim('e2e', 'tiny').found > sim('free', 'tiny').found);
check('sim: 300 queries cover the 40-bottle shelf', sim('query', 'shelf').found === 40);
check('sim: one network pass for dense and query models; two for two-stage', sim('free', 'street').steps === 1 && sim('query', 'street').steps === 1 && sim('twostage', 'street').steps === 2);
check('sim: dense candidates at 640×384', sim('free', 'street').cand.count === 5040 && sim('anchor', 'street').cand.count === 15120);

// ---------------------------------------------------------------- designs and the diff
OD.DESIGNS.forEach(d => {
  check('design ' + d.id + ': paradigm exists', !!OD.P[d.p]);
  OD.DECISIONS.forEach(k => check('design ' + d.id + ': option ' + k.k + '=' + d.d[k.k] + ' exists', !!k.opts[d.d[k.k]]));
  check('design ' + d.id + ': chapter file exists', fs.existsSync(path.join(ROOT, d.ch + '.md')), d.ch);
});
const df = OD.diff('yolov8', 'yolo26');
check('diff YOLOv8 → YOLO26: assignment, box, duplicates and features differ (4 of 6)', df.differ === 4 && ['assign', 'box', 'dup', 'feat'].every(k => !df.rows.find(r => r.k === k).same), df.rows.filter(r => !r.same).map(r => r.k));
check('diff RetinaNet → FCOS: candidates, assignment and box differ', OD.diff('retinanet', 'fcos').differ === 3);
check('diff DETR → RT-DETR: same six decisions', OD.diff('detr', 'rtdetr').differ === 0);

check('OD.REP: one representative design per paradigm, of that paradigm', OD.PARADIGMS.every(p => OD.D[OD.REP[p.id]] && OD.D[OD.REP[p.id]].p === p.id));
check('decision table: NMS-free row changes assignment and duplicates relative to anchor-free',
  OD.D[OD.REP.e2e].d.assign !== OD.D[OD.REP.free].d.assign && OD.D[OD.REP.e2e].d.dup !== OD.D[OD.REP.free].d.dup && OD.D[OD.REP.e2e].d.cand === OD.D[OD.REP.free].d.cand);
// _data/paradigms.yml mirrors OD.PARADIGMS (ids, order, names)
const pyml = fs.readFileSync(path.join(ROOT, '_data/paradigms.yml'), 'utf8');
const pIds = [...pyml.matchAll(/id:\s*([a-z0-9]+),\s*slot:\s*(\d),\s*name:\s*"([^"]+)"/g)];
check('_data/paradigms.yml lists the seven paradigms in order', pIds.map(x => x[1]).join() === OD.PARADIGMS.map(p => p.id).join(), pIds.map(x => x[1]));
pIds.forEach(x => check('_data/paradigms.yml ' + x[1] + ': slot and name match od-core', OD.P[x[1]] && OD.P[x[1]].slot === +x[2] && OD.P[x[1]].name === x[3], x[3]));
// chapters declare valid paradigms in front matter
fs.readdirSync(ROOT).filter(f => /^\d\d_.*\.md$/.test(f)).forEach(f => {
  const fm = (fs.readFileSync(path.join(ROOT, f), 'utf8').match(/^---\n([\s\S]*?)\n---/) || [])[1] || '';
  const m = fm.match(/^paradigms:\s*\[([^\]]*)\]/m);
  if (m) m[1].split(',').map(s => s.trim()).filter(Boolean).forEach(pid => check(f + ': paradigm "' + pid + '" exists', !!OD.P[pid]));
});

// ---------------------------------------------------------------- detectors.json carries paradigms
const det = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/detectors.json'), 'utf8')).models;
det.forEach(r => {
  check('detectors.json ' + r.name + ': paradigm is one of the seven', !!OD.P[r.paradigm], r.paradigm);
  if (r.nms === false) check('detectors.json ' + r.name + ': NMS-free row is not an NMS paradigm', ['e2e', 'query', 'open', 'gen'].indexOf(r.paradigm) >= 0 || /FOMO|CenterNet/.test(r.family), r.paradigm);
});
check('detectors.json: T4 rows span exactly three paradigms (the Atlas colour cap)', (() => { const s = new Set(det.filter(r => r.latency_hw === 'T4 TRT FP16').map(r => r.paradigm)); return s.size === 3 && s.has('free') && s.has('e2e') && s.has('query'); })());

// ---------------------------------------------------------------- registry: labs.yml ↔ renderers ↔ pages
const yml = fs.readFileSync(path.join(ROOT, '_data/labs.yml'), 'utf8');
const listed = [...yml.matchAll(/name:\s*([a-z0-9-]+)/g)].map(x => x[1]);
const js = fs.readdirSync(path.join(ROOT, 'assets/js')).filter(f => /^od-labs-.*\.js$/.test(f)).map(f => fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8')).join('\n');
const registered = [...js.matchAll(/K\.lab\('([a-z0-9-]+)'/g)].map(x => x[1]);
listed.forEach(n => check('lab ' + n + ' listed in labs.yml has a renderer', registered.indexOf(n) >= 0));
registered.forEach(n => check('lab ' + n + ' has a renderer and is listed in labs.yml', listed.indexOf(n) >= 0));
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.md'));
const used = new Set();
pages.forEach(f => [...fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/data-lab="([a-z0-9-]+)"/g)].forEach(x => used.add(x[1])));
used.forEach(n => check('lab ' + n + ' used on a page is registered', registered.indexOf(n) >= 0));
[...yml.matchAll(/name:\s*([a-z0-9-]+),\s*ch:\s*([0-9a-z_]+)/g)].forEach(x => {
  const f = path.join(ROOT, x[2] + '.md');
  check('lab ' + x[1] + ': host page ' + x[2] + ' exists and embeds it', fs.existsSync(f) && fs.readFileSync(f, 'utf8').indexOf('data-lab="' + x[1] + '"') >= 0);
});
const nLabs = listed.length;
['README.md', 'labs.md'].forEach(f => check(f + ' states the lab count (' + nLabs + ')', new RegExp('\\b' + nLabs + '\\b').test(fs.readFileSync(path.join(ROOT, f), 'utf8'))));

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
