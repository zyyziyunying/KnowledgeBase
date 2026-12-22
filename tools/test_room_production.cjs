const test=require('node:test');
const assert=require('node:assert/strict');
const {R,keys,complete,probe,saveBlocked,reload}=require('./trace_room_production.cjs');

test('坏样本一，旧沙发坐点套在藤椅上会越界，站位过近也应拒绝',()=>{
  const input=R.source('reading','cane');
  input.spec.sofa.seat=structuredClone(R.sets.oak.spec.sofa.seat);
  assert.throws(()=>R.compile(input),/超出坐垫/);
  input.spec.sofa.seat.depth=.29;
  input.spec.sofa.seat.stand=.8;
  assert.throws(()=>R.compile(input),/侵入占地/);
});
test('坏样本二，家具放得下且可以坐，但灯挡住书橱、报刊架朝墙',()=>{
  for(const set of Object.keys(R.sets)){
    const input=R.source('reading',set);
    input.initial.lamp[1]=1.02;
    input.initial.front[2]=0;
    assert.throws(()=>R.compile(input),/无法使用 shelf, front/);
    input.initial.lamp[1]=.45;
    assert.throws(()=>R.compile(input),/无法使用 front$/);
    input.initial.front[2]=2;
    assert.doesNotThrow(()=>R.compile(input));
  }
});
test('缺角色、角度错误、入口被占、错误的受阻样本分开报告',()=>{
  for(const [edit,msg] of [
    [d=>delete d.initial.table,/角色/],
    [d=>d.initial.lamp[2]=90,/朝向/],
    [d=>d.initial.lamp=[2.6,2],/入口/],
    [d=>d.entry=[10,10,11,11],/入口超出房间/],
    [d=>delete d.key,/缺少房间与套装标识/],
    [d=>d.block=[-.8,-.61],/仍能落座/],
  ]){
    const data=R.source('living','oak');
    edit(data);
    assert.throws(()=>R.compile(data),msg);
  }
});
test('茶几往返 1.35 米，两次有效搬动但最终布局没变',()=>{
  const pack=R.compile(R.source('living','oak'));
  const run=R.session(pack,false);
  for(const dx of [-1.35,1.35]){
    const table=run.home.layout.table;
    assert.equal(run.act(dx<0?100:200,'搬动',{...table,x:table.x+dx}),'');
  }
  const result=run.finish(300,'提前结束');
  assert.deepEqual(result.events.map(e=>e.appliedAt),[100,200]);
  assert.deepEqual(result.changes,[]);
});
test('落座途中搬沙发，起身完成才记生效，等待期间的失败操作不能覆盖原记录',()=>{
  const run=R.session(R.compile(R.source('living','oak')),false);
  const h=run.home;
  run.act(100,'撤销');
  for(let step=0;step<300&&h.person.sit===0;step++)h.tick(1/60);
  assert.equal(h.phase,'sit');
  assert.equal(run.act(3100,'搬动',{...h.layout.sofa,y:1.88}),'');
  assert.equal(run.events[1].changed,false);
  assert.match(run.act(3101,'撤销'),/起身/);
  h.tick(1/60);
  run.check(3117);
  assert.equal(h.layout.sofa.y,1.88);
  const result=run.finish(3120,'提前结束');
  assert.deepEqual(result.events.map(e=>e.appliedAt),[100,3117,null]);
  assert.deepEqual(result.changes,['sofa','table']);
});
const expected={
  'living/oak':[3,223,44,24],'living/cane':[1,216,53,33],
  'reading/oak':[3,198,28,14],'reading/cane':[1,203,41,23]
};
for(const pair of keys){
  const pack=R.compile(R.source(...pair)),id=pack.key;
  test(id+' 从出生点逐件使用，读档、解阻、撤销与 80 个单次位移',()=>{
    const {before,blocked,steps,legal,seated,rows}=probe(pack);
    assert.deepEqual([before,steps,legal,seated],expected[id]);
    assert.equal(blocked,0);
    assert.equal(rows.join('').length,81);
    for(const name of Object.keys(pack.room.spec)){
      const h=new pack.room.Home();
      h.command(name);
      for(let i=0;i<600&&h.phase!=='use';i++)h.tick(1/60);
      assert.equal(h.phase,'use',name);
      assert.equal(h.action,name);
    }
    const raw=JSON.stringify(saveBlocked(pack));
    const r=reload(pack,raw);
    assert.equal(r.start.phase,'blocked');
    assert.equal(r.state.target,'sofa');
    assert.equal(r.state.garden.flowers,5);
    const seatedAgain=reload(pack,raw,{moveAt:1,steps:600});
    assert.ok(seatedAgain.seated);
    assert.equal(seatedAgain.completedAt,steps+1);
    const h=new pack.room.Home();
    h.command('sofa');
    assert.equal(complete(h),steps);
    assert.deepEqual(seatedAgain.state.actor,{x:h.person.x,y:h.person.y,heading:h.person.heading});
    assert.deepEqual(seatedAgain.state.layout,h.layout);
    assert.match(h.message,new RegExp(pack.room.spec.sofa.name));
    const other=R.compile(R.source(pair[0],pair[1]==='oak'?'cane':'oak'));
    assert.throws(()=>reload(other,raw),/不匹配/);
  });
  test(id+' 提示不改变坐下规则，错误搬动不算成功，记录首次操作与首次有效搬动',()=>{
    for(const hints of [true,false]){
      const run=R.session(pack,hints);
      run.act(100,'使用','sofa');
      assert.ok(run.act(500,'搬动',{...pack.obstacle,x:8}));
      run.act(800,'撤销');
      const steps=complete(run.home);
      const result=run.check(800+Math.round(steps*1000/60));
      assert.equal(result.reason,'坐稳');
      assert.equal(result.first,'使用');
      assert.equal(result.firstMove,800);
      assert.deepEqual(result.changes,['table']);
      assert.equal(result.events.length,3);
      run.act(7000,'使用','table');
      assert.equal(result.events.length,3);
    }
  });
}
test('先喝茶会覆盖目标，移回家具后仍需要重新下令。超时不追加操作',()=>{
  const run=R.session(R.compile(R.source('living','oak')),false);
  run.act(300,'使用','table');
  run.act(600,'撤销');
  for(let i=0;i<600;i++)run.home.tick(1/60);
  assert.equal(run.home.phase,'idle');
  run.act(60000,'使用','sofa');
  const outcome=run.check(61000);
  assert.equal(outcome.reason,'超时');
  assert.equal(outcome.events.length,2);
  assert.equal(outcome.events.at(-1).target,'table');
});

