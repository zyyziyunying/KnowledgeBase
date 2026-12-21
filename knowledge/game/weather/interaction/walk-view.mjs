import * as T from '../vendor/three-r180/three.module.min.js';
import {Walker,Tracks,routeStart,routeInput,routeTicks,HZ} from './walk-model.mjs';
import {terrain} from './walk-ground.mjs';
import {hiker} from './walk-hiker.mjs';
import {sprite} from './walk-sprite.mjs';

const $=selector=>document.querySelector(selector);
const canvas=$('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,40);
const sun=new T.DirectionalLight(0xffe3b9,2.45);
sun.position.set(-5,7,-2);
scene.add(sun,new T.HemisphereLight(0xfff8ec,0xb4c2c6,1.85));
const modelGroup=new T.Group(), spriteGroup=new T.Group();
scene.add(modelGroup,spriteGroup);
const drawGround=terrain(scene);
let drawHiker,drawSprite;
let useSprite=location.hash==='#sprite'||document.body.hasAttribute('data-sprite');
const probes={shadows:true,float:false,depth:true,tall:false,reveal:false};
const modes=['compact','fine','packed'];
let sweep=true,winter=false,view=0,mode='compact',paused=false,fast=false;
let walker,tracks,auto=-1,dirty=true,snowDirty=true;
let previous=performance.now(),elapsed=0;
const keys=new Set();
let stick=null;

function select(id,index){
  [...$(id).children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
}
function refresh(){
  dirty=true;
  select('#actor',useSprite?0:1);
  $('#storageGroup').hidden=useSprite;
  $('#probes').hidden=!useSprite;
  $('#depth').hidden=$('#tall').hidden=winter;
  $('#reveal').hidden=!winter;
  $('#float').disabled=$('#shadows').disabled=probes.reveal;
  $('#half').hidden=!useSprite || auto>=0;
  for(const key of Object.keys(probes))$('#'+key).setAttribute('aria-pressed',String(probes[key]));
  $('#reveal').textContent=probes.reveal?'显示角色':'查看脚印';
  select('#ground',Number(winter));
  select('#camera',view);
  select('#storage',modes.indexOf(mode));
  document.body.classList.toggle('snow',winter);
  renderer.setClearColor(winter?0xb3cbdc:0xb9cbb4);
  $('#pause').textContent=paused?'继续':'暂停';
  $('#fast').setAttribute('aria-pressed',String(fast));
  $('#fast').disabled=auto>=0;
  $('#finish').hidden=auto<0;
  $('#brush').hidden=winter;
  $('#brush').setAttribute('aria-pressed',String(sweep));
  $('#demo').textContent=auto>=0?'退出回放':'折返与交叉';
  const format=mode==='packed'?'合图 1024² RGBA':`草 ${tracks.grass.n}² + 雪 1024² RG`;
  $('#model').textContent=useSprite
    ? (probes.float && !probes.reveal?'悬空只抬高画面，地表仍按原步态响应。':
      winter?'走半步看抬脚与落地，暂停后查看脚印。':'切到低角度，开关高草与草叶遮挡。')
    : format+' · '+tracks.bytes/1048576+' MiB';
}
function reset(scripted){
  probes.reveal=false;
  walker=scripted?routeStart():new Walker();
  tracks=new Tracks(mode);
  walker.feet.forEach(f=>tracks.stamp(f));
  auto=scripted?0:-1;
  paused=false;
  snowDirty=true;
  elapsed=0;
  previous=performance.now();
  refresh();
}
function bind(id,callback){
  [...$(id).children].forEach((b,i)=>b.onclick=()=>{callback(i);refresh()});
}
bind('#actor',i=>{useSprite=i===0;probes.reveal=false});
bind('#ground',i=>{winter=!!i;probes.reveal=false});
for(const key of Object.keys(probes)){
  $('#'+key).onclick=()=>{
    probes[key]=!probes[key];
    if(key==='reveal' && probes.reveal)paused=true;
    refresh();
  };
}
bind('#camera',i=>view=i);
bind('#storage',i=>{
  if(mode===modes[i])return;
  mode=modes[i];
  tracks=new Tracks(mode,tracks);
});
$('#reset').onclick=()=>reset(false);
$('#demo').onclick=()=>{
  if(auto<0)reset(true);
  else{auto=-1;refresh()}
};
$('#brush').onclick=()=>{sweep=!sweep;refresh()};
$('#finish').onclick=()=>{
  while(auto>=0)simulate();
};
$('#pause').onclick=()=>{paused=!paused;probes.reveal=false;refresh()};
$('#half').onclick=()=>{
  paused=true;
  probes.reveal=false;
  const landing=(walker.swing?.phase??0)>=.5;
  // Advance to the next mid-swing or landing using the same movement and stamps.
  const dx=Math.cos(walker.a),dz=Math.sin(walker.a);
  do{
    advance(dx,dz,fast);
  }while(walker.swing && (landing || walker.swing.phase<.5));
  refresh();
};
$('#fast').onclick=()=>{fast=!fast;refresh()};
function manual(){
  if(auto>=0 || paused){auto=-1;paused=false;probes.reveal=false;refresh()}
}
const moves=['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey)return;
  if(e.code==='Space'){
    // Space always pauses, including after a pointer click. Enter activates focused buttons.
    e.preventDefault();
    if(!e.repeat)$('#pause').click();
  }
  if(moves.includes(e.code)){
    e.preventDefault();
    if(!e.repeat){manual();keys.add(e.code)}
  }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
function release(){
  stick=null;
  $('#pad').hidden=true;
}
window.addEventListener('blur',()=>{keys.clear();release()});
canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  manual();
  canvas.setPointerCapture(e.pointerId);
  const rect=canvas.getBoundingClientRect(), pad=$('#pad');
  stick={x:e.clientX,y:e.clientY,dx:0,dz:0};
  pad.style.left=e.clientX-rect.left+'px';
  pad.style.top=e.clientY-rect.top+'px';
  $('#nub').style.transform='';
  pad.hidden=false;
};
canvas.onpointermove=e=>{
  if(!e.isPrimary||!stick)return;
  const x=e.clientX-stick.x,z=e.clientY-stick.y;
  const len=Math.hypot(x,z),k=Math.min(1,32/(len||1));
  stick.dx=len>6?x:0;
  stick.dz=len>6?z:0;
  $('#nub').style.transform=`translate(${x*k}px,${z*k}px)`;
};
canvas.onlostpointercapture=release;
const held=(a,b)=>Number(keys.has(a)||keys.has(b));
function advance(dx,dz,quick=false){
  const foot=walker.tick(dx,dz,quick);
  if(foot){tracks.stamp(foot);snowDirty=true}
}
function simulate(){
  const dx=stick?stick.dx:held('ArrowRight','KeyD')-held('ArrowLeft','KeyA');
  const dz=stick?stick.dz:held('ArrowDown','KeyS')-held('ArrowUp','KeyW');
  if(auto<0 && !dx && !dz && !walker.swing && !walker.tail.length && !walker.brush.length)return;
  if(auto>=0)advance(...routeInput(auto++));
  else advance(dx,dz,fast);
  dirty=true;
  if(auto===routeTicks){
    paused=true;
    auto=-1;
    refresh();
  }
}
function render(){
  // The two histories run in parallel for instant comparisons. Only the
  // visible material samples a texture in this frame.
  const changed=tracks.bend(walker,sweep);
  const reveal=useSprite && winter && probes.reveal;
  const elevation=drawGround(walker,tracks,winter,changed,snowDirty,{
    shadows:probes.shadows && !reveal,
    tall:probes.tall
  });
  const ratio=canvas.clientWidth/canvas.clientHeight;
  const size=Math.max([3.7,1.95,8.5,2.4][view],[3.3,1.65,8.5,2.2][view]/ratio);
  const tilt=[.91,.99,1.36,.46][view];
  modelGroup.visible=!useSprite;
  spriteGroup.visible=useSprite && !reveal;
  if(spriteGroup.visible){
    drawSprite??=sprite(spriteGroup);
    drawSprite(walker,elevation,winter?tracks.snow:null,tilt,{...probes,depth:winter||probes.depth});
  }else if(modelGroup.visible){
    drawHiker??=hiker(modelGroup);
    drawHiker(walker,elevation);
  }
  // Keep more terrain in view at the boundary while leaving room for the hiker.
  const follow=(v,half,margin)=>{
    const limit=Math.max(4-half, Math.min(3.55,3.55-half+margin));
    return T.MathUtils.clamp(v,-Math.max(0,limit),Math.max(0,limit));
  };
  const x=view===2?0:follow(walker.x,size*ratio/2,.75);
  const z=view===2?0:follow(walker.z,size/(2*Math.sin(tilt)),view===3?2.36:1.37);
  const y=elevation(x,z)+[.41,.14,.1,.55][view];
  Object.assign(camera,{left:-ratio*size/2,right:ratio*size/2,top:size/2,bottom:-size/2});
  camera.position.set(x,y+10*Math.sin(tilt),z+10*Math.cos(tilt));
  camera.lookAt(x,y,z);
  camera.updateProjectionMatrix();
  renderer.render(scene,camera);
  // Keep the top corners accessible while following a northbound character.
  $('figure').classList.toggle('north',walker.z-z<-.2*size && view!==2);
  const edge=Math.max(Math.abs(walker.x),Math.abs(walker.z))>=3.5499;
  $('#mode').textContent=paused?'已暂停 · 可切换对照':auto>=0?'路线回放 · '+Math.floor(auto/routeTicks*100)+'%':
    edge?'场地边缘 · 转向返回':'自由行走 · 8 × 8 m';
  $('#steps').textContent=`${walker.count} 步　${walker.travel.toFixed(1)} m`;
  $('#state').textContent=winter?`落印 ${walker.count+2} 次（含起始双脚）`:`回正中 ${walker.tail.length} 步 · ${walker.feet.filter(f=>!f.lift).length} 脚着地`;
  if(useSprite){
    const stance=walker.swing?(walker.swing.index===0?'左脚抬起':'右脚抬起'):'双脚着地';
    $('#state').textContent=stance+(winter?' · 落印 '+(walker.count+2)+' 次':' · 回正中 '+walker.tail.length+' 步');
  }
  dirty=snowDirty=false;
}
function frame(now){
  elapsed+=paused?0:Math.min(.25,(now-previous)/1000);
  previous=now;
  while(elapsed>=1/HZ && !paused){
    elapsed-=1/HZ;
    simulate();
  }
  if(dirty)render();
  requestAnimationFrame(frame);
}
new ResizeObserver(()=>{
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
  dirty=true;
}).observe(canvas);
reset(false);
requestAnimationFrame(frame);
