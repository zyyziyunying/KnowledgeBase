'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {begin} = require('./trace_state_ownership.cjs');
const {orders,plan,replay,matrix,sampleFrames,effects} = require('./trace_update_order.cjs');
const types = step => step.events.map(e => e.type);
const results = step => step.calls.map(c => c.outcome);
const call = (step,op) => step.calls.find(c => c.op === op);
const distinct = values => new Set(values.map(value => JSON.stringify(value))).size;
const seat = input => replay([input]).steps[0];

test('输入只允许单步内三项各至多一次，拒绝歧义和环', () => {
  assert.equal(new Set(orders).size,6);
  for (const input of orders) assert.deepEqual([...input].sort(),[...'停搬到'].sort());
  assert.throws(() => plan('到停搬',['停搬','搬到','到停']),/循环/);
  assert.throws(() => plan('停',['停停']),/循环/);
  assert.throws(() => plan('到停',['停走']),/依赖/);
  for (const input of ['停停','到搬搬','坐',null]) assert.throws(() => plan(input,[]));
  assert.throws(() => replay('到停搬'));
  assert.throws(() => replay(['搬'],{x:50}),/超出/);
  assert.equal(plan('',[]),'');
});

test('仅有取消→搬动→到达，缺少搬动时留不住原来的先后关系', () => {
  const edges = ['停搬','搬到'];
  assert.equal(plan('到搬停',edges),'停搬到');
  assert.equal(plan('到停',edges),'到停');
  assert.equal(plan('到停',[...edges,'停到']),'停到');
  for (const mode of ['partial','phased']) {
    const [step] = replay(['到停'],{mode}).steps;
    assert.equal(step.order,'停到');
    assert.deepEqual(results(step),['cancelled','stale']);
  }
});

test('确认读到的是原模型的当前位置，观察者改副本不会搬走长凳', () => {
  const s = begin();
  const p = s.position(1);
  assert.deepEqual(p,{x:0,y:1.1});
  p.x = 10;
  assert.equal(s.position(1).x,0);
  s.move(1,-1,1.1);
  assert.equal(s.position(1).x,-1);
  s.remove(1);
  assert.equal(s.position(1),null);
});

test('逐条执行：六个排列各自核对返回值、事件历史与最终落点', () => {
  const expected = {
    到停搬:[-1,['seated','cancelled','moved'],['seated','cancelled']],
    到搬停:[0,['seated','occupied','cancelled'],['seated','cancelled']],
    停到搬:[-1,['cancelled','stale','moved'],['cancelled']],
    停搬到:[-1,['cancelled','moved','stale'],['cancelled']],
    搬到停:[-1,['moved','stale','cancelled'],['moved','cancelled']],
    搬停到:[-1,['moved','cancelled','stale'],['moved','cancelled']],
  };
  for (const [input,[x,outcomes,events]] of Object.entries(expected)) {
    const step = seat(input);
    assert.equal(step.order,input);
    assert.deepEqual(results(step),outcomes,input);
    assert.deepEqual(types(step),events,input);
    assert.deepEqual(step.end,{x,goal:null,grant:null,phase:'idle',seatedAt:null,blanketIn:null});
  }
});

test('到达相同，取消是否先执行决定搬动检查读到的座位', () => {
  const a = seat('到停搬'), b = seat('到搬停');
  assert.deepEqual(a.calls[0],b.calls[0]);
  assert.equal(call(a,'搬').before.seatedAt,null);
  assert.equal(call(b,'搬').before.seatedAt,1);
  assert.deepEqual(a.events,b.events);
  assert.notDeepEqual(a.end,b.end);
});

test('同一组输入换成存物，先到达的两组已经转移毯子，事后取消无法取回', () => {
  for (const input of orders) {
    const [step] = replay([input],{action:'put'}).steps;
    const stored = input.startsWith('到');
    assert.equal(step.end.blanketIn,stored ? 1 : null);
    assert.equal(step.end.x,-1);
    assert.equal(step.end.phase,'idle');
    assert.equal(call(step,'停').outcome,stored ? 'idle' : 'cancelled');
    assert.equal(types(step).filter(t => t === 'stored').length,Number(stored));
  }
});

for (const action of ['sit','put']) {
  test(action+'：三种调度×六种收集顺序，分别比较终态、事件和实际执行顺序', () => {
    for (const [mode,endCount,eventCount,orderCount] of [
      ['immediate',2,3,6], ['partial',1,2,2], ['phased',1,1,1],
    ]) {
      const runs = orders.map(input => replay([input],{mode,action}));
      assert.equal(distinct(runs.map(r => r.final)),endCount,mode);
      assert.equal(distinct(runs.map(r => r.events)),eventCount,mode);
      assert.equal(distinct(runs.map(r => r.steps[0].order)),orderCount,mode);
      if (mode === 'immediate') continue;
      for (const {final, steps:[step]} of runs) {
        assert.equal(step.order.at(-1),'到');
        assert.equal(call(step,'到').outcome,'stale');
        assert.deepEqual(final,{x:-1,goal:null,grant:null,phase:'idle',seatedAt:null,blanketIn:null});
        if (mode === 'phased') {
          assert.equal(step.order,'停搬到');
          assert.deepEqual(types(step),['cancelled']);
        } else {
          assert.deepEqual(types(step),step.input.indexOf('搬') < step.input.indexOf('停')
            ? ['moved','cancelled'] : ['cancelled']);
        }
      }
    }
    assert.deepEqual(matrix(action,'phased').map(r => r.input),orders);
  });
}

