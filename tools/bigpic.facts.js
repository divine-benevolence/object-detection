/* [computed value, words in _data/bigpic.yml that contain it] */
module.exports = W => [
  [W.farw, 'is 14 numbers wide'], [W.sim.gts.length, 'Here there are 6 things'], [W.iou.toFixed(2), 'Here that is 0.56'], [W.places.toLocaleString('en-US'), '5,040 places together'],
  [W.sim.above.length, '30 frames are left for 6 things'], [W.sim.out.length, '30 frames become 7'], [W.sim.falseAlarms === 1 && W.sim.out.filter(d => d.gt === 5).length === 2 && 'there twice', 'the person far away is there twice'], [W.inDog, '12 places lie inside the frame'],
  [W.learn[0].iou.toFixed(2), 'grows from 0.09'], [W.learn[4].iou.toFixed(2), 'to 0.92 in four jumps'], [W.ap.toFixed(2), 'Here it is 1.00'], [W.hits.indexOf(false) === W.hits.length - 1 && 'last', 'The wrong one comes last'],
  [W.farw * 3, 'was 42 dots wide'], [W.cells.toFixed(2), 'that is 1.75 squares'], [W.tokens.tokens, 'takes about 21 pieces'], [W.ms.toFixed(1), 'leaves 33.3 milliseconds'], [Math.round(100 * W.q[0]), '98 % overlap'], [Math.round(100 * W.q[2]), 'only 86 % is left'],
  [Math.round(100 * Math.max(...W.months.slice(0, 1))), 'falls from 86'], [Math.round(100 * Math.min(...W.months)), 'to 69 %']];
