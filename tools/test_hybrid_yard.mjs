import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../knowledge/game/weather/vendor/three-r180/three.module.min.js';
import {lens,project,reference} from '../knowledge/game/scene-design/hybrid/lens.mjs';
import {meadow,blades} from '../knowledge/game/scene-design/hybrid/garden.mjs';
import {W,lane,mapData,paint,decode,ground,support,pose,limit,pressure,balance,roots,rng} from '../knowledge/game/scene-design/hybrid/yard.mjs';

function near(a,b,tol=1e-8){assert.ok(Math.abs(a-b)<tol,a+' != '+b)}
test('合成底图的四个标记拟合，独立核对屋脊',()=>{
  function error(angle,perspective){
    const dist=project(lens(angle,perspective)).map(([x,y],i)=>Math.hypot(x-reference[i][0],y-reference[i][1]));
    return [Math.hypot(...dist.slice(0,4))/2,dist[4]];
  }
  const trials=[];
  for(let a=18;a<=54;a++)for(const p of [true,false])trials.push([a,p,...error(a,p)]);
  const best=trials.sort((a,b)=>a[2]-b[2])[0];
  assert.deepEqual(best.slice(0,2),[31,true]);near(best[3],0,.00001);
  near(error(24,false)[0],56.10,.005);near(error(24,false)[1],17.57,.005);
});
test('编辑后高程、面法线与独立的渲染网格竖直射线一致',()=>{
  const m=mapData(),random=rng(139);
  paint(m,-2,.25,'up',.6);
  const mesh=meadow(m,false);
  for(let i=0;i<300;i++){
    const x=10*random()-5,z=6*random()-3;
    const hit=new T.Raycaster(new T.Vector3(x,3,z),new T.Vector3(0,-1,0)).intersectObject(mesh)[0];
    const g=ground(m,x,z);
    near(g.y,hit.point.y,1e-6);near(hit.face.normal.dot(new T.Vector3(...g.normal)),1,1e-6);
  }
  const flat=mapData();flat.height.fill(0);flat.height[W+2]=200;
  near(ground(flat,-4.875,-2.875).y,0);
  near(ground(flat,-4.875,-2.875+1e-7).y,0,1e-6);
  near(ground(flat,-4.8125,-2.8125).y,.1);
});
test('木台不吸附地面角色，层外返回空，石阶有明确边界',()=>{
  const m=mapData();
  near(support(m,0,-1.65,'deck').y,1.08);near(support(m,0,-1.65).y,0);
  assert.equal(support(m,1,-1.65,'deck'),null);
  assert.equal(support(m,-5.01,0),null);
  assert.equal(support(m,0,3.01,'earth'),null);
  near(support(m,5,3).y,m.height.at(-1)/1000);
  near(support(m,-.75,lane).y,.12);near(support(m,-.375,lane).y,.24);
  near(support(m,2.625,lane).y,0);
});
test('全 22 档步幅按毫米采样，支撑脚在阶沿不换高度',()=>{
  const m=mapData();
  for(let cm=36;cm<=78;cm+=2){
    let prev;
    for(let mm=-4000;mm<=4000;mm++){
      const p=pose(m,mm/1000,cm/100);
      for(const [j,f] of p.feet.entries()){
        if(!f.stance||!prev?.feet[j].stance)continue;
        assert.equal(f.x,prev.feet[j].x);
        assert.equal(f.y,prev.feet[j].y);
      }
      prev=p;
    }
  }
  const edge=pose(m,2.023,.52).feet[2];
  assert.ok(edge.stance);assert.equal(edge.x,1.875);near(edge.y,.24);
});
test('阻挡在路线起点身后不挡路，覆盖起点时不能把角色推到地图外',()=>{
  const m=mapData();
  paint(m,-4.875,lane,'block',.2);near(limit(m),4);
  paint(m,-4,lane,'block',.2);near(limit(m),-4);
});
test('801 个位置 × 三档步幅，检查支撑锁定、摆脚、竖向力矩与反例',()=>{
  const m=mapData();
  for(const [stride,expected] of [[.36,756],[.58,773],[.78,780]]){
    let prev,out=0;
    for(let i=0;i<=800;i++){
      const x=i/100-4,p=pose(m,x,stride);
      assert.equal(p.feet.filter(f=>f.stance).length,3);
      assert.ok(Math.min(...balance(p))>=-1e-8);
      if(Math.min(...balance(pose(m,x,stride,true,true)))< -1e-8)out++;
      near(p.feet.reduce((a,f)=>a+f.load,0),1);
      near(p.feet.reduce((a,f)=>a+f.x*f.load,0),x);
      near(p.feet.reduce((a,f)=>a+f.z*f.load,0),lane);
      p.feet.forEach((f,j)=>{
        assert.ok(f.y>=f.contact.y-1e-8);
        if(f.stance){
          near(f.y,f.contact.y);
          if(prev?.feet[j].stance)near(prev.feet[j].x,f.x);
        }else near(f.load,0);
      });
      prev=p;
    }
    assert.equal(out,expected);
  }
  const err=split=>Math.max(...pose(m,-.55,.58,split).feet.filter(f=>f.stance).map(f=>Math.abs(f.y-f.contact.y)));
  near(err(false),.12);near(err(true),0);
});
test('草根分布随密度取子集，落脚只压同层，离开一倍时间常数后剩 1/e',()=>{
  const m=mapData(),list=roots(m,.75);
  assert.equal(list.length,1630);
  const keys=new Set(list.map(r=>r.x));
  for(const r of roots(m,.25))assert.ok(keys.has(r.x));
  const foot=pose(m,-2.45).feet.find(f=>f.stance&&f.load>.2);
  const r={x:foot.x,z:foot.z,layer:'earth'};
  near(pressure(0,{...r,layer:'deck'},[foot],.2,.7),0);
  const value=pressure(0,r,[foot],.2,.7);
  assert.ok(value>.75);near(pressure(value,r,[],.7,.7),value/Math.E);
  const grass=blades(m,.75);
  assert.ok(grass.tick(1,[foot],.2,.7,.7,1)>0);
  const p=grass.mesh.geometry.attributes.position,tip=p.getX(4);
  grass.tick(2,[],.2,1,.7,1);
  near(p.getY(0),list[0].y-.01,1e-6);assert.notEqual(p.getX(4),tip);
});
test('从笔刷到重载，复核路线、草根、姿态与非法输入',()=>{
  const m=mapData();
  paint(m,-2,.25,'up',.45);paint(m,-2,.25,'soil',.45);
  paint(m,-2,.25,'grass',.45);paint(m,-2,.25,'zone',.45);
  paint(m,-1.83,.30,'block',.45);
  const saved=decode(JSON.stringify(m)),g=ground(saved,-2,.25);
  near(g.y,.24);near(limit(saved),-2.91);
  assert.equal(saved.cells.filter(c=>c.block).length,10);
  assert.deepEqual(saved.cells[g.k],{soil:true,grass:true,zone:true,block:true});
  assert.deepEqual(roots(saved,.7),roots(m,.7));assert.deepEqual(pose(m,-2),pose(saved,-2));
  paint(saved,-2,.25,'erase',1);near(limit(saved),4);
  for(const bad of [{version:2},{height:[]},{cells:[]}]){
    assert.throws(()=>decode(JSON.stringify({...m,...bad})));
  }
  m.height[0]=9999;assert.throws(()=>decode(JSON.stringify(m)));
});
