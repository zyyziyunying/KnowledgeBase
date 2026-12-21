import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../knowledge/game/weather/vendor/three-r180/three.module.min.js';
import {groundCuts,contactField,deform,windProfile} from '../knowledge/game/weather/accumulation/snow-contact.mjs';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5, a+' vs '+b);
const makeGrid=()=>new T.PlaneGeometry(140,100,140,100).rotateX(-Math.PI/2);
const at=(x,z=0)=>(z+50)*141+x+70;
function box(y=4) {
  const m=new T.Mesh(new T.BoxGeometry(10,12,10));
  m.position.y=y;
  return m;
}

test('本地运行的 Three.js 两个模块与证据包的固定源码一致',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../evidence/game/weather/snow-contact/manifest.json',import.meta.url)));
  assert.equal(T.REVISION,'180');
  for(const id of ['module','core']){
    const source=manifest.sources.find(s=>s.id===id);
    const data=readFileSync(new URL('../knowledge/game/weather/vendor/three-r180/'+source.path.split('/').pop(),import.meta.url));
    assert.equal(createHash('sha256').update(data).digest('hex'),source.sha256);
  }
});

test('带父级旋转、缩放、平移的木柱，切面仍沿实际边界',()=>{
  const group=new T.Group(), post=box();
  group.position.set(20,0,-3);
  group.rotation.y=Math.PI/4;
  group.scale.set(2,1,1);
  group.add(post);
  for(const geo of [post.geometry,post.geometry.toNonIndexed()]){
    post.geometry=geo;
    const cuts=groundCuts(post);
    assert.equal(cuts.length,8);
    near(cuts.reduce((sum,line)=>sum+line.distance(),0),60);
    for(const l of cuts){
      near(l.start.y,0);
      const p=group.worldToLocal(l.getCenter(new T.Vector3()));
      near(Math.max(Math.abs(p.x),Math.abs(p.z)),5);
    }
  }
});

test('恰好贴地保留四边，共面底板、单点、悬空横木及地下物体不出坡',()=>{
  assert.equal(groundCuts(box(6)).length,4);
  for(const y of [6.01,50,-7])assert.equal(groundCuts(box(y)).length,0);
  const floor=new T.Mesh(new T.PlaneGeometry(10,8).rotateX(-Math.PI/2));
  assert.equal(groundCuts(floor).length,0);
  const point=new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(-1,2,0),new T.Vector3(1,2,0)]);
  assert.equal(groundCuts(new T.Mesh(point)).length,0);
});

test('线段端点钳制，距离半径处回到雪面，重复网格不加高',()=>{
  const g=makeGrid(), post=box();
  const one=contactField(g,[post],36);
  near(one.weights[at(5)],1);
  near(one.weights[at(23)],.5);
  near(one.weights[at(41)],0);
  near(one.weights[at(5,44)],0);
  assert.deepEqual(contactField(g,[post,post],36).weights,one.weights);
});

test('只改变柱脚坡宽，柱边峰高不变，距边 18 cm 处逐步淹没小草坡',()=>{
  const g=makeGrid(), post=box(), tuft=box();
  tuft.position.x=28;
  const grass=contactField(g,[tuft],13);
  for(const [radius,expected] of [[10,19.36],[36,21.2],[60,24.1536]]){
    deform(g,contactField(g,[post],radius),grass,16,true);
    near(g.attributes.position.getY(at(5)),26.4);
    near(g.attributes.position.getY(at(23)),expected);
  }
});

