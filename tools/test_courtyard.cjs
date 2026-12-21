const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const page = readFileSync(join(__dirname, '../knowledge/game/scene-design/小院换景实验.html'), 'utf8');
const logic = page.split('<script>')[1].split('// 绘制小院')[0];
const {scene, insideWindow, places} = runInNewContext(logic + '\n({scene, insideWindow, places})');
const view = overrides => scene({
  time:1260, light:'auto', place:1, shade:true, tint:true, warm:true, ...overrides
});

test('午后和夜晚的两端，以及自动开灯的过渡', () => {
  const noon = view({time:840}), dusk = view({time:1110}), night = view();
  assert.equal(noon.sun, 1);
  assert.equal(noon.lamp, 0);
  assert.equal(noon.night, 0);
  assert.ok(dusk.lamp > 0 && dusk.lamp < 1 && dusk.night > 0 && dusk.night < 1);
  assert.equal(night.sun, 0);
  assert.equal(night.lamp, 1);
  assert.equal(night.woodNight, 1);
  for(let time=841; time<=1260; time++) {
    const a=view({time:time-1}), b=view({time});
    assert.ok(b.night>=a.night && b.lamp>=a.lamp && b.sun<=a.sun);
  }
});

test('移动、收起与旧影子对照', () => {
  for(const place of [0,1,2]) {
    assert.equal(view({place}).shadow, places[place]);
    assert.equal(view({place,shade:false}).shadow, places[0]);
  }
  assert.equal(view({place:2}).pos, undefined);
  assert.equal(view({place:2}).woodLight, 0);
});

test('手动点灯、环境色和局部受光可以分别改变', () => {
  assert.ok(view().woodLight>0);
  assert.equal(view({light:'off'}).woodLight, 0);
  assert.equal(view({light:'on',time:840}).lamp, 1);
  assert.equal(view({place:0}).woodLight, 0);
  assert.equal(view({warm:false}).lamp, 1);
  assert.equal(view({warm:false}).woodLight, 0);
  assert.equal(view({tint:false}).woodNight, 0);
  assert.equal(view({tint:false}).woodLight, view().woodLight);
  assert.equal(insideWindow(648,245), true);
  assert.equal(insideWindow(780,250), false);
  for(const [x,y] of places) assert.equal(insideWindow(x,y), false);
});
