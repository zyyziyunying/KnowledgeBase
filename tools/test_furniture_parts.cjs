const test = require('node:test');
const assert = require('node:assert/strict');
const {Room, variants, assemble, scenario} = require('./trace_furniture_parts.cjs');

function act(room, id, action) {
  room.request(id,action);
  return room.commit().state;
}
function loadReversed(variant, source) {
  const file = JSON.parse(JSON.stringify(source.save()));
  file.items.reverse();
  return Room.load(variant,file);
}

test('七个观察点逐项一致，搬动后旧请求使用新的收纳站位', () => {
  const trace = scenario('inherit');
  for (const variant of variants) assert.deepEqual(scenario(variant), trace);
  assert.deepEqual(trace.slice(0,6).map(t => [t.sit,t.put]), [
    ['ready','ready'], ['blocked','ready'], ['blocked','locked'],
    ['ready','locked'], ['ready','broken'], ['ready','ready'],
  ]);
  const [initial,,,,,moved,stored] = trace;
  assert.deepEqual(initial.seat.map(n => n.toFixed(2)), ['-0.50','0.21']);
  assert.deepEqual(initial.box.map(n => n.toFixed(2)), ['0.50','0.21']);
  assert.equal(moved.seat[0], -1.5);
  assert.equal(moved.box[0], -.5);
  assert.deepEqual(stored.point, moved.box);
  assert.equal(stored.id,1);
  assert.equal(stored.state,'stored');
});

for (const variant of variants) {
  test(variant+'：四种摆放 × 四种箱盖状态，预览无副作用，提交复查结果', () => {
    for (const [x,sit,put] of [
      [null,'ready','ready'], [-.5,'blocked','ready'],
      [.5,'ready','blocked'], [0,'blocked','blocked'],
    ]) {
      for (const locked of [false,true]) for (const broken of [false,true]) {
        const r = new Room(variant);
        const id = r.create('bench',0,1.1);
        r.request(id,'put');
        if (x !== null) r.create('stool',x,.1);
        r.setBox(id,'locked',locked);
        r.setBox(id,'broken',broken);
        const before = r.save();
        const expected = broken ? 'broken' : locked ? 'locked' : put;
        assert.equal(r.inspect(id,'sit').state,sit);
        assert.equal(r.inspect(id,'put').state,expected);
        assert.deepEqual(r.save(),before);
        assert.equal(r.commit().state,expected === 'ready' ? 'stored' : expected);
        assert.equal(r.save().items[0].box.full,expected === 'ready');
        assert.equal(r.commit().state,'idle');
        assert.equal(act(r,id,'sit'),sit === 'ready' ? 'seated' : sit);
      }
    }
  });

  test(variant+'：单功能家具仍可使用，缺少能力与暂不可用有区别', () => {
    const r = new Room(variant);
    const stool = r.create('stool',-1,1.1);
    const chest = r.create('chest',1,1.1);
    assert.equal(act(r,stool,'put'),'unsupported');
    assert.equal(act(r,stool,'take'),'unsupported');
    assert.equal(act(r,chest,'sit'),'unsupported');
    assert.equal(act(r,stool,'sit'),'seated');
    assert.equal(act(r,chest,'put'),'stand-first');
    r.stand();
    assert.equal(act(r,chest,'put'),'stored');
    assert.equal(act(r,chest,'take'),'taken');
    assert.equal(act(r,chest,'take'),'empty');
  });

  test(variant+'：坐面兼作箱盖，起身前不能打开、搬动或移除', () => {
    const r = new Room(variant);
    const id = r.create('bench',0,1.1);
    assert.equal(act(r,id,'sit'),'seated');
    assert.equal(act(r,id,'put'),'lid-in-use');
    assert.throws(() => r.move(id,1,1.1),/起身/);
    assert.throws(() => r.remove(id),/起身/);
    assert.throws(() => r.save(),/站立/);
    r.stand();
    assert.equal(act(r,id,'put'),'stored');
    assert.equal(act(r,id,'sit'),'seated');
    assert.equal(act(r,id,'take'),'lid-in-use');
    r.stand();
    assert.equal(act(r,id,'take'),'taken');
  });

  test(variant+'：左侧受阻时能从右边取物，反过来受阻不会丢失毯子', () => {
    const r = new Room(variant);
    const bench = r.create('bench',0,1.1);
    assert.equal(act(r,bench,'put'),'stored');
    const stool = r.create('stool',.5,.1);
    assert.equal(act(r,bench,'take'),'blocked');
    assert.throws(() => r.request(bench,'look'),/未知|无效/);
    assert.equal(r.commit().state,'idle');
    r.move(stool,-.5,.1);
    assert.equal(act(r,bench,'sit'),'blocked');
    assert.equal(act(r,bench,'take'),'taken');
    assert.equal(act(r,bench,'take'),'empty');
  });

  test(variant+'：同款两件的锁和内容独立，搬动保留，拒绝重叠时回到原位', () => {
    const r = new Room(variant);
    const a = r.create('bench',-1.2,1.1), b = r.create('bench',1.2,1.1);
    r.setBox(a,'locked',true);
    assert.equal(act(r,b,'put'),'stored');
    assert.equal(act(r,a,'take'),'locked');
    r.setBox(a,'locked',false);
    assert.equal(act(r,a,'take'),'empty');
    assert.equal(act(r,a,'put'),'no-blanket');
    assert.throws(() => r.remove(b),/毯子/);
    const before = r.save();
    assert.throws(() => r.move(b,-1.2,1.1),/重叠/);
    assert.deepEqual(r.save(),before);
    r.move(b,.9,1.1);
    assert.equal(act(r,b,'take'),'taken');
    assert.equal(act(r,a,'put'),'stored');
  });
}

