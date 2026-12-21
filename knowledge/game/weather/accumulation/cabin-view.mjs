import * as T from 'three';
import {GLTFLoader} from '../vendor/three-r180/loaders/GLTFLoader.js';
import {mergeGeometries} from '../vendor/three-r180/utils/BufferGeometryUtils.js';
import {noise,contactMaps,shape,updateSurface,rockLayers,courtyard,heightAt} from './cabin-snow.mjs';
import {powderGLSL} from './snow-powder.mjs';

const $=s=>document.querySelector(s);
const {sin,cos,PI,max,min,pow}=Math;
const V=(...a)=>new T.Vector3(...a), color=c=>new T.Color(c);
let seed=461;
function rnd(){return (seed=seed*16807%2147483647)/2147483647;}
const canvas=$('canvas'), renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene(), camera=new T.PerspectiveCamera(36,1,4,7500);
const sky=new T.HemisphereLight(), sun=new T.DirectionalLight();
sun.position.set(-730,830,470);
sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-940,right:940,bottom:-850,top:850,near:10,far:2600});
sun.shadow.mapSize.set(2048,2048);
sun.shadow.normalBias=1.35;
sun.shadow.bias=-.00018;
scene.add(sky,sun);
const world=new T.Group(), hut=new T.Group(), local=new T.Group();
scene.add(world,hut,local);
const solids=[],roots=[],woodFeet=[],modelFeet=[],rocks=[],lamps=[];
const swatches=new Map();
function paint(c){
  if(typeof c!=='string')return c;
  if(!swatches.has(c))swatches.set(c,new T.MeshStandardMaterial({color:c,roughness:.89}));
  return swatches.get(c);
}
function mesh(parent,geo,c,x=0,y=0,z=0,cast=true){
  const m=new T.Mesh(geo,paint(c));
  m.position.set(x,y,z);
  m.castShadow=cast;m.receiveShadow=true;
  parent.add(m);
  return m;
}
function box(parent,c,x,y,z,w,h,d){return mesh(parent,new T.BoxGeometry(w,h,d),c,x,y,z);}
function orb(parent,c,x,y,z,w,h,d){
  const o=mesh(parent,new T.SphereGeometry(1,20,12),c,x,y,z);
  o.scale.set(w,h,d);return o;
}
const snow=paint('#e8f4ff');
const dark='#4a3028', cedar='#885038', bark='#563429';
const glow=new T.MeshBasicMaterial({color:new T.Color(2.8,.90,.19)});
const groundGeo=new T.PlaneGeometry(2000,2000,480,480).rotateX(-PI/2);
const floorMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.86});
const ground=mesh(world,groundGeo,floorMat,0,0,0,false);
groundGeo.setAttribute('color',new T.BufferAttribute(new Float32Array(groundGeo.attributes.position.count*3),3));
const backdrop=mesh(world,new T.PlaneGeometry(8500,8500).rotateX(-PI/2),snow,0,0,0,false);

