const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const html = readFileSync(join(__dirname, '../knowledge/game/weather/atmosphere/风向对照实验.html'), 'utf8');
const {frame,blade} = runInNewContext(html.match(/<script id="model">([\s\S]*?)<\/script>/)[1]+'\n({frame,blade})');
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);

test('六格手算复核，叶子同位置可有相反速度',()=>{
  for (const [t,w,x,mid] of [[0,0,0,0],[1,0,0,0],[2,1,10,7.5],[3,0,20,2.5],[4,-1,10,-7.5],[6,0,-10,-1.25]]) {
    const b=frame('B',t);
    near(b.w,w);
    near(b.speed,20*w);
    near(b.x,x);
    b.tips.forEach(d=>near(d,10*w));
    near(frame('C',t).tips[1],mid);
  }
});

test('只延迟中草，反转后 0.25 秒归中，片尾完全停稳',()=>{
  for (const t of [1.25,3.25,6.25,7]) near(frame('C',t).tips[1],0);
  for (const [t,expected] of [[1.125,0],[3.125,1.25],[6.125,-.625]]) {
    const c=frame('C',t);
    near(c.tips[1],expected);
    near(c.tips[0],frame('B',t).tips[0]);
  }
  near(frame('C',7).x,-10);
});

test('每 5 毫秒检查符号、零风、镜像与草根两端的位置',()=>{
  for(let i=0;i<=1250;i++) {
    const t=i/200, b=frame('B',t);
    for(const g of ['A','B','C']) {
      const f=frame(g,t);
      const sign=g==='A'?-1:1;
      near(f.x,sign*b.x);
      near(f.speed,sign*b.speed);
      near(f.tips[1],g==='C'?frame('B',t-.25).tips[1]:sign*b.tips[1]);
      for(const j of [0,2]) near(f.tips[j],10*b.w);
      for(const mode of [0,-1]) {
        const m=frame(g,t,mode);
        near(m.x,f.x*mode);
        near(m.speed,f.speed*mode);
        m.tips.forEach((d,j)=>near(d,f.tips[j]*mode));
      }
      f.tips.forEach((d,j)=>{
        const root=44+40*j;
        const coords=blade(root,d).match(/-?[0-9.]+/g).map(Number);
        near(coords[0],root-2.4);
        near(coords[1],100);
        near(coords[4],root+d);
        near(coords[8],root+2.4);
        near(coords[9],100);
      });
    }
  }
});

test('用不同帧率独立累计速度，核对任意跳转的叶子位置',()=>{
  for(const fps of [24,30,60,120]) {
    let x=0;
    for(let i=1;i<=fps*6.25;i++) {
      const t=i/fps, mid=t-.5/fps;
      const w=mid<1?0:mid<2?mid-1:mid<4?3-mid:mid<6?(mid-6)/2:0;
      x+=20*w/fps;
      near(frame('B',t).x,x);
    }
  }
});
