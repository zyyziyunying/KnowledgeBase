// Teaching model for the game-runtime article. One local player, one door, one jump.
// "pulse" orders incoming batches. Only an unpaused batch advances the gameplay tick.
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

function replay(batches, {buffer = 4, land = 6, renderEvery = 1} = {}) {
  const world = {tick: 0, room: 'side', orb: 'carried', grounded: false, vy: 0};
  const held = new Set();
  const trace = [], events = [], frames = [];
  let pending = null;
  let paused = false;

  for (const [index, batch] of batches.entries()) {
    const pulse = index + 1;
    const commands = [], decisions = [];
    // Inputs are ordered, even when a press and a release arrive between two draws.
    // A token like "+jump" is a down transition, "-jump" a release.
    if (batch.pause !== undefined) paused = batch.pause;
    const keys = [...(batch.keys || [])];
    for (const token of keys) {
      const key = token.slice(1);
      if (token[0] === '-') {
        held.delete(key);
      } else if (!held.has(key)) {
        held.add(key);
        if (!paused && !batch.ui) commands.push(key);
      }
    }

    if (!paused) {
      world.tick++;
      const emit = type => events.push({tick: world.tick, type});
      // A supplied collision result replaces the physics solver, not the jump rule.
      if (world.tick === land) world.grounded = true;
      for (const command of commands) {
        if (command === 'jump') {
          pending = world.tick + buffer;
        } else if (command === 'return') {
          if (world.room === 'side') world.room = 'hall';
          else decisions.push('不在侧室');
        } else if (command === 'insert') {
          if (world.room !== 'hall') decisions.push('不在大厅');
          else if (world.orb !== 'carried') decisions.push('已经嵌入');
          else {
            // One source of truth. Both passability and the inventory read the orb.
            world.orb = 'embedded';
            emit('开门');
          }
        } else if (command === 'cross') {
          if (world.room === 'hall' && world.orb === 'embedded') world.room = 'exit';
          else decisions.push('不能通过');
        } else {
          throw Error('未知指令 ' + command);
        }
      }
      if (pending !== null && world.tick > pending) {
        pending = null;
        decisions.push('跳跃过期');
      }
      if (pending !== null && world.grounded) {
        pending = null;
        world.grounded = false;
        world.vy = -300;
        emit('起跳');
      }
    }

    const snapshot = {...world, passable: world.orb === 'embedded'};
    trace.push({pulse, paused, keys, commands, pending, decisions, ...snapshot});
    if (renderEvery > 0 && pulse % renderEvery === 0) frames.push({pulse, ...snapshot});
  }
  return {trace, events, frames};
}

function example() {
  // Both attempts precede eligibility by four gameplay ticks. Another tap follows.
  return [
    {}, {keys: ['+jump', '-jump', '+insert', '-insert']}, {},
    {pause: true, keys: ['+jump']}, {keys: ['-jump']},
    {pause: false}, {}, {keys: ['+return', '+insert', '-insert', '+insert']},
    {keys: ['+cross']},
  ];
}

// Call the same model as the room page. No drawing and no simulated button clicks.
function roomTrace(replace, stepsBeforeUndo = 0) {
  const source = readFileSync(join(__dirname, '../knowledge/game/scene-design/free-room.js'), 'utf8');
  const {Home} = Function(source + '\nreturn Furnish')();
  const home = new Home();
  const log = [];
  function record(step) {
    log.push({step, phase: home.phase, target: home.action, sit: home.person.sit});
  }
  const placementError = home.move({...home.layout.table, x: -0.78, y: 0.48});
  if (placementError) throw Error(placementError);
  home.command('sofa');
  record('堵住座位');
  if (replace) {
    home.command('table');
    record('改点喝茶');
  }
  for (let i = 0; i < stepsBeforeUndo; i++) home.tick(1 / 60);
  const undoError = home.move(home.history.at(-1), true);
  record(undoError ? '撤销被拒绝' : '撤销搬动');
  for (let step = 1; step <= 600; step++) {
    const before = home.phase;
    home.tick(1 / 60);
    if (before !== home.phase) record(step);
  }
  return {log, layout: home.layout, undoError, historyLength: home.history.length};
}

if (require.main === module) {
  const {trace, events, frames} = replay(example(), {renderEvery: 3});
  console.table(trace.map(s => ({
    批次: s.pulse, 逻辑步: s.tick, 暂停: s.paused, 键变化: s.keys.join(' '), 请求: s.commands.join(' '),
    跳跃截止: s.pending, 竖直速度: s.vy, 位置: s.room, 宝珠: s.orb,
    拒绝原因: s.decisions.join(' '), 取画面: frames.some(f => f.pulse === s.pulse),
  })));
  console.table(events);
  for (const replace of [false, true]) console.table(roomTrace(replace).log);
}
module.exports = {replay, example, roomTrace};
