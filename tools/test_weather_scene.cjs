const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

function model(file, names) {
  const page = readFileSync(join(__dirname, '../knowledge/game/weather',file === '山谷天气联动实验' ? 'integration' : 'atmosphere',file+'.html'),'utf8');
  const source = page.match(/<script id="model">([\s\S]*?)<\/script>/)[1];
  return runInNewContext(source+'\n({'+names+'})');
}
const {scene,all,windAt,wallDelta,through,surface,cloudLight,duration,leafX,Y} =
  model('山谷天气联动实验','scene,all,windAt,wallDelta,through,surface,cloudLight,duration,leafX,Y');
const daylight = model('晴阴与昼夜实验','state,readings');
const fog = model('雾与远近实验','transmittance');
const near = (actual,expected,eps=1e-9) => assert.ok(Math.abs(actual-expected)<eps,actual+' != '+expected);
const variants = Array.from({length:16},(_,i)=>({
  wind:!!(i&1),gust:!!(i&2),light:!!(i&4),fog:!!(i&8)
}));

test('五簇草在相同风场中先正序、后逆序达到阵风峰值',()=>{
  for(const x of [220,360,500,640,780]) {
    const peak = 4+(x-500)/400;
    const forward = windAt(peak,x,all);
    const reverse = windAt(duration-peak,x,all);
    near(forward.gust,.69);
    near(reverse.gust,-.69);
    near(forward.total,-reverse.total);
    near(windAt(peak-.8,x,all).gust,0);
    near(windAt(peak+.8,x,all).gust,0);
    near(windAt(peak,x,{...all,gust:false}).total,forward.base);
    near(windAt(peak,x,{...all,wind:false}).total,forward.gust);
  }
});

test('叶速来自沿途当地风，倒拖与重播保持同一位置',()=>{
  for(const wind of [true,false]) for(const gust of [true,false]) {
    const flags={wind,gust};
    for(let i=1;i<2400;i++) {
      const t=i/100, x=leafX(t,flags);
      const velocity=(leafX(t+.01,flags)-leafX(t-.01,flags))/.02;
      near(velocity,88*windAt(t,x,flags).total,.04);
      near(leafX(24-t,flags),x);
      if(!wind&&!gust) near(x,285);
    }
  }
  assert.ok(scene(4).leafWind>0 && scene(20).leafWind<0);
});

test('云影移动只削弱局部直射，背光面保持环境补光',()=>{
  const s=scene(4);
  near(cloudLight(s,500),.1);
  near(cloudLight(s,150),1);
  near(Y(surface(s,'ffffff',4,150)),.84);
  near(Y(surface(s,'ffffff',4,500)),.30);
  near(Y(surface(s,'ffffff',4,500,0)),.24);
  assert.ok(scene(3.5).cloudX<500 && scene(4.5).cloudX>500);
  near(wallDelta(scene(4,{...all,light:false})),.60);
});

test('第 11 秒四种组合和 W03 墙面、W04 透射率的独立模型一致',()=>{
  for(const flags of variants){
    const s=scene(11,flags);
    const ref=daylight.readings(daylight.state(flags.light?'gray':'clear',12));
    const k=flags.fog ? .3 : 0;
    near(s.haze,k);
    for(const d of [1,4,8]) near(through(s,d),fog.transmittance('depth',k,d));
    near(wallDelta(s),(ref.wall-ref.shade)*fog.transmittance('depth',k,4));
  }
});

test('所有开关组合在循环接缝复原，暂停定位结果与采样次序无关',()=>{
  for(const flags of variants){
    const start=scene(0,flags),end=scene(duration,flags);
    near(start.leaf,end.leaf);
    near(start.wind.total,end.wind.total);
    near(start.haze,end.haze);
    for(const key of ['top','rim','sun','fill','air'])assert.deepEqual(start[key],end[key]);
    for(const x of [0,220,500,780,1000]) near(cloudLight(start,x),cloudLight(end,x));
    for(const t of [0,4,11,12,15,18,20,24]){
      const s=scene(t,flags);
      const repeated=scene(t,{...flags});
      assert.deepEqual(s,repeated);
      if(!flags.light)near(wallDelta(s),.6*through(s,4));
      if(!flags.fog)near(through(s,8),1);
      if(!flags.wind&&!flags.gust)near(s.leafWind,0);
      if(flags.light&&t===18)near(wallDelta(s),0);
    }
  }
});
