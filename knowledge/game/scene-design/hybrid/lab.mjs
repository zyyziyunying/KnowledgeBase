import * as T from '../../weather/vendor/three-r180/three.module.min.js';
import {mapData,decode,ground,support,paint,limit,pose,lane,balance} from './yard.mjs';
import {lens,project,reference} from './lens.mjs';
import {garden,meadow,blades,puppy} from './garden.mjs';

const $=id=>document.getElementById(id),canvas=document.querySelector('canvas');
const renderer=new T.WebGLRenderer({canvas,antialias:true});
renderer.setSize(1440,810,false);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(),sun=new T.DirectionalLight(0xffe4bb,2.1);
const sky=new T.HemisphereLight(0xfff8ec,0xc4ae88,1.65);
sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-7,right:7,top:6,bottom:-6,near:.1,far:30});
sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0003;sun.shadow.normalBias=.018;
scene.add(sun,sky);
const dog=puppy(scene);
const defaults={split:true,reverse:false,stride:.58,depth:true,lit:true,cast:true,contact:true,
  density:.75,tall:1,wind:.65,relax:.7,touch:true,angle:31,perspective:false,
  cloud:0,azimuth:-5,wire:false,under:false,radius:.45};
const labs={
  all:['第一趟过石阶','按「行走」向右走，或拖动位置条。切换分脚和天气，观察上阶与下阶。',-.56,'split depth contact cloud wind'],
  camera:['对齐合成参照','红圈为目标，白点为当前投影。调整投影与俯角，使四个标记重合，再查屋脊的黄圈。',-1,'perspective angle'],
  surface:['木台上下','木台在后方正中。切换「隐藏木台」，比较台面与台底高度。点击可见地形查询坡度。',-2,'wire under angle'],
  feet:['哪只脚在支撑','拖动滑条上阶。关掉分脚，看前后脚的高差。步幅改变后重走一遍。',-.55,'split reverse stride contact angle'],
  grass:['草根留在原地','先看前景草怎样遮脚。行走后关掉踩踏，观察回弹。把风调到零可单看脚印。',-2.45,'depth touch wind relax tall density'],
  light:['向右移光','保持脚点不动，移动太阳，再加厚云层。分别关闭角色受光、投影与脚底暗部。',-.52,'azimuth cloud lit cast contact'],
  edit:['在地面落一笔','每点一次盖一笔。石阶周围锁高。青色是区域，红色优先显示阻挡。路中放阻挡后试走。',-3.7,'radius']
};
const choices={split:'分脚锁定',reverse:'对调前脚相位',depth:'深度遮挡',contact:'接触影',perspective:'透视相机',touch:'踩踏',
  lit:'角色受光',cast:'角色投影',wire:'三角网',under:'隐藏木台'};
const ranges={cloud:['云量',0,1,.05],wind:['风力',0,1.6,.05],angle:['俯角 °',18,54,1],
  stride:['步幅 m',.36,.78,.02],relax:['回弹 s',.1,3,.1],tall:['草高倍率',.5,2.5,.1],
  density:['草密度',0,1,.05],azimuth:['光源 X',-7,7,.5],radius:['半径 m',.2,1,.05]};
