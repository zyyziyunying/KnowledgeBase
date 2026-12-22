const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

const read = file => readFileSync(join(__dirname, '../knowledge/game', file), 'utf8');
const {Furnish, ActionTrace} = Function(
  read('scene-design/free-room.js') + '\n' + read('game-runtime/action-trace.js') +
  '\nreturn {Furnish, ActionTrace}'
)();
const {Home, navigation, clearLine, affordances} = Furnish;
const {cases, candidates, replay, Socket} = ActionTrace;
const frames = id => replay(id).frames;
function near(a,b) { assert.ok(Math.abs(a-b)<1e-6, a+' ≠ '+b); }

test('中间站位胜过更短的右侧路线，去掉偏好会改变结果', () => {
  const h = new Home();
  const options = candidates(h, 'sofa');
  assert.deepEqual(options.map(o=>o.distance.toFixed(3)), ['3.675','4.074','3.285']);
  near(options[2].cost - options[2].distance, .492);
  assert.ok(options[0].cost < options[2].cost);
  h.command('sofa');
  near(h.goal.x, -.78);
  const neutral = options.map(o=>({...o.point, penalty:0}));
  near(h.nav.plan(h.person, neutral).goal.x, -.37);
  assert.equal(clearLine(h.person,h.goal,h.nav.blocks), false);
  near(h.path[0].x, .542);
  near(h.path[0].y, .282);
});

test('十三种情境的步长、碰撞与站位均按当时布局检查，落座和起身单独验证', () => {
  assert.equal(Object.keys(cases).length,13);
  for (const id of Object.keys(cases)) {
    const {frames: seq, events} = replay(id);
    assert.ok(events.some(e=>e.t===cases[id][2]));
    let nav, layout;
    for (const f of seq) {
      if (layout !== f.layout) {
        layout = f.layout;
        nav = navigation(layout);
      }
      if (f.goal) assert.ok(affordances(layout[f.target]).some(p=>p.x===f.goal.x && p.y===f.goal.y));
      if (f.person.sit>0) {
        const {x,y,seat} = f.goal;
        const s = f.person.sit, u = s*s*(3-2*s);
        near(f.person.x,x+(seat.x-x)*u);
        near(f.person.y,y+(seat.y-y)*u);
      } else {
        assert.ok(nav.walkable(f.person),id+' '+f.t);
      }
      if (!f.t) continue;
      const prev = seq[f.t-1];
      if (prev.phase==='walk') {
        assert.ok(Math.hypot(f.person.x-prev.person.x, f.person.y-prev.person.y) <= 1.42/60+1e-6);
        // A furniture edit at t occurs after the movement from t-1 to t.
        const bounds = prev.layout===layout ? nav.blocks : navigation(prev.layout).blocks;
        assert.ok(clearLine(prev.person, f.person, bounds),id+' '+f.t);
      }
    }
  }
});

test('第 30 步挪茶几，旧线穿过新障碍，小人换路但保留原座位', () => {
  const a=frames('normal'), b=frames('detour');
  assert.deepEqual(a[30].person,b[30].person);
  assert.deepEqual(a[30].goal,b[30].goal);
  const nav=navigation(b[30].layout);
  assert.ok(!clearLine(b[30].person,a[30].path[0],nav.blocks));
  assert.ok(clearLine(b[30].person,b[30].path[0],nav.blocks));
  assert.equal(b[221].person.sit,1);
  assert.equal(a[223].person.sit,1);
});

test('等待时丢弃旧路线，手动指令可恢复，取消后让路不复活', () => {
  const a=frames('wait'), b=frames('cancel');
  assert.equal(a[30].phase,'blocked');
  assert.equal(a[30].target,'sofa');
  assert.equal(a[30].goal,null);
  assert.deepEqual(a[30].path,[]);
  assert.deepEqual(a[119].person,a[30].person);
  assert.equal(a[120].phase,'walk');
  assert.equal(a[313].person.sit,1);
  assert.deepEqual(a[120].layout,b[120].layout);
  assert.ok(b.slice(75).every(f=>!f.target && f.phase==='cancelled' && f.person.sit===0));
});

