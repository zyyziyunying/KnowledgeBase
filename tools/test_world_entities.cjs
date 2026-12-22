const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {World, begin, scenario} = require('./trace_world_entities.cjs');

const roundTrip = world => World.load(JSON.parse(JSON.stringify(world.save())));
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, a+' ≠ '+b);

for (const [mode, edit, expected, x, steps] of [
  ['exact','move',1,-2.2,175],
  ['exact','remove',null],
  ['exact','replace',null],
  ['rest','move',1,-2.2,175],
  ['rest','remove',2,1.8,161],
  ['rest','replace',3,0,122],
]) {
  test(mode+' / '+edit+'：第 30 步编辑，倒序读档与不读档逐项相同', () => {
    const {first, oldRef, continuous, restored} = scenario(mode,edit);
    assert.equal(first.state, 'walking');
    assert.equal(first.id, 1);
    near(first.position[1], -1.09);
    assert.equal(oldRef, edit === 'move' ? 1 : null);
    assert.deepEqual(restored, continuous);
    if (expected === null) {
      assert.deepEqual(restored, {state:'gone',original:1});
    } else {
      assert.equal(restored.state,'seated');
      assert.equal(restored.original,1);
      assert.equal(restored.id,expected);
      assert.equal(restored.steps,steps);
      near(restored.stand[0], x);
      near(restored.stand[1], .21);
      near(restored.position[0], x);
      near(restored.position[1], .81);
    }
  });
}

test('搬远 1 号后，在完全相同的布局下指定 2 号确实更快', () => {
  const {world} = begin('rest');
  world.move(1,-2.2,1.1);
  const control = roundTrip(world);
  control.request('exact', 2);
  const retained = world.run();
  const alternative = control.run();
  assert.equal(retained.id, 1);
  assert.equal(alternative.id, 2);
  assert.equal(alternative.steps, 161);
  assert.ok(alternative.steps < retained.steps);
});

test('讲义中的替换存档可以直接加载，意图决定能否改坐 3 号', () => {
  const doc = readFileSync(join(__dirname, '../knowledge/game/game-runtime/游戏世界与实体.md'), 'utf8');
  const file = JSON.parse(doc.match(/```json\r?\n([\s\S]*?)\r?\n```/)[1]);
  const {world} = begin('exact');
  world.remove(1);
  world.create(0,1.1);
  const snapshot = world.save();
  snapshot.chairs.reverse();
  // Allow for tiny differences in the heading calculated by Math.atan2.
  near(file.actor.heading, snapshot.actor.heading);
  near(file.actor.y, snapshot.actor.y);
  assert.deepEqual(file, {...snapshot, actor:{...snapshot.actor, heading:file.actor.heading, y:file.actor.y}});
  assert.equal(World.load(file).run().state, 'gone');
  file.task.mode = 'rest';
  assert.equal(World.load(file).run().id, 3);
});

test('位置、款式和槽号全部相同仍会认错，代际检查拒绝旧引用', () => {
  const {world} = begin('exact');
  const old = world.handle(1);
  const original = world.resolve(old);
  world.remove(1);
  const id = world.create(original.x, original.y);
  const replacement = world.handle(id);
  assert.equal(old.index, replacement.index);
  assert.notEqual(old.generation, replacement.generation);
  assert.equal(world.resolve(old), null);
  assert.equal(world.resolve(replacement).id, 3);
  const wrong = world.save().chairs.find(c =>
    c.kind === original.kind && c.x === original.x && c.y === original.y);
  assert.equal(wrong.id, 3);
  assert.equal(world.run().state, 'gone');
  assert.equal(roundTrip(world).run().state, 'idle');
});

test('另一个世界即使槽号和代际相同也拒绝旧引用，搬动保留当前引用', () => {
  const {world} = begin('exact');
  const old = world.handle(1);
  world.move(1,-2.2,1.1);
  assert.equal(world.resolve(old).x, -2.2);
  const restored = roundTrip(world);
  const ref = restored.handle(1);
  assert.equal(ref.index, old.index);
  assert.equal(ref.generation, old.generation);
  assert.equal(restored.resolve(old), null);
  assert.equal(restored.resolve(ref).id, 1);
});

test('删除最大编号后读档再创建，仍不把新椅认成原件', () => {
  const world = new World();
  world.create(0,1.1);
  world.request('exact', 1);
  world.remove(1);
  const file = world.save();
  assert.deepEqual(Object.keys(file).sort(),['actor','chairs','nextId','task','version']);
  assert.deepEqual(file.task, {mode:'exact',target:1});
  assert.equal(file.nextId, 2);
  const restored = roundTrip(world);
  assert.equal(restored.create(0,1.1), 2);
  assert.equal(restored.run().state,'gone');
  assert.equal(roundTrip(restored).run().state, 'idle');
});

test('原件仍在但站位受阻，明确指定时等待，允许更换时另选', () => {
  for (const mode of ['exact','rest']) {
    const {world} = begin(mode);
    const other = world.create(0,.1);
    const restored = roundTrip(world);
    if (mode === 'exact') {
      assert.equal(restored.run().state, 'blocked');
      restored.remove(other);
      assert.equal(roundTrip(restored).run().id, 1);
    } else {
      assert.equal(restored.run().id, other);
    }
  }
});

test('无可用椅时保留休息意图，两个等距候选按编号选，和存档行序无关', () => {
  const {world} = begin('rest');
  world.remove(1);
  world.remove(2);
  assert.equal(world.run().state,'waiting');
  world.create(1.8,1.1);
  world.create(-1.8,1.1);
  const data = world.save();
  data.chairs.reverse();
  assert.equal(World.load(data).run().id,3);
  assert.equal(world.run().id,3);
});

test('拒绝保存重叠布局，随后的修正仍可以保存和恢复原任务', () => {
  const {world} = begin('exact');
  world.move(1,1.8,1.1);
  assert.throws(() => world.save(), /重叠/);
  world.move(1,-2.2,1.1);
  const result = roundTrip(world).run();
  assert.equal(result.state, 'seated');
  assert.equal(result.id, 1);
});

test('存档缺陷在发布新世界前被拒绝，源世界仍可继续', () => {
  const {world} = begin('exact');
  for (const damage of [
    d => d.version++,
    d => d.chairs.push({...d.chairs[0]}),
    d => d.nextId = 2,
    d => d.chairs[0].kind = 'unknown',
    d => d.chairs[0].x = null,
    d => d.chairs[1].x = 0,
    d => d.actor.y = 1.1,
    d => d.task.mode = 'unknown',
    d => d.task.target = d.nextId,
    d => d.task.target = '1',
  ]) {
    const file = world.save();
    damage(file);
    assert.throws(() => World.load(file));
  }
  assert.equal(world.run().state,'seated');
  assert.throws(() => world.save(), /已坐稳/);
});
