// A single actor and one room. Reuse the production chair and Home movement,
// but keep durable world identity outside the six role keys of the prototype.
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const read = file => readFileSync(join(__dirname, '../knowledge/game', file), 'utf8');
const {Furnish, RoomCheck} = Function(
  read('scene-design/free-room.js') + '\n' + read('production/room-check.js') +
  '\nreturn {Furnish, RoomCheck}'
)();
const chair = RoomCheck.source('living', 'cane').spec.sofa;
const positive = n => Number.isSafeInteger(n) && n > 0;
const dt = 1/60;

// Handles live only inside this particular World. Save files use the stable
// numeric ID instead. Slot zero is deliberately reused in the replacement case.
class World {
  #scope = Symbol('world');
  #slots = [];
  #free = [];
  #refs = new Map();
  #nextId = 1;
  #actor = {x:0, y:-1.8, heading:0};
  #task = null;
  #seated = false;

  #checkStanding() {
    if (this.#seated) throw Error('已坐稳，超出站立存档与编辑范围');
  }

  handle(id) { return this.#refs.get(id); }

  resolve(ref) {
    if (ref?.scope !== this.#scope) return null;
    const slot = this.#slots[ref.index];
    return slot && slot.generation === ref.generation ? slot.entity : null;
  }

  #register(record) {
    const {id, kind, x, y} = record;
    if (!positive(id) || id >= this.#nextId || this.#refs.has(id)) throw Error('实例编号无效或重复');
    if (kind !== 'cane' || ![x,y].every(Number.isFinite)) throw Error('未知款式或位置无效');
    const index = this.#free.pop() ?? this.#slots.length;
    const slot = this.#slots[index] ??= {generation:1};
    slot.entity = Object.freeze({id, kind, x, y});
    this.#refs.set(id, Object.freeze({scope:this.#scope, index, generation:slot.generation}));
  }

  create(x, y) {
    this.#checkStanding();
    if (![x,y].every(Number.isFinite)) throw Error('位置无效');
    if (!Number.isSafeInteger(this.#nextId + 1)) throw Error('编号耗尽');
    const id = this.#nextId++;
    this.#register({id, kind:'cane', x, y});
    return id;
  }

  move(id, x, y) {
    this.#checkStanding();
    const ref = this.handle(id);
    if (!ref || ![x,y].every(Number.isFinite)) throw Error('搬动目标或位置无效');
    this.#slots[ref.index].entity = Object.freeze({...this.resolve(ref), x, y});
  }

  remove(id) {
    this.#checkStanding();
    const ref = this.handle(id);
    if (!ref) throw Error('实例已离场');
    const slot = this.#slots[ref.index];
    slot.entity = null;
    this.#refs.delete(id);
    if (Number.isSafeInteger(++slot.generation)) this.#free.push(ref.index);
  }

  request(mode, target) {
    this.#checkStanding();
    if (!['exact','rest'].includes(mode) || !this.handle(target)) throw Error('任务无效');
    this.#task = {mode, target};
  }

  // A checkpoint may fall between a layout edit and the next task check.
  save() {
    this.#checkStanding();
    this.#scene(); // Never emit a layout that load() would reject. Keep the task unchecked.
    return {
      version:1, nextId:this.#nextId,
      chairs:Array.from(this.#refs.values(), ref => ({...this.resolve(ref)})),
      actor:{...this.#actor}, task:this.#task && {...this.#task},
    };
  }

  static load(data) {
    if (data?.version !== 1 || !positive(data.nextId) || !Array.isArray(data.chairs))
      throw Error('存档版本或编号无效');
    const w = new World();
    w.#nextId = data.nextId;
    for (const row of data.chairs) w.#register(row);
    const {x,y,heading} = data.actor ?? {};
    if (![x,y,heading].every(Number.isFinite)) throw Error('角色位置无效');
    w.#actor = {x,y,heading};
    if (data.task !== null) {
      const {mode, target} = data.task ?? {};
      if (!['exact','rest'].includes(mode) || !positive(target) || target >= data.nextId)
        throw Error('任务引用无效');
      w.#task = {mode, target};
    }
    w.#scene(); // Reject bad geometry before publishing the reconstructed world.
    return w;
  }

  #scene() {
    const initial = {}, spec = {};
    for (const [id, ref] of this.#refs) {
      const {x,y} = this.resolve(ref);
      initial[id] = [x,y];
      spec[id] = chair;
    }
    const room = Furnish.createRoom({initial, spec, spawn:this.#actor});
    const home = new room.Home();
    for (const item of Object.values(home.layout)) {
      const issue = home.check(item);
      if (issue) throw Error(issue);
    }
    if (!home.nav.walkable(home.person)) throw Error('角色不在可走区域');
    return {room, home};
  }

  // All edits precede a run. No mid-tick mutations or occupied-seat saves.
  run(budget = 600) {
    this.#checkStanding();
    if (!Number.isSafeInteger(budget) || budget < 0) throw Error('步数无效');
    const {room, home} = this.#scene();
    const task = this.#task;
    if (!task) return {state:'idle'};
    const original = task.target;
    const plan = id => home.nav.plan(home.person, room.affordances(home.layout[id]));
    const exists = this.#refs.has(original);
    if (!exists || !plan(original)) {
      if (task.mode === 'exact') {
        if (!exists) this.#task = null;
        return {state:exists ? 'blocked' : 'gone', original};
      }
      const choices = Array.from(this.#refs.keys(), id => ({id, route:plan(id)}))
        .filter(c => c.route)
        .sort((a,b) => a.route.distance - b.route.distance || a.id - b.id);
      if (!choices.length) return {state:'waiting', original};
      task.target = choices[0].id;
    }
    home.command(String(task.target));
    const stand = [home.goal.x, home.goal.y];
    let steps = 0;
    while (steps < budget && home.phase !== 'use') {
      home.tick(dt);
      steps++;
    }
    const {x,y,heading,sit} = home.person;
    const id = Number(home.action);
    if (id !== task.target || !this.#refs.has(id)) throw Error('行动对象与任务不符');
    const result = {original, id, stand, steps, position:[x,y]};
    if (home.phase === 'use' && sit === 1) {
      this.#task = null;
      this.#seated = true;
      // The terminal observation is the seated pose. The next checkpoint
      // is outside this experiment (no persistence of a seated actor).
      return {...result, state:'seated'};
    }
    if (home.phase !== 'walk') throw Error('只在行走中截取中间存档');
    this.#actor = {x,y,heading};
    return {...result, state:'walking'};
  }
}

function begin(mode) {
  const world = new World();
  world.create(0, 1.1);
  world.create(1.8, 1.1);
  world.request(mode, 1);
  const first = world.run(30);
  return {world, first};
}

function scenario(mode, edit) {
  const {world, first} = begin(mode);
  const old = world.handle(1);
  if (edit === 'move') world.move(1, -2.2, 1.1);
  else if (edit === 'remove') world.remove(1);
  else if (edit === 'replace') {
    world.remove(1);
    world.create(0, 1.1);
  } else throw Error('未知对照');
  const saved = JSON.parse(JSON.stringify(world.save()));
  saved.chairs.reverse();
  const restored = World.load(saved);
  return {
    mode, edit, first, oldRef:world.resolve(old)?.id ?? null,
    continuous:world.run(), restored:restored.run(),
  };
}

if (require.main === module) {
  for (const mode of ['exact','rest']) {
    for (const edit of ['move','remove','replace']) {
      const {first, oldRef, continuous, restored} = scenario(mode,edit);
      console.log(JSON.stringify({mode, edit, from:first.position, oldRef, continuous, restored}));
    }
  }
}
module.exports = {World, begin, scenario};
