'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {source,replaceSeat,compile,demonstrate} = require('./trace_data_driven.cjs');
const {Room} = require('./trace_furniture_parts.cjs');
const caneStyle = data => data.styles.find(s => s.key === 'cane');
const item = (rows,id) => rows.find(row => row.id === id);
const roundTrip = value => JSON.parse(JSON.stringify(value));
const change = edit => { const data = source(); edit(data); return data; };

test('保留其余五件家具，只换座位定义，不能再加第七个角色',() => {
  assert.deepEqual(replaceSeat('oak'),{seat:'沙发',candidates:3,steps:223});
  assert.deepEqual(replaceSeat('cane'),{seat:'藤椅',candidates:1,steps:227});
  assert.throws(() => replaceSeat('cane',true),/六个家具角色/);
});

test('保留编号，只改款式引用，名称、初始锁与开放动作跟随定义',() => {
  const data = source();
  data.instances = data.instances.filter(row => row.id === 11);
  data.instances[0].style = 'oak';
  const oak = compile(data).open();
  data.instances[0].style = 'cane';
  const cane = compile(data).open();
  assert.equal(oak.name(11),'带锁橡木凳');
  assert.equal(cane.name(11),'藤编收纳凳');
  assert.equal(oak.act(11,'put').state,'locked');
  assert.equal(oak.act(11,'peek').state,'unsupported');
  assert.equal(cane.act(11,'put').state,'stored');
  assert.equal(cane.act(11,'peek').content,'blanket');
  assert.equal(oak.act(27,'sit').state,'gone');
});

test('两张同款长凳不共享锁与箱内状态，毯子不能重复存入',() => {
  const r = compile(source()).open();
  assert.equal(r.act(11,'put').state,'stored');
  r.lock(11,true);
  assert.deepEqual(r.act(11,'peek'),{state:'locked'});
  assert.equal(r.act(27,'put').state,'no-blanket');
  assert.equal(r.act(27,'peek').content,null);
  r.lock(11,false);
  assert.equal(r.act(11,'take').state,'taken');
  assert.equal(r.act(27,'put').state,'stored');
  assert.equal(r.act(27,'peek').content,'blanket');
});

test('旧动作表可运行旧数据，仅写入新名字不会产生查看能力',() => {
  const old = change(d => caneStyle(d).actions=caneStyle(d).actions.filter(a => a !== 'peek'));
  const r = compile(old,{withPeek:false}).open();
  assert.equal(r.act(11,'put').state,'stored');
  assert.equal(r.act(11,'peek').state,'unsupported');
  assert.throws(() => compile(source(),{withPeek:false}),/未登记动作 "peek"/);
  assert.equal(compile(old).open().act(11,'peek').state,'unsupported');
  assert.equal(compile(source()).open().act(11,'peek').state,'viewed');
});

test('给橡木款开放已有查看只改动作列表，仍要先解锁',() => {
  const data = change(d => item(d.instances,11).style='oak');
  const before = compile(data).open();
  data.styles.find(s => s.key === 'oak').actions.push('peek');
  const after = compile(data).open();
  assert.deepEqual(before.act(11,'peek'),{state:'unsupported'});
  assert.deepEqual(after.act(11,'peek'),{state:'locked'});
  after.lock(11,false);
  const result = after.act(11,'peek');
  assert.equal(result.state,'viewed');
  assert.equal(result.content,null);
});

test('查看不会替换待办、转移毯子或绕过损坏与占用检查',() => {
  const r = new Room('components');
  const id = r.create('bench',0,1.1);
  r.request(id,'put');
  const before = r.save();
  assert.equal(r.peek(id).content,null);
  assert.deepEqual(r.save(),before);
  assert.equal(r.commit().state,'stored');
  const stored = r.save();
  assert.equal(r.peek(id).content,'blanket');
  assert.equal(r.peek(id).content,'blanket');
  assert.deepEqual(r.save(),stored);
  assert.throws(() => r.request(id,'peek'),/请求无效/);
  r.setBox(id,'broken',true);
  assert.deepEqual(r.peek(id),{state:'broken'});
  r.setBox(id,'broken',false);
  r.request(id,'sit');
  assert.equal(r.commit().state,'seated');
  assert.deepEqual(r.peek(id),{state:'lid-in-use'});
  r.stand();
  assert.equal(r.peek(id).content,'blanket');
  assert.deepEqual(r.peek(99),{state:'gone'});
});

test('动作名、配置字段、引用与编号均需显式合法，未使用的款式也检查',() => {
  for (const [edit,issue] of [
    [d => d.format++,/内容格式/],
    [d => delete d.styles[0].locked,/styles\[0\]\.locked 缺失/],
    [d => d.styles[1].locked='false',/锁初值/],
    [d => d.styles[0].fulll=true,/未声明/],
    [d => d.styles[0].actions.push('sit'),/为空或重复/],
    [d => d.styles[0].actions=['put'],/成对/],
    [d => d.styles[1].actions.push('constructor'),/未登记/],
    [d => d.styles[0].actions.push(['sit']),/未登记/],
    [d => d.styles[1].key=d.styles[0].key,/key 无效或重复/],
    [d => d.instances[1].style='unknown',/找不到款式/],
    [d => d.instances[1].id=d.instances[0].id,/id 无效或重复/],
    [d => d.instances[1].id=Number.MAX_SAFE_INTEGER,/id 无效/],
    [d => d.instances[1].y=Infinity,/位置无效/],
    [d => d.instances[1].x=d.instances[0].x,/重叠/],
    [d => d.instances[1].x=50,/超出/],
  ]) assert.throws(() => compile(change(edit)),issue);
});

