// Metres, Y up, +Z towards the camera. Cells own paint, vertices own height.
export const W=40, H=24, pitch=.25, lane=.375;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function mapData(){
  const map={version:1, height:[], cells:[]};
  for(let j=0;j<=H;j++) for(let i=0;i<=W;i++){
    const x=i*pitch-5, z=j*pitch-3;
    map.height.push(Math.round(1000*(
      .32*clamp((-x-1)/2,0,1)+.13*Math.max(0,z-1.25)*(1+Math.sin(1.7*x))
    )));
    if(i<W && j<H) map.cells.push({soil:Math.abs(z+.125-lane)<.39,grass:Math.abs(z+.125-lane)>.23,
      zone:false,block:false});
  }
  return map;
}
export function decode(raw){
  const m=JSON.parse(raw);
  if(m?.version!==1 || !Array.isArray(m.height) || m.height.length!==(W+1)*(H+1) ||
    !m.height.every(h=>Number.isInteger(h)&&h>=-200&&h<=900) ||
    !Array.isArray(m.cells) || m.cells.length!==W*H ||
    !m.cells.every(c=>['soil','grass','block','zone'].every(k=>typeof c?.[k]==='boolean')))
    throw Error('需要 v1 地图，检查格数、布尔层和高度范围');
  return m;
}
export function cell(x,z){
  return clamp(Math.floor((z+3)/pitch),0,H-1)*W+clamp(Math.floor((x+5)/pitch),0,W-1);
}
export function corners(m,i,j){
  const a=j*(W+1)+i;
  return [a,a+1,a+W+1,a+W+2].map(k=>m.height[k]/1000);
}
export function ground(m,x,z){
  const k=cell(x,z), i=k%W,j=Math.floor(k/W),u=(x+5)/pitch-i,v=(z+3)/pitch-j;
  const [a,b,c,d]=corners(m,i,j), first=u+v<=1;
  const dx=(first?b-a:d-c)/pitch, dz=(first?c-a:d-b)/pitch;
  const length=Math.hypot(dx,1,dz);
  return {y:first?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v),
    normal:[-dx/length,1/length,-dz/length],slope:Math.acos(1/length)*180/Math.PI,
    layer:'earth',k};
}
// Boxes with walkable tops. A raised shelf has no walk connection to the path.
export const slabs=[
  [-.75,-.375,.12],[-.375,0,.24],[0,1.875,.36],[1.875,2.25,.24],[2.25,2.625,.12]
].map(([a,b,y])=>({a,b,y,z:lane,width:1.75,layer:'stone'}))
  .concat({a:-1,b:1,y:1.08,z:-1.65,width:.85,layer:'deck'});