function texture(fn,size=128){
  const cv=document.createElement('canvas');cv.width=cv.height=size;
  fn(cv.getContext('2d'),size);
  const map=new T.CanvasTexture(cv);return map;
}
const halo=texture((ctx,n)=>{
  const grad=ctx.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);
  ['#ffe6aacc','#ffad583a','#ff923000'].forEach((s,i)=>grad.addColorStop([0,.36,1][i],s));
  ctx.fillStyle=grad;ctx.fillRect(0,0,n,n);
});
function lamp(parent,x,y,z,size,power){
  const l=new T.PointLight(0xffab52,power,size*2.3,2);
  l.position.set(x,y,z+12);
  const bloom=new T.Sprite(new T.SpriteMaterial({map:halo,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
  bloom.scale.setScalar(size);bloom.position.set(x,y,z+6);
  lamps.push({l,bloom,power});parent.add(bloom,l);
}
const grain=texture((ctx,n)=>{
  const img=ctx.createImageData(n,n);
  for(let i=0;i<img.data.length;i+=4){
    const g=100+Math.floor(rnd()*155);
    img.data.set([g,g,g,255],i);
  }
  ctx.putImageData(img,0,0);
},256);
grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(10,10);
floorMat.bumpMap=grain;floorMat.bumpScale=.19;
// Keep the standard material's real scene shadows and lantern lighting.
const yardMat=floorMat.clone();
yardMat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 snowPos;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n snowPos=position*.01;');
  shader.fragmentShader='varying vec3 snowPos;\n'+powderGLSL+shader.fragmentShader.replace(
    '#include <opaque_fragment>',`
      vec3 powder=snowPowder(snowPos.xz,length(cameraPosition*.01-snowPos));
      outgoingLight*=1.+.27*powder.x+.064*powder.y;
      outgoingLight+=powder.z*min(outgoingLight,vec3(.8))*.43;
      #include <opaque_fragment>`);
};
function buildHut(){
  const g=hut;g.position.set(76,0,-186);
  woodFeet.push(box(g,dark,0,22,0,382,68,310));
  box(g,bark,0,156,0,380,222,304);
  for(let i=0;i<13;i++){
    const y=57+i*17;
    const c=['#784835','#8f5b41','#794632','#8a5339'][i%4];
    for(let s of [-1,1]){
      const beam=mesh(g,new T.CylinderGeometry(9.7,10,414+(i%2)*10,10),c,0,y,152*s);
      beam.rotation.z=PI/2;
      const side=mesh(g,new T.CylinderGeometry(9.6,10.2,335+(i%3)*7,10),c,187*s,y,0);
      side.rotation.x=PI/2;
    }
  }
  for(let j=0;j<9;j++)box(g,cedar,0,272+15*j,0,369-42*j,14,298);
  for(const side of [-1,1]){
    const beam=box(g,dark,side*114,316,22,282,16,422);
    beam.rotation.z=-side*.55;
    const trim=box(g,cedar,side*114,316,235,280,16,8);
    trim.rotation.z=beam.rotation.z;
  }
  // Pitched blanket with a soft rolled edge. The underlying roof is fixed.
  const blanket=new T.BoxGeometry(494,44,450,76,10,68);
  const p=blanket.attributes.position;
  for(let i=0;i<p.count;i++){
    const v=V().fromBufferAttribute(p,i);
    const core=v.clone().clamp(V(-227,-2,-205),V(227,2,205));
    v.sub(core).normalize().multiplyScalar(20).add(core);
    const {x,y,z}=v;
    const crown=413-.61*Math.sqrt(x*x+380);
    p.setXYZ(i,x,crown+y+12*(noise(x/80,z/65)-.4)+4*noise(x/30,z/27),z);
  }
  blanket.computeVertexNormals();mesh(g,blanket,snow,0,0,22);
  box(g,bark,103,370,-40,49,128,54);
  box(g,dark,103,433,-40,60,12,64);
  orb(g,snow,103,442,-40,37,12,40);
  // Planked entrance and frames
  box(g,dark,14,124,168,94,156,16);
  for(let i=0;i<6;i++)box(g,i%2?cedar:'#734330',-16+i*12,121,178,11.6,146,6);
  for(let y of [71,164])box(g,bark,14,y,182,78,7,5);
  orb(g,'#d2984a',39,115,187,5,5,4);
  function window(x,y,z,rot){
    const w=new T.Group();g.add(w);w.position.set(x,y,z);w.rotation.y=rot;
    box(w,dark,0,0,0,75,81,11);
    box(w,glow,0,0,7,59,65,4);
    for(let dy of [-12,12])box(w,bark,0,dy,11,66,4,5);
    box(w,bark,0,0,11,5,68,5);
    box(w,cedar,0,-42,7,87,8,23);
    lamp(w,0,0,13,152,5200);
  }
  window(-110,155,167,0);window(122,155,167,0);window(201,151,-23,PI/2);
  const deck=box(g,dark,0,41,200,399,18,112);
  deck.updateWorldMatrix(true,false);
  g.userData.deck=new T.Box3().setFromObject(deck);
  woodFeet.push(box(g,bark,0,12,192,368,46,99));
  for(let i=0;i<8;i++)box(g,cedar,0,51,157+i*13,398,4,12);
  for(const x of [-178,178]){
    woodFeet.push(box(g,bark,x,112,228,18,250,19));
    box(g,dark,x,61,228,23,15,24);
    box(g,cedar,x,224,228,23,10,24);
    box(g,bark,x*.88,204,228,12,69,14).rotation.z=Math.sign(x)*.74;
  }
  for(let j=0;j<3;j++){
    const y=39-13*j,z=266+24*j;
    const step=box(g,dark,14,(y-10)/2,z,127,y+10,25);
    woodFeet.push(step);box(g,cedar,14,y,z,132,5,26);
  }
  for(const x of [-52,80])box(g,bark,x,29,289,8,16,89).rotation.x=.49;
  const x=-57;
  box(g,glow,x,79,240,15,27,15);
  for(const s of [-1,1])box(g,dark,x+s*9,79,246,2,30,3);
  for(const y of [64,94])box(g,dark,x,y,240,23,5,22);
  mesh(g,new T.ConeGeometry(16,10,4),dark,x,101,240);
  lamp(g,x,80,251,154,49000);
}
buildHut();

function fence(){
  for(let i=0;i<5;i++){
    const x=-258-i*145,z=22-i*18;
    solids.push(box(world,bark,x,58,z,20,148,22));
    orb(world,snow,x,135,z,16,11,17);
    if(i===4)continue;
    for(const y of [59,105])box(world,cedar,x-72,y,z-10,147,15,10).rotation.y=-.124;
    orb(world,snow,x-72,116,z-10,76,8,8).rotation.y=-.124;
  }
}
fence();


// Boughs droop away from the trunk. Snow stops short of the dark tips.
function firShape(){
  const layers=[[],[]];
  let r=9127;
  function branchRand(){return (r=r*16807%2147483647)/2147483647;}
  for(let j=0;j<10;j++){
    const y=j*.32, n=10-Math.floor(j*.44);
    for(let i=0;i<n;i++){
      const a=(i+.23*branchRand())*2*PI/n+j*2.4;
      const length=(1-.086*j)*(.74+branchRand()*.42);
      const sag=.27+.34*branchRand(),start=y+.23*branchRand();
      const reach=.64+.31*branchRand();
      for(let cap=0;cap<=1;cap++){
        const bough=new T.SphereGeometry(1,10,8),p=bough.attributes.position;
        for(let k=0;k<p.count;k++){
          const t=(p.getY(k)+1)/2, dist=t*length*(cap?reach:1);
          const w=p.getX(k)*(.31-.20*t)*Math.sqrt(length);
          const height=.54+start-sag*dist+dist*dist*.12+.19*(1-t)*(1-t);
          const h=p.getZ(k)*(.17-.085*t)*Math.sqrt(length);
          p.setXYZ(k,dist*cos(a)-w*sin(a),height+h+(cap?.09:-.022),dist*sin(a)+w*cos(a));
        }
        bough.computeVertexNormals();layers[cap].push(bough);
      }
    }
  }
  return layers.map(l=>mergeGeometries(l));
}
const crowns=firShape(), foliage=paint('#163b40'), firSnow=paint('#c0daed');
foliage.side=firSnow.side=T.DoubleSide;
function pine(x,z,h){
  const a=rnd()*PI;
  const near=z>-680;
  const trunk=mesh(world,new T.CylinderGeometry(h*.014,h*.028,h*.81,7),dark,x,h*.4,z,near);
  trunk.rotation.z=.02*cos(a);
  for(let c=0;c<2;c++){
    const m=mesh(world,crowns[c],c?firSnow:foliage,x,.105*h,z,near);
    m.scale.setScalar(.215*h);m.rotation.y=a;
  }
}
for(let i=0;i<42;i++)pine(-2400+i*117+rnd()*100,-800-rnd()*1500,470+rnd()*760);
for(const tree of [[-741,-430,710],[-487,-371,640],[-316,-500,482],[-210,-660,730],[513,-510,790],[648,-298,541],[850,-41,960],[-814,264,822],[957,593,710]])pine(...tree);
for(let j=0;j<11;j++)orb(world,snow,-2800+j*540,-122,-1650-rnd()*850,1060,300+rnd()*335,850);

const stoneMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.93});
function stone(x,z,w,h,d){
  const geo=new T.SphereGeometry(1,140,80);
  const p=geo.attributes.position;
  const a=rnd()*10;
  const upAxis=[];
  // Store the smoothed form before adding small facets to the stone.
  for(let i=0;i<p.count;i++){
    const v=V().fromBufferAttribute(p,i);
    upAxis.push(v.y);
    const n=noise(v.x*2.1+a+v.y,v.z*2.6+v.y);
    const t=1+.20*(n-.5)+.11*v.x*v.y+.011*sin(v.x*22+v.z*23);
    const f=s=>Math.sign(s)*pow(Math.abs(s),.70);
    p.setXYZ(i,w*(f(v.x)*t+v.y*.1),h*(f(v.y)*t-v.x*.14+v.z*.06),d*t*f(v.z));
  }
  const m=mesh(world,geo,stoneMat,x,3,z);solids.push(m);
  const colors=new T.BufferAttribute(new Float32Array(p.count*3),3);geo.setAttribute('color',colors);
  const samples=[];
  for(let i=0;i<p.count;i++){
    const q=V().fromBufferAttribute(p,i),up=upAxis[i]+.10*sin(a+q.z/27)+.06*cos(q.x/21);
    const u=x+q.x+.47*q.y,v=z+q.z+.69*q.y;
    const grain=.26*noise(u/14,v/14)+.24*noise(u/6,v/6)+.50*noise(u/1.4,v/1.4);
    samples.push({up,grain,base:color('#495467').multiplyScalar(.19+grain*1.64),y:q.y});
  }
  rocks.push({geo,samples,origin:m.position});
}
for(const spec of [[-186,208,78,76,54],[-278,191,47,47,45],[-118,240,39,35,29],[-330,251,25,29,23],
  [359,50,65,61,49],[328,-125,42,47,43],[434,15,41,36,32],[318,105,32,31,25],[364,319,59,41,50],[-589,-146,103,82,65]])stone(...spec);

