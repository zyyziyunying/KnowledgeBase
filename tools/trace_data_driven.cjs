'use strict';
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {R,points,complete} = require('./trace_room_production.cjs');
const {Room} = require('./trace_furniture_parts.cjs');

function source() {
  return JSON.parse(readFileSync(join(__dirname,'../knowledge/game/game-runtime/bench-catalog.json'),'utf8'));
}

// Change just the seating definition. Leave the other five roles and layout alone.
function replaceSeat(set,extra = false) {
  const data = R.source('living','oak');
  data.spec.sofa = R.source('living',set).spec.sofa;
  data.key = 'living/oak/seat-' + set;
  if (extra) {
    data.spec.second = structuredClone(data.spec.sofa);
    data.initial.second = [1.2,1.1];
  }
  const {room} = R.compile(data);
  const h = new room.Home();
  const candidates = points(room,h);
  h.command('sofa');
  return {seat:data.spec.sofa.name,candidates,steps:complete(h)};
}

function fields(row,keys,path) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw Error(path+' 应为对象');
  for (const key of keys) if (!Object.hasOwn(row,key)) throw Error(path+'.'+key+' 缺失');
  for (const key of Object.keys(row)) if (!keys.includes(key)) throw Error(path+'.'+key+' 未声明');
}
const label = s => typeof s === 'string' && s.trim().length > 0;
const list = a => Array.isArray(a) && a.length > 0;
const position = row => [row.x,row.y].every(Number.isFinite);
const command = action => (room,id) => {
  room.request(id,action);
  return room.commit();
};
const commands = {sit:command('sit'),put:command('put'),take:command('take')};
const extended = {...commands,peek:(room,id) => room.peek(id)};

// Only JSON data crosses this boundary. An earlier reader has no peek binding.
function compile(input,{withPeek = true} = {}) {
  const handlers = withPeek ? extended : commands;
  const data = structuredClone(input);
  fields(data,['format','revision','styles','instances'],'catalog');
  if (data.format !== 1 || !label(data.revision)) throw Error('内容格式或修订号无效');
  if (!list(data.styles) || !list(data.instances)) throw Error('款式和实例均不能为空');
  const styles = new Map(), instances = new Map();
  for (const [i,row] of data.styles.entries()) {
    const path = 'styles['+i+']';
    fields(row,['key','name','locked','actions'],path);
    if (!label(row.key) || styles.has(row.key)) throw Error(path+'.key 无效或重复');
    if (!label(row.name) || typeof row.locked !== 'boolean') throw Error(path+' 名称或锁初值无效');
    if (!list(row.actions) || new Set(row.actions).size !== row.actions.length)
      throw Error(path+'.actions 为空或重复');
    for (const action of row.actions) {
      if (typeof action !== 'string' || !Object.hasOwn(handlers,action))
        throw Error(path+'.actions 未登记动作 '+JSON.stringify(action));
    }
    if (row.actions.includes('put') !== row.actions.includes('take'))
      throw Error(path+'.actions 本例要求存入和取出成对');
    styles.set(row.key,row);
  }
  for (const [i,row] of data.instances.entries()) {
    const path = 'instances['+i+']';
    fields(row,['id','style','x','y'],path);
    if (!Number.isSafeInteger(row.id) || row.id <= 0 || !Number.isSafeInteger(row.id+1) || instances.has(row.id))
      throw Error(path+'.id 无效或重复');
    if (!styles.has(row.style)) throw Error(path+'.style 找不到款式 '+JSON.stringify(row.style));
    if (!position(row)) throw Error(path+' 位置无效');
    instances.set(row.id,row);
  }

  // The imported instance IDs survive row reordering. Room owns the actual boxes.
  const fresh = [...instances.values()].map(row => ({
    ...row,locked:styles.get(row.style).locked,full:false,
  }));
  function build(rows) {
    const items = rows.map(({id,x,y,locked,full}) =>
      ({id,x,y,kind:'bench',box:{locked,broken:false,full}}));
    const nextId = items.reduce((next,item) => Math.max(next,item.id+1),1);
    return Room.load('components',{version:1,nextId,items,pending:null});
  }
  // Test physical access separately from initial lock status and inventory.
  const probe = build(fresh.map(row => ({...row,locked:false})));
  for (const {id,style} of fresh) {
    const actions = styles.get(style).actions;
    if (actions.includes('sit') && probe.inspect(id,'sit').state !== 'ready')
      throw Error(id+' 初始站位不可达 seat');
    if (actions.some(a => a !== 'sit') && probe.inspect(id,'put').state !== 'ready')
      throw Error(id+' 初始站位不可达 store');
  }

  function restore(file) {
    fields(file,['version','revision','items'],'save');
    if (file.version !== 1 || file.revision !== data.revision) throw Error('存档版本或内容修订不匹配');
    if (!Array.isArray(file.items) || file.items.length !== instances.size) throw Error('实例集合不匹配');
    const seen = new Set();
    for (const row of file.items) {
      fields(row,['id','style','x','y','locked','full'],'save.items');
      if (!instances.has(row.id) || seen.has(row.id) || instances.get(row.id).style !== row.style)
        throw Error('存档实例编号或款式不匹配');
      if (!position(row) || typeof row.locked !== 'boolean' || typeof row.full !== 'boolean')
        throw Error('存档位置或箱内状态无效');
      if (row.full && !styles.get(row.style).actions.includes('take'))
        throw Error(row.id+' 仍有毯子但款式不能取出');
      seen.add(row.id);
    }
    return build(file.items);
  }

  function open(file) {
    const room = file === undefined ? build(fresh) : restore(file);
    return {
      name(id) { return styles.get(instances.get(id)?.style)?.name ?? null; },
      act(id,action) {
        const row = instances.get(id);
        if (!row) return {state:'gone'};
        if (!styles.get(row.style).actions.includes(action)) return {state:'unsupported'};
        return handlers[action](room,id);
      },
      lock:(id,value) => room.setBox(id,'locked',value),
      move:(id,x,y) => room.move(id,x,y),
      stand:() => room.stand(),
      save() {
        const items = room.save().items.map(({id,x,y,box}) =>
          ({id,style:instances.get(id).style,x,y,locked:box.locked,full:box.full}));
        return {version:1,revision:data.revision,items};
      },
    };
  }
  return {open};
}

