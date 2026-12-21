const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const path = join(__dirname, '../knowledge/game/scene-design/free-room.js');
const {Home, affordances} = Function(readFileSync(path, 'utf8') + '\nreturn Furnish')();

test('自由布置原型中，堵住座位后撤销搬动，原坐下指令恢复执行', () => {
  const home = new Home();
  // 与页面中的「堵住座位」使用同一布局。
  assert.equal(home.move({...home.layout.table, x: -0.78, y: 0.48}), '');
  home.command('sofa');
  assert.equal(home.phase, 'blocked');
  assert.equal(home.person.sit, 0);

  assert.equal(home.move(home.history.at(-1), true), '');
  const phases = [home.phase];
  for (let i = 0; i < 600 && home.phase !== 'use'; i++) {
    home.tick(1 / 60);
    if (home.phase !== phases.at(-1)) phases.push(home.phase);
  }
  assert.deepEqual(phases, ['walk', 'turn', 'sit', 'use']);
  assert.equal(home.action, 'sofa');
  assert.equal(home.person.sit, 1);
});

test('沙发只剩侧边一个可达点时，仍然能完成原坐下指令', () => {
  const home = new Home();
  const points = affordances(home.layout.sofa);
  const reachable = () => points.filter(point => home.nav.plan(home.person, [point]));
  assert.equal(reachable().length, 3);
  assert.equal(home.move({...home.layout.table, x: -0.78, y: 0.48}), '');
  home.command('sofa');

  // 「堵住座位」后选茶几，连续四次 Shift + 左。坐标取页面吸附后的落点。
  for (const x of [-1.05, -1.30, -1.55]) {
    assert.equal(home.move({...home.layout.table, x, y: 0.50}), '');
    assert.equal(reachable().length, 0);
    assert.equal(home.phase, 'blocked');
  }
  assert.equal(home.move({...home.layout.table, x: -1.80, y: 0.50}), '');
  const remaining = reachable();
  assert.equal(remaining.length, 1);
  assert.notEqual(remaining[0].x, home.layout.sofa.x);
  assert.equal(home.phase, 'walk');
  for (let i = 0; i < 600 && home.phase !== 'use'; i++) home.tick(1 / 60);
  assert.equal(home.phase, 'use');
  assert.equal(home.action, 'sofa');
  assert.equal(home.person.sit, 1);
  assert.equal(home.person.x, remaining[0].seat.x);
});
