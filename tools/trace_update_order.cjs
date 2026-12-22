// Compare schedules, not implementations of the furniture rules. The old
// arrival carries its original permit even when it crosses a step boundary.
const {begin} = require('./trace_state_ownership.cjs');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const read = path => readFileSync(join(__dirname, '../knowledge/game', path),'utf8');
const {Home,Socket} = Function(
  read('scene-design/free-room.js') + '\n' + read('game-runtime/action-trace.js') +
  '\nreturn {Home:Furnish.Home,Socket:ActionTrace.Socket}'
)();

const orders = ['到停搬','到搬停','停到搬','停搬到','搬到停','搬停到'];
const constraints = {
  immediate: [],
  partial: ['停到','搬到'],
  phased: ['停到','搬到','停搬'],
};

// At most one of each input per step. Keep collection order for unrelated
// nodes. A direct 停→到 edge matters when there is no move this step.
function plan(input,edges) {
  if (typeof input !== 'string' || /[^到停搬]/u.test(input) || new Set(input).size !== input.length)
    throw Error('每步只接受到、停、搬各至多一次');
  if (!Array.isArray(edges) || edges.some(edge => typeof edge !== 'string' || !/^[到停搬]{2}$/u.test(edge)))
    throw Error('依赖边无效');
  const pending = [...input];
  let order = '';
  while (pending.length) {
    const i = pending.findIndex(op => !edges.some(([a,b]) => b === op && pending.includes(a)));
    if (i === -1) throw Error('同一步存在循环依赖');
    order += pending.splice(i,1)[0];
  }
  return order;
}

function observe(s) {
  return {x:s.position(1).x, ...s.state};
}

function applyMove(s,x) {
  try { return s.move(1,x,1.1); }
  catch (error) {
    // Only a known gameplay refusal is a normal outcome.
    if (error.message === '请先起身') return 'occupied';
    throw error;
  }
}

function replay(batches, {mode = 'immediate', action = 'sit', x = -1, flush = 'inline'} = {}) {
  if (!Array.isArray(batches) || !Object.hasOwn(constraints,mode) || !['sit','put'].includes(action) ||
      !['inline','beforeArrival','stepEnd'].includes(flush)) throw Error('未知对照');
  const s = begin(action);
  const arrival = s.callbacks().arrive;
  const initial = observe(s);
  const steps = [];
  for (const input of batches) {
    const order = plan(input,constraints[mode]);
    const calls = [];
    const queue = [];
    const eventStart = s.events.length;
    function record(op,invoke) {
      const before = observe(s);
      const outcome = invoke();
      calls.push({op,before,outcome,after:observe(s)});
    }
    function drain() {
      for (const operation of queue.splice(0)) record('写',operation);
    }
    for (const op of order) {
      if (op === '到') {
        if (flush === 'beforeArrival') drain();
        record(op,arrival);
      } else if (op === '停') {
        record(op,() => s.cancel());
      } else {
        record(op,() => {
          if (flush === 'inline') return applyMove(s,x);
          queue.push(() => applyMove(s,x));
          return 'queued';
        });
      }
    }
    drain();
    steps.push({input, order, calls, end:observe(s), events:s.events.slice(eventStart)});
  }
  return {initial,steps,final:observe(s),events:s.events};
}

// Render sampling is downstream of simulation. A frame may cover zero,
// one, or several steps. Each observer advances its own cursor.
function sampleFrames(run, counts) {
  if (!counts.every(n => Number.isSafeInteger(n) && n >= 0) ||
      counts.reduce((sum,n) => sum+n,0) !== run.steps.length) throw Error('画面采样未覆盖全部逻辑步');
  let cursor = 0;
  return counts.map(n => {
    const events = run.steps.slice(cursor,cursor+n).flatMap(step => step.events);
    cursor += n;
    const snapshot = cursor ? run.steps[cursor-1].end : run.initial;
    return {step:cursor, state:structuredClone(snapshot), events};
  });
}

// Two existing models have different commit points. Run the original rules
// at 60 Hz and put cancellation immediately before/after the decisive call.
function effects(when) {
  if (!['before','after'].includes(when)) throw Error('未知取消时机');
  const lamp = new Home();
  lamp.command('lamp');
  for (let i=1; i<317; i++) lamp.tick(1/60);
  const litBefore = lamp.lit;
  if (when === 'before') lamp.command(null);
  lamp.tick(1/60);
  if (when === 'after') lamp.command(null);
  for (let i=0; i<120; i++) lamp.tick(1/60);

  const h = new Home();
  const gate = new Socket(h);
  h.command('shelf');
  for (let t=0; t<198; t++) {
    if (t && gate.started === null) h.tick(1/60);
    gate.check(t);
  }
  const prior = {started:gate.started,slot:gate.slot,orb:gate.orb};
  gate.check(198,when === 'before');
  if (when === 'after') gate.check(198,true);
  gate.check(199);
  return {when,litBefore,lit:lamp.lit,lampPhase:lamp.phase,prior,orb:gate.orb,
    commits:gate.commits,end:gate.end,slot:gate.slot};
}

function matrix(action,mode) {
  return orders.map(input => {
    const {steps:[step], final} = replay([input],{action,mode});
    return {input, order:step.order, calls:step.calls.map(c => c.op+'='+c.outcome).join(' '),
      x:final.x, phase:final.phase, blanketIn:final.blanketIn,
      events:step.events.map(e => e.type).join(' → ')};
  });
}

if (require.main === module) {
  for (const action of ['sit','put']) {
    for (const mode of Object.keys(constraints)) {
      console.log(action,mode);
      console.table(matrix(action,mode));
    }
  }
  for (const input of ['到停搬','到搬停']) {
    console.log(input,'逐条执行');
    console.table(replay([input]).steps[0].calls.map(c => ({
      op:c.op, seatedAt:c.before.seatedAt, x:c.before.x, outcome:c.outcome,
      nextSeat:c.after.seatedAt, nextX:c.after.x,
    })));
  }
  for (const flush of ['beforeArrival','stepEnd']) {
    console.log(flush);
    console.table(replay(['搬到'],{flush}).steps[0].calls.map(c => ({
      op:c.op, x:c.before.x, phase:c.before.phase, grant:c.before.grant,
      outcome:c.outcome, nextX:c.after.x, nextPhase:c.after.phase,
    })));
  }
  console.log('同一操作在两个逻辑步完成，改变画面采样');
  const run = replay(['到','停搬'],{mode:'phased'});
  for (const counts of [[1,1],[0,2]]) {
    console.log(counts,sampleFrames(run,counts).map(f => [f.step,f.state.phase,f.events.map(e => e.type)]));
  }
  for (const when of ['before','after']) console.log(effects(when));
}
module.exports = {orders,plan,replay,matrix,sampleFrames,effects};
