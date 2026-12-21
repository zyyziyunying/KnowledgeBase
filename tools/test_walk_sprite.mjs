import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Walker,Tracks,routeStart,routeInput,routeTicks} from '../knowledge/game/weather/interaction/walk-model.mjs';
import * as T from '../knowledge/game/weather/vendor/three-r180/three.module.min.js';
import {footAnchor,frameOf,snowDrop,sprite} from '../knowledge/game/weather/interaction/walk-sprite.mjs';
import {bootOutline} from '../knowledge/game/weather/interaction/walk-sprite-art.mjs';
import {soleDistance} from '../knowledge/game/weather/interaction/footstep.mjs';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);

test('八向图集跨过零角度，两次交替落脚走完八帧',()=>{
  for(let i=-16;i<16;i++){
    const w=new Walker(0,0,i*Math.PI/4);
    assert.equal(frameOf(w).row,(i+16)%8);
  }
  const w=new Walker(-1,0,0);
  const phases=new Set();
  for(let i=0;i<72;i++){
    phases.add(frameOf(w).column);
    w.tick(1,0);
  }
  assert.equal(phases.size,8);
  assert.equal(frameOf(w).column,0);
  assert.equal(w.count,2);
});

// Keep the actual sprite meshes and draw calls. Only the canvas is a recorder.
function recordingCanvas(){
  let dx,dy,path;
  const ctx={
    clearRect(){this.sole=null},
    translate(x,y){dx=x;dy=y},
    beginPath(){path=[]},
    lineTo(x,y){path.push([x+dx,y+dy])},
    closePath(){this.sole??=path},
    save(){},restore(){},scale(){},ellipse(){},fill(){},stroke(){},moveTo(){}
  };
  return {getContext:()=>ctx};
}

test('实绘鞋底轮廓在四个机位与世界坐标中的雪印对齐',()=>{
  const group=new T.Group();
  let draw;
  globalThis.document={createElement:recordingCanvas};
  globalThis.Path2D=class {};
  try{
    draw=sprite(group);
  }finally{
    delete globalThis.document;
    delete globalThis.Path2D;
  }
  const camera=new T.OrthographicCamera(-2,2,2,-2,.01,40);
  const height=(x,z)=>.12*x+.05*z;
  for(const tilt of [.91,.99,1.36,.46]){
    camera.position.set(0,10*Math.sin(tilt),10*Math.cos(tilt));
    camera.lookAt(0,0,0);
    camera.updateMatrixWorld();
    for(let i=0;i<32;i++){
      const w=new Walker(.37,-.21,i*Math.PI/16);
      draw(w,height,null,tilt,{depth:true});
      for(const [index,foot] of w.feet.entries()){
        const mesh=group.children[index+1],canvas=mesh.material.map.image;
        const lines=canvas.getContext('2d').sole;
        const {points,c,s}=bootOutline(foot.a);
        assert.equal(lines.length,points.length);
        const pos=mesh.geometry.attributes.position;
        for(const [k,[x,z]] of points.entries()){
          close(soleDistance(c*x+s*z,c*z-s*x),1);
          const [px,py]=lines[k];
          const local=new T.Vector3(
            T.MathUtils.lerp(pos.getX(0),pos.getX(1),px/canvas.width),
            T.MathUtils.lerp(pos.getY(0),pos.getY(2),py/canvas.height),0);
          const actual=mesh.localToWorld(local).project(camera);
          const expected=new T.Vector3(foot.x+x,height(foot.x,foot.z)+.004,foot.z+z).project(camera);
          assert.ok(Math.hypot(actual.x-expected.x,actual.y-expected.y)<1e-6);
        }
      }
    }
  }
});

test('左右脚独立采样坡面和凹陷。支撑脚在摆动期间保持位置，离地不产生新印',()=>{
  const height=(x,z)=>.1*x+.06*z;
  for(const mode of ['compact','packed']){
    const w=new Walker(), tracks=new Tracks(mode);
    const feet=w.feet.slice();
    assert.notEqual(height(feet[0].x,feet[0].z),height(feet[1].x,feet[1].z));
    feet.forEach(f=>tracks.stamp(f));
    const before=tracks.snow.data.slice();
    const support=footAnchor(feet[1],height,tracks.snow);
    for(let i=0;i<35;i++){
      assert.equal(w.tick(0,1),undefined);
      assert.deepEqual(footAnchor(w.feet[1],height,tracks.snow),support);
      assert.ok(w.feet[0].lift>0);
    }
    assert.deepEqual(tracks.snow.data,before);
    const landed=w.tick(0,1);
    assert.equal(snowDrop(tracks.snow,landed.x,landed.z),0);
    tracks.stamp(landed);
    const drop=snowDrop(tracks.snow,landed.x,landed.z);
    assert.ok(drop>.011 && drop<=.012);
    const unsunk=footAnchor(landed,height,null);
    const sunk=footAnchor(landed,height,tracks.snow);
    close(unsunk.y-sunk.y,drop);
    close(sunk.z-sunk.boot.front,landed.z);
  }
});

test('精灵取帧和双脚定位不修改折返路线与印记',()=>{
  const w=routeStart(),ref=routeStart(),a=new Tracks('compact'),b=new Tracks('compact');
  w.feet.forEach(f=>a.stamp(f));
  ref.feet.forEach(f=>b.stamp(f));
  for(let k=0;k<routeTicks;k++){
    const move=routeInput(k);
    const f=w.tick(...move),g=ref.tick(...move);
    if(f)a.stamp(f);
    if(g)b.stamp(g);
    frameOf(w);
    for(const foot of w.feet)assert.ok(Number.isFinite(footAnchor(foot,()=>0,a.snow).y));
  }
  assert.equal(w.count,39);
  assert.deepEqual(w,ref);
  assert.deepEqual(a.snow.data,b.snow.data);
});
