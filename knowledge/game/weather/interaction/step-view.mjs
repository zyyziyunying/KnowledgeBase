import * as T from '../vendor/three-r180/three.module.min.js';
import {step,LAND,LIFT,END} from './footstep.mjs';
import {makeShoe} from './step-shoe.mjs';
import {grass} from './step-grass.mjs';

const $=s=>document.querySelector(s);
const canvas=$('canvas'), seek=$('#seek'), pan=$('#pan');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio));
const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.01,25);
const sun=new T.DirectionalLight(0xffebcb,2.6);
sun.position.set(-2,3,1);
const shoe=makeShoe();
scene.add(sun,new T.HemisphereLight(0xf6faff,0xc9b397,1.85),shoe);
const patches=[grass()];
scene.add(patches[0].group);
let shape=0,surface=0,action=0,view=0,offset=false,playing=false,previous=0;
let t=1.5, held=false, request;
const effects=[1,1];
const buttons=id=>[...document.querySelectorAll('#'+id+' button:not(#pan)')];
function select(id,index){
  buttons(id).forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
}
function render(){
  const s=step(t,action!==0,action===2);
  shoe.position.set(s.x,s.y,0);
  const status=patches[surface].update(s,effects[surface],shape);
  const phase=action===2?'误判演示':action===1?'空中跨过':s.down?'触地停留':t<1?'尚未触地':'已离地';
  $('#status').textContent=`${phase}　鞋底 X ${Math.round(s.x*100)} cm · 高 ${Math.round(s.y*100)} cm　${status}`;
  seek.value=t;
  $('time').textContent=t.toFixed(2)+' s';
  $('#play').textContent=playing?'暂停':t===END?'再踩一次':'播放';
  const a=canvas.clientWidth/canvas.clientHeight;
  const height=Math.max([.79,.46,.52][view],[1.32,.74,.85][view]/a);
  const tilt=[.77,1.02,.29][view], x=offset?a*height*.55+.35:0;
  Object.assign(camera,{left:-a*height/2,right:a*height/2,top:height/2,bottom:-height/2});
  camera.position.set(x+.85, .064+3*Math.sin(tilt),3*Math.cos(tilt));
  camera.lookAt(x,.064,0);
  camera.updateProjectionMatrix();
  renderer.render(scene,camera);
}
function frame(now){
  if(!playing)return;
  const limit=held?LAND:END;
  t=Math.min(limit,t+Math.max(0,now-previous)/1000);
  previous=now;
  if(t>=limit)playing=false;
  render();
  if(playing)request=requestAnimationFrame(frame);
}
function play(start){
  t=start;
  previous=performance.now();
  cancelAnimationFrame(request);
  request=requestAnimationFrame(frame);
  playing=true;
  render();
}
function stop(time){
  playing=false;
  t=time;
  render();
}
function refresh(){
  $('#shape').hidden=!surface;
  select('shape',shape);
  select('surface',surface);
  select('action',action);
  select('effect',effects[surface]);
  select('views',view);
  const labels=surface?['清除脚印','保留脚印']:['立即回正','逐渐回正'];
  buttons('effect').forEach((b,i)=>b.textContent=labels[i]);
  document.body.classList.toggle('snow',!!surface);
  pan.hidden=!surface;
  pan.textContent=offset?'返回落点':'移开镜头';
  pan.setAttribute('aria-pressed',String(offset));
  $('#hint').textContent='按住画面停留，松开移步。'+(action===2?'反例沿用跨过路线，故意按落脚时序施压。切回「跨过」看同一高度。':
    action===1?'鞋底始终高于地面 21 cm。切到反例，检查相同水平投影怎样造成误触。':
    surface?'停在「移开」切换清除和保留，再把镜头移开、移回。':'停在「抬起」切换两种回正方式，比较鞋底下方和外围的草叶。');
  render();
}
buttons('surface').forEach((b,i)=>b.onclick=async()=>{
  if(i && !patches[1]){
    const {snow}=await import('./step-snow.mjs');
    if(!patches[1]){
      patches[1]=snow();
      scene.add(patches[1].group);
    }
  }
  surface=i;
  offset=false;
  patches.forEach((p,j)=>p.group.visible=j===i);
  refresh();
});
buttons('shape').forEach((b,i)=>b.onclick=()=>{shape=i;refresh()});
buttons('action').forEach((b,i)=>b.onclick=()=>{action=i;refresh()});
buttons('effect').forEach((b,i)=>b.onclick=()=>{effects[surface]=i;refresh()});
buttons('views').forEach((b,i)=>b.onclick=()=>{view=i;refresh()});
$('#readout').onclick=()=>{
  const status=$('#status');
  status.hidden=!status.hidden;
  $('#readout').setAttribute('aria-pressed',String(!status.hidden));
};
pan.onclick=()=>{offset=!offset;refresh()};
// A tap runs the step. A long press holds contact until release.
canvas.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  held=true;
  if(offset){offset=false;refresh()}
  play(.53);
};
canvas.onlostpointercapture=()=>{
  if(!held)return;
  held=false;
  if(t===LAND)play(LIFT);
};
$('#play').onclick=()=>playing?stop(t):play(t===END?0:t);
$('#reset').onclick=()=>{offset=false;refresh();play(0)};
seek.oninput=()=>stop(+seek.value);
for(const b of buttons('keys'))b.onclick=()=>stop(+b.dataset.t);
new ResizeObserver(()=>{
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
  render();
}).observe(canvas);
refresh();
