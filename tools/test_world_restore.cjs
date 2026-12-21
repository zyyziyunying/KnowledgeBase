const test = require('node:test');
const assert = require('node:assert/strict');
const {migrateStudy, locatePot, garden, settle, continuous, snapshot, restore, withSave, ActionTrace}
  = require('./trace_world_restore.cjs');

for (const [id,t,phase,slot,steps] of [
  ['wait',30,'blocked','free',283],
  ['open',30,'walk','claimed',168],
  ['open',197,'walk','claimed',47],
  ['open',198,'idle','free',null],
]) {
  test(`${id} 第 ${t} 步退出，换进程读档后与原回放比较`, () => {
    const frames = ActionTrace.replay(id).frames;
    const live = frames[400];
    withSave(id,t,load => {
      const r = load({now:600, steps:400-t, moveAt:id === 'wait' ? 90 : undefined, observeOnly:true});
      assert.equal(r.start.phase,phase);
      assert.equal(r.start.slot,slot);
      assert.equal(r.completedAt,steps);
      assert.equal(r.newCommits,(live.commits ?? 0) - (frames[t].commits ?? 0));
      assert.equal(r.state.orb,live.orb ?? null);
      assert.equal(r.seated,live.person.sit === 1);
      assert.equal(r.state.target,live.target);
      assert.deepEqual(r.state.layout,live.layout);
      const {x,y,heading} = live.person;
      assert.deepEqual(r.state.actor,{x,y,heading});
    });
  });
}

test('离开十小时没有搬茶几的输入，仍在等同一张沙发', () => {
  const s = snapshot('wait',30);
  const before = structuredClone(s.actor);
  const r = restore(s,600,{steps:400});
  assert.equal(r.seated,false);
  assert.deepEqual(r.state.actor,before);
  assert.equal(r.state.target,'sofa');
  assert.equal(r.state.garden.flowers,5);
});

test('移位用新站位，目标删除或预订被拒时清除待办并保留宝珠', () => {
  const s = snapshot('open',30);
  for (const key of ['path','goal','slot','started']) assert.ok(!Object.hasOwn(s,key));
  s.layout.shelf.y = 2.05;
  const moved = restore(s,600,{steps:400});
  assert.ok(moved.open);
  assert.ok(Math.abs(moved.state.actor.y - 1.355) < 1e-6);
  for (const absent of [true,false]) {
    const old = snapshot('open',30);
    if (absent) delete old.layout.shelf;
    const r = restore(old,600,{steps:400,available:absent});
    assert.equal(r.start.reason,absent ? '目标消失' : '无法重新预订');
    assert.equal(r.start.slot,'free');
    assert.equal(r.state.target,null);
    assert.equal(r.state.orb,'carried');
    assert.equal(r.newCommits,0);
  }
});

test('已嵌珠的旧指令不能重放，未知版本和被占的落点拒绝加载', () => {
  const s = snapshot('open',198);
  s.target = 'shelf';
  const r = restore(s,10,{steps:60});
  assert.ok(r.open);
  assert.equal(r.newCommits,0);
  assert.equal(r.state.target,null);
  assert.throws(()=>restore({...s,version:9},10),/版本/);
  assert.throws(()=>restore({...s,actor:{...s.actor,...s.layout.table}},600),/角色落点无效/);
  assert.equal(s.garden.through,0);
});

test('缺失关键字段时停止恢复，保留原档，不能从零重复结算', () => {
  const saved = restore(snapshot('open',198),600).state;
  assert.equal(saved.garden.flowers,5);
  for (const through of [null,undefined,-1,'600']) {
    const damaged = {...saved,garden:{...saved.garden,through}};
    assert.throws(()=>restore(damaged,600),/庭院存档无效/);
    assert.equal(damaged.garden.flowers,5);
    assert.equal(damaged.garden.through,through);
  }
  assert.throws(()=>restore({...saved,actor:undefined},600),/角色落点/);
  assert.throws(()=>restore({...saved,orb:undefined},600),/宝珠归属/);
  assert.throws(()=>restore({...saved,target:undefined},600),/未知任务/);
});

