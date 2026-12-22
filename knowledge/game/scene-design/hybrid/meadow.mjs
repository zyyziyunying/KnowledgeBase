import {squash,stone,pathY,light,elevation,roots,trace,update,presses} from './paws.mjs';
import {atlas,oval,stroke,paper} from './whole-art.mjs';

const sheets={dog:atlas('dog'),cat:atlas('cat')};
const blades=roots();
const tint=paper(256,224);
const palettes=['#688f40','#9dbb54','#799a3c','#b5c656'];
function shadow(g,x,y,w,h,alpha,blur) {
  g.save();g.translate(x,y);g.scale(w,h);
  const ink=g.createRadialGradient(0,0,0,0,0,1);
  ink.addColorStop(0,'rgba(36,38,51,'+alpha+')');
  ink.addColorStop(Math.max(.06,.88-blur*.11),'rgba(36,38,51,'+alpha*.82+')');
  ink.addColorStop(1,'rgba(36,38,51,0)');
  oval(g,0,0,1,1,ink);g.restore();
}
function cast(g,x,y,l,size,scale=1) {
  const dx=l.sun*scale,dy=8*scale;
  g.save();g.translate(x+dx*.5,y+dy*.5);g.rotate(Math.atan2(dy,dx));
  shadow(g,0,0,Math.hypot(dx,dy)*.5+size+l.soft,size+l.soft,l.alpha,l.soft);
  g.restore();
}
function garden(g,o) {
  let seed=17;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const l=light(o.time,100),snow=o.time==='snow';
  g.fillStyle=snow?'#dfebef':'#acbf69';g.fillRect(-550,-520,1100,1040);
  for(let i=0;i<3200;i++){
    const x=rand()*960-480,y=rand()*920-460;
    oval(g,x,y,1+rand()*8,1+rand()*3,i%2?'#fffbce24':'#51704416');
  }
  for(let i=-8;i<10;i++) {
    if(i===0) continue;
    const y=pathY(i);
    g.fillStyle='#786853';g.beginPath();g.roundRect(3,y+3,54,40,11);g.fill();
    g.fillStyle=snow?'#c0c8d6':'#d9caac';g.beginPath();g.roundRect(3,y,54,40,11);g.fill();
    stroke(g,'#f2e4ca',2,14,y+2,45,y+2);
  }
  const {x,z,w,d}=stone;
  g.fillStyle='#877662';g.fillRect(x,z*squash,w,d*squash);
  const top=z*squash-elevation(5,0,o.local);
  g.fillStyle=snow?'#bfc2d3':'#dbceb3';g.fillRect(x,top,w,d*squash);
  stroke(g,'#f6e9ca',1,1,top+1,58,top+1);
  for(let i=0;i<20;i++)oval(g,4+52*rand(),top+4+32*rand(),2,.8,'#96795140');
  for(const y of [-256,228]) {
    for(let x=-520;x<=520;x+=24) {
      stroke(g,'#745545',16,x,y,x,y-45);stroke(g,'#e2b276',15,x,y-3,x,y-48);
    }
    for(const top of [12,36])stroke(g,'#bb855e',7,-520,y-top,520,y-top);
    for(let i=0;i<220;i++){
      const x=rand()*1000-500,yy=y+rand()*45-5;
      oval(g,x,yy,12+rand()*19,18,['#467e56','#558855','#719e55','#89ae53'][i%4]);
      oval(g,x+5,yy-14,3,3,i%2?'#fff2c5':'#fcab73');
    }
  }
  for(let i=0;i<180;i++) {
    const x=rand()*920-460,y=rand()*392-180;
    if((x>-185&&x<185&&y>-82&&y<70)||Math.abs(x-30)<44)continue;
    stroke(g,'#658938',2,x-3,y-4,x,y,x+3,y-6);
    if(i%3)oval(g,x+3,y-7,3,2,i%2?'#fff3bd':'#f79c71');
  }
  // Shadow visibility along the lateral path is also sampled by the coat.
  shadow(g,-78,0,51,57,.34,7);
  for(const [x,y] of [[-146,-82],[184,-146],[-263,132],[275,150]]) {
    cast(g,x,y,l,35,2);
    stroke(g,'#674333',20,x,y,x-3,y-72);stroke(g,'#aa6641',8,x-4,y-6,x-8,y-80);
    for(let j=0;j<46;j++) {
      const dx=rand()*84-42,dy=rand()*53-26;
      oval(g,x+dx,y-89+dy,23,23,dy>9?'#417653':j%2?'#699947':'#88ac50');
      if(j%5===0)oval(g,x+dx,y-85+dy,5,5,'#ee9156');
    }
  }
  const bx=103,by=-72;
  for(const dx of [-31,31]){
    cast(g,bx+dx,by,l,5);
    stroke(g,'#624436',6,bx+dx,by,bx+dx,by-46);
  }
  for(const dy of [-43,-32,-21,-13]){
    stroke(g,'#794632',10,bx-40,by+dy,bx+40,by+dy);
    stroke(g,'#db9355',7,bx-40,by+dy-2,bx+40,by+dy-2);
  }
  g.globalAlpha=l.mix;g.fillStyle=l.tint;g.fillRect(-550,-520,1100,1040);g.globalAlpha=1;
}
function surfaceY({x,z},local) {
  return z*squash-elevation(x,z,local);
}
function shadows(g,row,o) {
  const {x,frame,kind}=row, l=light(o.time,x);
  const y=surfaceY(row,o.local);
  if(o.long)cast(g,x,y,l,kind==='cat'?10:14,frame===8?.35:1);
  if(o.contact==='base'||o.contact==='double'||(o.contact==='feet'&&!row.paws.some(p=>p.anchor)))
    shadow(g,x,y+2,frame===8?30:25,7,.32,6);
  if(o.contact==='feet'||o.contact==='double')for(const p of row.paws)if(p.anchor) {
    shadow(g,p.anchor.x,surfaceY(p.anchor,o.local),5.8,2.8,.58,5);
  }
}
function sprite(g,row,o) {
  const {x,frame,angle,kind}=row, l=light(o.time,x);
  const y=surfaceY(row,o.local);
  const a=tint;
  a.clearRect(0,0,256,224);
  a.drawImage(sheets[kind],(frame-1)*256,angle/45*224,256,224,0,0,256,224);
  if(o.fur!=='off'){
    a.globalCompositeOperation='source-atop';
    a.fillStyle=l.tint;a.globalAlpha=l.mix;
    a.fillRect(0,0,256,224);
    a.fillStyle='#202c50';a.globalAlpha=l.shade*.32;a.fillRect(0,0,256,224);
    if(o.fur==='ramp'){
      const ramp=a.createLinearGradient(50,60,206,60);
      ramp.addColorStop(l.sun>0?0:1,'#ffe39a');ramp.addColorStop(l.sun>0?1:0,'#2a2243');
      a.globalAlpha=l.alpha*.68;a.fillStyle=ramp;a.fillRect(0,0,256,224);
    }
    a.globalAlpha=1;a.globalCompositeOperation='source-over';
  }
  g.drawImage(a.canvas,x-64,y-80,128,112);
}
export function bladeTip(b,pressure,t,wind) {
  const gust=wind?Math.sin(t*4-b.x*.023+b.z*.016)*2.8:0;
  return [b.x+b.lean+gust*(1-pressure)+pressure*7,b.z*squash-b.h*(1-.85*pressure)];
}
function blade(g,b,pressure,t,wind,snow) {
  const [x,y]=bladeTip(b,pressure,t,wind);
  g.fillStyle=snow?'#899f96':palettes[b.color];
  g.beginPath();g.moveTo(b.x-1.25,b.z*squash);g.lineTo(x,y);
  g.lineTo(b.x+1.25,b.z*squash);g.fill();
}
export function replay(canvas){
  const g=canvas.getContext('2d');
  const state=new Float32Array(blades.length);
  let scene,sceneKey,pathKey,main,second,sim=-1;
  function render(i,o){
    const key=[o.kind,o.mode,o.two,o.grass].join();
    const bg=[o.view,o.time,o.local].join();
    const scale=o.view==='phone'?1:o.view==='wide'?1.6:3.6;
    if(key!==pathKey){
      main=trace(o.kind,o.mode);
      second=trace(o.kind==='dog'?'cat':'dog',o.mode);
      pathKey=key;sim=-1;
    }
    if(bg!==sceneKey){
      canvas.width=o.view==='wide'?1440:390;canvas.height=o.view==='wide'?900:844;
      scene=paper(canvas.width+80,canvas.height);
      scene.translate(scene.canvas.width/2,canvas.height/2);scene.scale(scale,scale);
      garden(scene,o);sceneKey=bg;
    }
    const actors=n=>o.two&&n>=60?[main[n],second[n-60]]:[main[n]];
    if(i<sim)sim=-1;
    if(sim<0)state.fill(0);
    if(o.grass==='feet'||o.grass==='body')while(sim<i){
      const points=actors(++sim).flatMap(r=>presses(r,o.grass));
      update(blades,state,points);
    }
    const row=main[i],tx=o.view==='zoom'?row.x:row.pan,ty=o.view==='zoom'?row.z*squash-12:0;
    g.save();
    if(o.view==='zoom'){
      g.translate(195-tx*scale,422-ty*scale);g.scale(scale,scale);garden(g,o);
    }else{
      g.drawImage(scene.canvas,-40-tx*scale,0);
      g.translate(canvas.width/2-tx*scale,canvas.height/2);g.scale(scale,scale);
    }
    for(const pet of actors(i))shadows(g,pet,o);
    let n=0;
    const drawTo=depth=>{
      if(o.grass==='off')return;
      while(n<blades.length&&blades[n].z<=depth){
        blade(g,blades[n],state[n],row.t,o.wind,o.time==='snow');n++;
      }
    };
    for(const pet of actors(i).sort((a,b)=>a.z-b.z)){
      drawTo(pet.z);sprite(g,pet,o);
    }
    drawTo(Infinity);
    if(o.marks)for(const p of row.paws) {
      if(p.anchor)oval(g,p.anchor.x,surfaceY(p.anchor,o.local),2,2,'#ff2654');
      if(p.pixel)oval(g,row.x+p.pixel[0]-64,surfaceY(row,o.local)+p.pixel[1]-80,1,1,'#24ecff');
    }
    g.restore();
    return row;
  }
  return {render,sheets};
}