test('无雪与平铺重合，草木重叠取高值，局部坡面更新法线和包围体',()=>{
  const g=makeGrid(), post=box();
  const wood=contactField(g,[post],36), grass=contactField(g,[post],13);
  const pos=g.attributes.position;
  deform(g,wood,grass,0,true);
  assert.equal(g.boundingBox.max.y,0);
  deform(g,wood,grass,16,false);
  assert.equal(g.boundingBox.max.y,16);
  near(g.attributes.normal.getY(at(23)),1);
  deform(g,wood,grass,16,true);
  near(pos.getY(at(5)),26.4);
  near(pos.getY(at(23)),21.2);
  near(g.boundingBox.min.y,16);
  near(g.boundingBox.max.y,26.4);
  const n=new T.Vector3().fromBufferAttribute(g.attributes.normal,at(23));
  near(n.length(),1);
  assert.ok(n.x>.3 && n.y>0);
  assert.ok(g.boundingSphere.containsPoint(new T.Vector3(5,26.4,0)));
  deform(g,wood,grass,30,true);
  near(g.boundingBox.max.y,42);
});

test('栅栏横移不留旧坡，草根保留，离地后只剩草坡，复位可重现',()=>{
  const g=makeGrid(), post=box(), tuft=box();
  tuft.position.x=-37;
  const grass=contactField(g,[tuft],13);
  const redraw=()=>deform(g,contactField(g,[post],36),grass,16,true);
  redraw();
  const pos=g.attributes.position, original=pos.array.slice();
  post.position.x=50;redraw();
  near(pos.getY(at(5)),16);
  near(pos.getY(at(55)),26.4);
  near(pos.getY(at(-42)),19.36);
  post.position.y+=50;redraw();
  near(g.boundingBox.max.y,19.36);
  post.position.set(0,4,0);redraw();
  assert.deepEqual(pos.array,original);
});

test('孤柱顺风侧较高，反向后镜像，垂直风改变作用轴',()=>{
  const g=makeGrid(), wood=contactField(g,[box()],24), empty=contactField(g,[],13);
  const east=windProfile(g,wood,empty,0,false);
  const west=windProfile(g,wood,empty,180,false);
  const south=windProfile(g,wood,empty,90,false);
  assert.ok(east.post[at(17)]>east.post[at(-17)]);
  for(let x=-37;x<=37;x++){
    near(east.post[at(x)],west.post[at(-x)]);
    near(east.post[at(x)],south.post[at(0,x)]);
  }
});

test('两类坡面分离时 C 与 D 相同，移入下风侧后只改变重叠区域',()=>{
  const g=makeGrid(), tuft=box(), wood=contactField(g,[box()],24);
  for(const z of [44,0]){
    tuft.position.set(20,0,z);
    const grass=contactField(g,[tuft],10);
    const c=windProfile(g,wood,grass,0,false);
    const d=windProfile(g,wood,grass,0,true);
    assert.deepEqual(c.post,d.post);
    assert.deepEqual(c.tuft,d.tuft);
    const pos=g.attributes.position;
    deform(g,wood,grass,16,true,c);
    const before=pos.array.slice();
    deform(g,wood,grass,16,true,d);
    if(z===44)assert.deepEqual(pos.array,before);
    else {
      assert.ok(pos.getY(at(25))>before[3*at(25)+1]+3);
      for(let i=0;i<pos.count;i++){
        if(!c.post[i] || !c.tuft[i])near(pos.getY(i),before[i*3+1]);
      }
    }
  }
});

test('斜风在边界淡出，抬走栅栏后只留草坡，无雪时归零，往返可复原',()=>{
  const g=makeGrid(), post=box(), grass=contactField(g,[box()],13);
  const pos=g.attributes.position;
  post.position.x=25;
  function draw(deg,h) {
    const wood=contactField(g,[post],60);
    deform(g,wood,grass,h,true,windProfile(g,wood,grass,deg,true));
  }
  draw(28,30);
  const original=pos.array.slice();
  for(let i=0;i<pos.count;i++){
    const h=pos.getY(i);
    assert.ok(h>=30 && h<49.5);
    if(Math.abs(pos.getX(i))===70 || Math.abs(pos.getZ(i))===50)near(h,30);
  }
  draw(208,0);
  assert.equal(g.boundingBox.max.y,0);
  post.position.y+=50;draw(28,16);
  assert.ok(g.boundingBox.max.y<=19.36+1e-5 && g.boundingBox.max.y>16);
  post.position.y-=50;draw(28,30);
  assert.deepEqual(pos.array,original);
});
