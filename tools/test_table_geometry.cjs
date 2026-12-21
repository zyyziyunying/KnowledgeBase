// Run with Node.js. Exercise the standalone lab's actual meshes and pixel buffer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../knowledge/game/scene-art/木桌造型实验.html'), 'utf8');
const source = html.split('<script>')[1].split('// Bind the interactive controls.')[0];
class ImageData {
  constructor(w,h) { this.data = new Uint8ClampedArray(w*h*4); }
}
const { makeTable, raster, defaults, modes, resetB } = vm.runInNewContext(
  source + `
  function resetB(mode){
    state={mode,base:{...defaults,...modes[mode].base},values:{}};
    setPreset(0);
    setPreset(-1);
    return current();
  }
  ({makeTable, raster, defaults, modes, resetB})`,
  { ImageData, document: {
      createElement() { return {}; },
      getElementById() { return {min:0,max:100,style:{setProperty(){}}}; }
    }, clearTimeout(){}, requestAnimationFrame(){return 1;} }
);
function pixels(p, material=1, degrees=45, front=false) {
  const e = front ? 0 : .42, a = front ? 0 : .56;
  const {cos,sin} = Math;
  const camera = {
    u:[cos(a),0,-sin(a)],
    v:[-sin(a)*sin(e),cos(e),-cos(a)*sin(e)],
    d:[sin(a)*cos(e),sin(e),cos(a)*cos(e)],
    cx:160, cy:140+72*cos(e), scale:2,
  };
  return raster(makeTable(p),320,280,camera,material,degrees*Math.PI/180,72-p.thick).data;
}
function preset(mode,index) {
  return {...defaults,...mode.base,...Object.fromEntries(mode.fields.map(([key],i)=>[key,mode.presets[index][i+1]]))};
}
for(const mode of modes) {
  const base={...defaults,...mode.base}, reference=pixels(base,mode.material);
  const opaque=reference.filter((v,i)=>i%4===3 && v===255).length;
  assert(opaque>20000 && opaque<65000);
  assert.deepEqual(reference,pixels(resetB(modes.indexOf(mode)),mode.material),'B must match A after reset');
  for(const [i,[name]] of mode.presets.entries()){
    const p=preset(mode,i);
    assert.notDeepEqual(pixels(p,mode.material),reference,name);
    assert.deepEqual(pixels(p,2,5),pixels(p,2,90),'light leaked into silhouette');
  }
  // Each range endpoint must produce finite coordinates and preserve total height.
  for(const [key,,lo,hi] of mode.fields)for(const value of [lo,hi]){
    const p={...preset(mode,0),[key]:value};
    const points=makeTable(p).flatMap(f=>f.slice(0,3));
    assert(points.every(pt=>pt.every(Number.isFinite)));
    const heights=points.map(pt=>pt[1]);
    assert.equal(Math.min(...heights),0);
    assert.equal(Math.max(...heights),72);
  }
}
const [proportion,edge,shape]=modes;
const atKnee=(p)=>pixels(p,2,45,true)[(160+(140+72-2*62)*320)*4+3];
assert.equal(atKnee(defaults),0);
assert.equal(atKnee(preset(proportion,1)),255);
assert.equal(atKnee(preset(proportion,2)),0);
const chamfer=preset(edge,1);
const testLight=(deg)=>{
  const data=pixels(chamfer,1,deg,true);
  // The chamfer spans world heights 68..72. The vertical face includes y=67.
  const sample=y=>data[(160+(140+72-2*y)*320)*4];
  return [sample(70),sample(67)];
};
assert(testLight(45)[0]>testLight(45)[1]);
assert(testLight(5)[0]<testLight(5)[1]);
assert.deepEqual(pixels({...chamfer,bevel:0}),pixels({...defaults,...edge.base}));
assert.notDeepEqual(pixels(preset(shape,1),2),pixels({...defaults,...shape.base},2));

// Normals on the straight front strip must bisect each pair of profile angles.
for(const segments of [1,2,6,10]){
  const samples=[];
  makeTable({...chamfer,segments},samples);
  const strip=samples.filter(([x,y,z])=>Math.abs(x)<1e-6 && y>68 && z>34);
  assert.equal(strip.length,segments);
  strip.forEach(([,,,nx,ny,nz],i)=>{
    assert(Math.abs(nx)<1e-6);
    const angle=Math.atan2(ny,nz);
    assert(Math.abs(angle-(i+.5)*Math.PI/(2*segments))<1e-6);
    if(segments===1){
      assert(Math.abs(Math.cos(angle-Math.PI/4)-1)<1e-6);
      assert(Math.abs(Math.sin(angle)-Math.SQRT1_2)<1e-6);
    }
  });
}
// A rear triangle's edges must not show through the front surface in either order.
const cam={cx:0,cy:40,scale:1,u:[1,0,0],v:[0,1,0],d:[0,0,1]};
const tri=(s,z)=>[[s,s,z,0,0,1],[40-2*s,s,z,0,0,1],[s,40-2*s,z,0,0,1],0];
const near=tri(1,2),far=tri(5,1);
for(const material of [0,1,2]){
  const render=(faces,overlay)=>raster(faces,40,40,cam,material,Math.PI/4,62,overlay).data;
  const overlay={wire:true,normals:true,ratio:1};
  const grid=render([near],overlay);
  assert.equal(overlay.depth[30*40+10],2);
  assert.notDeepEqual(grid,render([near],{}));
  assert.deepEqual(grid,render([near,far],overlay));
  assert.deepEqual(grid,render([far,near],overlay));
}
console.log('OK: presets, range endpoints, knee clearance, lighting, silhouettes, normals and hidden edges');
