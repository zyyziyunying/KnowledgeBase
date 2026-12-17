// Run with Node.js. Use the experiment's software renderer without a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dir = path.join(__dirname, '../knowledge/game/scene-art');
const article = fs.readFileSync(path.join(dir, '游戏道具如何融入场景.md'), 'utf8');
const html = fs.readFileSync(path.join(dir, '长椅对照实验.html'), 'utf8');
const source = html.split('<script>')[1].split('const presets=')[0];
const sizes = [...html.matchAll(/<figure>[^]*?<canvas width="(\d+)" height="(\d+)"/g)];
assert.equal(sizes.length, 7);
assert(sizes.every(([, w, h]) => w === '540' && h === '450'), 'Check the documented canvas size');
class ImageData {
  constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); }
}
const frames = [];
const canvases = Array.from({ length: 7 }, (_, index) => ({
  width: 540, height: 450,
  getContext() {
    return { putImageData(img) { frames[index] = img.data.slice(); } };
  },
}));
const elements = { parts: { hidden: true } };
const document = {
  getElementById: id => elements[id] ??= { checked: true },
  querySelectorAll: selector => selector === '#views canvas' ? canvases : [],
};
const labApi = vm.runInNewContext(source + `
  ({ view, draw, buffer, proxyWithRails, nearestFrame, adjacentFrames, crossfade, render, atlas,
     focusBlend() { pair = 'fg'; },
     setCount(n) { directions = n; } })
`, { ImageData, document, Uint8ClampedArray });
const { view, draw, buffer, proxyWithRails, nearestFrame, adjacentFrames, crossfade, render, atlas } = labApi;
const counts = [1, 4, 8, 16, 32];
assert.equal(new Set(atlas).size, 32);
assert.equal(nearestFrame(22, 8).angle, 0);
assert.equal(nearestFrame(23, 8).angle, 45);
assert.equal(nearestFrame(45, 4).angle, 90);

// Each switch should change only the columns that consume it.
function compareControl(id, affected, pose, light) {
  render(pose, 0, light);
  const enabled = frames.slice();
  elements[id].checked = false;
  render(pose, 0, light);
  elements[id].checked = true;
  for (let i = 0; i < frames.length; i++) {
    if (affected.includes(i)) assert.notDeepEqual(frames[i], enabled[i], id);
    else assert.deepEqual(frames[i], enabled[i], id);
  }
}
compareControl('split', [1], 'seat', -60);
compareControl('cast', [1], 'none', 60);
compareControl('relight', [1], 'none', 60);
compareControl('proxyCast', [3, 5, 6], 'back', 0);
compareControl('proxyDepth', [3, 5, 6], 'seat', -60);
compareControl('rails', [3, 5, 6], 'seat', -60);
const baselineSwitches = ['split', 'cast', 'relight', 'proxyDepth', 'proxyCast'];
for (const id of baselineSwitches) elements[id].checked = false;
render('seat', 0, 60);
assert.deepEqual(frames[1], frames[0]);
assert.deepEqual(frames[3], frames[0]);
for (const id of baselineSwitches) elements[id].checked = true;

for (const n of counts) {
  assert.equal(nearestFrame(180, n).sprite, nearestFrame(-180, n).sprite);
  labApi.setCount(n);
  render('seat', 0, -60);
  assert.deepEqual(frames[5], frames[3]);
  assert.deepEqual(frames[6], frames[5]);
}
labApi.setCount(8);
render('seat', 45, -60);
const eight = frames.slice();
labApi.setCount(4);
render('seat', 45, -60);
for (let i = 0; i < 5; i++) assert.deepEqual(frames[i], eight[i]);
assert.notDeepEqual(frames[5], eight[5]);

// Compare whole silhouettes, before the bear hides part of the bench.
const proxy = buffer(true);
const results = counts.map(count => ({ count, sum: 0, min: Infinity, angle: 0 }));
for (let angle = -180; angle < 180; angle++) {
  proxy.z.fill(-100);
  draw(proxy, view(32 + angle), proxyWithRails);
  for (const row of results) {
    const { sprite, error } = nearestFrame(angle, row.count);
    assert(error <= 180 / row.count);
    let intersection = 0, union = 0;
    for (let i = 0; i < sprite.length; i++) {
      const a = sprite[i] !== 0, b = proxy.z[i] > -100;
      intersection += a && b;
      union += a || b;
    }
    const iou = intersection / union;
    row.sum += iou;
    if (iou < row.min) { row.min = iou; row.angle = angle; }
  }
}
console.table(results.map(row => ({
  directions: row.count,
  meanIoU: (row.sum / 360).toFixed(4),
  minIoU: row.min.toFixed(4),
  worstAngle: row.angle,
})));