test('目标移动要更新接近点，已坐下时先起身再搬动', () => {
  const moved=frames('moved'), rise=frames('rise');
  near(moved[29].goal.y,.64);
  near(moved[30].goal.y,.41);
  near(moved[222].person.y,.99);
  assert.equal(rise[250].phase,'rise');
  assert.ok(rise[250].pending);
  near(rise[294].layout.sofa.y,1.78);
  near(rise[295].layout.sofa.y,1.88);
  assert.equal(rise[295].person.sit,0);
  assert.equal(rise[367].person.sit,1);
});

// Characterize the current model. The two resumptions are not a design requirement.
test('同一步搬沙发、取消和推进：对照到达与刚开始落座的六种顺序', t => {
  for (const step of [156, 179]) {
    const resumed = [];
    for (const order of ['进搬停', '进停搬', '搬进停', '搬停进', '停进搬', '停搬进']) {
      const h = new Home();
      h.command('sofa');
      const advance = () => h.tick(1/60);
      for (let i=1; i<step; i++) advance();
      assert.equal(h.phase, step === 156 ? 'walk' : 'sit');
      assert.equal(h.person.sit, 0);
      const from = {x:h.person.x, y:h.person.y};
      const originalGoal = h.goal;
      let movedGoal;
      const operations = {
        进: advance,
        搬: () => {
          assert.equal(h.move({...h.layout.sofa, y:1.88}), '');
          if (order === '搬进停') movedGoal = h.goal;
        },
        停: () => h.command(null),
      };
      const trace = [];
      for (const op of order) {
        operations[op]();
        trace.push([h.phase, h.pending?.id ?? '-', h.next ?? '-'].join('/'));
      }
      if (order.startsWith('进')) {
        assert.equal(trace[0], step === 156 ? 'turn/-/-' : 'sit/-/-');
        if (step === 179) {
          // Distinguish a skipped cancellation from a cleared target written back by move().
          assert.equal(trace[1], order === '进搬停' ? 'rise/sofa/sofa' : 'rise/-/-');
          assert.equal(trace[2], 'rise/sofa/sofa');
        }
      }
      for (let i=0; i<180; i++) advance();
      assert.equal(h.layout.sofa.y, 1.88);
      assert.ok(!h.pending);
      const {x, y, sit} = h.person;
      const position = [x, y].map(n => n.toFixed(4)).join(',');
      t.diagnostic(`${step} ${order} ${trace.join(' → ')} → ${h.phase} (${position})`);
      if (sit === 1) {
        assert.equal(h.phase, 'use');
        assert.equal(h.action, 'sofa');
        resumed.push(order);
      } else {
        assert.equal(sit, 0);
        assert.equal(h.phase, 'idle');
        assert.equal(h.action, null);
        if (order === '搬进停') {
          // A single step toward the new approach point, before cancellation.
          const dx = movedGoal.x - from.x, dy = movedGoal.y - from.y;
          const fraction = (1.42/60) / Math.hypot(dx, dy);
          assert.ok(movedGoal.y > originalGoal.y && fraction < 1);
          near(x, from.x + fraction*dx);
          near(y, from.y + fraction*dy);
        } else {
          const stop = order.startsWith('进') ? originalGoal : from;
          near(x, stop.x);
          near(y, stop.y);
        }
      }
    }
    assert.deepEqual(resumed, step === 156 ? [] : ['进搬停', '进停搬']);
  }
});

