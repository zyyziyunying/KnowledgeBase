// node --test tools/test_jelly_shader.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const html = readFileSync(join(__dirname, '../knowledge/game/shaders/deformation/果冻按压实验.html'), 'utf8');
const model = html.match(/<script id="model">([\s\S]*?)<\/script>/)[1];
const { evolve, replay, height, projection, depthLabel, contact } =
  runInNewContext(model + '\n({evolve,replay,height,projection,depthLabel,contact})');
function close(a, b, eps = 1e-9) {
  assert.ok(Math.abs(a-b) < eps, a + ' != ' + b);
}

test('指针到达右边缘后继续向右不回跳，侧视时忽略纵向输入', () => {
  const edge = contact(1,0,1);
  close(edge.x,.72);
  close(contact(edge.x+.05,edge.y,1).x,edge.x);
  const diagonal = contact(.6,.6,1);
  close(Math.hypot(diagonal.x,diagonal.y),.72);
  const side = contact(.72,.05,Math.cos(82*Math.PI/180));
  close(side.x,.72);
  close(side.y,0);
});

test('经过静止面且还有速度时，读数不提前宣布回位', () => {
  const label = (ms,mode) => depthLabel({...replay(ms,mode),y:0});
  for(const ms of [2340,2350]) assert.equal(label(ms,'spring'),'接近原位');
  assert.equal(label(2360,'spring'),'下沉 0.001');
  assert.equal(label(980,'snap'),'已回位');
  assert.equal(label(2400,'soft'),'已回位');
});

test('同一处凹陷，截面变化相同，正面与侧面的投影差异不同', () => {
  const s = {...replay(0,'spring'), y:0};
  const drop = height(0,0,0,0,0) - height(0,0,1,0,0);
  close(drop, .5908);
  for (const angle of [0,36,82]) {
    const theta = angle * Math.PI / 180;
    const at = d => projection(s,Math.cos(theta),Math.sin(theta),d);
    close(at(0)[1]-at(1)[1], drop*Math.sin(theta));
    close(at(0)[0],at(1)[0]);
  }
  close(projection({...s,x:.36},1,0,1)[0],.36*1.16);
});

test('正面拖动时的首次越界采样与读数舍入', () => {
  function offset(ms) {
    const s = {...replay(ms,'spring'), y:0};
    return projection(s,1,0,s.d)[0]-projection(s,1,0,0)[0];
  }
  for(let ms=0;ms<410;ms+=10) assert.ok(offset(ms)<=.05);
  assert.ok(offset(410)>.05);
  assert.equal(offset(410).toFixed(3),'0.050');
  assert.ok(Number(offset(420).toFixed(3))>.05);
  assert.equal(offset(500).toFixed(3),'0.056');
});

test('三种松手方式在 980 ms 的读数及第二次接管', () => {
  for (const [mode,expected] of [['spring',-.236],['soft',.098],['snap',0]]) {
    const s = replay(980,mode);
    assert.ok(s.held);
    close(.5908*s.d,expected,.0005);
    const before = evolve({d:1,v:0},.180,false,mode);
    close(before.d,s.d);
    close(before.v,s.v);
    assert.equal(replay(1330,mode).held,false);
    assert.ok(Math.abs(replay(2400,mode).d)<.005);
  }
  assert.ok(replay(900,'spring').d>0 && replay(910,'spring').d<0);
  assert.ok(replay(980,'spring').v<0 && replay(990,'spring').v>0);
});

test('固定回放与按事件分段的逐帧计算一致', () => {
  for (const fps of [30,60,120]) {
    for (const mode of ['soft','spring']) {
      let state = {d:1,v:0}, last = 0;
      for (const [end,held] of [[800,true],[980,false],[1330,true],[2400,false]]) {
        while (last < end) {
          const now = Math.min(end,last+1000/fps);
          state = evolve(state,(now-last)/1000,held,mode);
          close(state.d,replay(now,mode).d);
          close(state.v,replay(now,mode).v);
          last=now;
        }
      }
    }
  }
});

test('短按后释放，用独立的微步积分检查运动方向和速度', () => {
  const pressed = evolve({d:0,v:0},.032,true,'spring');
  const actual = evolve(pressed,.05,false,'spring');
  let d=0,v=0;
  const dt=1e-5;
  for(let i=0;i<8200;i++){
    const [w,z,target]=i<3200?[30,1,1]:[18,.28,0];
    const acc=(x,u)=>w*w*(target-x)-2*z*w*u;
    const vm=v+dt*.5*acc(d,v);
    v+=dt*acc(d+dt*.5*v,vm);
    d+=dt*vm;
  }
  close(d,actual.d,1e-6);
  close(v,actual.v,1e-6);
});
