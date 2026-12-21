const {readFileSync, readdirSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const base = join(__dirname, '../knowledge/game/scene-art');
const page = readFileSync(join(base, '柜子制作对照实验.html'),'utf8');
const engine = page.split('<script id="engine">')[1].split('</script>')[0];
const mesh = readFileSync(join(base,'assets/cabinet/mesh.js'),'utf8');
const {cabinetMesh,defaults,sample,raster,worldPoint,views} = runInThisContext(
  '(()=>{'+mesh+engine+';return {cabinetMesh,defaults,sample,raster,worldPoint,views}})()');
const draw = params=>raster(cabinetMesh,{...defaults,...params},224);
const alpha = pixels=>pixels.filter((_,i)=>i%4===3);

test('四个视角和两个落点各有九格，列为行程，行为门角',()=>{
  const keys = new Set();
  for(const view of views) for(const slot of [0,1]){
    for(const door of [0,50,100])for(const drawer of [0,14,28]){
      const {angle,row,col,path}=sample({view,slot,door,drawer});
      assert.equal(angle,view);
      assert.equal(path,'assets/cabinet/view'+view+'-'+slot+'.webp');
      assert.equal(row,door/50);
      assert.equal(col,drawer/14);
      keys.add([path,row,col].join());
    }
    const img=readFileSync(join(base,sample({...defaults,view,slot}).path));
    assert.equal(img.toString('ascii',8,16),'WEBPVP8X');
    assert.equal(img.readUIntLE(24,3)+1,1344);
    assert.equal(img.readUIntLE(27,3)+1,1344);
  }
  assert.equal(keys.size,72);
  assert.equal(readdirSync(join(base,'assets/cabinet')).filter(name=>name.startsWith('view')).length,8);
});

test('检查切帧阈值、两帧之间、超出已出图的视角',()=>{
  const snap = (door,drawer,view)=>sample({door,drawer,view,slot:1});
  assert.deepEqual(snap(23,6,30),snap(0,0,30));
  assert.deepEqual(snap(25,7,15),snap(50,14,30));
  assert.deepEqual(snap(75,21,135),snap(100,28,60));
  assert.equal(snap(0,0,-60).angle,-30);
});
test('门轴不动、门宽不变、抽屉沿负 Y、盆栽在同一高度换格',()=>{
  const [x,y]=cabinetMesh.origins.door;
  for(const door of [0,23,50,90,100]){
    const pose={...defaults,door};
    assert.deepEqual(worldPoint('door',0,0,0,pose),cabinetMesh.origins.door);
    const [u,v]=worldPoint('door',.65,0,0,pose);
    assert.ok(Math.abs(Math.hypot(u-x,v-y)-.65)<1e-8);
    if(door===90)assert.ok(Math.abs(u-x)<1e-7 && v<y);
  }
  assert.deepEqual(worldPoint('drawer',0,0,0,defaults),[0,-.56,.33]);
  assert.deepEqual(worldPoint('plant',0,0,0,{...defaults,slot:1}),[-.325,-.05,.53]);
  for(const [group,color,xyz,ids] of cabinetMesh.parts){
    assert.ok(cabinetMesh.palette[color] && cabinetMesh.origins[group]);
    assert.ok(xyz.every(Number.isFinite));
    assert.ok(ids.every(i=>Number.isInteger(i) && i>=0 && i<xyz.length/3));
  }
});
test('换灯会改颜色，换角度与开合改变剪影，门后物件可被关门遮住',()=>{
  const front=draw({}), lit=draw({sun:78});
  assert.ok(alpha(front).filter(a=>a>0).length>12000);
  assert.notDeepEqual(front,lit);
  assert.deepEqual(alpha(front),alpha(lit));
  assert.notDeepEqual(alpha(front),alpha(draw({view:135})));
  assert.notDeepEqual(alpha(draw({door:0})),alpha(draw({door:23})));
  assert.notDeepEqual(alpha(draw({drawer:0})),alpha(draw({drawer:6})));
  const bare={...cabinetMesh,parts:cabinetMesh.parts.filter(([g])=>g!=='plant')};
  const render=(model,door)=>raster(model,{...defaults,door,slot:1},224);
  assert.deepEqual(render(bare,0),render(cabinetMesh,0));
  assert.notDeepEqual(render(bare,100),render(cabinetMesh,100));
});
