// node --test tools/test_touch_deformation.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const html = readFileSync(join(__dirname, '../knowledge/game/game-feel/按压形变实验.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// 用实验本身的事件处理器，按指定时刻提交动画帧，读取页面数值和截面绘制坐标。
function experiment(ratio) {
  let now = 0, id = 0, marker;
  const frames = new Map();
  const noop = () => {};
  const context = {
    createImageData: (w,h) => ({data: new Uint8ClampedArray(4*w*h)}),
    putImageData: noop, setLineDash: noop, beginPath: noop, moveTo: noop, lineTo: noop,
    arc: noop, stroke: noop, fill: noop, clearRect: noop
  };
  const pad = {
    width: 400, height: 264, getContext: () => context, setPointerCapture: noop,
    getBoundingClientRect: () => ({left:0, top:0, width:400, height:264})
  };
  const cut = {width:800, height:176};
  const graph = {...context, canvas:cut, arc(x,y,r) { marker = {x,y,r}; }};
  cut.getContext = () => graph;
  const elements = {pad,cut,ratio:{value:ratio},radius:{value:0.22},depth:{},state:{},
    hold:{},release:{},rest:{},live:{},r:{},z:{}};
  runInNewContext(script, {
    document: {getElementById: key => elements[key]}, window: {},
    performance: {now: () => now},
    requestAnimationFrame: cb => { frames.set(++id,cb); return id; },
    cancelAnimationFrame: key => frames.delete(key)
  });
  function send(handler,t) {
    now = t;
    handler({timeStamp:t, pointerId:1, button:0, clientX:200, clientY:132});
  }
  return {
    release: t => send(elements.release.onclick,t),
    down: t => send(pad.onpointerdown,t),
    up: t => send(pad.onpointerup,t),
    frame(t) {
      now = t;
      const callbacks = [...frames.values()];
      frames.clear();
      for (const callback of callbacks) callback(t);
      return {depth:Number(elements.depth.textContent), marker, height:cut.height};
    }
  };
}

test('同一次 32 ms 短按在不同绘制时序下保持相同的回弹', () => {
  const samples = [];
  for (const hz of [30,60,120]) {
    const demo = experiment(0.30);
    demo.release(0);
    demo.frame(2000);
    demo.down(2000);
    for (let i=1; i*1000/hz<32; i++) demo.frame(2000+i*1000/hz);
    demo.up(2032);
    samples.push(demo.frame(2082).depth);
  }
  // 对正文的弹簧方程独立做 10 μs 步长的中点积分。初值 (0.025,0)，
  // 32 ms 时为 (0.101902,2.111320)，再释放 50 ms 得 0.129907，页面显示三位小数。
  assert.deepEqual(samples,[0.130,0.130,0.130]);
});

test('低阻尼反弹中再次短按，两个峰值及完整标记均在截面内', () => {
  const demo = experiment(0.10);
  demo.release(0);
  demo.frame(158);
  demo.down(158);
  demo.frame(175);
  demo.up(175);
  const peaks = [demo.frame(253),demo.frame(411)];
  assert.deepEqual(peaks.map(p => p.depth),[0.262,-0.191]);
  assert.ok(peaks[0].marker.y > peaks[1].marker.y);
  for (const {marker:{y,r},height} of peaks) {
    assert.ok(y-r >= 0 && y+r <= height, JSON.stringify(peaks));
  }
});