function updateStones(h,thick,powder){
  const white=color('#f1f8ff');
  for(const {geo,samples,origin} of rocks){
    const {position:p,color:c}=geo.attributes;
    for(let i=0;i<p.count;i++){
      const s=samples[i],layer=rockLayers(s.up,s.grain,h);
      const col=s.base.clone();
      if(powder)col.lerp(white,layer.powder*.58);
      if(thick)col.lerp(white,layer.white);
      p.setY(i,s.y+(thick?layer.lift:0));
      if(mode==='yard'&&powder){
        const level=heightAt(groundGeo,origin.x+p.getX(i),origin.z+p.getZ(i));
        const gap=origin.y+p.getY(i)-level;
        const edge=1-T.MathUtils.smoothstep(gap,0,2+h*.44*s.grain);
        col.lerp(white,edge*(.24+.62*s.grain)*min(1,h/12));
      }
      c.setXYZ(i,col.r,col.g,col.b);
    }
    p.needsUpdate=c.needsUpdate=true;
    geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
  }
}

// Root proxies represent the basal patch, not a separate mound per blade.
function grasses(){
  const pts=[],cols=[],idx=[];
  function bladeStrip(rows){
    let b=pts.length/3;
    for(let k=0;k<rows.length;k++){
      const [x,y,z,wx,wz,c]=rows[k];
      pts.push(x-wx,y,z-wz,x+wx,y,z+wz);cols.push(...c,...c);
      if(k)idx.push(b-2,b-1,b,b,b-1,b+1);
      b+=2;
    }
  }
  function tuft(x,z,h,r,n){
    const root=new T.Mesh(new T.CylinderGeometry(r*.53,r*.53,4,7));
    root.position.set(x,0,z);roots.push(root);
    for(let i=0;i<n;i++){
      const a=rnd()*PI*2, l=.39+rnd()*.68,R=r*Math.sqrt(rnd());
      const x0=x+R*sin(a),z0=z+R*cos(a),bend=(.05+rnd()*.42)*h;
      const tint=color(['#bc8542','#bd9257','#d5a558','#8c5e30','#f6c676'][i%5]);
      const rows=[];
      let px,py,pz;
      const width=.75+rnd()*1.04;
      for(let j=0;j<=5;j++){
        const t=j/5,w=width*(1-.96*t*t);
        px=x0+bend*t*t*sin(a)+.10*h*t;
        py=h*t*l; pz=z0+bend*t*t*cos(a);
        rows.push([px,py,pz,w*cos(a),-w*sin(a),tint.clone().multiplyScalar(.58+1.03*t).toArray()]);
      }
      bladeStrip(rows);
      if(i%7===0&&l>.65){
        const c=color('#edc07e').toArray();
        bladeStrip([0,1,2].map(k=>[px+k*bend*.12*sin(a),py+k*3.6,pz+k*bend*.12*cos(a),k===1?1.5:.18,.24,c]));
      }
    }
  }
  for(const cluster of [[-246,237,82,16,96],[-283,248,44,13,43],[-120,164,61,17,66],[-153,265,52,10,32],
    [-339,189,74,16,56],[-221,44,67,17,62],[-281,41,48,12,40],[-422,5,49,20,52],[-93,96,58,16,59],
    [245,105,78,20,86],[307,-76,63,18,75],[278,-136,57,13,42],[288,-17,68,14,59],[281,82,53,11,43],[396,87,64,19,46],[306,338,65,25,75],[210,142,57,12,42]])tuft(...cluster);
  for(let i=0;i<45;i++)tuft((rnd()>.5?1:-1)*(419+410*rnd()),rnd()*1020-522,40+rnd()*42,12+rnd()*18,35);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  mesh(world,geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1}));
}
grasses();


