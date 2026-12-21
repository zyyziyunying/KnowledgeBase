// Draw in centimetres. SVG's y-axis points down, so angles and y are negated.
const $ = id => document.getElementById(id);
const svg = $('stage'), selectors = [$('plan'),$('set'),$('mode')];
let pack, run, home, drag, startTime, last, debt, playing=false, feedback='', cane;
const palette = {wood:'#ba7550',dark:'#694835',light:'#e9b477'};
function rect(x,y,w,h,r,c,edge='none',lw=2){
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${edge}" stroke-width="${lw}"/>`;
}
function circle(x,y,r,c,stroke='none'){
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${stroke}" stroke-width="3"/>`;
}
const group=(x,y,a,body)=>`<g transform="translate(${x} ${y}) rotate(${a})">${body}</g>`;
function roomArt(){
  const [l,b,r,t]=pack.room.limit.map(x=>x*100), w=r-l,h=t-b;
  const [x,y,u,v]=pack.room.entry.map(n=>n*100);
  const floor=cane?'#e2c69d':'#edc794';
  svg.setAttribute('viewBox',`${l-44} ${-t-44} ${w+88} ${h+88}`);
  let s=`<defs>
    <pattern id="tiles" patternUnits="userSpaceOnUse" width="200" height="76">
    ${rect(0,0,200,76,0,floor)}${rect(0,0,200,38,0,'#ffffff12')}
    <path d="M0 0H200 M0 38H200 M0 0V38 M98 38V76" stroke="#ac785b" stroke-opacity=".32" stroke-width="2"/>
    <path d="M8 8h112 M133 21h49 M54 62h29 M102 49h55" stroke="#fff5cd" opacity=".45" stroke-width="2"/></pattern>
    <filter id="shade" x="-50%" y="-50%" width="210%" height="220%"><feDropShadow dx="3" dy="7" stdDeviation="4" flood-color="#5d371d" flood-opacity=".32"/></filter>
    </defs>`;
  s+=rect(l-14,-t-7,w+28,h+32,12,'#725a49')+rect(l-14,-t-14,w+28,h+28,12,'#fff8de','#a98461')
    +rect(l,-t,w,h,3,'url(#tiles)','#a98461')+rect(x,-v-15,u-x,v-y+15,0,'#b89774')
    +`<path d="M${x} ${-y}h${u-x}" stroke="#fff9de" stroke-width="4" stroke-dasharray="9 6"/>`
    +`<text x="${(x+u)/2}" y="${-(v+y)/2}" font-size="17" text-anchor="middle" fill="#483c30">入口</text>`;
  const rug=cane?'#88a6a0':'#b76b51';
  s+=group(0,0,$('plan').value==='reading'?90:0,
    rect(-162,-110,324,220,28,rug)+rect(-152,-100,304,200,22,'none','#ffefca',3)
    +Array.from({length:7},(_,i)=>group((i-3)*39,0,45,rect(-11,-11,22,22,2,'none','#fff1d166'))).join(''));
  svg.innerHTML=s+'<g id="pieces"></g><g id="markers"></g><g id="person"></g>';
}
function furniture(f){
  const {wood,dark,light}=palette;
  const {w:width,d:depth,name}=pack.room.spec[f.id],w=width*100,h=depth*100;
  const x=-w/2,y=-h/2;
  let s=rect(x,y,w,h,9,cane?'#c49254':wood,dark,2);
  if(f.id==='sofa'){
    const fabric=cane?'#3f7f77':'#4e7364',pillow=cane?'#90bc99':'#96ad80';
    s+=rect(x+3,y+3,w-6,h-6,16,fabric)+rect(x+12,y+22,w-24,h-28,10,pillow);
    const n=cane?1:3;
    for(let i=0;i<n;i++)s+=rect(x+17+i*(w-34)/n,y+8,(w-34)/n-2,h*.35,10,'#b9cd99',fabric);
    for(const side of [-1,1])s+=rect(side*(w/2-9)-8,y+14,16,h-20,7,fabric,dark);
    s+=group(x+35,y+h*.53,-14,rect(-15,-15,30,30,6,'#f4be64','#d49847')+circle(0,0,3,'#fff3c6'));
  }else if(f.id==='table'){
    s+=rect(x+5,y+5,w-10,h-10,7,cane?'#edbc79':'#e6a866',dark);
    s+=rect(x+13,-17,32,36,4,'#f4e3bd')+rect(x+15,-16,28,28,3,'#578585')+rect(x+17,-11,15,3,1,'#ffebba');
    s+=circle(-x-29,5,16,'#fff0d8')+circle(-x-29,5,10,'#a3623e','#f9e7bd');
    if(cane)s+=rect(x-2,y+9,6,h-18,2,dark)+rect(-x-4,y+9,6,h-18,2,dark);
  }else if(f.id==='shelf'||f.id==='front'){
    const colors=['#b75543','#58766b','#eed396','#deb266','#eee2c5','#638e94'];
    s+=rect(x+5,y+5,w-10,h-10,4,dark);
    for(let i=0;i<Math.floor((w-14)/10);i++)s+=rect(x+8+i*10,y+9+i%3*2,9,h-18,2,colors[i%6]);
    s+=rect(x+3,-y-7,w-6,6,2,light);
  }else if(f.id==='plant'){
    s=circle(0,0,w*.39,'#a25332','#ffe8b6');
    for(let i=0;i<9;i++)s+=group(0,0,i*40,`<ellipse cx="0" cy="${-w*.23}" rx="${w*.105}" ry="${w*.24}" fill="${['#6c904d','#447852','#93ac5b'][i%3]}"/>`);
    s+=circle(0,0,9,'#bcce80');
  }else{
    s=circle(0,0,w*.49,'#f3cf7e',dark)+circle(0,0,w*.36,'#fff2be')+circle(0,0,w*.17,home.lit?'white':'#c69e58');
  }
  return `<g data-id="${f.id}" filter="url(#shade)"><title>${name}</title>${group(f.x*100,-f.y*100,-f.q*90,s)}</g>`;
}
function actor(){
  const p=home.person, stride=Math.sin(p.travel*9)*p.weight*9;
  $('person').innerHTML=group(p.x*100,-p.y*100,-p.heading*180/Math.PI,
    circle(0,5,29,'#53342244')+circle(-11,16+stride+p.sit*9,8,'#4c3833')+circle(11,16-stride+p.sit*9,8,'#4c3833')+
    rect(-25,-8,50,29,13,'#d85c43','#87382d')+circle(-23,10,6,'#ffcf97')+circle(23,10,6,'#ffcf97')+
    circle(0,-5,23,'#533f35','#44342a')+circle(0,1,18,'#ffcd95')+
    rect(-20,-21,40,21,10,'#483730')+circle(-7,6,2.5,'#38291e')+circle(7,6,2.5,'#38291e'));
}
function paint(){
  const layout={...home.layout};
  if(drag?.moving)layout[drag.next.id]=drag.next;
  $('pieces').innerHTML=Object.values(layout).map(furniture).join('');
  let marks='';
  if(drag?.moving){
    const [l,b,r,t]=pack.room.rect(drag.next);
    marks+=rect(l*100,-t*100,(r-l)*100,(t-b)*100,8,'none',home.check(drag.next)?'#b23326':'#185c49',5);
  }
  if(run && $('mode').value==='guide' && home.action==='sofa' && home.phase==='blocked'){
    const nav=pack.room.navigation(layout);
    for(const p of pack.room.affordances(layout.sofa)){
      const ok=nav.plan(home.person,[p]);
      marks+=group(100*p.x,-100*p.y,0,circle(0,0,15,ok?'#267b56':'#aa3526','#fff')+
        `<path d="${ok?'M-7 0l5 5 9-11':'M-6 -6L6 6M6 -6L-6 6'}" stroke="white" fill="none" stroke-width="3"/>`);
    }
  }
  $('markers').setAttribute('pointer-events','none');
  $('markers').innerHTML=marks;
  actor();
}
function notice(title,body,ok=false){
  $('title').textContent=title;
  $('text').textContent=body;
  $('notice').toggleAttribute('data-ok',ok);
}
function update(){
  $('undo').disabled=!home.history.length;
  for(const button of $('verbs').children)button.classList.toggle('current',button.dataset.id===home.action);
  if(feedback)notice('操作未生效',feedback);
  else if(home.phase==='blocked'){
    const hint=$('mode').value==='guide'&&home.action==='sofa';
    notice('暂时走不到',hint?'叉号是坐下前需要站的位置。给其中一处让路，小人会再试。':'小人正在等待。');
  }else notice(home.action?pack.room.spec[home.action].verb:'休息中',home.message,true);
}
function prepare(){
  pack=RoomCheck.compile(RoomCheck.source($('plan').value,$('set').value));
  home=RoomCheck.start(pack);
  cane=$('set').value==='cane';
  run=null;drag=null;feedback='';
  $('task').textContent='请让小人坐到'+pack.room.spec.sofa.name+'上，尽量保留现在的布置。';
  $('state').textContent='准备就绪';
  $('time').textContent='01:00';
  $('curtain').hidden=false;
  for(const id of ['report','controls','end','reset'])$(id).hidden=true;
  $('log').value='';
  $('report').querySelector('details').open=false;
  $('verbs').replaceChildren();
  for(const [id,f] of Object.entries(pack.room.spec)){
    const b=document.createElement('button');
    b.textContent=f.verb;b.dataset.id=id;b.onclick=()=>act('使用',id,'按钮');
    $('verbs').append(b);
  }
  notice('限时 60 秒','开始后独立完成任务。计时结束或小人坐稳时，会显示本轮记录。',true);
  roomArt();paint();
}
const elapsed=()=>Math.round(performance.now()-startTime);
function finish(result){
  playing=false;drag=null;paint();
  $('state').textContent='本轮已结束';
  $('controls').hidden=$('end').hidden=true;
  $('report').hidden=$('reset').hidden=false;
  const seconds=(result.ms/1000).toFixed(1);
  $('time').textContent=seconds+' 秒';
  notice(result.reason==='坐稳'?'小人坐稳了':result.reason,'可展开查看记录，准备下一轮前请保存需要的记录。',result.reason==='坐稳');
  const first=result.events[0];
  const name=first?.kind==='使用'?pack.room.spec[first.value].name:first?.kind==='搬动'?pack.room.spec[first.value.id].name:'';
  $('summary').textContent='首次操作为'+(result.first??'无')+name+(first?.error?'（未生效）':'')+'。'+
    (result.firstMove===null?'未改变摆放。':'首次改变摆放在 '+(result.firstMove/1000).toFixed(1)+' 秒。')+
    '最终有 '+result.changes.length+' 件家具与开局位置不同。';
  $('log').value=JSON.stringify(result,null,2);
}
function act(kind,value,via='场景'){
  if(!playing)return;
  const ms=elapsed();
  const result=run.check(ms);
  if(result)return finish(result);
  feedback=run.act(ms,kind,value,via);
  paint();update();
}
function frame(now){
  if(!playing)return;
  const ms=elapsed(),prev=home.phase;
  if(ms>=60000)return finish(run.check(ms));
  const seconds=Math.ceil((60000-ms)/1000);
  $('time').textContent=seconds===60?'01:00':'00:'+String(seconds).padStart(2,'0');
  debt+=Math.min(.25,Math.max(0,(now-last)/1000));last=now;
  while(!drag&&debt>=1/60){home.tick(1/60);debt-=1/60}
  if(drag)debt=0;
  const result=run.check(ms);
  if(result)return finish(result);
  if(home.phase!==prev){feedback='';update();paint()}
  if(!drag)actor();
  requestAnimationFrame(frame);
}
function ground(e){
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return {x:p.x/100,y:-p.y/100};
}
svg.onpointerdown=e=>{
  if(!playing||drag||e.button!==0)return;
  const id=e.target.closest('[data-id]')?.dataset.id;
  drag={pointer:e.pointerId,id,from:ground(e),x:e.clientX,y:e.clientY};
  svg.setPointerCapture(e.pointerId);
};
function preview(e){
  if(!drag||!drag.id||e.pointerId!==drag.pointer)return;
  if(!drag.moving&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
  const p=ground(e),f=home.layout[drag.id];
  const snap=n=>Math.round(20*n)/20;
  drag.moving=true;
  drag.next={...f,x:f.x+snap(p.x-drag.from.x),y:f.y+snap(p.y-drag.from.y)};
  paint();
}
svg.onpointermove=preview;
svg.onpointerup=e=>{
  if(!playing||!drag||drag.pointer!==e.pointerId)return;
  preview(e);
  const d=drag;drag=null;
  if(d.moving)act('搬动',d.next);
  else if(d.id)act('使用',d.id);
  else act('点地');
};
svg.onpointercancel=svg.onlostpointercapture=e=>{if(drag?.pointer===e.pointerId){drag=null;paint()}};
$('begin').onclick=()=>{
  run=RoomCheck.session(pack,$('mode').value==='guide');
  home=run.home;
  selectors.forEach(el=>el.disabled=true);
  $('curtain').hidden=true;
  $('controls').hidden=$('end').hidden=false;
  $('state').textContent='剩余时间';
  playing=true;
  update();paint();
  startTime=last=performance.now();debt=0;
  requestAnimationFrame(frame);
};
$('end').onclick=()=>finish(run.check(elapsed())||run.finish(elapsed(),'提前结束'));
$('undo').onclick=()=>act('撤销',undefined,'按钮');
$('reset').onclick=()=>{selectors.forEach(el=>el.disabled=false);prepare()};
$('download').onclick=()=>{
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([$('log').value],{type:'application/json'}));
  link.download='room-trial.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),500);
};
selectors.forEach(el=>el.onchange=prepare);
prepare();
