import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../knowledge/game/weather/vendor/three-r180/three.module.min.js';
import {contactMaps,shape,snowHeight,updateSurface,rockLayers,courtyard,heightAt} from '../knowledge/game/weather/accumulation/cabin-snow.mjs';
import {N,makePatterns,buildField,surfaceHeight} from '../knowledge/game/weather/accumulation/snowfield.mjs';
import {windProfile} from '../knowledge/game/weather/accumulation/snow-contact.mjs';

function setup(grassX=46){
  const grid=new T.PlaneGeometry(364,250,182,125).rotateX(-Math.PI/2);
  const post=new T.Mesh(new T.BoxGeometry(20,120,20));
  const tuft=new T.Mesh(new T.CylinderGeometry(9,9,6,7));
  tuft.position.set(grassX,0,14);
  return contactMaps(grid,[post],grassX===null?[]:[tuft]);
}
test('冬屋 · 新增本地模块与 r180 固定证据一致',()=>{
  const file=new URL('../evidence/game/weather/snow-contact/manifest.json',import.meta.url);
  const {sources}=JSON.parse(readFileSync(file));
  for(const name of ['gltf','utils']){
    const src=sources.find(s=>s.id===name);
    const path=src.path.replace('examples/jsm/','');
    const local=readFileSync(new URL('../knowledge/game/weather/vendor/three-r180/'+path,import.meta.url));
    assert.equal(createHash('sha256').update(local).digest('hex'),src.sha256);
  }
});
test('冬屋 · 改变风向、草丛耦合和模式，B/C 全网格额外峰值相同',()=>{
  const m=setup();
  const a=shape(m,'flat',22),b=shape(m,'rim',22);
  const c=shape(m,'drift',22),rev=shape(m,'drift',202),off=shape(m,'drift',22,false);
  assert.ok(a.every(v=>v===0));
  for(const f of [b,c,rev,off]){
    assert.ok(f.every(v=>v>=0&&v<=1));
    assert.equal(Math.max(...f),1);
    let peak=0;
    for(let i=0;i<f.length;i++)peak=Math.max(peak,snowHeight(21,m.base[i],f[i])-snowHeight(21,m.base[i],0));
    assert.ok(Math.abs(peak-20.16)<1e-5);
  }
  assert.notDeepEqual(c,b);assert.notDeepEqual(c,rev);assert.notDeepEqual(c,off);
  assert.deepEqual(c,shape(m,'drift',22));
  assert.deepEqual(b,shape(m,'rim',202));
});
test('冬屋 · 邻草项仅抬高重叠处，其他格点逐点不变',()=>{
  const m=setup(),flow=windProfile(m.plane,m.body,m.grass,22,true);
  const off=shape(m,'drift',22,false), on=shape(m,'drift',22,true);
  let changed=0;
  for(let i=0;i<on.length;i++){
    if(!flow.tuft[i]||!flow.shelter[i])assert.equal(on[i],off[i]);
    assert.ok(on[i]>=off[i]&&on[i]<=1);
    if(on[i]>off[i])changed++;
  }
  assert.ok(changed>0);
});
test('冬屋 · 无草时邻草开关不改变雪面，深度往返不叠加',()=>{
  const m=setup(null),f=shape(m,'drift',22);
  assert.deepEqual(f,shape(m,'drift',22,false));
  updateSurface(m,f,21);
  const original=m.plane.attributes.position.array.slice();
  for(const h of [38,4,0,21]){
    updateSurface(m,f,h);
    assert.ok(m.plane.attributes.normal.array.every(Number.isFinite));
    assert.ok(m.plane.boundingBox.min.y>=0);
    if(!h)assert.equal(m.plane.boundingBox.max.y,0);
  }
  assert.deepEqual(original,m.plane.attributes.position.array);
});
test('冬屋 · 深雪只在门廊实体下被限高，其余格点不变',()=>{
  const m=setup(), f=shape(m,'drift',22);
  const deck=new T.Box3(new T.Vector3(-20,32,-12),new T.Vector3(20,50,12));
  updateSurface(m,f,38);
  const p=m.plane.attributes.position, raw=p.array.slice();
  updateSurface(m,f,38,deck);
  let count=0;
  for(let i=0;i<p.count;i++){
    const interior=Math.abs(p.getX(i))<=20&&Math.abs(p.getZ(i))<=12;
    assert.equal(p.getY(i),interior?Math.min(32,raw[i*3+1]):raw[i*3+1]);
    if(p.getY(i)!==raw[i*3+1])count++;
  }
  assert.ok(count>0);
});
test('冬屋 · 石顶厚层与薄粉可分离，向下表面、零深、位移封顶',()=>{
  assert.deepEqual(rockLayers(-1,1,20),{lift:0,white:0,powder:0});
  assert.deepEqual(rockLayers(1,1,0),{lift:0,white:0,powder:0});
  const shoulder=rockLayers(.36,.96,21);
  assert.equal(shoulder.lift,0);
  assert.ok(shoulder.powder>0);
  assert.equal(rockLayers(1,.5,38).lift,23);
  assert.equal(rockLayers(1,.5,38).white,1);
});

