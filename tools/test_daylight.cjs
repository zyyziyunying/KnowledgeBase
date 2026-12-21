const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const html=readFileSync(join(__dirname,'../knowledge/game/weather/atmosphere/晴阴与昼夜实验.html'),'utf8');
const model=html.match(/<script id="model">([\s\S]*?)<\/script>/)[1];
const {state,readings,transmission,projection,surface,color,linear}=runInNewContext(
  model+'\n({state,readings,transmission,projection,surface,color,linear})');
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
const noon=state('clear');
const fields=['sun','fill','top','bottom'];

test('单项对照只更改预定通道，软化影边不降低直射',()=>{
  const dim=state('dim'),soft=state('soft'),direct=state('direct');
  for(const key of fields) for(let j=0;j<3;j++){
    near(dim[key][j],noon[key][j]*.38/.84);
    near(direct[key][j],noon[key][j]*(key==='sun' ? .1 : 1));
    near(soft[key][j],noon[key][j]);
  }
  for(const s of [dim,soft,direct]) near(s.length,noon.length);
  near(soft.blur,6);
  near(direct.blur,1.2);
  near(dim.blur,1.2);
  near(readings(noon).shade/readings(noon).wall,readings(dim).shade/readings(dim).wall);
});

test('三种等亮墙面有不同的背光、天空与影长',()=>{
  for(const [kind,hour,wall,shade,sky,length] of [
    ['clear',12,.84,.24,'#428ecd',90],['gray',12,.38,.32,'#8799a9',90],
    ['dim',12,.38,.24*.38/.84,'#2b628f',90],['clear',18,.38,.16,'#816fa3',205],
    ['clear',21,.045,.045,'#132442',216],['direct',12,.30,.24,'#428ecd',90]
  ]){
    const s=state(kind,hour),r=readings(s);
    near(r.wall,wall);near(r.shade,shade);near(s.length,length);
    assert.equal(r.sky,sky);
  }
});

test('云影按位置依次经过，前后复原，阴影里不二次压暗',()=>{
  const middle=state('cloud',12,.5);
  near(readings(middle).wall,.30);
  near(transmission(middle,260),.1);
  near(transmission(middle,48),1);
  const darkest=[];
  for(const x of [80,260,390]){
    let first;
    for(let t=0;t<=6000;t+=10){
      const s=state('cloud',12,t/6000);
      const k=transmission(s,x);
      if(k===.1 && first===undefined) first=t;
      assert.ok(k>=.1 && k<=1);
      if(t===0||t===6000) near(k,1);
      assert.deepEqual(surface(s,x,0),noon.fill);
    }
    darkest.push(first);
  }
  assert.ok(darkest[0]<darkest[1] && darkest[1]<darkest[2]);
  for(const t of [0,1]) for(let x=-40;x<=560;x+=10) near(transmission(state('cloud',12,t),x),1);
});

test('云影的投影坐标在墙脚和柱脚分别连续',()=>{
  const shift=(plane,y)=>{const [slope,bias]=projection(plane);return slope*y+bias};
  near(shift('wall',165),0);
  near(shift('wall',211),shift('floor',211));
  near(shift('post',266),shift('floor',266));
});

test('逐分钟验证晴阴共享影长，昼夜首尾颜色一致，白墙模型值不截断',()=>{
  for(let i=0;i<=1440;i++){
    const a=state('clear',i/60), b=state('gray',i/60);
    near(a.length,b.length);
    for(const s of [a,b]){
      const wall=surface(s,260);
      assert.ok(wall.every(v=>v>=0&&v<=1));
      assert.equal(color(linear(color(wall).slice(1))),color(wall));
      if(i>=1170 || i<=300) near(readings(s).wall,readings(s).shade);
    }
  }
  for(const kind of ['clear','gray']) assert.deepEqual(readings(state(kind,0)),readings(state(kind,24)));
});
