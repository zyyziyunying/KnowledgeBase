import {animals,drawing,squash} from './paws.mjs';

export function paper(w,h) {
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  return canvas.getContext('2d');
}
export function oval(g,x,y,w,h,color,angle=0) {
  g.fillStyle=color; g.beginPath(); g.ellipse(x,y,w,h,angle,0,Math.PI*2); g.fill();
}
export function stroke(g,color,w,...points) {
  g.strokeStyle=color;g.lineWidth=w;g.lineCap='round';g.lineJoin='round';
  g.beginPath();g.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
  g.stroke();
}
function paintFrame(kind,angle,frame) {
  const g=paper(256,224);
  g.scale(2,2);g.translate(64,80);
  const cat=kind==='cat', a=animals[kind], theta=angle*Math.PI/180;
  const c=Math.cos(theta),s=Math.sin(theta),lie=frame===8;
  const coat=cat?'#45445a':'#dc8941', cream=cat?'#e9dad1':'#fff2cc', far=cat?'#28273e':'#995032';
  const ink='#292231',bob=[0,1,0,0,1,0,0,0][frame-1];
  const y=lie?-9:cat?-19+bob:-26+bob;
  const foot=drawing(kind,angle,frame);
  const tailX=-c*a.hip,tailY=y-s*a.hip*squash;
  g.save();g.translate(tailX,tailY);g.scale(c<0?-1:1,1);
  g.beginPath();g.moveTo(0,0);
  if(cat)g.bezierCurveTo(-26,5,-8,-39,-27,-33+bob*4);
  else g.bezierCurveTo(-21,0,-19,-25,-10,-18+bob*4);
  g.lineCap='round';g.lineWidth=cat?6:10;g.strokeStyle=coat;g.stroke();
  if(cat)oval(g,-27,-33+bob*4,3.6,3.6,cream);
  g.restore();
  for(const p of [...foot].sort((a,b)=>a.z-b.z)) {
    const j=foot.indexOf(p),front=j<2;
    const side=(j%2?1:-1)*a.width;
    const rootX=(front?1:-1)*a.hip*c-side*s;
    const rootY=y+((front?1:-1)*a.hip*s+side*c)*squash;
    const color=p.z<-.5?far:coat;
    const bend=(front?-1:1)*c*(p.lift?6:3);
    const w=cat?5.8:8;
    stroke(g,color,w,rootX,rootY, (rootX+p.x)/2+bend,(rootY+p.y)/2-1,p.x,p.y-w*.5);
    oval(g,p.x,p.y-w*.37,w*.62,w*.37,p.z<-.5?far:cream);
  }
  const h=cat?10:14;
  stroke(g,coat,h*2,tailX,tailY,c*a.hip,y+s*a.hip*squash);
  oval(g,tailX,tailY,cat?11:14,h+.6,coat);
  oval(g,c*a.hip,y+s*a.hip*squash,cat?11:14,h+1,cream);
  stroke(g,cat?'#db7e52':'#33867e',5,c*(a.hip-4)-s*9,y+s*a.hip*squash-11,
    c*(a.hip-2)+s*10,y+s*a.hip*squash+6);
  const hx=c*(a.hip+6),hy=y+s*(a.hip+6)*squash-(lie?3:cat?7:11);
  g.translate(hx,hy);
  const r=cat?12:16;
  if(cat)for(const sign of [-1,1]) {
    g.save();g.scale(sign,1);
    g.fillStyle=coat;g.beginPath();g.moveTo(1,-8);g.lineTo(11,-18);g.lineTo(13,0);g.fill();
    stroke(g,'#d99385',2,7,-9,10,-13,10,-8);g.restore();
  }
  oval(g,0,0,r+1,r,coat);
  const side=Math.sign(c);
  if(!cat)for(const sign of [-1,1]) {
    if(Math.abs(c)>.8&&sign===side)continue;
    oval(g,sign*13,-2,6,13,far,-sign*.28);
  }
  const face=c*r*.57;
  oval(g,face,5,cat?7:10,cat?5:7,cream);
  for(const sign of [-1,1]) {
    if(Math.abs(c)>.8&&sign===side)continue;
    const ex=face+sign*(s*5+1.5);
    oval(g,ex,-2,cat?2.6:2.1,2.9,cat?'#f8d582':ink);
    if(cat)oval(g,ex,-2,1,2.4,ink);
    oval(g,ex+.5,-3,.8,.8,'white');
  }
  oval(g,face+c*3,3,cat?2:3,cat?1.4:2,cat?'#bf716f':ink);
  if(cat)for(const sign of [-1,1])for(const delta of [-1,1])
    stroke(g,cream,.7,face+4*sign,6,face+15*sign,6+delta*2);
  return g.canvas;
}
// All frames are flattened at load. Runtime receives a single bitmap for the entire animal.
export function atlas(kind) {
  const sheet=paper(256*8,224*5);
  for(let j=0;j<5;j++)for(let k=0;k<8;k++)
    sheet.drawImage(paintFrame(kind,j*45,k+1),k*256,j*224);
  return sheet.canvas;
}
