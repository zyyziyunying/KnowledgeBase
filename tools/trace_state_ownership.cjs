// Single actor, one outstanding action. Callbacks are delivered by the caller.
// The stage-two Room still owns geometry, sitting and the blanket.
const {Room} = require('./trace_furniture_parts.cjs');

const serial = n => Number.isSafeInteger(n) && n > 0;
const modes = ['target','task','grant','session'];
const actions = ['sit','put','take'];

// The first three comparisons are counterexamples only. Both mutating
// callbacks below unconditionally use the last comparison.
function accepts(current, incoming, mode) {
  if (!modes.includes(mode)) throw Error('未知核对方式');
  if (!current || !incoming) return false;
  if (current.actor !== incoming.actor || current.id !== incoming.id ||
      current.slot !== incoming.slot || current.action !== incoming.action) return false;
  if (mode === 'target') return true;
  if (current.task !== incoming.task) return false;
  if (mode === 'task') return true;
  if (current.grant !== incoming.grant) return false;
  return mode === 'grant' || current.scope === incoming.scope;
}

class Session {
  #room = new Room('components');
  #scope = Symbol('当前加载');
  #nextTask = 1;
  #nextGrant = 1;
  #goal = null;
  #permit = null;
  #events = [];

  get permit() { return this.#permit; }
  get events() { return this.#events.slice(); }
  position(id) { return this.#room.position(id); }

  callbacks() {
    const original = this.#permit;
    if (!original) throw Error('尚未取得使用权');
    return Object.freeze({
      arrive:() => this.arrive(original),
      release:() => this.release(original),
    });
  }

  get state() {
    const seatedAt = this.#room.seatedAt;
    return {
      goal:this.#goal && {...this.#goal},
      grant:this.#permit?.grant ?? null,
      phase:seatedAt !== null ? 'occupied' : this.#permit ? 'reserved' : this.#goal ? 'waiting' : 'idle',
      seatedAt, blanketIn:this.#room.blanketIn,
    };
  }

  // Publish facts after the writes. No observer is called inside the transition.
  #publish(type, goal, permit) {
    this.#events.push(Object.freeze({
      seq:this.#events.length+1, type, ...goal, grant:permit?.grant ?? null,
      seatedAt:this.#room.seatedAt, blanketIn:this.#room.blanketIn,
    }));
    return type;
  }

  create(kind,x,y) { return this.#room.create(kind,x,y); }
  setBox(id,field,value) { this.#room.setBox(id,field,value); }

  move(id,x,y) {
    if (!this.#room.move(id,x,y)) return 'unchanged';
    if (this.#permit?.id === id) return this.#end('moved',true);
    return 'moved';
  }

  remove(id) {
    this.#room.remove(id);
    if (this.#goal?.id === id) return this.#end('removed');
    return 'removed';
  }

  start(id,action) {
    if (this.#goal) return 'busy';
    if (!serial(id) || !actions.includes(action)) throw Error('目标或动作无效');
    if (!serial(this.#nextTask + 1)) throw Error('任务编号耗尽');
    this.#goal = {task:this.#nextTask++,id,action};
    return this.reserve();
  }

  reserve() {
    if (!this.#goal) return 'idle';
    if (this.#permit) return 'busy';
    const {id,action} = this.#goal;
    const {state} = this.#room.inspect(id,action);
    if (state === 'blocked') return state;
    if (state !== 'ready') return this.#end(state);
    if (!serial(this.#nextGrant + 1)) throw Error('申请编号耗尽');
    this.#permit = Object.freeze({
      scope:this.#scope, actor:'甲', ...this.#goal,
      slot:action === 'sit' ? 'seat' : 'lid', grant:this.#nextGrant++,
    });
    return this.#publish('reserved',this.#goal,this.#permit);
  }

  // Synchronous user cancellation is directed at the current goal.
  // Asynchronous cleanup must instead call release with its original permit.
  cancel() {
    return this.#goal ? this.#end('cancelled') : 'idle';
  }

  release(permit) {
    if (!accepts(this.#permit,permit,'session')) return 'stale';
    return this.#end('released');
  }

  arrive(permit) {
    if (!accepts(this.#permit,permit,'session')) return 'stale';
    if (this.#room.seatedAt !== null) return 'already-seated';
    const {id,action} = this.#goal;
    this.#room.request(id,action);
    const {state} = this.#room.commit(); // Includes current reachability and lock checks.
    if (state === 'seated') return this.#publish(state,this.#goal,this.#permit);
    return this.#end(state,state === 'blocked');
  }

  #end(type,keepGoal = false) {
    const goal = this.#goal, permit = this.#permit;
    if (this.#room.seatedAt !== null) this.#room.stand();
    this.#permit = null;
    if (!keepGoal) this.#goal = null;
    return this.#publish(type,goal,permit);
  }

  // Checkpoint only while standing. A restored goal must reserve again.
  save() {
    return {version:1,room:this.#room.save(),nextTask:this.#nextTask,goal:this.state.goal};
  }

  static load(file) {
    if (file?.version !== 1 || !serial(file.nextTask) || file.room?.pending !== null)
      throw Error('存档版本、任务编号或房间待办无效');
    const s = new Session();
    s.#room = Room.load('components',file.room);
    s.#nextTask = file.nextTask;
    if (file.goal !== null) {
      const {id,action,task} = file.goal ?? {};
      if (!serial(task) || task >= s.#nextTask || !serial(id) ||
          id >= file.room.nextId || !actions.includes(action)) throw Error('存档目标无效');
      s.#goal = {id,action,task};
    }
    return s;
  }
}

function begin(action = 'sit') {
  const s = new Session();
  const id = s.create('bench',0,1.1);
  s.start(id,action);
  return s;
}

function compare() {
  const rows = [];
  for (const edit of ['replace','restart','retry','reload']) {
    let s = begin();
    const old = s.permit;
    if (edit === 'replace') {
      s.remove(1);
      s.start(s.create('bench',0,1.1),'sit');
    } else if (edit === 'restart') {
      s.cancel();
      s.start(1,'sit');
    } else if (edit === 'retry') {
      s.move(1,-1,1.1);
      s.reserve();
    } else {
      s = Session.load(JSON.parse(JSON.stringify(s.save())));
      s.reserve();
    }
    const now = s.permit;
    const wouldAccept = Object.fromEntries(modes.map(mode => [mode,accepts(now,old,mode)]));
    rows.push({edit,id:now.id,task:now.task,grant:now.grant,wouldAccept,
      oldRelease:s.release(old),newArrival:s.arrive(now),currentRelease:s.release(now)});
  }
  return rows;
}

function trace() {
  const s = new Session();
  s.create('bench',0,1.1);
  const rows = [];
  function record(operation,outcome) {
    rows.push({operation,outcome,task:s.state.goal?.task ?? null,grant:s.state.grant,
      phase:s.state.phase,seatedAt:s.state.seatedAt,events:s.events.length});
  }
  record('首次申请',s.start(1,'sit'));
  const first = s.callbacks();
  record('立即取消',s.cancel());
  record('重新申请',s.start(1,'sit'));
  const second = s.callbacks();
  record('第一次的释放晚到',first.release());
  record('第二次到达',second.arrive());
  record('重复第一次的释放',first.release());
  record('第二次正常释放',second.release());
  record('重复第二次的释放',second.release());
  return rows;
}

if (require.main === module) {
  console.table(trace());
  console.table(compare().map(({wouldAccept,...row}) => ({
    ...row,byTarget:wouldAccept.target,byTask:wouldAccept.task,
    byGrant:wouldAccept.grant,bySession:wouldAccept.session,
  })));
}
module.exports = {Session,begin,compare,trace};