test('三种写法互读九组存档，倒置行序、保留锁与内容，搬动后重新计算取物点', () => {
  for (const from of variants) for (const to of variants) {
    const r = new Room(from);
    const id = r.create('bench',0,1.1);
    r.create('chest',1.8,.4);
    assert.equal(act(r,id,'put'),'stored');
    r.request(id,'sit');
    r.request(id,'take');
    r.move(id,-1,1.1);
    r.setBox(id,'locked',true);
    // A locked lid masks a swapped put/take. Unlock a second copy before
    // committing, without replacing the pending request.
    const unlocked = loadReversed(to,r);
    assert.deepEqual(unlocked.save().pending,{id,action:'take'});
    unlocked.setBox(id,'locked',false);
    const original = unlocked.commit();
    assert.equal(original.id,id);
    assert.equal(original.state,'taken');
    assert.deepEqual(original.point.map(n => n.toFixed(2)),['-0.50','0.21']);
    assert.equal(unlocked.commit().state,'idle');
    assert.equal(unlocked.inspect(id,'take').state,'empty');
    const restored = loadReversed(to,r);
    assert.deepEqual(restored.commit(),{state:'locked'});
    assert.deepEqual(r.commit(),{state:'locked'});
    assert.equal(restored.inspect(id,'take').state,'locked');
    restored.setBox(id,'locked',false);
    assert.equal(restored.commit().state,'idle');
    restored.request(id,'take');
    const result = restored.commit();
    assert.deepEqual(result,original);
    assert.equal(restored.inspect(id,'take').state,'empty');
    assert.equal(r.inspect(id,'take').state,'locked');
  }
});

test('原位替换不继承锁或旧请求，读档后也不能坐错或存错', () => {
  for (const variant of variants) for (const action of ['sit','put']) {
    const r = new Room(variant);
    const old = r.create('bench',0,1.1);
    r.request(old,action);
    r.setBox(old,'locked',true);
    r.remove(old);
    const fresh = r.create('bench',0,1.1);
    assert.notEqual(fresh,old);
    const restored = loadReversed(variant,r);
    for (const world of [r,restored]) {
      assert.equal(world.commit().state,'gone');
      assert.equal(world.inspect(fresh,action).state,'ready');
      assert.equal(world.inspect(fresh,'take').state,'empty');
    }
  }
});

test('组件登记拒绝重名，换序装配仍得到相同动作', () => {
  assert.throws(() => assemble(['seat','seat']),/重复/);
  assert.throws(() => assemble(['missing']),/未知/);
  assert.deepEqual(assemble(['seat','store']),assemble(['store','seat']));
});

test('拒绝缺少收纳状态、重复物品、重复身份和指向未来的任务', () => {
  const r = new Room('components');
  r.create('bench',-1.2,1.1);
  r.create('bench',1.2,1.1);
  for (const damage of [
    d => d.items[0].box = null,
    d => d.items[0].kind = 'stool',
    d => d.items[1].id = 1,
    d => d.items.forEach(f => f.box.full = true),
    d => d.pending = {id:d.nextId,action:'put'},
    d => d.items[1].x = -1.2,
  ]) {
    const file = r.save();
    damage(file);
    for (const variant of variants) assert.throws(() => Room.load(variant,file));
  }
});