function demonstrate(catalog = source(),out = console) {
  const copy = () => structuredClone(catalog);
  out.table(['oak','cane'].map(set => replaceSeat(set)));
  function rejected(label,run) {
    try { run(); } catch (e) { out.log(label,e.message); return; }
    throw Error(label+' 未拒绝');
  }
  rejected('增加第二个座位用途',() => replaceSeat('cane',true));
  const input = copy();
  rejected('旧动作表',() => compile(input,{withPeek:false}));
  const one = copy();
  one.instances = one.instances.filter(row => row.id === 11);
  for (const style of ['oak','cane']) {
    one.instances[0].style = style;
    const single = compile(one).open();
    out.log('单件',single.name(11),single.act(11,'put').state,single.act(11,'peek').state);
  }
  const candidate = compile(input);
  const room = candidate.open();
  out.log('存入 11',room.act(11,'put'),'查看 27',room.act(27,'peek'));
  room.lock(11,true);
  const file = room.save();
  out.table(file.items);
  input.instances.reverse();
  const loaded = compile(input).open(JSON.parse(JSON.stringify(file)));
  out.log('倒序读入',loaded.act(11,'peek'),loaded.act(27,'peek'));
  loaded.lock(11,false);
  out.log('解锁后',loaded.act(11,'peek'),loaded.act(11,'take'));
  const bad = copy();
  delete bad.styles.find(s => s.key === 'cane').locked;
  rejected('漏填字段',() => compile(bad));
  const missing = copy();
  missing.instances.find(row => row.id === 27).style = 'unknown';
  rejected('引用失效',() => compile(missing));
  const blocked = copy();
  Object.assign(blocked.instances.find(row => row.id === 27),{x:-1.2,y:0.1});
  rejected('发布时受阻',() => compile(blocked));
  loaded.move(27,-1.2,0.1);
  out.log('玩家搬动后',loaded.act(11,'peek').state);
  loaded.move(27,1.2,1.1);
  out.log('移开后',loaded.act(11,'peek').state);
  rejected('改了内容版本',() => compile({...input,revision:'reading-2'}).open(file));
  const changed = copy();
  const cane = changed.styles.find(s => s.key === 'cane');
  cane.actions = ['sit'];
  rejected('同号移除存取',() => compile(changed).open(file));
  cane.actions = ['sit','put','take'];
  out.log('同号移除查看',compile(changed).open(file).act(11,'peek').state);
}

if (require.main === module) demonstrate();
module.exports = {source,replaceSeat,compile,demonstrate};
