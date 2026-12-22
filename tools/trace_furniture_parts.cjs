// One room, one actor and one blanket. The three variants only change how
// actions are assembled. They share placement, navigation and game rules.
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const source = readFileSync(join(__dirname, '../knowledge/game/scene-design/free-room.js'), 'utf8');
const Furnish = Function(source + '\nreturn Furnish')();
const variants = ['inherit', 'compose', 'components'];
const designs = {
  stool: {name:'矮凳', w:.6, d:.6, seat:[0,-.74]},
  chest: {name:'箱子', w:1, d:.9, store:[0,-.89]},
  bench: {name:'收纳长凳', w:2, d:.9, seat:[-.5,-.89], store:[.5,-.89]},
};
const actor = {x:0, y:-1.95};
const actions = ['sit', 'put', 'take'];
const validId = n => Number.isSafeInteger(n) && n > 0;

// Checks see a snapshot of the box and a live spatial query, never a mutable item.
function seat(ctx) {
  return ctx.approach('seat');
}
function storage(ctx) {
  const box = ctx.box;
  if (box.broken) return {state:'broken'};
  if (box.locked) return {state:'locked'};
  if (ctx.action === 'put' && !ctx.hasBlanket()) return {state:'no-blanket'};
  if (ctx.action === 'take' && !box.full) return {state:'empty'};
  return ctx.approach('store');
}

// 1. Single inheritance. Both storage-bearing types reuse the same function.
class Seat {
  sit(ctx) { return seat(ctx); }
}
class Chest {
  put(ctx) { return storage(ctx); }
  take(ctx) { return storage(ctx); }
}
class Bench extends Seat {
  put(ctx) { return storage(ctx); }
  take(ctx) { return storage(ctx); }
}

// 2. Named collaborators, wired explicitly at construction.
class Furniture {
  constructor(design) {
    this.seat = design.seat && {check:seat};
    this.box = design.store && {check:storage};
  }
  sit(ctx) { return this.seat?.check(ctx); }
  put(ctx) { return this.box?.check(ctx); }
  take(ctx) { return this.box?.check(ctx); }
}

// 3. Each part declares its actions. Reject ambiguous ownership up front.
const parts = {
  seat: {sit:seat},
  store: {put:storage, take:storage, peek:storage},
};
function assemble(list) {
  const handlers = Object.create(null);
  for (const part of list) {
    if (!Object.hasOwn(parts, part)) throw Error('未知组件');
    for (const [action, check] of Object.entries(parts[part])) {
      if (Object.hasOwn(handlers, action)) throw Error('动作重复登记');
      handlers[action] = check;
    }
  }
  return handlers;
}
function build(variant, kind) {
  const design = designs[kind];
  if (variant === 'inherit') {
    const Type = {stool:Seat, chest:Chest, bench:Bench}[kind];
    return new Type();
  }
  if (variant === 'compose') return new Furniture(design);
  return assemble(Object.keys(parts).filter(key => design[key]));
}

class Room {
  #items = new Map();
  #handlers = new Map();
  #next = 1;
  #variant;
  #sitting = null;
  #pending = null;

  constructor(variant) {
    if (!variants.includes(variant)) throw Error('未知装配方式');
    this.#variant = variant;
  }

  #register(row) {
    const {id, kind, x, y, box} = row;
    if (!validId(id) || id >= this.#next || this.#items.has(id)) throw Error('编号无效或重复');
    if (typeof kind !== 'string' || !Object.hasOwn(designs,kind) || ![x,y].every(Number.isFinite))
      throw Error('款式或位置无效');
    if (designs[kind].store) {
      if (!box || ![box.locked,box.broken,box.full].every(v => typeof v === 'boolean'))
        throw Error('收纳状态缺失');
      if (box.full && !this.#hasBlanket()) throw Error('毯子重复');
    } else if (box !== null) throw Error('无收纳能力');
    this.#items.set(id, {id,kind,x,y,box:box && {locked:box.locked,broken:box.broken,full:box.full}});
    this.#handlers.set(id, build(this.#variant, kind));
  }

  #hasBlanket() {
    return this.blanketIn === null;
  }

  // Observers get IDs and position snapshots, never the mutable furniture record.
  position(id) {
    const f = this.#items.get(id);
    return f ? {x:f.x, y:f.y} : null;
  }

  get seatedAt() { return this.#sitting; }
  get blanketIn() {
    for (const item of this.#items.values()) if (item.box?.full) return item.id;
    return null;
  }

  #spatial() {
    const initial = {}, spec = {};
    for (const f of this.#items.values()) {
      initial[f.id] = [f.x,f.y];
      const {name,w,d} = designs[f.kind];
      spec[f.id] = {name,w,d};
    }
    const room = Furnish.createRoom({initial,spec,spawn:actor});
    const home = new room.Home();
    for (const f of Object.values(home.layout)) {
      const issue = home.check(f);
      if (issue) throw Error(issue);
    }
    if (!home.nav.walkable(actor)) throw Error('角色位置无效');
    return {room,home};
  }

  #drop(id) {
    this.#items.delete(id);
    this.#handlers.delete(id);
  }