test('每次操作都检查占用、已撤回的凭据和毯子归属，包含延迟应用时刻', () => {
  for (const action of ['sit','put']) for (const mode of ['immediate','partial','phased']) {
    for (const flush of ['inline','beforeArrival','stepEnd']) for (const input of orders) {
      const [step] = replay([input],{action,mode,flush}).steps;
      let transfers = 0;
      for (const {op,before,outcome,after} of step.calls) {
        if (before.seatedAt !== null) assert.equal(after.x,before.x);
        if (outcome === 'queued' || outcome === 'occupied') assert.deepEqual(before,after);
        if (op === '到' && before.grant === null) {
          assert.equal(outcome,'stale');
          assert.deepEqual(before,after);
        }
        if (after.blanketIn !== before.blanketIn) {
          assert.equal(action,'put');
          assert.equal(outcome,'stored');
          assert.equal(after.blanketIn,1);
          transfers++;
        }
      }
      assert.ok(transfers <= 1);
      assert.equal(transfers,types(step).filter(t => t === 'stored').length);
    }
  }
});

test('只把搬动排在到达之前还不够，刷新点决定到达能否看见新位置', () => {
  const run = flush => replay(['搬到'],{mode:'phased',flush}).steps[0];
  const a = run('beforeArrival'), b = run('stepEnd');
  assert.equal(a.order,b.order);
  assert.deepEqual(a.calls[0],b.calls[0]);
  assert.deepEqual(results(a),['queued','moved','stale']);
  assert.deepEqual(results(b),['queued','seated','occupied']);
  assert.equal(call(a,'到').before.x,-1);
  assert.equal(call(a,'到').before.grant,null);
  assert.equal(call(b,'到').before.x,0);
  assert.equal(call(b,'到').before.grant,1);
  assert.equal(a.end.phase,'waiting');
  assert.equal(b.end.phase,'occupied');
  assert.deepEqual(a.end,run('inline').end);
  assert.deepEqual(types(a),['moved']);
  assert.deepEqual(types(b),['seated']);
});

test('只改写入时机，存物时两边长凳落点相同但毯子位置不同', () => {
  const run = flush => replay(['搬到'],{action:'put',flush});
  const a = run('beforeArrival'), b = run('stepEnd');
  assert.equal(a.final.x,-1);
  assert.equal(b.final.x,-1);
  assert.equal(a.final.blanketIn,null);
  assert.equal(b.final.blanketIn,1);
  assert.deepEqual(types(a.steps[0]),['moved']);
  assert.deepEqual(types(b.steps[0]),['stored']);
});

test('没有取消的正对照：坐标不变保留凭据，重复到达只坐一次', () => {
  for (const mode of ['immediate','partial','phased']) {
    const r = replay(['搬到','到'],{mode,x:0});
    assert.deepEqual(results(r.steps[0]),['unchanged','seated']);
    assert.deepEqual(results(r.steps[1]),['already-seated']);
    assert.equal(r.final.seatedAt,1);
    assert.deepEqual(r.events.map(e => e.type),['reserved','seated']);
  }
});

test('两步挤入一帧不会合并逻辑步，事件只交付给该读者一次', () => {
  const split = replay(['到','停搬'],{mode:'phased'});
  const together = replay(['到停搬'],{mode:'phased'});
  assert.deepEqual(split.final,together.final);
  assert.deepEqual(split.events.map(e => e.type),['reserved','seated','cancelled']);
  assert.deepEqual(together.events.map(e => e.type),['reserved','cancelled']);
  for (const counts of [[1,1],[0,2],[2,0],[1,0,1]]) {
    const frames = sampleFrames(split,counts);
    assert.deepEqual(frames.flatMap(f => f.events),split.events.slice(1));
    assert.deepEqual(frames.at(-1).state,split.final);
  }
  assert.deepEqual(sampleFrames(split,[0,2]).map(f => f.state.phase),['reserved','idle']);
  assert.deepEqual(sampleFrames(split,[1,1]).map(f => f.state.phase),['occupied','idle']);
  assert.deepEqual(sampleFrames(split,[0,2]).map(types),[[],['seated','cancelled']]);
  assert.deepEqual(sampleFrames(split,[1,0,1]).map(types),[['seated'],[],['cancelled']]);
  for (const counts of [[-1,3],[1],[1.5,.5]]) assert.throws(() => sampleFrames(split,counts));
});

test('读者改动画面副本时，不影响同一步的另一帧、历史记录或其他读者', () => {
  const run = replay(['到','停搬'],{mode:'phased'});
  const [initial,first,again] = sampleFrames(run,[0,1,0,1]);
  initial.state.goal.id = 9;
  first.state.x = 77;
  first.state.goal.id = 9;
  assert.equal(run.initial.goal.id,1);
  for (const state of [again.state,run.steps[0].end,sampleFrames(run,[1,1])[0].state]) {
    assert.equal(state.x,0);
    assert.equal(state.goal.id,1);
  }
});

test('开灯与嵌珠：只交换取消与实际生效调用，继续推进也不会倒转', () => {
  for (const when of ['before','after']) {
    const r = effects(when), after = when === 'after';
    assert.equal(r.litBefore,false);
    assert.equal(r.lit,after);
    assert.equal(r.lampPhase,'idle');
    assert.deepEqual(r.prior,{started:174,slot:'occupied',orb:'carried'});
    assert.equal(r.orb,after ? 'embedded' : 'carried');
    assert.equal(r.commits,Number(after));
    assert.equal(r.end,after ? 'done' : 'cancelled');
    assert.equal(r.slot,'free');
  }
});
