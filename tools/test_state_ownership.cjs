'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {Session,begin,compare,trace} = require('./trace_state_ownership.cjs');
const restore = s => Session.load(JSON.parse(JSON.stringify(s.save())));

function unchanged(s,method,permit,expected = 'stale') {
  const before = s.state, current = s.permit, facts = s.events;
  assert.equal(s[method](permit),expected);
  assert.deepEqual(s.state,before);
  assert.equal(s.permit,current);
  assert.deepEqual(s.events,facts);
}

test('取消、重订、旧释放晚到两次、正常释放与重复释放的逐行记录', () => {
  assert.deepEqual(trace().map(r => [r.outcome,r.task,r.grant,r.phase,r.seatedAt,r.events]), [
    ['reserved',1,1,'reserved',null,1],
    ['cancelled',null,null,'idle',null,2],
    ['reserved',2,2,'reserved',null,3],
    ['stale',2,2,'reserved',null,3],
    ['seated',2,2,'occupied',1,4],
    ['stale',2,2,'occupied',1,4],
    ['released',null,null,'idle',null,5],
    ['stale',null,null,'idle',null,5],
  ]);
});

test('注册时保存凭据和执行时现取凭据，只有后者误清新占用', () => {
  for (const capture of [true,false]) {
    const s = begin();
    const late = capture ? s.callbacks().release : () => s.release(s.permit);
    s.cancel();
    assert.throws(() => s.callbacks(),/使用权/);
    s.start(1,'sit');
    assert.equal(s.callbacks().arrive(),'seated');
    assert.equal(late(),capture ? 'stale' : 'released');
    assert.equal(s.state.seatedAt,capture ? 1 : null);
  }
});

test('四种判定逐级对照，拒绝旧请求后新申请仍能落座并释放', () => {
  const rows = compare();
  assert.deepEqual(rows.map(r => [r.edit,r.id,r.task,r.grant,
    ...Object.values(r.wouldAccept)]),[
    ['replace',2,2,2,false,false,false,false],
    ['restart',1,2,2,true,false,false,false],
    ['retry',1,1,2,true,true,false,false],
    ['reload',1,1,1,true,true,true,false],
  ]);
  for (const r of rows) {
    assert.deepEqual([r.oldRelease,r.newArrival,r.currentRelease],['stale','seated','released']);
  }
});

test('旧到达与两次旧释放穿插在新到达和新释放之间，枚举全部 30 种顺序', () => {
  // Five deliveries, two identical releases. The valid pair must stay in order.
  function* orders(prefix, left) {
    if (left.length === 0) yield prefix;
    for (const op of new Set(left)) {
      if (op === 'R' && left.includes('A')) continue;
      yield* orders(prefix+op,left.replace(op,''));
    }
  }
  const seen = new Set();
  for (const order of orders('','arrAR')) {
    seen.add(order);
    const s = begin(), old = s.permit;
    s.cancel();
    s.start(1,'sit');
    const current = s.permit;
    for (const op of order) {
      if (op === 'a') unchanged(s,'arrive',old);
      if (op === 'r') unchanged(s,'release',old);
      if (op === 'A') assert.equal(s.arrive(current),'seated',order);
      if (op === 'R') assert.equal(s.release(current),'released',order);
    }
    assert.equal(s.state.phase,'idle');
    assert.deepEqual(s.events.map(e => e.type),['reserved','cancelled','reserved','seated','released']);
  }
  assert.equal(seen.size,30);
});

test('同一任务阻塞后让位再申请，旧到达和旧释放都不能改写新状态', () => {
  const s = begin(), old = s.permit;
  const blocker = s.create('stool',-.5,.1);
  assert.equal(s.arrive(old),'blocked');
  assert.equal(s.state.phase,'waiting');
  assert.equal(s.state.goal.task,old.task);
  assert.equal(s.reserve(),'blocked');
  unchanged(s,'arrive',old);
  s.remove(blocker);
  assert.equal(s.reserve(),'reserved');
  const current = s.permit;
  assert.equal(current.task,old.task);
  assert.notEqual(current.grant,old.grant);
  unchanged(s,'release',old);
  unchanged(s,'arrive',old);
  assert.equal(s.arrive(current),'seated');
  unchanged(s,'arrive',current,'already-seated');
  assert.equal(s.release(current),'released');
});