  create(kind,x,y) {
    if (typeof kind !== 'string' || !Object.hasOwn(designs,kind)) throw Error('款式无效');
    if (!validId(this.#next + 1)) throw Error('编号耗尽');
    const id = this.#next++;
    const box = designs[kind].store ? {locked:false,broken:false,full:false} : null;
    try {
      this.#register({id,kind,x,y,box});
      this.#spatial();
      return id;
    } catch (error) {
      this.#drop(id);
      this.#next--;
      throw error;
    }
  }

  #editable(id) {
    const f = this.#items.get(id);
    if (!f) throw Error('目标消失');
    if (this.#sitting === id) throw Error('请先起身');
    return f;
  }

  move(id,x,y) {
    const f = this.#editable(id);
    if (![x,y].every(Number.isFinite)) throw Error('坐标无效');
    if (f.x === x && f.y === y) return false;
    this.#items.set(id, {...f,x,y});
    try { this.#spatial(); }
    catch (error) { this.#items.set(id,f); throw error; }
    return true;
  }

  remove(id) {
    const f = this.#editable(id);
    if (f.box?.full) throw Error('先取回毯子');
    this.#drop(id);
  }

  setBox(id,field,value) {
    const box = this.#items.get(id)?.box;
    if (!box || !['locked','broken'].includes(field) || typeof value !== 'boolean')
      throw Error('收纳设置无效');
    box[field] = value;
  }

  // Read-only preview. The bench seat doubles as its lid. This conflict
  // involves both actions, so it belongs to the shared interaction rules.
  inspect(id,action) {
    if (!actions.includes(action)) throw Error('未知动作');
    return this.#check(id,action);
  }

  // Stage five adds a component query. Never replace a pending command
  // or apply put/take just to find out whether the box is empty.
  peek(id) {
    const result = this.#check(id,'peek');
    if (result.state !== 'ready') return result;
    return {...result, state:'viewed', content:this.#items.get(id).box.full ? 'blanket' : null};
  }

  #check(id,action) {
    const item = this.#items.get(id);
    if (!item) return {state:'gone'};
    const ctx = {
      action, box:item.box && Object.freeze({...item.box}),
      hasBlanket:() => this.#hasBlanket(),
      approach: key => {
        const {room,home} = this.#spatial();
        const point = room.local(home.layout[id], ...designs[item.kind][key]);
        const path = home.nav.plan(actor,[point]);
        return {state:path ? 'ready' : 'blocked', point:[point.x,point.y]};
      },
    };
    const result = this.#handlers.get(id)[action]?.(ctx);
    if (!result) return {state:'unsupported'};
    if (this.#sitting !== null) {
      return {state:this.#sitting === id && action !== 'sit' ? 'lid-in-use' : 'stand-first'};
    }
    return result;
  }

  stand() { this.#sitting = null; }

  request(id,action) {
    if (!this.#items.has(id) || !actions.includes(action)) throw Error('请求无效');
    this.#pending = {id,action};
  }

  commit() {
    const request = this.#pending;
    if (!request) return {state:'idle'};
    this.#pending = null;
    const {id,action} = request;
    const result = this.inspect(id,action);
    if (result.state !== 'ready') return result;
    switch (action) {
      case 'sit':
        this.#sitting = id;
        return {...result, id, state:'seated'};
      case 'put':
        this.#items.get(id).box.full = true;
        return {...result, id, state:'stored'};
      case 'take':
        this.#items.get(id).box.full = false;
        return {...result, id, state:'taken'};
      default:
        throw Error('未定义动作的提交规则');
    }
  }

  save() {
    if (this.#sitting !== null) throw Error('仅保存站立状态');
    return structuredClone({
      version:1, nextId:this.#next, items:[...this.#items.values()], pending:this.#pending,
    });
  }

  static load(variant,file) {
    if (file?.version !== 1 || !validId(file.nextId) || !Array.isArray(file.items))
      throw Error('存档结构无效');
    const room = new Room(variant);
    room.#next = file.nextId;
    for (const row of file.items) room.#register(row);
    room.#spatial();
    if (file.pending !== null) {
      const {id,action} = file.pending ?? {};
      if (!validId(id) || id >= file.nextId || !actions.includes(action)) throw Error('请求无效');
      room.#pending = {id,action}; // A deleted target is resolved on commit.
    }
    return room;
  }
}

function scenario(variant) {
  const r = new Room(variant);
  const bench = r.create('bench',0,1.1);
  const trace = [];
  function record(label) {
    const sit = r.inspect(bench,'sit'), put = r.inspect(bench,'put');
    trace.push({label,sit:sit.state,put:put.state,seat:sit.point,box:put.point});
  }
  record('初始');
  const obstacle = r.create('stool',-.5,.1);
  record('挡住坐点');
  r.setBox(bench,'locked',true);
  record('受阻且上锁');
  r.remove(obstacle);
  record('仅上锁');
  r.setBox(bench,'locked',false);
  r.setBox(bench,'broken',true);
  record('仅损坏');
  r.setBox(bench,'broken',false);
  r.request(bench,'put');
  r.move(bench,-1,1.1);
  record('搬动后');
  trace.push({label:'提交原请求', ...r.commit()});
  return trace;
}

if (require.main === module) {
  for (const variant of variants) console.log(variant, JSON.stringify(scenario(variant)));
}
module.exports = {Room, variants, assemble, scenario};