test('庭院 · 以厘米对齐雪原 D 的格心，地势与雪厚分别采样',()=>{
  const plane=new T.PlaneGeometry(2000,2000,800,800).rotateX(-Math.PI/2);
  const source=buildField(makePatterns(127),.2,'D',50),absolute=surfaceHeight(source,true);
  const patch=courtyard(plane,20);
  for(const [x,z] of [[-182.5,207.5],[357.5,52.5],[77.5,-42.5],[802.5,-802.5]]){
    const i=(400+z/2.5)*801+400+x/2.5;
    const index=v=>(Math.floor(v/5+N/2)+N)%N;
    const k=index(z)*N+index(x);
    assert.ok(Math.abs(patch.snow[i]-100*source[k])<1e-5);
    assert.ok(Math.abs(patch.terrain[i]-45*Math.max(0,absolute[k]-source[k]))<1e-5);
  }
  assert.equal(patch.terrain[0],0);
  assert.equal(patch.snow[0],Math.fround(20*.42));
});

test('庭院 · 接雪高度遵循网格两侧三角形与共边',()=>{
  const plane=new T.PlaneGeometry(100,100,1,1).rotateX(-Math.PI/2);
  [0,10,20,60].forEach((h,i)=>plane.attributes.position.setY(i,h));
  assert.equal(heightAt(plane,-25,-25),7.5);
  assert.equal(heightAt(plane,0,0),15);
  assert.equal(heightAt(plane,25,25),37.5);
  assert.equal(heightAt(plane,50,50),60);
});

test('庭院 · 邻草只改遮蔽区，墙身截面只在附近增厚，反向后可复位',()=>{
  const m=setup(),a=shape(m,'yard',22),off=shape(m,'yard',22,false);
  const flow=windProfile(m.plane,m.body,m.grass,22,true);
  assert.notDeepEqual(a,off);
  assert.notDeepEqual(a,shape(m,'yard',202));
  assert.deepEqual(a,shape(m,'yard',22));
  const wall=new T.Mesh(new T.BoxGeometry(40,90,40));
  const {wallEdge}=contactMaps(m.plane,[],[],wall);
  const withWall=shape({...m,wallEdge},'yard',22);
  assert.notDeepEqual(withWall,a);
  for(let i=0;i<a.length;i++){
    if(!flow.shelter[i]||(!flow.tuft[i]&&!m.grass.weights[i]))assert.equal(a[i],off[i]);
    if(!wallEdge[i])assert.equal(withWall[i],a[i]);
    assert.ok(withWall[i]>=a[i]&&a[i]>=off[i]&&off[i]>=0);
  }
});

test('庭院 · 深雪限高只影响入口，开关地势和堆雪后能回到相同表面',()=>{
  const m=setup(),bank=shape(m,'yard',22);
  const patch=courtyard(m.plane,38),p=m.plane.attributes.position;
  const show=options=>updateSurface(m,bank,38,null,{patch,terrain:true,banks:true,...options});
  show();
  const full=p.array.slice();
  assert.ok(heightAt(m.plane,0,0)>30);
  show({landing:{x:0,z:0,rx:45,rz:55,limit:30}});
  assert.equal(heightAt(m.plane,0,0),30);
  for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i))>75)assert.equal(p.getY(i),full[3*i+1]);
  show({terrain:false,banks:false});
  for(let i=0;i<p.count;i++)assert.equal(p.getY(i),patch.snow[i]);
  show({banks:false});
  for(let i=0;i<p.count;i++)assert.equal(p.getY(i),Math.fround(patch.snow[i]+patch.terrain[i]));
  show();
  assert.deepEqual(p.array,full);
});
