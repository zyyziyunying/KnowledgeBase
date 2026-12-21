import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Walker,Tracks,HZ,REST,routeStart,routeInput,routeTicks,RES,SIZE}
  from '../knowledge/game/weather/interaction/walk-model.mjs';

function start(w,mode){
  const tracks=new Tracks(mode);
  w.feet.forEach(f=>tracks.stamp(f));
  tracks.bend(w);
  return tracks;
}

function advance(w,tracks,n,dir){
  for(let i=0;i<n;i++){
    const f=w.tick(...dir(i));
    if(f)tracks.stamp(f);
  }
  tracks.bend(w);
}

function layerBytes(layer){
  const {data,n,stride,offset}=layer;
  if(stride===2)return data;
  const result=new Uint8Array(n*n*2);
  for(let i=0,j=offset;i<result.length;i+=2,j+=stride){
    result[i]=data[j];
    result[i+1]=data[j+1];
  }
  return result;
}

function grassLoad(tracks,x,z){
  const {data,n,stride,offset}=tracks.grass;
  const coord=p=>Math.floor((p/SIZE+.5)*n);
  const i=(coord(z)*n+coord(x))*stride+offset;
  return Math.hypot(data[i]-128,data[i+1]-128)/127;
}

test('单脚摆动时支撑脚锁定，首次落地只发一个事件，停留无重复',()=>{
  const w=new Walker(0,0,0),support={...w.feet[1]};
  for(let i=0;i<35;i++){
    assert.equal(w.tick(1,0),undefined);
    assert.deepEqual(w.feet[1],support);
    assert.ok(w.feet[0].lift>0);
  }
  assert.equal(w.tick(1,0),w.feet[0]);
  const feet=structuredClone(w.feet);
  for(let i=0;i<500;i++)assert.equal(w.tick(0,0),undefined);
  assert.equal(w.count,1);
  assert.deepEqual(w.feet,feet);
});

test('脚踝拨草连起左右脚间隙，抬脚后完全消退，雪纹理不受影响',()=>{
  const w=new Walker(-1,0,0), tracks=start(w,'compact');
  advance(w,tracks,HZ,()=>[1,0]);
  const snow=tracks.snow.data.slice();
  const x=w.x-.35;
  const sweep=grassLoad(tracks,x,0);
  tracks.bend(w,false);
  assert.ok(sweep>.6 && sweep>grassLoad(tracks,x,0)+.3);
  assert.deepEqual(tracks.snow.data,snow);
  tracks.bend(w,true);
  advance(w,tracks,25,()=>[0,0]);
  const held=tracks.snow.data.slice();
  advance(w,tracks,Math.ceil(HZ*REST)+1,()=>[0,0]);
  assert.equal(w.tail.length+w.brush.length,0);
  assert.equal(grassLoad(tracks,x,0),0);
  assert.ok(grassLoad(tracks,w.feet[0].x,w.feet[0].z)>.95);
  assert.deepEqual(tracks.snow.data,held);
  assert.equal(tracks.bend(w),false);
});

test('重复压同一点的雪深有上限，反向覆盖不抹掉旧印',()=>{
  const t=new Tracks('compact'), foot={x:0,z:0,a:0};
  t.stamp(foot);
  const first=t.snow.data.slice();
  assert.ok(first.some(v=>v===255));
  for(let i=0;i<12;i++)t.stamp(foot);
  assert.deepEqual(t.snow.data,first);
  t.stamp({...foot,a:Math.PI});
  assert.ok(t.snow.data.every((v,i)=>v>=first[i]));
  assert.ok(t.snow.data.some((v,i)=>v>first[i]));
});

test('同一路线逐步更新和直接快进一致，分图和合图各通道逐字节相同',()=>{
  const w=routeStart(),a=start(w,'compact');
  for(let i=0;i<routeTicks;i+=2)advance(w,a,Math.min(2,routeTicks-i),j=>routeInput(i+j));
  const other=routeStart(),b=start(other,'packed');
  advance(other,b,routeTicks,routeInput);
  assert.deepEqual(w,other);
  assert.equal(w.count,39);
  assert.equal(w.travel.toFixed(1),'15.1');
  assert.equal(w.tail.length,5);
  assert.equal(w.feet.filter(f=>f.lift===0).length,1);
  const c=new Tracks('fine',a);
  c.bend(w);
  assert.deepEqual(layerBytes(b.snow),a.snow.data);
  assert.deepEqual(layerBytes(b.grass),c.grass.data);
  assert.deepEqual(c.snow.data,a.snow.data);
  const back=new Tracks('compact',b);
  back.bend(w);
  assert.deepEqual(back.grass.data,a.grass.data);
  assert.deepEqual(back.snow.data,a.snow.data);
  assert.equal(a.bytes,2.125*1024**2);
  assert.equal(b.bytes,4*RES**2);
  assert.equal(c.bytes,b.bytes);
  advance(w,c,300,()=>[0,0]);
  advance(other,b,300,()=>[0,0]);
  assert.equal(w.count,40);
  assert.deepEqual(layerBytes(b.grass),c.grass.data);
  assert.deepEqual(layerBytes(b.snow),c.snow.data);
});

test('折返交叉时，新拨草样本胜过方向相反、强度接近的旧离脚样本',()=>{
  const w=routeStart(),tracks=start(w,'compact');
  advance(w,tracks,routeTicks,routeInput);
  // At this pixel the 11.33 s foot points towards -Z, the 11.73 s brush towards +Z.
  const {n,data}=tracks.grass;
  const pixel=v=>Math.floor((v/SIZE+.5)*n);
  const zChannel=2*(pixel(.109375)*n+pixel(.703125))+1;
  tracks.bend(w,false);
  assert.ok(data[zChannel]<128);
  tracks.bend(w,true);
  assert.ok(data[zChannel]>128);
});

test('斜行距离归一，快走碰到边界停止盖印，两种历史大小有界',()=>{
  const w=new Walker(),t=start(w,'packed');
  advance(w,t,HZ,()=>[1,1,true]);
  assert.ok(Math.abs(w.travel-1.95)<1e-8);
  advance(w,t,420,()=>[1,1,true]);
  const steps=w.count;
  advance(w,t,300,()=>[1,1,true]);
  assert.equal(w.count,steps);
  assert.equal(w.x,3.55);
  assert.equal(w.z,3.55);
  assert.equal(w.tail.length+w.brush.length,0);
  for(let i=0;i<9000;i++){
    w.tick(Math.cos(i*.013),Math.sin(i*.013),true);
    assert.ok(w.tail.length<=8 && w.brush.length<=36);
  }
});
