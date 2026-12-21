// Run with Node 24+ from the repository root. All disk writes are temporary.
const {readFileSync, mkdtempSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {spawnSync} = require('node:child_process');
const {DatabaseSync} = require('node:sqlite');

const read = file => readFileSync(join(__dirname, '../knowledge/game', file), 'utf8');
const {Furnish, ActionTrace} = Function(
  read('scene-design/free-room.js') + '\n' + read('game-runtime/action-trace.js') +
  '\nreturn {Furnish, ActionTrace}'
)();
const study = read('scene-design/书房摆放实验.html').match(/<script id="model">([\s\S]+?)<\/script>/)[1];
const {decode, plant} = Function(study + '\nreturn {decode, plant}')();

// The old study has exactly one desk and one cabinet. Keep the relationship,
// then recompute the position with the original room's placement rules.
function migrateStudy(raw) {
  const legacy = decode(raw);
  if (Object.hasOwn(legacy,'version')) throw Error('只接受无版本号的旧书房存档');
  const {x,y,q,slot} = legacy;
  return {version:2, desk:{x,y,q}, pot:{parent:slot === 'high' ? 'cabinet' : 'desk', slot}};
}
function locatePot({version, desk, pot}, present) {
  if (version !== 2) throw Error('未知书房版本');
  if (!present.includes(pot.parent)) return {location:'storage'};
  if (pot.parent !== (pot.slot === 'high' ? 'cabinet' : 'desk')) throw Error('归属冲突');
  return {location:pot.parent, xyz:plant(decode(JSON.stringify({...desk, slot:pot.slot})))};
}

// Minutes on a synthetic timeline. The bench moves at 360, snow stops at
// 600. Snow depth is stored in minutes of exposure (60 minutes = 1 cm).
function garden() {
  return {through:0, flowers:0, progress:0, exposed:[0,0], bench:'甲', footprintUntil:30};
}
function settle(g, now, {offline = true} = {}) {
  if (!Number.isSafeInteger(now) || now < 0) throw Error('时间无效');
  // A null cursor would otherwise be coerced to zero and pay a second time.
  const validCount = n => Number.isSafeInteger(n) && n >= 0;
  if (!g || ![g.through,g.flowers,g.progress].every(validCount) || g.progress >= 90 ||
      !Array.isArray(g.exposed) || g.exposed.length !== 2 || !g.exposed.every(validCount) ||
      !['甲','乙'].includes(g.bench) || !(g.footprintUntil === null || validCount(g.footprintUntil))) {
    throw Error('庭院存档无效');
  }
  const end = Math.max(now, g.through);
  const elapsed = end - g.through;
  const credit = offline ? Math.min(elapsed, 480) : elapsed;
  const total = g.progress + credit;
  g.flowers += Math.floor(total / 90);
  g.progress = total % 90;
  // Integrate each interval using the cover in force during that interval.
  g.exposed[1] += Math.max(0, Math.min(end,360) - g.through);
  g.exposed[0] += Math.max(0, Math.min(end,600) - Math.max(g.through,360));
  if (end >= 360) g.bench = '乙';
  if (g.footprintUntil !== null && end >= g.footprintUntil) g.footprintUntil = null;
  g.through = end;
  return {elapsed, credit};
}

// Independent continuous reference. No offline reward cap while playing.
function continuous(minutes) {
  const g = garden();
  for (let t = 1; t <= minutes; t++) {
    if (++g.progress === 90) { g.flowers++; g.progress = 0; }
    if (t <= 600) g.exposed[g.bench === '甲' ? 1 : 0]++;
    if (t === 360) g.bench = '乙';
    if (t === 30) g.footprintUntil = null;
    g.through = t;
  }
  return g;
}

// Only the standing checkpoints from the two named replays are in scope.
function snapshot(id, t) {
  if (!(id === 'wait' && t === 30 || id === 'open' && [30,197,198].includes(t))) {
    throw Error('未定义的存档点');
  }
  const f = ActionTrace.replay(id).frames[t];
  const {x,y,heading} = f.person;
  return {version:1, layout:f.layout, actor:{x,y,heading}, target:f.target,
    orb:f.orb ?? null, garden:garden()};
}

function resume(s, available, room) {
  const h = new room.Home();
  h.layout = s.layout;
  h.nav = room.navigation(h.layout);
  const {x,y,heading} = s.actor ?? {};
  if (![x,y,heading].every(Number.isFinite)) throw Error('角色落点或朝向缺失');
  Object.assign(h.person, {x,y,heading});
  if (!h.nav.walkable(h.person)) throw Error('角色落点无效');
  const target = s.target;
  if (target === null) return {h, reason:'无待办'};
  if (!['shelf','sofa'].includes(target)) throw Error('未知任务');
  if (!Object.hasOwn(h.layout, target)) return {h, reason:'目标消失'};
  if (target === 'shelf') {
    if (s.orb !== 'carried') return {h, reason:'宝珠已使用'};
    if (!available) return {h, reason:'无法重新预订'};
    h.command(target);
    const gate = new ActionTrace.Socket(h);
    gate.check(0);
    return {h, gate, reason:gate.slot === 'claimed' ? '重新预订' : '等待通路'};
  }
  h.command(target);
  return {h, reason:h.phase === 'blocked' ? '仍受阻' : '重新出发'};
}

// First settle the unattended systems. Only explicit foreground steps can
// move the actor. The table is moved by a new input, never by offline time.
function restore(saved, now, {steps = 0, moveAt, available = true} = {}, room = Furnish) {
  if (saved?.version !== 1) throw Error('未知存档版本');
  if (![null,'carried','embedded'].includes(saved.orb) ||
      (saved.target === 'shelf' && saved.orb === null)) throw Error('宝珠归属无效');
  const s = structuredClone(saved);
  const time = settle(s.garden, now);
  const {h, gate, reason} = resume(s, available, room);
  const start = {phase:h.phase, slot:gate?.slot ?? 'free', reason};
  let completedAt = null;
  for (let i = 1; i <= steps; i++) {
    if (!gate?.end && gate?.started == null) h.tick(1/60);
    if (i === moveAt) {
      const [x,y,q=0] = room.initial.table;
      const error = h.move({...h.layout.table,x,y,q});
      if (error) throw Error(error);
    }
    gate?.check(i);
    if (completedAt === null && (gate ? gate.end === 'done' : h.phase === 'use')) completedAt = i;
  }
  // A seated pose is an observation only. The disk driver writes standing
  // states and completed socket interactions, never an unsupported pose.
  s.orb = gate?.orb ?? s.orb;
  s.target = h.action;
  s.layout = h.layout;
  const {x,y,heading,sit} = h.person;
  s.actor = {x,y,heading};
  return {time, start, completedAt, seated:sit === 1, canSave:sit === 0,
    open:s.orb === 'embedded', newCommits:gate?.commits ?? 0, state:s};
}

function transaction(file, request) {
  const db = new DatabaseSync(file);
  try {
    db.exec('BEGIN IMMEDIATE');
    db.exec('CREATE TABLE IF NOT EXISTS save (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
    const row = db.prepare('SELECT body FROM save WHERE id=1').get();
    if (request.op === 'seed') {
      const state = snapshot(request.id, request.t);
      db.prepare('INSERT INTO save VALUES (1, ?)').run(JSON.stringify(state));
    } else if (request.op === 'inspect') {
      db.exec('ROLLBACK');
      return JSON.parse(row.body);
    } else {
      const result = restore(JSON.parse(row.body), request.now, request);
      if (request.observeOnly) {
        db.exec('ROLLBACK');
        return result;
      }
      if (!result.canSave) throw Error('只允许站立存档');
      db.prepare('UPDATE save SET body=? WHERE id=1').run(JSON.stringify(result.state));
      // Deliberately exit the child process without closing SQLite.
      if (request.interrupt === 'before') process.exit(71);
      db.exec('COMMIT');
      if (request.interrupt === 'after') process.exit(72);
      return result;
    }
    db.exec('COMMIT');
    return null;
  } finally {
    db.close();
  }
}

function withSave(id, t, check) {
  const dir = mkdtempSync(join(tmpdir(), 'world-restore-'));
  function child(request) {
    const p = spawnSync(process.execPath, [__filename, '--worker', join(dir,'save.db'), JSON.stringify(request)],
      {encoding:'utf8'});
    if (p.error) throw p.error;
    if (p.status === 71 || p.status === 72) return {interrupted:p.status};
    if (p.status !== 0) throw Error(p.stderr || p.signal);
    return JSON.parse(p.stdout);
  }
  try {
    child({op:'seed', id, t});
    return check(child);
  } finally {
    rmSync(dir, {recursive:true, force:true});
  }
}

function trace() {
  for (const [id,t] of [['wait',30],['open',30],['open',197],['open',198]]) {
    withSave(id,t,load => {
      const a = load({now:600, steps:400-t, moveAt:id === 'wait' ? 90 : undefined, observeOnly:true});
      const {frames} = ActionTrace.replay(id);
      const done = frames.find(f=>f.t >= t && ['use','done'].includes(f.phase));
      console.log(ActionTrace.cases[id][0], t, a.start.reason, '剩余步数（连续 / 重进）',
        done.t-t, '/', a.completedAt ?? 0, '坐稳', a.seated, '开门', a.open, '新增嵌珠', a.newCommits);
    });
  }
  const unloaded = garden(), offline = garden();
  settle(unloaded,180,{offline:false});
  settle(offline,600);
  for (const [label,g] of [
    ['冻结',garden()], ['按世界时钟',unloaded], ['按离线规则',offline], ['持续运行',continuous(600)]
  ]) {
    console.log('十小时后', label, '花朵',g.flowers,'余量',g.progress,'雪深（厘米）',g.exposed.map(m=>m/60));
  }
  for (const now of [29,30,360,480,600,720]) {
    const g = garden(), live = continuous(now);
    const {credit} = settle(g, now);
    console.log(now, '分钟，计入生长', credit, '分钟，花朵及余量（连续 / 离线）',
      [live.flowers,live.progress], '/', [g.flowers,g.progress],
      '雪深（厘米）', g.exposed.map(m=>m/60), '脚印', g.footprintUntil ? '在' : '消失');
  }
  for (const interrupt of ['before','after']) withSave('open',197,load => {
    const request = {now:600, steps:100};
    console.log('中断', load({...request,interrupt}));
    for (let i=1;i<=2;i++) {
      const r = load(request);
      console.log('重开',i,'门开',r.open,'新增嵌珠',r.newCommits,'累计花朵',r.state.garden.flowers,'补算分钟',r.time.credit);
    }
  });
}

if (require.main === module) {
  if (process.argv[2] === '--worker') {
    console.log(JSON.stringify(transaction(process.argv[3], JSON.parse(process.argv[4]))));
  } else trace();
}
module.exports = {migrateStudy, locatePot, garden, settle, continuous, snapshot, restore, withSave, ActionTrace};
