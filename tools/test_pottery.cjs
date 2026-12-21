const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const page = readFileSync(join(__dirname, '../knowledge/game/scene-design/陶罐受光实验.html'), 'utf8');
const program = page.split('<script>')[1].split('// 画布与控件')[0];
const {sample, light, shade, W, H} = runInNewContext(program + '\n({sample, light, shade, W, H})');
const rgb = (p, a, overrides={}, baked=false) =>
  shade(p, light(a), {mask:'g', normal:true, night:false, ...overrides}, baked);

test('所有有颜色的像素都有单位法线与合法遮罩，背景透明', () => {
  assert.equal(sample(0, 0), undefined);
  let count = 0;
  for (let y=0; y<H; y++) for (let x=0; x<W; x++) {
    const p = sample(x, y);
    if (!p) continue;
    count++;
    assert.ok(Math.abs(Math.hypot(...p.n)-1) < 1e-6);
    assert.ok(p.g >= 0 && p.g <= 1);
  }
  assert.ok(count > W*H/3);
});

test('相同纹样的两侧在左右换光时互换明暗，预画的左光压暗右侧', () => {
  const left=sample(80,210),right=sample(280,210);
  assert.deepEqual(left.color,right.color);
  for (const night of [true,false]) {
    assert.ok(rgb(right,60,{night})[1] > rgb(left,60,{night})[1]);
    assert.ok(rgb(right,-60,{night})[1] < rgb(left,-60,{night})[1]);
    assert.ok(rgb(right,60,{night},true)[1] < rgb(right,60,{night})[1]);
  }
});

test('关闭法线并移除边光后，只有预画光的主图仍保留左右差别', () => {
  const options={mask:'r',normal:false};
  const a=sample(80,210), b=sample(280,210);
  assert.deepEqual(rgb(a,60,options),rgb(b,60,options));
  assert.notDeepEqual(rgb(a,60,options,true),rgb(b,60,options,true));
});

test('关闭法线后，主光和轮廓光都忽略像素朝向，仍保留 G 通道的选区', () => {
  const edge = sample(328,210);
  const flipped = {...edge, n:[-edge.n[0],edge.n[1],edge.n[2]]};
  for (const mask of ['g','r','all']) {
    const options = {mask, normal:false};
    assert.deepEqual(rgb(edge,60,options), rgb(flipped,60,options));
  }
  assert.ok(rgb(edge,60,{normal:false})[1] > rgb(edge,60,{normal:false,mask:'r'})[1]);
});

test('G 通道只放过边光，R 为空时仍然保留主光', () => {
  const center=sample(180,210),edge=sample(328,210);
  assert.equal(center.g,0);
  assert.ok(edge.g>.8);
  assert.deepEqual(rgb(center,60),rgb(center,60,{mask:'r'}));
  assert.ok(rgb(edge,60)[1]>rgb(edge,60,{mask:'r'})[1]);
  assert.ok(rgb(center,60,{mask:'all'})[1]>rgb(center,60)[1]);
  assert.ok(rgb(edge,60,{mask:'r'})[1]>rgb(edge,-60,{mask:'r'})[1]);
});
