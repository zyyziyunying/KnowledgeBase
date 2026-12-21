const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const page = readFileSync(join(__dirname,'../knowledge/game/weather/precipitation/山谷落雪实验.html'),'utf8');
const script = page.match(/<script id="model">([\s\S]*?)<\/script>/)[1];
const {defaults, flakes, makeFlakes, single, position, velocity} =
  runInNewContext(script+'\n({defaults,flakes,makeFlakes,single,position,velocity})');
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);

test('单片匀速直线的侧风、下落时间、终点与落地截停',()=>{
  for(const wind of [-24,0,24]) for(const speed of [60,120]){
    const o={...defaults,wind,speed,sway:false};
    const end=speed===60?6:3;
    for(let i=0;i<=650;i++){
      const t=i/100, q=single(t,o);
      near(q.end,end);
      near(q.x,500+wind*Math.min(end,t));
      near(q.y,Math.min(60+t*speed,420));
      near(q.landing,500+wind*end);
    }
  }
});

test('轻摆会使瞬时方向与净位移相反，开关轻摆不改终点',()=>{
  const q=single(1.5,defaults);
  near(q.x,536); near(q.y,150);
  assert.ok(q.dx<0 && q.landing>500);
  near(single(.75,defaults).x,532);
  for(const speed of [60,120]) for(const wind of [-24,0,24]){
    const o={...defaults,wind,speed};
    const end=360/speed;
    near(single(end,o).x,single(end,{...o,sway:false}).x);
    near(single(end/8,{...o,wind:0}).x,514);
  }
});

test('同一帧起步，三层缩放速度保持方向，短线和圆点使用同一轨迹',()=>{
  const same={...defaults,depth:false};
  for(const p of flakes){
    const start=position(p,0,defaults), control=position(p,0,same);
    near(start.x,control.x); near(start.y,control.y);
    for(const t of [.1,1,4,7.54]){
      const q=position(p,t,defaults);
      assert.deepEqual(q,position(p,t,{...defaults,line:true}));
      if(p.layer===1)assert.deepEqual(q,position(p,t,same));
    }
  }
  for(const [layer,dy] of [30,60,90].entries()){
    const p={...flakes[0],x:300,y:30,layer};
    const o={...defaults,sway:false};
    near(velocity(layer,same).vy,60);
    const a=position(p,0,o), b=position(p,1,o);
    near(b.y-a.y,dy);near(b.x-a.x,.4*dy);
  }
});

test('疏雪保留密雪中的同一批雪片，各层占比固定，重建和倒拖可复现',()=>{
  const copy=makeFlakes();
  assert.deepEqual(copy,flakes);
  assert.equal(flakes.length,360);
  for(const count of [90,360]){
    const group=flakes.slice(0,count);
    assert.deepEqual([0,1,2].map(i=>group.filter(p=>p.layer===i).length),[count/2,count/3,count/6]);
    for(const p of group){
      const a=position(p,2.7,{...defaults,count});
      position(p,13.37,defaults);
      assert.deepEqual(a,position(p,2.7,defaults));
    }
  }
});

test('两种速度、三档风、轻摆和分层的任意组合都能接上 16 秒循环',()=>{
  for(const speed of [60,120]) for(const wind of [-24,0,24])
    for(const sway of [false,true]) for(const depth of [false,true]){
      const o={...defaults,speed,wind,sway,depth};
      for(const p of flakes){
        const a=position(p,0,o),b=position(p,16,o);
        for(const k of ['x','y','dx','dy'])near(a[k],b[k]);
        const q=position(p,9.81,o);
        assert.ok(q.x>=0 && q.x<1000 && q.y>=0 && q.y<480);
      }
    }
});