test('同一条受阻指令，手动持续等，自动按固定顺序切到茶几', () => {
  const autoTrace=frames('auto');
  assert.equal(autoTrace[98].phase,'blocked');
  assert.equal(autoTrace[99].target,'table');
  assert.equal(autoTrace[189].phase,'drink');
  assert.equal(autoTrace[388].phase,'idle');
  for (const auto of [true,false]) {
    const h=new Home();
    h.auto=auto;
    if (auto) h.choose(); else h.command('sofa');
    assert.equal(h.action,'sofa');
    for(let i=0;i<30;i++)h.tick(1/60);
    assert.equal(h.move({...h.layout.table,x:-.78,y:.48}),'');
    assert.equal(h.phase,'blocked');
    for(let i=0;i<(auto?75:600);i++)h.tick(1/60);
    assert.equal(h.action,auto?'table':'sofa');
    assert.equal(h.phase,auto?'walk':'blocked');
  }
});

test('灯的开关状态只在使用动作越过生效点时翻转，之后取消不会回滚', () => {
  for (const stopAt of [316,317]) {
    const h=new Home();
    h.command('lamp');
    for(let i=0;i<stopAt;i++)h.tick(1/60);
    assert.equal(h.phase,'use');
    h.command(null);
    for(let i=0;i<120;i++)h.tick(1/60);
    assert.equal(h.lit,stopAt===317);
  }
});

test('先预订再占用，嵌珠只生效一次，失效、取消和超时都释放位置', () => {
  const expected={open:198,retry:288,shift:187,removed:null,abort:null,timeout:null};
  for (const [id,at] of Object.entries(expected)) {
    const seq=frames(id);
    assert.equal(seq[0].slot,'claimed');
    assert.equal(seq.at(-1).slot,'free');
    assert.equal(seq.at(-1).target,null);
    if (at!==null) {
      assert.equal(seq[at-24].slot,'occupied');
      assert.equal(seq[at-1].orb,'carried');
      assert.ok(seq.slice(at).every(f=>f.commits===1 && f.orb==='embedded' && f.slot==='free'));
    } else {
      assert.ok(seq.every(f=>f.commits===0 && f.orb==='carried'));
    }
  }
  assert.equal(frames('retry')[30].slot,'free');
  assert.equal(frames('retry')[120].slot,'claimed');
  const timed=frames('timeout');
  assert.equal(timed[149].phase,'blocked');
  assert.equal(timed[150].phase,'failed');
  assert.equal(timed[180].phase,'failed');
  assert.equal(frames('abort')[189].slot,'occupied');
  assert.equal(frames('abort')[190].phase,'cancelled');
  assert.equal(frames('removed')[180].phase,'failed');
});

test('提交前最后一次复查，失去宝珠、站位、朝向、预订或收到新任务都不能开门', () => {
  for (const reason of ['orb','position','heading','slot','replace','cancel']) {
    const h=new Home(), gate=new Socket(h);
    h.command('shelf');
    gate.check(0);
    for(let t=1;t<=174;t++){ h.tick(1/60); gate.check(t); }
    assert.equal(gate.slot,'occupied');
    if (reason==='orb') gate.orb='missing';
    if (reason==='position') h.person.x+=.2;
    if (reason==='heading') h.person.heading+=Math.PI;
    if (reason==='slot') gate.slot='free';
    if (reason==='replace') h.command('table');
    gate.check(198,reason==='cancel');
    assert.equal(gate.commits,0);
    assert.equal(gate.slot,'free');
    assert.equal(h.action,reason==='replace'?'table':null);
  }
});

test('预订意外丢失时中止，不能在走路或转身的下一步自行恢复', () => {
  for (const [step, phase] of [[30,'walk'], [155,'turn']]) {
    const h = new Home(), gate = new Socket(h);
    h.command('shelf');
    gate.check(0);
    for (let t=1; t<=210; t++) {
      if (!gate.end && gate.started === null) h.tick(1/60);
      if (t === step) {
        assert.equal(h.phase, phase);
        assert.equal(gate.slot, 'claimed');
        gate.slot = 'free';
      }
      gate.check(t);
      if (t === step) assert.equal(gate.end, 'failed');
    }
    assert.equal(gate.slot, 'free');
    assert.equal(gate.orb, 'carried');
    assert.equal(gate.commits, 0);
    assert.equal(h.action, null);
  }
});