// G uses premultiplied alpha. A transparent endpoint must not tint an opaque one.
const output = new Uint8ClampedArray([0, 0, 255, 0, 0, 0, 255, 255]);
crossfade(new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255]), output, 0.5);
assert.deepEqual([...output], [255, 0, 0, 128, 128, 0, 128, 255]);
labApi.focusBlend();
const transitions = [];
for (const n of counts.slice(1)) {
  labApi.setCount(n);
  const step = 360 / n;
  const { a, b, t } = adjacentFrames(step / 2, n);
  assert.equal(t, 0.5);
  assert.equal(a, atlas[0]);
  assert.equal(b, atlas[32 / n]);
  assert.equal(adjacentFrames(-step / 2, n).b, a);
  assert.equal(adjacentFrames(-180, n).a, adjacentFrames(180, n).a);
  for (const angle of [-180, -step, step, 180]) {
    render('seat', angle, 30);
    assert.deepEqual(frames[5], frames[6]);
  }
  render('seat', step / 2, -60);
  assert.notDeepEqual(frames[5], frames[6]);
  // The pre-composite bench masks are binary. Only their symmetric difference
  // becomes translucent at the midpoint or changes alpha in this interval.
  let exclusive = 0, union = 0;
  for (let i = 0; i < a.length; i++) {
    exclusive += !!a[i] !== !!b[i];
    union += !!a[i] || !!b[i];
  }
  const lo = step / 2 - 0.5, hi = step / 2 + 0.5;
  assert.equal(nearestFrame(lo, n).sprite, a);
  assert.equal(nearestFrame(hi, n).sprite, b);
  // With no actor, an opaque bench pixel beside clear sky isolates the
  // displayed alpha. Check both sides of the nearest-frame switch.
  for (const angle of [lo, hi]) {
    render('none', angle, -60);
    const weight = adjacentFrames(angle, n).t;
    let checked = 0;
    for (let i = 0; i < a.length; i++) {
      if (!!a[i] === !!b[i]) continue;
      const alpha = frames[6][4 * i + 3];
      if (alpha === 255) continue; // Opaque ground beneath this pixel.
      assert.equal(alpha, Math.round(255 * (a[i] ? 1 - weight : weight)));
      checked++;
    }
    assert(checked > 0);
  }
  const delta = adjacentFrames(hi, n).t - adjacentFrames(lo, n).t;
  assert(Math.abs(delta - 1 / step) < 1e-10);
  transitions.push({
    directions: n, midpoint: step / 2, nearestAlphaDelta: exclusive,
    blendAlphaDelta: (exclusive * delta).toFixed(1),
    halfAlphaPercent: (100 * exclusive / union).toFixed(1),
  });
}
console.table(transitions);

// Keep the published tables as the single baseline. Compare at their displayed precision.
function checkRows(heading, expected) {
  const section = article.split('#### ' + heading + '\n')[1].split('\n##')[0];
  const rows = section.split('\n').filter(line => line.startsWith('|')).slice(2);
  const cells = rows.map(row => row.split('|').slice(1, -1).map(cell =>
    cell.trim().replaceAll(',', '').replaceAll('−', '-')));
  assert.deepEqual(cells, expected, heading);
}
checkRows('一整圈的结果', results.map(({count, sum, min, angle}) => [
  count === 1 ? 'D 固定单图' : 'F ' + count + ' 张',
  count === 1 ? '—' : 360 / count + '°',
  (100 * sum / 360).toFixed(1) + '%', (100 * min).toFixed(1) + '%',
  (angle > 0 ? '+' : '') + angle + '°',
]));
checkRows('把换图跳变和重影分开量', transitions.map(row => [
  String(row.directions), row.midpoint + '°', String(row.nearestAlphaDelta),
  row.blendAlphaDelta, row.halfAlphaPercent + '%',
]));