test('先释放再到达时不能复活任务，坐稳后取消则起身', () => {
  const s = begin(), old = s.permit;
  assert.equal(s.release(old),'released');
  unchanged(s,'arrive',old);
  assert.equal(s.start(1,'sit'),'reserved');
  const now = s.permit;
  assert.equal(s.arrive(now),'seated');
  assert.equal(s.cancel(),'cancelled');
  assert.equal(s.state.seatedAt,null);
  unchanged(s,'release',now);
  assert.equal(s.cancel(),'idle');
});

test('校验目标、角色、位置、动作和申请，拒绝缺失字段，不依赖对象引用相等', () => {
  const s = begin(), p = s.permit;
  for (const change of [{actor:'乙'},{id:2},{slot:'lid'},{action:'put'},{scope:undefined},
                        {task:2},{grant:2}]) {
    unchanged(s,'arrive',{...p,...change});
    unchanged(s,'release',{...p,...change});
  }
  unchanged(s,'release',null);
  assert.equal(s.arrive({...p}),'seated');
  assert.equal(s.release({...p}),'released');
});

test('坐标未变或重复送达已执行的搬动，不撤回当前预订', () => {
  for (const action of ['sit','put']) {
    const s = begin(action);
    function repeatMove(x) {
      const permit = s.permit, before = s.state, facts = s.events;
      assert.equal(s.move(1,x,1.1),'unchanged');
      assert.equal(s.permit,permit);
      assert.deepEqual(s.state,before);
      assert.deepEqual(s.events,facts);
    }
    repeatMove(0);
    const old = s.callbacks();
    assert.equal(s.move(1,-1,1.1),'moved');
    assert.equal(s.reserve(),'reserved');
    const current = s.callbacks();
    repeatMove(-1);
    assert.equal(old.arrive(),'stale');
    assert.equal(current.arrive(),action === 'sit' ? 'seated' : 'stored');
    assert.equal(action === 'sit' ? s.state.seatedAt : s.state.blanketIn,1);
  }
});

test('搬动失败不撤销预订，搬动成功要重选站位，坐稳后禁止搬走或删除', () => {
  const s = begin(), old = s.permit;
  assert.throws(() => s.move(1,50,1.1),/超出/);
  assert.equal(s.permit,old);
  assert.equal(s.move(1,-1,1.1),'moved');
  assert.equal(s.state.phase,'waiting');
  assert.equal(s.reserve(),'reserved');
  unchanged(s,'arrive',old);
  const now = s.permit;
  s.arrive(now);
  assert.throws(() => s.move(1,0,1.1),/起身/);
  assert.throws(() => s.remove(1),/起身/);
  assert.throws(() => s.save(),/站立/);
  assert.equal(s.state.seatedAt,1);
  assert.equal(s.release(now),'released');
});

test('正在申请时被拆除，原位同款不继承请求', () => {
  for (const action of ['sit','put']) {
    const s = begin(action), old = s.permit;
    assert.equal(s.remove(1),'removed');
    assert.equal(s.state.phase,'idle');
    assert.equal(s.create('bench',0,1.1),2);
    assert.equal(s.start(2,action),'reserved');
    unchanged(s,'arrive',old);
    unchanged(s,'release',old);
    assert.equal(s.arrive(s.permit),action === 'sit' ? 'seated' : 'stored');
    assert.equal(action === 'sit' ? s.state.seatedAt : s.state.blanketIn,2);
  }
});

test('旧存物回调在一次存取循环后重来，不能再次扣掉毯子', () => {
  const s = begin('put'), old = s.permit;
  assert.equal(s.arrive(old),'stored');
  assert.equal(s.state.blanketIn,1);
  unchanged(s,'arrive',old);
  assert.equal(s.start(1,'take'),'reserved');
  assert.equal(s.arrive(s.permit),'taken');
  assert.equal(s.state.blanketIn,null);
  assert.equal(s.start(1,'put'),'reserved');
  unchanged(s,'arrive',old);
  unchanged(s,'release',old);
  const current = s.permit;
  assert.equal(s.arrive(current),'stored');
  unchanged(s,'arrive',current);
  assert.deepEqual(s.events.filter(e => ['stored','taken'].includes(e.type))
    .map(e => [e.type,e.task,e.blanketIn]), [['stored',1,1],['taken',2,null],['stored',3,1]]);
});