let m=mapData(),s,mode,camera,groundMesh,objects,grass,playing,zoom,x,clock,previous,dirty=true;
const history=[];
const overlay=document.createElement('canvas');
overlay.width=960;overlay.height=540;
overlay.style='position:absolute;inset:0;pointer-events:none';
const wrap=document.createElement('div');wrap.style.position='relative';
canvas.before(wrap);wrap.append(canvas,overlay);
const ctx=overlay.getContext('2d');
function rebuild(){
  for(const o of [groundMesh,objects,grass?.mesh])if(o){
    scene.remove(o);o.geometry.dispose();o.material.dispose();
  }
  groundMesh=meadow(m,mode==='edit');
  groundMesh.material.wireframe=s.wire;
  objects=garden(m,s.under);grass=blades(m,s.density);
  scene.add(groundMesh,objects,grass.mesh);dirty=true;
}
function download(blob,name){
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
}
function remember(){
  history.push(JSON.stringify(m));if(history.length>20)history.shift();
}
function editor(){
  $('params').insertAdjacentHTML('beforeend',`
    <label>笔刷<select id="tool">
    <option value="up">抬高</option><option value="down">压低</option>
    <option value="soil">土路</option><option value="grass">种草</option>
    <option value="zone">区域</option><option value="block">阻挡</option>
    <option value="erase">清除格属性</option></select></label>
    <div class="line"><button id="undo">撤销</button><button id="out">导出 JSON</button>
    <label class="file">读入 JSON<input type="file" id="load" accept=".json" hidden></label>
    <button id="reload">序列化重载</button></div>`);
  $('out').onclick=()=>download(new Blob([JSON.stringify(m)],{type:'application/json'}),'yard-v1.json');
  $('undo').onclick=()=>{if(history.length){m=decode(history.pop());rebuild();$('probe').textContent='已撤销上一步。'}};
  $('reload').onclick=()=>{
    const raw=JSON.stringify(m);m=decode(raw);rebuild();
    $('probe').textContent='已按导出格式重载 · '+raw.length+' 字节 · '+m.cells.filter(c=>c.block).length+' 格阻挡';
  };
  $('load').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
      if(file.size>500000)throw Error('文件超过 500 kB');
      const next=decode(await file.text());remember();m=next;rebuild();$('probe').textContent='已载入地图。';
    }catch(err){$('probe').textContent=err.message}
    e.target.value='';
  };
}
function run(on){playing=on;$('play').textContent=on?'暂停':'行走';dirty=true}
function closeup(on){zoom=on;$('zoom').textContent=on?'看全院':'看脚边';dirty=true}
function start(){
  mode=Object.hasOwn(labs,location.hash.slice(1))?location.hash.slice(1):'all';
  const [title,tip,position,params]=labs[mode];
  for(const a of document.querySelectorAll('nav a'))a.classList.toggle('active',a.hash==='#'+mode);
  s={...defaults};x=position;clock=0;run(false);closeup(['feet','grass','light'].includes(mode));
  if(mode==='grass'){s.tall=1.8;s.angle=23}
  if(mode==='camera')s.angle=24;
  if(mode==='edit')s.angle=49;
  $('zoom').disabled=mode==='camera';
  $('title').textContent=title;$('tip').textContent=tip;$('params').replaceChildren();
  $('probe').textContent='点地面检查高度、坡度与标记。';
  for(const key of params.split(' ')){
    const label=document.createElement('label'),input=document.createElement('input');
    if(ranges[key]){
      const [name,min,max,step]=ranges[key];
      Object.assign(input,{type:'range',min,max,step,value:s[key]});
      label.append(name+' '+s[key],input);
      input.oninput=()=>{s[key]=+input.value;label.firstChild.data=name+' '+s[key];dirty=true;if(key==='density')rebuild()};
    }else{
      input.type='checkbox';input.checked=s[key];label.append(choices[key],input);
      input.onchange=()=>{s[key]=input.checked;dirty=true;if(['under','wire'].includes(key))rebuild()};
    }
    $('params').append(label);
  }
  if(mode==='edit')editor();
  rebuild();
}
$('reset').onclick=start;window.onhashchange=start;
$('pos').oninput=e=>{run(false);x=+e.target.value};
$('step').onclick=()=>{run(false);x=Math.min(x+.05,4)};
$('play').onclick=()=>{if(x>=Math.min(limit(m),4)-.001)x=-4;run(!playing)};
$('zoom').onclick=()=>closeup(!zoom);
$('snap').onclick=()=>{
  renderer.render(scene,camera);
  const image=document.createElement('canvas');image.width=720;image.height=405;
  const c=image.getContext('2d');c.drawImage(canvas,0,0,720,405);c.drawImage(overlay,0,0,720,405);
  image.toBlob(blob=>download(blob,'hybrid-yard.webp'),'image/webp',.93);
};
canvas.onclick=e=>{
  const r=canvas.getBoundingClientRect(),ray=new T.Raycaster();
  ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera);
  const hit=ray.intersectObject(groundMesh)[0];if(!hit)return;
  const {x:a,z:b}=hit.point;
  if(mode==='edit'){remember();paint(m,a,b,$('tool').value,s.radius);rebuild()}
  const g=ground(m,a,b),c=m.cells[g.k],n=g.normal.map(v=>v.toFixed(2));
  $('probe').textContent=`土层 (${a.toFixed(2)}, ${b.toFixed(2)}) · 高 ${g.y.toFixed(3)} m · 坡 ${g.slope.toFixed(1)}° · 法线 (${n}) ${c.zone?'区域':''} ${c.block?'阻挡':''}`;
};
function calibrate(){
  const target=reference,points=project(camera);
  const errors=points.map(([x,y],i)=>{
    const [u,v]=target[i];
    ctx.beginPath();ctx.arc(u,v,8,0,7);ctx.lineWidth=3;ctx.strokeStyle=i===4?'#ffcf25':'#fd4841';ctx.stroke();
    ctx.beginPath();ctx.arc(x,y,4,0,7);ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='#322';ctx.lineWidth=1;ctx.stroke();
    return (x-u)**2+(y-v)**2;
  });
  return '四点 RMS '+Math.sqrt(errors.slice(0,4).reduce((a,b)=>a+b)/4).toFixed(2)+' px · 屋脊留出误差 '+Math.sqrt(errors[4]).toFixed(2)+' px（960 × 540）';
}
function render(now){
  const dt=Math.min(.05,(now-(previous??now))/1000);previous=now;
  requestAnimationFrame(render);
  if(!playing&&!dirty&&mode!=='grass')return;
  dirty=false;
  if(playing||mode==='grass')clock+=dt;
  const stop=limit(m);
  if(playing)x+=dt*.63;
  if(x>=stop){x=Math.max(-4,stop);if(playing)run(false)}
  $('pos').value=x;
  const p=pose(m,x,s.stride,s.split,s.reverse);
  camera=zoom?lens(s.angle,false,3.7,x,p.y,lane):lens(s.angle,s.perspective);
  sun.position.set(s.azimuth,7,4);
  sun.intensity=2.22*(1-.88*s.cloud);
  sky.intensity=1.65+.45*s.cloud;
  sky.color.set(0xfff8ec).lerp(new T.Color(0x9dbfff),s.cloud);
  scene.background=new T.Color(0xc1dcd8).lerp(new T.Color(0x8597ab),s.cloud);
  dog(p,s);
  const pressed=grass.tick(clock,s.touch?p.feet:[],dt,s.wind,s.relax,s.tall);
  renderer.render(scene,camera);
  ctx.clearRect(0,0,960,540);
  const errors=p.feet.filter(f=>f.stance).map(f=>Math.abs(f.y-f.contact.y));
  let detail=`X ${x.toFixed(2)} m · 俯仰 ${(p.tilt*180/Math.PI).toFixed(1)}° · 支撑脚最大高差 ${(100*Math.max(...errors)).toFixed(1)} cm · 受压 ${pressed} / ${grass.total} 丛`;
  if(mode==='camera')detail=calibrate();
  if(mode==='feet')detail+=' ｜ '+p.feet.map((f,i)=>['远后','远前','近后','近前'][i]+(f.stance?(f.load*100).toFixed(1)+'%':'摆')).join(' ');
  if(mode==='feet'){
    const weights=balance(p);
    detail+=' ｜ 躯干中心投影'+(!weights?'无法判断':Math.min(...weights)<-1e-8?'越界，百分比为回退权重':'在支撑三角形内');
  }
  if(mode==='surface')detail=`同一位置 (0, −1.65) · 木台 ${support(m,0,-1.65,'deck').y} m · 土层 ${ground(m,0,-1.65).y.toFixed(3)} m`;
  $('stats').textContent=detail+(x>=stop&&stop<4?' ｜ 路线被挡':'');
}
start();requestAnimationFrame(render);