test('拒绝写入不支持的坐姿，磁盘原档和结算时刻不变', () => {
  withSave('wait',30,load => {
    const before = load({op:'inspect'});
    assert.throws(()=>load({now:600,steps:370,moveAt:90}),/只允许站立存档/);
    assert.deepEqual(load({op:'inspect'}),before);
  });
});

test('区块失活期间只补世界实际走过的分钟，不受玩家离线奖励上限影响', () => {
  for (const now of [0,180,600]) {
    const unloaded = garden();
    settle(unloaded,now,{offline:false});
    assert.deepEqual(unloaded,continuous(now));
  }
});

test('补算逐分钟对照，检查搬椅、停雪、足迹与生长余量的边界', () => {
  for (let now=0; now<=720; now++) {
    const g = garden();
    settle(g,now);
    const live = continuous(now);
    if (now <= 480) assert.deepEqual(g,live);
    else assert.deepEqual(g,{...live,flowers:5,progress:30});
  }
  const g = garden();
  settle(g,360);
  assert.deepEqual(g.exposed,[0,360]);
  settle(g,600);
  assert.deepEqual(g.exposed,[240,360]);
  assert.deepEqual(g,continuous(600)); // Two shorter absences, each below the cap.
});

test('时钟倒退不降低结算时间，超出上限的部分不能靠重复登录领取', () => {
  const g = garden();
  assert.deepEqual(settle(g,600),{elapsed:600,credit:480});
  const old = structuredClone(g);
  for (const now of [600,500,600]) {
    assert.equal(settle(g,now).credit,0);
    assert.deepEqual(g,old);
  }
  assert.equal(settle(g,660).credit,60);
  assert.equal(g.flowers,6);
  assert.equal(g.progress,0);
  assert.throws(()=>settle(g,NaN),/时间/);
});

test('书房旧档按归属迁移，搬桌时花随桌走，缺失原桌时收回', () => {
  const s = migrateStudy('{"x":1,"y":2,"q":1,"slot":"A"}');
  assert.deepEqual(locatePot(s,['desk']).xyz,[2.52,2.55,72]);
  s.desk.x++;
  assert.deepEqual(locatePot(s,['desk']).xyz,[3.52,2.55,72]);
  assert.deepEqual(locatePot(s,['cabinet']),{location:'storage'});
  const c = migrateStudy('{"x":1,"y":2,"q":1,"slot":"high"}');
  assert.deepEqual(locatePot(c,['cabinet']).xyz,[2.61,.49,55]);
  assert.throws(()=>migrateStudy('{"x":1,"y":2,"q":1,"slot":"low"}'),/布局无效/);
  assert.throws(()=>migrateStudy('{"version":99,"x":1,"y":2,"q":1,"slot":"A"}'),/版本号/);
});

for (const interrupt of ['before','after']) {
  test(`COMMIT ${interrupt} 中断进程，重试不会重复嵌珠或增产`, () => {
    withSave('open',197,load => {
      const req = {now:600,steps:100};
      const before = interrupt === 'before';
      assert.equal(load({...req,interrupt}).interrupted,before ? 71 : 72);
      const check = load({op:'inspect'});
      assert.equal(check.orb,before ? 'carried' : 'embedded');
      assert.equal(check.target,before ? 'shelf' : null);
      assert.equal(check.garden.through,before ? 0 : 600);
      assert.equal(check.garden.flowers,before ? 0 : 5);
      const first = load(req);
      assert.equal(first.newCommits,before ? 1 : 0);
      assert.equal(first.time.credit,before ? 480 : 0);
      assert.equal(first.state.garden.flowers,5);
      assert.ok(first.open);
      const retry = load(req);
      assert.equal(retry.newCommits,0);
      assert.equal(retry.time.credit,0);
      assert.deepEqual(retry.state,first.state);
    });
  });
}