test('持有当前凭据仍需检查锁和可达性，失败不移交物品', () => {
  const s = begin('put'), p = s.permit;
  s.setBox(1,'locked',true);
  assert.equal(s.arrive(p),'locked');
  assert.equal(s.state.phase,'idle');
  assert.equal(s.state.blanketIn,null);
  s.setBox(1,'locked',false);
  unchanged(s,'arrive',p);
  s.start(1,'put');
  const obstacle = s.create('stool',.5,.1);
  assert.equal(s.arrive(s.permit),'blocked');
  assert.equal(s.state.blanketIn,null);
  s.remove(obstacle);
  s.reserve();
  assert.equal(s.arrive(s.permit),'stored');
  assert.throws(() => s.remove(1),/毯子/);
  assert.equal(s.state.blanketIn,1);
});

test('读档只恢复目标，旧世界回调即使所有数字相同也不能生效', () => {
  const s = begin(), old = s.permit;
  const w = restore(s);
  assert.equal(w.permit,null);
  assert.equal(w.state.phase,'waiting');
  assert.deepEqual(w.events,[]);
  assert.equal(w.reserve(),'reserved');
  const fresh = w.permit;
  assert.notEqual(fresh.scope,old.scope);
  assert.deepEqual({...fresh,scope:null},{...old,scope:null});
  unchanged(w,'release',old);
  unchanged(w,'arrive',old);
  assert.equal(w.arrive(fresh),'seated');
  assert.equal(w.release(fresh),'released');
});

test('已获准后上锁再存档，恢复时必须重新申请，不能沿用旧许可', () => {
  const s = begin('put'), old = s.permit;
  s.setBox(1,'locked',true);
  const w = restore(s);
  assert.equal(w.state.phase,'waiting');
  unchanged(w,'arrive',old);
  assert.equal(w.reserve(),'locked');
  assert.equal(w.permit,null);
  assert.equal(w.state.blanketIn,null);
  assert.equal(w.state.phase,'idle');
  w.setBox(1,'locked',false);
  assert.equal(w.reserve(),'idle');
  assert.equal(w.start(1,'put'),'reserved');
  unchanged(w,'release',old);
  assert.equal(w.arrive(w.permit),'stored');
  assert.equal(w.state.blanketIn,1);
});

test('初次申请就受阻，等待时原件消失或取消都不再自动恢复', () => {
  for (const end of ['removed','cancelled']) {
    const s = new Session();
    const bench = s.create('bench',0,1.1);
    const blocker = s.create('stool',-.5,.1);
    assert.equal(s.start(bench,'sit'),'blocked');
    assert.equal(s.state.phase,'waiting');
    assert.equal(s.permit,null);
    assert.equal(s.events.length,0);
    assert.equal(end === 'removed' ? s.remove(bench) : s.cancel(),end);
    s.remove(blocker);
    assert.equal(s.reserve(),'idle');
    assert.equal(s.state.goal,null);
    assert.equal(s.events[0].grant,null);
    assert.equal(s.events[0].type,end);
  }
});

test('重新载入后存物只保留一次，房间即时待办与长任务不能同时恢复', () => {
  const s = begin('put'), old = s.permit;
  s.arrive(old);
  const w = restore(s);
  assert.equal(w.state.blanketIn,1);
  assert.equal(w.state.phase,'idle');
  unchanged(w,'arrive',old);
  const f = s.save();
  f.room.pending = {id:1,action:'take'};
  assert.throws(() => Session.load(f),/待办/);
  const bad = s.save();
  bad.goal = {id:1,action:'take',task:bad.nextTask};
  assert.throws(() => Session.load(bad),/目标无效/);
});

test('读取事实不消费别人的记录，外部不能改写当前目标和已发布事实', () => {
  const s = begin(), p = s.permit;
  assert.equal(s.start(1,'put'),'busy');
  assert.equal(s.reserve(),'busy');
  const copy = s.state;
  copy.goal.id = 8;
  assert.throws(() => { p.grant = 8; },TypeError);
  s.arrive(p);
  const a = s.events, b = s.events;
  assert.throws(() => { a[1].seatedAt = null; },TypeError);
  a.pop();
  assert.equal(s.state.goal.id,1);
  assert.deepEqual(b,s.events);
  assert.equal(b[1].seatedAt,1);
  s.release(p);
  assert.equal(b[1].seatedAt,1);
  assert.equal(s.state.seatedAt,null);
  assert.deepEqual(s.events.map(e => e.seq),[1,2,3]);
});
