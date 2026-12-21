const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {replay, example, roomTrace} = require('./trace_game_input.cjs');

test('同一批短按，跳跃保留至落地，过早的嵌珠请求不延后执行', () => {
  const input = example();
  const {trace, events} = replay(input);
  assert.deepEqual(trace[1].commands, ['jump', 'insert']);
  assert.deepEqual(trace[1].decisions, ['不在大厅']);
  assert.equal(trace[1].pending, 6);
  assert.deepEqual(trace.map(s => s.tick), [1,2,3,3,3,4,5,6,7]);
  for (const s of trace.slice(3,5)) {
    assert.equal(s.paused, true);
    assert.deepEqual(s.commands, []);
    assert.equal(s.pending, 6);
  }
  assert.deepEqual(events, [{tick:6, type:'开门'}, {tick:6, type:'起跳'}]);
  assert.deepEqual(trace[7].decisions, ['已经嵌入']);
  assert.equal(trace[7].vy, -300);
  assert.equal(trace[7].pending, null);
  assert.equal(trace[8].room, 'exit');
  input[7] = {keys: ['+return']};
  const noRetry = replay(input);
  assert.deepEqual(noRetry.events, [{tick:6, type:'起跳'}]);
  assert.deepEqual(noRetry.trace.at(-1).decisions, ['不能通过']);
  assert.equal(noRetry.trace.at(-1).orb, 'carried');
});

test('对照已有跳跃实验，穷举提前量和额外保留步数各 0 到 6', () => {
  const page = readFileSync(join(__dirname, '../knowledge/game/game-feel/跳跃判定实验.html'), 'utf8');
  const calc = Function(page.slice(page.indexOf('function calc('), page.indexOf('function draw(')) + '\nreturn calc')();
  for (let early = 0; early <= 6; early++) {
    for (let buffer = 0; buffer <= 6; buffer++) {
      // Existing page numbers ticks from 0. Here the first tick is 1.
      const input = Array.from({length: 8}, () => ({}));
      input[6 - early] = {keys: ['+jump', '-jump']};
      const result = replay(input, {buffer, land: 7});
      const expected = calc(0, early, buffer, false).jump;
      assert.deepEqual(result.events, expected === null ? [] : [{tick:expected+1, type:'起跳'}]);
      assert.equal(result.trace.at(-1).pending, null);
    }
  }
});

test('长按不延长窗口，松开再按刷新一次请求，成功后只消费一次', () => {
  const run = keys => replay([{keys:['+jump']}, {keys}, {}, {}], {buffer:1, land:3});
  const held = run(['+jump']);
  assert.deepEqual(held.trace[1].keys, ['+jump']);
  assert.deepEqual(held.trace[1].commands, []);
  assert.deepEqual(held.events, []);
  const pressedAgain = run(['-jump','+jump']);
  assert.equal(pressedAgain.trace[1].pending, 3);
  assert.deepEqual(pressedAgain.events, [{tick:3, type:'起跳'}]);
  assert.equal(pressedAgain.trace[2].pending, null);
});

test('暂停前后保留原请求，暂停与菜单内按下的键不会因持续按住而补发', () => {
  for (const first of [{ui:true}, {pause:true}]) {
    const {trace, events} = replay([
      {...first, keys:['+jump']}, {pause:false, keys:['+jump']},
      {keys:['-jump','+jump','+jump']},
    ], {land:1});
    assert.deepEqual(trace.map(s => s.commands), [[],[],['jump']]);
    assert.equal(events.length, 1);
  }
  const short = replay(example(), {buffer:3});
  assert.deepEqual(short.trace[7].decisions, ['已经嵌入','跳跃过期']);
  assert.deepEqual(short.events, [{tick:6, type:'开门'}]);
});

test('同一步按先后顺序执行，按住、重复按下、重新按下都不能重复开门', () => {
  const run = keys => replay([{keys}, {keys:['+insert']}, {keys:['-insert','+insert']}]);
  const first = run(['+insert','+return']);
  const second = run(['+return','+insert']);
  assert.deepEqual(first.trace[0].decisions, ['不在大厅']);
  assert.equal(first.trace[0].passable, false);
  assert.equal(second.trace[0].passable, true);
  assert.deepEqual(first.trace[1].commands, []);
  assert.deepEqual(first.events, [{tick:3, type:'开门'}]);
  assert.deepEqual(second.events, [{tick:1, type:'开门'}]);
  const exit = replay([{keys:['+return','+insert','+cross']}, {keys:['-return','+return']}]);
  assert.equal(exit.trace.at(-1).room, 'exit');
  assert.deepEqual(exit.trace.at(-1).decisions, ['不在侧室']);
});

test('抽帧或关闭画面不会丢掉开门事件，也不会改变逻辑记录', () => {
  const baseline = replay(example());
  for (const renderEvery of [0, 2, 3, 9]) {
    const run = replay(example(), {renderEvery});
    assert.deepEqual(run.trace, baseline.trace);
    assert.deepEqual(run.events, baseline.events);
    if (!renderEvery) assert.equal(run.frames.length, 0);
    if (renderEvery === 3) {
      assert.deepEqual(run.frames.map(s=>[s.pulse,s.tick,s.passable]), [[3,3,false],[6,4,false],[9,7,true]]);
    }
  }
});

test('同一布局撤销后，受阻的坐下指令可继续，也可被喝茶替换', () => {
  const sit = roomTrace(false), tea = roomTrace(true);
  assert.equal(sit.undoError, '');
  assert.equal(tea.undoError, '');
  assert.deepEqual(sit.layout, tea.layout);
  assert.deepEqual(sit.log.map(s=>s.phase), ['blocked','walk','turn','sit','use']);
  assert.equal(sit.log.at(-1).sit, 1);
  assert.equal(sit.log.at(-1).target, 'sofa');
  assert.deepEqual(tea.log.map(s=>s.phase), ['blocked','walk','walk','turn','use','idle']);
  assert.ok(tea.log.slice(1,-1).every(s=>s.target==='table' && s.sit===0));
  assert.equal(tea.log.at(-1).target, null);
});

test('喝茶途中进入茶几原占地后，撤销被拒绝，保留布局、历史和喝茶目标', () => {
  const before = roomTrace(true, 32);
  const after = roomTrace(true, 33);
  assert.equal(before.undoError, '');
  assert.equal(before.historyLength, 0);
  assert.deepEqual(before.layout, roomTrace(false).layout);
  assert.match(after.undoError, /小人的位置/);
  assert.equal(after.historyLength, 1);
  assert.equal(after.layout.table.x, -0.78);
  assert.equal(after.layout.table.y, 0.48);
  assert.equal(after.log[2].phase, 'walk');
  assert.equal(after.log[2].target, 'table');
  assert.ok(after.log.some(s => s.phase === 'use' && s.target === 'table'));
});
