const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const page = readFileSync(join(__dirname,'../knowledge/game/weather/accumulation/积雪交界实验.html'),'utf8');
const source = page.match(/<script id="model">([\s\S]*?)<\/script>/)[1];
const {state,ground,heights,railTop,railBottom,railWidth} =
  runInNewContext(source+'\n({state,ground,heights,railTop,railBottom,railWidth})');
const count = s=>s.blades.filter(v=>v>0).length;
const near = (a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);

test('无雪时所有对照重合，倒拖和重置不保留上一档状态',()=>{
  const bare=state(0);
  for(const buried of [true,false])for(const cap of [true,false]){
    const a=state(30,buried,cap);
    state(60);
    assert.deepEqual(state(0,buried,cap),bare);
    assert.deepEqual(state(30,buried,cap),a);
  }
});

test('草尖齐平时被埋住，三档雪深与五个手算高度相符',()=>{
  assert.deepEqual([...heights],[12,25,37,52,68]);
  assert.deepEqual([...state(30).blades],[0,0,7,22,38]);
  assert.deepEqual([10,30,60].map(h=>count(state(h))),[5,3,1]);
  for(const [i,h] of [12,25,37,52].entries()){
    assert.equal(count(state(h-1)),5-i);
    assert.equal(count(state(h)),4-i);
  }
});

test('草和柱脚共用同一水平截面，切换接地方式不改上沿',()=>{
  for(let h=0;h<=60;h++)for(const cap of [true,false]){
    const a=state(h,false,cap), b=state(h,true,cap);
    assert.equal(a.surface,b.surface);
    assert.equal(a.cut-b.cut,h);
    assert.equal(b.cut,ground-h);
    assert.equal(a.post-b.post,h);
    assert.equal(b.post,217-h);
    assert.equal(count(a),5);
    for(const key of ['roof','rail','postCap','branch','slot'])assert.equal(a[key],b[key]);
  }
});

test('只改雪帽不改地面，横栏中央标尺在最大雪深仍有 18 cm 净空',()=>{
  for(let h=0;h<=60;h++)for(const buried of [true,false]){
    const a=state(h,buried,false), b=state(h,buried,true);
    for(const key of ['blades','surface','cut','post','groundCover'])assert.deepEqual(a[key],b[key]);
    near(a.slot,39);
    near(b.slot,railBottom-b.rail-(railTop+railWidth));
    assert.ok(b.slot>=18);
    assert.ok(b.surface>railBottom+railWidth);
    for(const key of ['roof','rail','postCap','branch']){
      near(a[key],0);
      if(h>0)assert.ok(b[key]>state(h-1,buried,true)[key]);
    }
  }
  near(state(30).slot,28.5);
  near(state(60).slot,18);
});