const hasLocal=new URLSearchParams(location.search).get('model')==='local';
let maps,extra,patch,modelReady=false,mode='yard',angle=22,shot='all',night=true;
function prepareHouse(geo){
  const {position:p,normal:n,color:c,_kind:kind}=geo.attributes;
  if(!kind||!c||!n||!geo.index)throw Error('需要带 _KIND 分区、顶点色与索引的模型');
  geo.scale(100,100,100);
  const cols=new T.BufferAttribute(new Float32Array(p.count*3),3);
  const step=new T.Box3(),point=V();
  let sill=Infinity;
  for(let i=0;i<p.count;i++){
    const group=kind.getX(i),up=n.getY(i);
    if(group===9)step.expandByPoint(point.fromBufferAttribute(p,i));
    if(group===3)sill=min(sill,p.getY(i));
    const col=color(0).fromBufferAttribute(c,i);
    const grain=noise(p.getX(i)/30,p.getZ(i)/30);
    if(group===4)col.setRGB(3,1.3,.25);
    if(group===1||group===6){
      const w=T.MathUtils.smoothstep(up+.26*(grain-.5),.24,.62);
      col.lerp(color('#e5f5ff'),w);
      p.setY(i,p.getY(i)+w*(group===1?15:6)*(.7+.5*grain));
    }
    if(group===7||group===8)col.lerp(color('#bccade'),.52*max(0,up));
    cols.setXYZ(i,col.r,col.g,col.b);
  }
  geo.setAttribute('color',cols);geo.computeVertexNormals();geo.computeBoundingSphere();
  local.position.set(76,0,-166);
  if(!step.isEmpty()&&Number.isFinite(sill)){
    const center=step.getCenter(V()).add(local.position),size=step.getSize(V());
    local.userData.landing={x:center.x,z:center.z,rx:size.x*.53,rz:size.z*.62,
      limit:min(sill,step.max.y)-3};
  }
  const m=mesh(local,geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.87}));
  const original=cols.array.slice();
  local.userData.shadeFoot=yard=>{
    cols.array.set(original);
    if(yard)for(let i=0;i<p.count;i++){
      const group=kind.getX(i);
      if(group!==0&&group!==6&&group!==7)continue;
      const gap=p.getY(i)-heightAt(groundGeo,p.getX(i)+local.position.x,p.getZ(i)+local.position.z);
      const contact=1-T.MathUtils.smoothstep(gap,0,22);
      cols.setXYZ(i,cols.getX(i)*(1-.34*contact),cols.getY(i)*(1-.28*contact),cols.getZ(i)*(1-.18*contact));
    }
    cols.needsUpdate=true;
  };
  // Only the structural parts contribute to the ground contact field.
  const subset=new T.BufferGeometry(),indices=[],wallIndices=[];
  subset.setAttribute('position',p);
  for(let i=0;i<geo.index.count;i+=3){
    const group=kind.getX(geo.index.getX(i));
    if([0,6,9].includes(group))indices.push(...geo.index.array.subarray(i,i+3));
    if(group===0)wallIndices.push(...geo.index.array.subarray(i,i+3));
  }
  subset.setIndex(indices);
  const base=new T.Mesh(subset,m.material);
  base.position.copy(local.position);
  modelFeet.push(base);
  const wall=new T.BufferGeometry().setAttribute('position',p).setIndex(wallIndices);
  local.userData.wall=new T.Mesh(wall,m.material);
  local.userData.wall.position.copy(local.position);
  local.userData.wall.position.y-=26;
  lamp(local,-118,152,163,136,6500);
  // A small freestanding lantern keeps the light source visible.
  const x=-39,z=267;
  box(local,dark,x,23,z,6,55,6);
  box(local,glow,x,62,z,16,26,16);
  for(const s of [-1,1])box(local,bark,x+s*8,62,z+8,2,28,2);
  box(local,dark,x,49,z,22,5,22);
  mesh(local,new T.ConeGeometry(18,13,4),dark,x,81,z);
  lamp(local,x,62,z+12,132,18800);
}

