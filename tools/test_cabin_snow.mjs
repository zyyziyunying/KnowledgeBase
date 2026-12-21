import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../knowledge/game/shaders/vendor/three-r180/three.module.min.js';
import {contactMaps,shape,snowHeight,updateSurface,rockLayers} from '../knowledge/game/shaders/cabin-snow.mjs';
import {windProfile} from '../knowledge/game/shaders/snow-contact.mjs';

function setup(grassX=46){
  const grid=new T.PlaneGeometry(364,250,182,125).rotateX(-Math.PI/2);
  const post=new T.Mesh(new T.BoxGeometry(20,120,20));
  const tuft=new T.Mesh(new T.CylinderGeometry(9,9,6,7));
  tuft.position.set(grassX,0,14);
  return contactMaps(grid,[post],grassX===null?[]:[tuft]);
}
test('冬屋 · 新增本地模块与 r180 固定证据一致',()=>{
  const file=new URL('../evidence/game/shaders/snow-contact/manifest.json',import.meta.url);
  const {sources}=JSON.parse(readFileSync(file));
  for(const name of ['gltf','utils']){
    const src=sources.find(s=>s.id===name);
    const path=src.path.replace('examples/jsm/','');
    const local=readFileSync(new URL('../knowledge/game/shaders/vendor/three-r180/'+path,import.meta.url));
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
