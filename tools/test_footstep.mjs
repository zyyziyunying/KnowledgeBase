import {test} from 'node:test';
import assert from 'node:assert/strict';
import {step,pressure,width,soleDistance,LAND,LIFT,END} from '../knowledge/game/weather/interaction/footstep.mjs';
import {footprint,depression} from '../knowledge/game/weather/interaction/step-print.mjs';
import {grass} from '../knowledge/game/weather/interaction/step-grass.mjs';
import {snow} from '../knowledge/game/weather/interaction/step-snow.mjs';

test('正常落脚与高跨同路线，高跨无响应，丢弃高度可重现误触',()=>{
  for(let i=0;i<=END*100;i++){
    const t=i/100;
    const real=step(t), air=step(t,true), bad=step(t,true,true);
    assert.equal(real.x,air.x);
    assert.equal(air.x,bad.x);
    assert.equal(air.y,bad.y);
    assert.ok(air.y>.1);
    assert.equal(pressure(air,true),0);
    assert.deepEqual(footprint(air,true),{visible:false,count:0});
    assert.equal(pressure(real,true),pressure(bad,true));
    assert.deepEqual(footprint(real,true),footprint(bad,true));
  }
  assert.equal(pressure(step(LAND,true,true),true),1);
  assert.equal(footprint(step(END,true,true),true).count,1);
});

test('鞋底轮廓、压草范围与浅凹陷采用相同原点',()=>{
  for(let i=-149;i<150;i++){
    const x=i/1000;
    assert.ok(Math.abs(soleDistance(x,width(x))-1)<1e-9);
    assert.ok(Math.abs(soleDistance(x,-width(x))-1)<1e-9);
    assert.equal(depression(x,.14),0);
  }
  assert.equal(depression(.06,0),.012);
  assert.ok(depression(-.037,0)<depression(-.1,0));
  const {group,update}=grass();
  const roots=group.children[1].geometry.attributes.root;
  const before=roots.array.slice();
  let outside=0,inside=0;
  for(let i=0;i<roots.count;i++){
    const d=soleDistance(roots.getX(i),roots.getY(i));
    if(d<.98){inside++;assert.equal(roots.getW(i),1)}
    if(d>2){outside++;assert.equal(roots.getW(i),0)}
  }
  assert.ok(outside>inside && inside>0);
  for(const t of [0,1,2.55,4])update(step(t),true);
  assert.deepEqual(roots.array,before);
});

test('草先接触，停留期间保持满载，离地才分开，两组最后都回正',()=>{
  assert.ok(pressure(step(.93),false)>0);
  assert.equal(footprint(step(.93),true).count,0);
  for(const t of [LAND,1.1,1.9,LIFT]){
    assert.equal(step(t).y,0);
    for(const gradual of [true,false])assert.equal(pressure(step(t),gradual),1);
  }
  assert.equal(pressure(step(2.55),false),0);
  assert.equal(Math.round(pressure(step(2.55),true)*100),74);
  let last=1;
  for(let i=221;i<=400;i++){
    const now=pressure(step(i/100),true);
    assert.ok(now<=last && now>=0);
    last=now;
  }
  assert.equal(last,0);
});

test('任意跳帧、停留和倒拖可复现，脚印至多一个',()=>{
  for(const t of [4,1,1,0,2.2,1.7,.99,2.21,2.55,4]){
    for(const keep of [true,false]){
      assert.deepEqual(footprint(step(t),keep),{
        count:Number(t>=1),visible:t>=1 && (keep || t<=2.2)
      });
    }
  }
});

test('实际雪面明暗档不改高度，浅凹陷仅动落点，移步不滑动，清除后法线复原',()=>{
  const {group,update}=snow();
  const geometry=group.geometry;
  const attrs=geometry.attributes;
  update(step(0),true,true);
  const base=attrs.position, normals=attrs.normal;
  update(step(LAND),true,false);
  assert.equal(attrs.position,base);
  assert.equal(group.material.uniforms.stamp.value,1);
  update(step(LAND),true,true);
  const dent=attrs.position;
  assert.notEqual(normals,attrs.normal);
  let maxDepth=0;
  for(let i=0;i<base.count;i++){
    const x=base.getX(i),z=base.getZ(i);
    const diff=base.getY(i)-dent.getY(i);
    assert.ok(Math.abs(diff-depression(x,z))<1e-7);
    maxDepth=Math.max(maxDepth,diff);
    if(soleDistance(x,z)>1.15)assert.equal(diff,0);
  }
  assert.ok(Math.abs(maxDepth-.012)<1e-7);
  update(step(END),true,true);
  assert.equal(attrs.position,dent);
  assert.equal(group.material.uniforms.shoe.value.x,.41);
  update(step(END),false,true);
  assert.equal(attrs.position,base);
  assert.equal(attrs.normal,normals);
  assert.equal(group.material.uniforms.stamp.value,0);
});