function light(){
  sky.color.set(night?'#99beff':'#e3efff');sky.groundColor.set(night?'#596384':'#aab5ce');
  sky.intensity=night?1.21:1.58;
  sun.color.set(night?'#b9d7ff':'#ffebcc');sun.intensity=night?1.74:2.15;
  scene.background=color(night?'#3b5b89':'#c6def0');
  scene.fog=new T.FogExp2(night?'#486998':'#dce9f5',night?.00047:.00039);
  scene.fog.color.copy(scene.background);
  renderer.toneMappingExposure=night?1:1.02;
  for(const {l,bloom,power} of lamps){
    l.intensity=power*(night?1:.28);bloom.material.opacity=night?.77:.28;
  }
  $('#time').textContent=night?'看白天':'看雪夜';
}
function refresh(){
  const depth=Number($('#depth').value);
  const yard=mode==='yard',banks=$('#banks').checked,terrain=$('#terrain').checked;
  if(yard&&depth!==patch?.depth)patch=courtyard(groundGeo,depth);
  updateSurface(maps,extra,depth,hut.visible?hut.userData.deck:null,
    yard?{patch,terrain,banks,landing:local.visible?local.userData.landing:null}:null);
  ground.material=yard?yardMat:floorMat;
  if(local.visible)local.userData.shadeFoot(yard);
  const cols=groundGeo.attributes.color, w=maps.body.weights,g=maps.grass.weights;
  const normals=groundGeo.attributes.normal;
  for(let i=0;i<cols.count;i++){
    const hard=max(w[i],maps.wallEdge?.[i]??0);
    const occlusion=yard?1-.34*pow(hard,6)-.17*g[i]*g[i]:1-.32*pow(w[i],4)-.12*g[i];
    const slope=yard?T.MathUtils.clamp(-normals.getX(i)+.48*normals.getZ(i),-.4,.4):0;
    const f=occlusion*(.95+.1*maps.base[i]);
    cols.setXYZ(i,.8*f*(1+1.07*slope),.9*f*(1+.76*slope),f*(1+.44*slope));
  }
  cols.needsUpdate=true;
  backdrop.position.y=yard?depth*.42:depth-8;
  updateStones(depth,$('#cap').checked,$('#dust').checked);
  $('#readout').value=depth+' cm';
  $('#wind').textContent=angle===22?'风向　↘':'风向　↖';
  const directional=mode==='drift'||(yard&&banks);
  $('#link').disabled=$('#wind').disabled=!directional;
  $('#banks').disabled=$('#terrain').disabled=!yard;
  const label={flat:'A · 只有地面起伏',rim:'B · 交界等宽，按距离堆高',drift:$('#link').checked?'C · 雪坡沿风向延伸，邻草处增厚':'C · 雪坡沿风向延伸'}[mode];
  $('#info').textContent=yard?'D · 庭院雪面　/　'+(terrain?'缓坡':'平底')+'　/　'+(banks?'局部堆雪':'仅基础雪层'):
    label+(mode==='flat'?'':'　/　限高前峰值 +'+min(22,depth*.96).toFixed(1)+' cm');
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===mode);
  render();
}
function build(){
  hut.visible=$('#house').value==='wood'||!modelReady;local.visible=!hut.visible;
  maps=contactMaps(groundGeo,solids.concat(hut.visible?woodFeet:modelFeet),roots,
    local.visible?local.userData.wall:null);
  light();changeMode(mode);
}
function changeMode(next){
  mode=next;
  extra=shape(maps,mode,angle,$('#link').checked);
  refresh();
}
const shots={
  all:[[9,163,0],1140,.39,.24],
  rock:[[-216,47,218],352,.19,.38],
  door:[[89,45,90],450,.52,.285],
  wall:[[274,44,-39],405,1.26,.27],
  post:[[-255,54,28],258,-.72,.39]
};
let target=V(),distance,azimuth,pitch;
function render(){
  if(!distance)return;
  // Widen vertical coverage on a narrow screen without changing fog distance.
  camera.zoom=1/max(1,min(2.65,(shot==='all'?1.45:1.12)/camera.aspect));
  camera.updateProjectionMatrix();
  const d=distance;
  camera.position.set(d*sin(azimuth)*cos(pitch),d*sin(pitch),d*cos(azimuth)*cos(pitch)).add(target);
  camera.lookAt(target);renderer.render(scene,camera);
}
function aim(id){
  shot=id;
  const [look,r,a,e]=shots[shot];
  target.set(...look);distance=r;azimuth=a;pitch=e;
  if(local.visible&&shot==='wall'){target.set(252,44,-70);azimuth=1.85;pitch=.42;}
  if(local.visible&&shot==='door'){target.x+=21;target.z+=19;}
  for(const b of document.querySelectorAll('[data-shot]'))b.setAttribute('aria-pressed',b.dataset.shot===shot);
  render();
}
const resize=()=>{
  const {clientWidth:w,clientHeight:h}=canvas;
  if(!h||!w)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  render();
};
new ResizeObserver(resize).observe($('#view'));
// Bind scene controls only after either house has a working contact map.
if(hasLocal){
  $('#info').textContent='正在加载本地房屋模型…';
  try{
    const file=await new GLTFLoader().loadAsync('./reference.glb');
    prepareHouse(file.scene.children[0].geometry);
    modelReady=true;
    $('#house').hidden=false;
    $('#house option[value=local]').hidden=false;
    if(new URLSearchParams(location.search).has('startLocal'))$('#house').value='local';
  }catch(e){
    $('#fallback').hidden=false;
    $('#fallback').title=e.message;
  }
}
resize();build();aim('all');
$('header').inert=$('#panel').inert=false;
let drag=null;
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  drag=[e.clientX,e.clientY,azimuth,pitch];
};
canvas.onpointermove=e=>{
  if(!drag)return;
  azimuth=drag[2]-(e.clientX-drag[0])*.006;
  pitch=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.005,.065,1.35);
  render();
};
canvas.onlostpointercapture=()=>drag=null;
canvas.onwheel=e=>{
  e.preventDefault();
  distance=T.MathUtils.clamp(distance*Math.exp(e.deltaY*.001),95,1850);render();
};
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>changeMode(b.dataset.mode);
for(const b of document.querySelectorAll('[data-shot]'))b.onclick=()=>aim(b.dataset.shot);
$('#link').onchange=()=>changeMode(mode);
$('#wind').onclick=()=>{angle=angle===22?202:22;changeMode(mode);};
$('#time').onclick=()=>{night=!night;light();render();};
$('#house').onchange=()=>{build();aim(shot);};
let pending;
$('#depth').oninput=()=>{cancelAnimationFrame(pending);pending=requestAnimationFrame(refresh);};
for(const id of ['#cap','#dust','#banks','#terrain'])$(id).oninput=refresh;
function clean(hide){
  for(const s of ['header','#panel','#info'])$(s).hidden=hide;
  $('#restore').hidden=!hide;
}
$('#clean').onclick=()=>clean(true);
$('#restore').onclick=()=>clean(false);
window.onkeydown=e=>{
  if(e.key==='Escape')clean(false);
  if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&['a','b','c','d'].includes(e.key))changeMode({a:'flat',b:'rim',c:'drift',d:'yard'}[e.key]);
};