export function support(m,x,z,layer='route'){
  if(!(Math.abs(x)<=5&&Math.abs(z)<=3))return null;
  const g=ground(m,x,z);
  const top=slabs.find(s=>x>=s.a&&x<s.b&&Math.abs(z-s.z)<s.width/2);
  if(layer==='earth'||(!top&&layer==='route')||(layer==='route'&&top.layer==='deck'))return g;
  if(!top || (layer!=='route'&&layer!==top.layer))return null;
  return {...g,y:top.y,layer:top.layer,normal:[0,1,0],slope:0};
}
export function paint(m,x,z,tool,radius){
  const raise=tool==='up'||tool==='down';
  for(let j=0;j<H+Number(raise);j++)for(let i=0;i<W+Number(raise);i++){
    const a=(i+(raise?0:.5))*pitch-5,b=(j+(raise?0:.5))*pitch-3;
    const d=Math.hypot(x-a,z-b);
    if(d>radius)continue;
    if(raise){
      // Keep a flat seam and avoid burying fixed steps.
      if(a>=-1&&a<=2.875&&b>=-.75&&b<=1.5)continue;
      const n=j*(W+1)+i;
      m.height[n]=clamp(m.height[n]+Math.round((tool==='up'?80:-80)*(1-d/radius)),-200,900);
    }else{
      const c=m.cells[j*W+i];
      if(tool==='erase') Object.assign(c,{soil:false,grass:false,block:false,zone:false});
      else if(tool==='soil') Object.assign(c,{soil:true,grass:false});
      else c[tool]=true;
    }
  }
}
export function limit(m){
  // Only cells intersecting the swept footprint from the starting centre (-4 m).
  for(let i=0;i<W;i++){
    const left=i*pitch-5;
    if(left+pitch<=-4-.66)continue;
    for(let j=12;j<=14;j++)
      if(m.cells[j*W+i].block)return Math.max(-4,left-.66);
  }
  return 4;
}
export function pose(m,x,stride=.58,split=true,reverse=false){
  const cycles=Math.round((x+5)/stride*1e10)/1e10;
  const feet=[[-1,-1], [1,-1], [-1,1], [1,1]].map(([front,side],index)=>{
    const z=lane+side*.135, root=x+front*.34;
    const offset=(reverse?index:[0,3,2,1][index])*.25;
    const cycle=Math.floor(cycles+offset),p=cycles+offset-cycle;
    const stance=p<.75;
    // Derive both anchors from the cycle number. A tiny drift at a riser
    // would otherwise flip the support height by a full step.
    const anchor=n=>Math.round((-5+front*.34+(n+.375-offset)*stride)*1e6)/1e6;
    const start=anchor(cycle),end=anchor(cycle+1);
    const t=stance?0:(p-.75)*4, blend=t*t*(3-2*t);
    const fx=split?start+blend*(end-start):root;
    const contact=support(m,fx,z);
    let y=split?contact.y:support(m,x,lane).y;
    if(split&&!stance){
      const prev=support(m,start,z),next=support(m,end,z);
      y=Math.max(contact.y,prev.y*(1-blend)+next.y*blend)+.145*Math.sin(Math.PI*t);
    }
    return {x:fx,z,y,root,front,side,stance,contact,load:0};
  });
  // A kinematic weight heuristic, normalised over planted paws only.
  const sum=feet.reduce((s,f)=>s+(f.stance?(f.front>0?1.2:1):0),0);
  for(const f of feet) if(f.stance)f.load=(f.front>0?1.2:1)/sum;
  const levels=[-1,1].map(sign=>feet.filter(f=>f.front===sign)
    .reduce((s,f)=>s+(f.stance?f.contact.y:support(m,f.root,f.z).y)*.5,0));
  const tilt=split?clamp(Math.atan2(levels[1]-levels[0],.68),-.37,.37):0;
  const y=.48+(split?(levels[0]+levels[1])/2:support(m,x,lane).y);
  const result={x,y,tilt,feet},weights=balance(result);
  if(weights&&Math.min(...weights)>=-1e-8){
    feet.filter(f=>f.stance).forEach((f,i)=>f.load=Math.max(0,weights[i]));
  }
  return result;
}
export function pressure(value,root,feet,dt,recovery){
  let target=0;
  for(const f of feet)if(f.stance&&root.layer===f.contact.layer)
    target=Math.max(target,Math.max(0,1-Math.hypot(f.x-root.x,f.z-root.z)/.36)*Math.min(1,4*f.load));
  return target+(value-target)*Math.exp(-dt/(target>value ? .045 : recovery));
}
export function rng(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
export function roots(m,density){
  const random=rng(71), result=[];
  for(let i=0;i<2500;i++){
    const x=random()*9.94-4.97,z=random()*5.94-2.97,size=.12+.25*random(),chance=random();
    const s=support(m,x,z);
    if(s.layer==='earth'&&m.cells[s.k].grass&&s.slope<38&&chance<density)
      result.push({x,z,y:s.y,layer:s.layer,size,bend:0});
  }
  return result;
}

// Static feasibility diagnostic. Assumes vertical point reactions, no inertia.
export function balance(p){
  const [a,b,c]=p.feet.filter(f=>f.stance);
  const det=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
  if(Math.abs(det)<1e-8)return null;
  const u=((b.z-c.z)*(p.x-c.x)+(c.x-b.x)*(lane-c.z))/det;
  const v=((c.z-a.z)*(p.x-c.x)+(a.x-c.x)*(lane-c.z))/det;
  return [u,v,1-u-v];
}