test('暖橡木套装相同，移动 0.75 米在两间房的补救方向相反',()=>{
  for(const plan of ['living','reading']){
    const pack=R.compile(R.source(plan,'oak'));
    for(const axis of ['x','y']){
      const run=R.session(pack,false);
      const table={...pack.obstacle};
      table[axis]+=axis==='x'?.75:-.75;
      assert.equal(run.act(100,'搬动',table,'场景'),'');
      assert.equal(complete(run.home)!==null,axis==='x'?plan==='reading':plan==='living');
      assert.equal(run.events[0].via,'场景');
    }
  }
});

test('复审：同一落点先点桌子再搬，区分指令替换与角色占位',()=>{
  const recoveredAfterDelay={'living/oak':12,'living/cane':23,'reading/oak':4,'reading/cane':13};
  for(const pair of keys){
    const pack=R.compile(R.source(...pair));
    const {rows,seated}=probe(pack);
    for(const delay of [0,60]){
      let occupied=0, recovered=0;
      for(const [r,row] of rows.entries()){
        for(const [c,cell] of [...row].entries()){
          if(cell!=='+')continue; // Only offsets already known to restore seating by a single drag.
          const run=R.session(pack,false), h=run.home, table=pack.obstacle;
          const destination={...table,x:table.x+(c-4)*.25,y:table.y+(4-r)*.25};
          run.act(0,'使用','table');
          for(let i=0;i<delay;i++)h.tick(1/60);
          const error=run.act(delay*1000/60,'搬动',destination);
          assert.equal(h.action,'table');
          if(error){
            assert.match(error,/小人的位置/);
            assert.deepEqual(h.layout.table,table);
            occupied++;
            continue;
          }
          for(let i=0;i<600;i++)h.tick(1/60);
          assert.equal(h.person.sit,0);
          run.act(10000+delay*1000/60,'使用','sofa','按钮');
          assert.notEqual(complete(h),null);
          recovered++;
        }
      }
      assert.equal(occupied+recovered,seated);
      assert.equal(recovered,delay===0?seated:recoveredAfterDelay[pack.key]);
    }
  }
});