test('发布前检查整间房，运行时可以暂时挡住，读档和移开后按当前位置复查',() => {
  const bad = change(d => Object.assign(item(d.instances,27),{x:-1.2,y:.1}));
  assert.throws(() => compile(bad),/11 初始站位不可达 seat/);
  caneStyle(bad).actions=['peek'];
  caneStyle(bad).locked=true;
  assert.throws(() => compile(bad),/11 初始站位不可达 store/);
  const pack = compile(source());
  const r = pack.open();
  r.move(27,-1.2,.1);
  assert.equal(r.act(11,'peek').state,'blocked');
  const loaded = pack.open(roundTrip(r.save()));
  assert.equal(loaded.act(11,'peek').state,'blocked');
  loaded.move(27,1.2,1.1);
  assert.equal(loaded.act(11,'peek').state,'viewed');
});

test('编译后修改原始输入、另一间房或存档副本都不能改掉当前房间',() => {
  const data = source();
  const pack = compile(data);
  const r = pack.open();
  caneStyle(data).actions.length=0;
  caneStyle(data).locked=true;
  item(data.instances,11).id=77;
  assert.throws(() => compile(data),/为空/);
  r.lock(11,true);
  assert.equal(pack.open().act(11,'peek').state,'viewed');
  const file = r.save();
  const loaded = pack.open(file);
  item(file.items,11).locked=false;
  for (const world of [loaded,r]) assert.equal(world.act(11,'peek').state,'locked');
});

test('读档用编号连接，倒序输入与存档不改变归属，当前锁值覆盖默认值',() => {
  const r = compile(source()).open();
  r.act(11,'put');
  r.lock(11,true);
  const file = roundTrip(r.save());
  for (const reverse of [false,true]) {
    const input = source();
    input.styles.reverse();
    input.instances.reverse();
    if (reverse) file.items.reverse();
    const restored = compile(input).open(file);
    assert.equal(restored.act(11,'peek').state,'locked');
    assert.equal(restored.act(27,'peek').content,null);
    restored.lock(11,false);
    assert.equal(restored.act(11,'peek').content,'blanket');
    assert.equal(restored.act(11,'take').state,'taken');
  }
});

test('拒绝跨修订、错绑实例、非法坐标、重复物品和状态字段，不污染已打开的房间',() => {
  const pack = compile(source()), live = pack.open();
  live.act(11,'put');
  const good = live.save();
  for (const [edit,issue] of [
    [f => f.version++,/版本/],
    [f => f.revision='reading-2',/修订/],
    [f => f.items.pop(),/集合/],
    [f => f.items[1].id=f.items[0].id,/编号/],
    [f => f.items[1].id=99,/编号/],
    [f => f.items[0].style='oak',/款式/],
    [f => f.items[1].x=20,/超出/],
    [f => item(f.items,27).full=true,/毯子重复/],
    [f => f.items[0].locked=0,/状态无效/],
    [f => f.items[0].actions=['put'],/未声明/],
  ]) {
    const bad = roundTrip(good);
    edit(bad);
    assert.throws(() => pack.open(bad),issue);
    assert.deepEqual(live.save(),good);
  }
});

test('同号误改会导致物品无法取出时拒绝读档，少了只读动作仍需作者识别',() => {
  const r = compile(source()).open();
  r.act(11,'put');
  const file = r.save();
  const altered = change(d => caneStyle(d).actions=['sit']);
  assert.throws(() => compile(altered).open(file),/仍有毯子/);
  caneStyle(altered).actions=['sit','put','take'];
  const restored = compile(altered).open(file);
  assert.equal(restored.act(11,'peek').state,'unsupported');
  assert.equal(restored.act(11,'take').state,'taken');
  altered.revision='reading-2';
  assert.throws(() => compile(altered).open(file),/修订/);
});

test('款式、实例和动作列表倒序后，演示仍操作指定的凳子且不改写输入',() => {
  const data = source();
  data.styles.reverse();
  data.instances.reverse();
  for (const style of data.styles) style.actions.reverse();
  const original = structuredClone(data);
  const log = new Map(), singles = [];
  demonstrate(data,{
    table() {},
    log(label,...values) {
      if (label === '单件') singles.push(values);
      else log.set(label,values);
    },
  });
  assert.deepEqual(data,original);
  assert.deepEqual(singles,[['带锁橡木凳','locked','unsupported'],['藤编收纳凳','stored','viewed']]);
  assert.match(log.get('发布时受阻')[0],/11 初始站位不可达/);
  assert.deepEqual(log.get('玩家搬动后'),['blocked']);
  assert.deepEqual(log.get('移开后'),['viewed']);
  assert.match(log.get('同号移除存取')[0],/11 仍有毯子/);
  assert.deepEqual(log.get('同号移除查看'),['unsupported']);
});
