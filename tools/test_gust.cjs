const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const html = readFileSync(join(__dirname,'../knowledge/game/weather/atmosphere/阵风经过草地实验.html'),'utf8');
const model = html.match(/<script id="model">([\s\S]*?)<\/script>/)[1];
const {row,offset,measure,blade,duration} = runInNewContext(model+'\n({row,offset,measure,blade,duration})');
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);

function observedPeak(plant) {
  let max = -1, at = -1;
  for (let t=0;t<=duration;t++) {
    const x = offset(t,plant.peak);
    if (x>max) {max=x;at=t}
  }
  near(max,20);
  return at;
}

test('逐毫秒找峰值，同步组没有传播速度，逆序只反转时序',()=>{
  assert.equal(duration,1800);
  for (const layout of [0,1,2]) {
    const expected = layout===2 ? [750,825,900,975,1050] : [600,750,900,1050,1200];
    assert.deepEqual(Array.from(row('A',layout),observedPeak),[900,900,900,900,900]);
    assert.equal(measure(row('A',layout)).speed,null);
    assert.deepEqual(Array.from(row('B',layout),observedPeak),expected);
    assert.deepEqual(Array.from(row('C',layout),observedPeak),expected.slice().reverse());
  }
});

test('半距固定时差会减速，按距离缩短时差能保速',()=>{
  for(const group of ['B','C']) {
    const plants = [0,1,2].map(layout=>row(group,layout));
    assert.deepEqual(plants.map(p=>p[4].x-p[0].x),[192,96,96]);
    assert.deepEqual(plants.map(p=>measure(p).span),[600,600,300]);
    assert.deepEqual(plants.map(p=>measure(p).speed),[320,160,320]);
    for (const p of plants) {
      for (let i=1;i<p.length;i++) {
        const dt=Math.abs(observedPeak(p[i])-observedPeak(p[i-1]));
        near(1000*(p[i].x-p[i-1].x)/dt,measure(p).speed);
      }
    }
  }
});

test('中间帧正反两排轮廓相同，前后帧峰值位置交换',()=>{
  function tips(group,layout,t){return Array.from(row(group,layout),p=>offset(t,p.peak))}
  for(const layout of [0,1,2]) {
    assert.deepEqual(tips('B',layout,900),tips('C',layout,900));
    assert.notDeepEqual(tips('B',layout,600),tips('C',layout,600));
    assert.deepEqual(tips('B',layout,600),tips('C',layout,1200));
  }
  for(const [t,values] of [[600,[20,15,5,0,0]],[900,[5,15,20,15,5]],[1200,[0,0,5,15,20]]]){
    tips('B',0,t).forEach((d,i)=>near(d,values[i]));
  }
});

test('只弯一次、草根不动、首尾停稳，草尖始终朝同一侧',()=>{
  for(const layout of [0,1,2]) for(const g of 'ABC') for(const {x,peak} of row(g,layout)){
    let prev=0;
    for(let t=0;t<=duration;t++) {
      const d=offset(t,peak);
      assert.ok(d>=0 && d<=20);
      if(t<=150 || t>=1650 || Math.abs(t-peak)>=450) near(d,0);
      assert.ok(t<=peak ? d>=prev : d<=prev);
      prev=d;
      const xy=blade(x,d).match(/-?[0-9.]+/g).map(Number);
      near(xy[0],x-4); near(xy[1],130);
      near(xy[4],x+d); near(xy[5],28);
      near(xy[8],x+4); near(xy[9],130);
    }
  }
});
