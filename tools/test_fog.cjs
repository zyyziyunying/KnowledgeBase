const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const html=readFileSync(join(__dirname,'../knowledge/game/weather/atmosphere/雾与远近实验.html'),'utf8');
const model=html.match(/<script id="model">([\s\S]*?)<\/script>/)[1];
const {tree,band,transmittance,linear,encode,blend,pine,air}=runInNewContext(
  model+'\n({tree,band,transmittance,linear,encode,blend,pine,air})');
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' != '+y);

test('每档都配平远树，无雾时全画面采用相同的原色和位置',()=>{
  for(const fixed of [false,true]){
    for(let i=0;i<=80;i++){
      const k=i/100;
      assert.deepEqual(tree('flat',k,8,fixed),tree('depth',k,8,fixed));
    }
    for(let j=10;j<=80;j++){
      const d=j/10;
      assert.deepEqual(tree('flat',0,d,fixed),tree('depth',0,d,fixed));
      assert.equal(tree('depth',0,d,fixed).color,pine);
    }
  }
});

test('拉近时只有距离雾恢复反差，锁定树形只消除几何变化',()=>{
  const clear=tree('depth',0,1,false);
  for(let i=1;i<=80;i++){
    const k=i/100;
    let prev=Infinity;
    const flat=tree('flat',k,1,false);
    for(let j=10;j<=80;j++){
      const d=j/10;
      const p=tree('depth',k,d,true);
      const free=tree('depth',k,d,false);
      near(p.size,tree('depth',k,1,true).size);
      near(p.foot,tree('depth',k,1,true).foot);
      assert.equal(free.color,p.color);
      near(free.delta,p.delta);
      near(tree('flat',k,d,false).delta,flat.delta);
      near(p.delta/clear.delta,Math.exp(-k*d));
      assert.ok(p.delta<prev);
      prev=p.delta;
    }
  }
});

test('多段均匀介质的透射率相乘，与单段叠色结果相同',()=>{
  for(const k of [0,.08,.18,.30,.62,.80]){
    let c=linear(pine),t=1;
    for(const d of [1,3,4]){
      const step=transmittance('depth',k,d);
      c=blend(c,step); t*=step;
    }
    near(t,Math.exp(-8*k));
    assert.equal(encode(c),tree('depth',k,8,false).color);
    assert.equal(encode(blend(air,t)),encode(air));
  }
});

test('按近树至少六成、远树最多一成的规则穷举浓度滑块',()=>{
  const values=Array.from({length:81},(_,i)=>i).filter(i=>band(i/100));
  assert.deepEqual(values,Array.from({length:23},(_,i)=>29+i));
  near(tree('depth',.30,1,false).t,.7408182206817179);
  near(tree('depth',.30,4,false).t,.3011942119122021);
  near(tree('depth',.30,8,false).t,.0907179532894125);
});
