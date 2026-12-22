import {trace,hz,last} from './paws.mjs';
import {replay} from './meadow.mjs';
const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas'),lab=replay(canvas);
const q=new URLSearchParams(location.search);
let i=Math.max(0,Math.min(last,Math.floor(Number(q.get('i')))||0)),playing=!q.has('i'),phase=i,lastTime=0;
let grass=q.get('grass')||'off';
for(const el of document.querySelectorAll('select,input[type=checkbox]'))if(q.has(el.id)){
  if(el.type==='checkbox')el.checked=q.get(el.id)==='1';
  else if([...el.options].some(item=>item.value===q.get(el.id)))el.value=q.get(el.id);
}
function options(){
  const o={grass};
  for(const id of ['kind','view','mode','time','contact','fur'])o[id]=$(id).value;
  for(const id of ['two','wind','marks','local','long'])o[id]=$(id).checked;
  if(o.mode!=='marked'){
    if(o.grass==='feet')o.grass='static';
    if(['feet','double'].includes(o.contact))o.contact='base';
  }
  return o;
}
const f=x=>x.toFixed(1);
function paint(){
  const o=options();
  document.body.className=o.view;
  const r=lab.render(i,o);
  $('play').textContent=playing?'暂停':'播放';
  $('i').value=i;
  document.querySelector('output').value='#'+i+' / 420　'+r.t.toFixed(3)+' s　'+r.angle+'°　原图 '+r.frame+'　'+r.action;
  for(const el of document.querySelectorAll('[data-p]'))el.classList.toggle('on',
    el.dataset.p===(o.grass==='off'?(o.contact==='off'?'raw':'base'):o.grass));
  const xy=p=>p?f(p.x)+','+f(p.z):'—';
  document.querySelector('pre').textContent=[
    '画布 '+canvas.width+'×'+canvas.height+'　草 '+o.grass+'　短影 '+o.contact,
    '身体 '+xy(r)+'　Δ '+f(r.dx)+','+f(r.dz),
    '爪  状态　候选地面 → 锁点　材质',
    ...r.paws.map(p=>[p.id,p.label,xy(p.candidate),'→',xy(p.anchor),p.surface||'—'].join(' ')),
    '青 · 爪底　红 · 地面锁点　S 支撑　- 摆动　? 存疑　x 遮挡/无标',
    o.mode==='marked'?'':'无足标时仅离线展示标注，逐脚效果回退。'
  ].join('\n');
}
function seek(n){playing=false;phase=i=Math.max(0,Math.min(last,n));paint();}
function toggle(){playing=!playing;lastTime=performance.now();paint();}
canvas.onclick=$('play').onclick=toggle;
$('back').onclick=()=>seek(i-1);$('next').onclick=()=>seek(i+1);
$('i').oninput=e=>seek(+e.target.value);
document.onkeydown=e=>{
  if(e.target.matches('input,select,button'))return;
  if(e.key==='ArrowLeft')seek(i-1);
  if(e.key==='ArrowRight')seek(i+1);
};
for(const el of document.querySelectorAll('select,input[type=checkbox]'))el.onchange=paint;
$('jump').onchange=e=>{if(e.target.value!=='')seek(+e.target.value);e.target.value='';};
function lights(on){
  $('long').checked=on;$('fur').value=on?'flat':'off';$('contact').value=on?'feet':'base';
}
for(const el of document.querySelectorAll('[data-p]'))el.onclick=()=>{
  const p=el.dataset.p;grass=['raw','base'].includes(p)?'off':p;
  lights(false);if(p==='raw')$('contact').value='off';
  if(p==='feet')$('mode').value='marked';
  paint();
};
for(const el of document.querySelectorAll('[data-l]'))el.onclick=()=>{
  lights(el.dataset.l==='b');paint();
};
function download(name,url){const a=document.createElement('a');a.href=url;a.download=name;a.click();}
$('sheet').onclick=()=>download($('kind').value+'.png',lab.sheets[$('kind').value].toDataURL());
$('save').onclick=()=>{
  const o=options(),rows=trace(o.kind,o.mode);
  const second=o.two?trace(o.kind==='cat'?'dog':'cat',o.mode).slice(0,last+1-60):null;
  const url=URL.createObjectURL(new Blob([JSON.stringify({options:o,hz,rows,secondDelay:60,second})],{type:'application/json'}));
  download('trace.json',url);setTimeout(()=>URL.revokeObjectURL(url),5000);
};
$('bench').onclick=()=>{
  seek(i);
  const o=options(),lines=[];
  for(const variant of ['off','static','feet','body','lit']){

    const opt={...o,marks:false,mode:'marked',grass:variant==='lit'?'static':variant,
      long:variant==='lit',contact:variant==='lit'?'feet':'base',fur:variant==='lit'?'flat':'off'};
    const samples=[];
    for(let n=0;n<160;n++){
      const start=performance.now();
      lab.render(n,opt);
      if(n>=40)samples.push(performance.now()-start);
    }
    samples.sort((a,b)=>a-b);
    lines.push(variant+' '+samples[59].toFixed(2)+' / '+samples[113].toFixed(2));
  }
  $('result').textContent='主线程提交 ms　中位 / P95\n'+lines.join('\n');paint();
};
function tick(now){
  if(playing){
    phase=(phase+Math.max(0,now-lastTime)*hz*Number($('speed').value)/1000)%(last+1);
    if(i!==Math.floor(phase)){i=Math.floor(phase);paint();}
  }
  lastTime=now;requestAnimationFrame(tick);
}
function showGuide(){
  document.querySelector('main').hidden=true;
  $('guide').hidden=false;
  const panels=$('guide').querySelectorAll('canvas');
  const base={...options(),kind:'dog',mode:'marked',view:'zoom',time:'dawn',two:false,
    marks:false,wind:false,local:false,grass:'off',fur:'off',contact:'off',long:false};
  const start=lab.render(53,base);
  for(const [j,panel] of panels.entries()){
    const step=j<2, sun=j>=4;
    const r=lab.render(sun?90:j===1?56:53,{...base,
      view:sun?'phone':'zoom',grass:j>=3?'static':'off',long:j===5,
      contact:sun?'feet':step?'off':'base'});
    // Undo the following camera so the ground mark stays in the same place.
    const x=sun?125:step?178+(start.x-r.x)*3.6:62;
    const y=sun?300:397,w=sun?240:200,h=w*.62;
    panel.width=800;panel.height=496;
    const g=panel.getContext('2d');
    g.scale(800/w,800/w);
    g.drawImage(canvas,x,y,w,h,0,0,w,h);
    if(step){
      const p=r.paws[1],ground=195+(p.anchor.x-r.x)*3.6-x;
      const sole=195+(p.candidate.x-r.x)*3.6-x;
      const bottom=422+(p.pixel[1]-80+12)*3.6-y;
      g.lineCap='round';
      for(const [color,width] of [['#fff9dd',4],['#ae2830',2]]){
        g.strokeStyle=color;g.lineWidth=width;g.beginPath();
        g.moveTo(ground,bottom+3);g.lineTo(ground,h-9);g.stroke();
      }
      g.fillStyle='#ae2830';g.beginPath();g.arc(ground,bottom+3,3,0,Math.PI*2);g.fill();
      if(j===1){
        g.beginPath();g.moveTo(ground+4,bottom+15);g.lineTo(sole,bottom+15);
        g.moveTo(sole-4,bottom+11);g.lineTo(sole,bottom+15);g.lineTo(sole-4,bottom+19);g.stroke();
      }
    }
  }
}
if(q.get('guide')==='1'||(location.protocol==='file:'&&!location.search)){
  playing=false;showGuide();
}else{
  paint();lastTime=performance.now();requestAnimationFrame(tick);
}
// Export a six-panel contact sheet without changing the replay's camera or history.
$('compare').onclick=()=>{
  seek(i);
  // Keep the selected gait and ground. Each panel can use that frame's annotated
  // paws even when the live view has disabled foot effects for this gait.
  const o={...options(),view:'phone',marks:false,
    contact:'base',long:false,fur:'off',grass:'static'};
  const print=document.createElement('canvas'),cell=document.createElement('canvas');
  print.width=1170;print.height=396;
  const ctx=print.getContext('2d'),probe=replay(cell);
  const shots=[['脚边暗',{grass:'off'}],['固定草',{}],['按脚压',{grass:'feet'}],
    ['只改毛色',{fur:'flat'}],['只加长影',{long:true}],['只换足影',{contact:'feet'}]];
  for(const [j,[name,delta]] of shots.entries()){
    probe.render(i,{...o,...delta});
    const x=j%3*390,y=Math.floor(j/3)*198;
    ctx.drawImage(cell,0,310,390,198,x,y,390,198);
    ctx.fillStyle='#203c34';ctx.fillRect(x,y,110,24);
    ctx.fillStyle='white';ctx.font='13px system-ui';ctx.fillText(name+'  #'+i,x+8,y+17);
  }
  download('paws-'+i+'.webp',print.toDataURL('image/webp',.98));
};
$('preview').onclick=()=>{
  seek(i);
  const print=document.createElement('canvas');
  print.width=720;print.height=405;
  const w=Math.min(canvas.width,720);
  print.getContext('2d').drawImage(canvas,(canvas.width-w)/2,(canvas.height-w*9/16)/2,
    w,w*9/16,0,0,720,405);
  download('paws-view-'+i+'.webp',print.toDataURL('image/webp',.95));
};
