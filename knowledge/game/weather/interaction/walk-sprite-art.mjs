import {width} from './footstep.mjs';

// Original 2D artwork. The upper-body atlas has eight directions (rows)
// and eight phases of a full left/right cycle (columns).
function paint(ctx){
  ctx.lineJoin=ctx.lineCap='round';
  const ink='#412e36';
  function fill(color,line=0,outline=ink){
    ctx.fillStyle=color;
    ctx.fill();
    if(line){ctx.lineWidth=line;ctx.strokeStyle=outline;ctx.stroke()}
  }
  function oval(x,y,w,h,color,line=0,angle=0){
    ctx.beginPath();
    ctx.ellipse(x,y,w,h,angle,0,Math.PI*2);
    fill(color,line);
  }
  function shape(path,color,line=0){
    const p=new Path2D(path);
    ctx.fillStyle=color;
    ctx.fill(p);
    if(line){ctx.lineWidth=line;ctx.strokeStyle=ink;ctx.stroke(p)}
  }
  function stroke(x,y,u,v,color,width){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  return {oval,shape,stroke,ink};
}

function explorer(ctx,row,frame){
  const {oval,shape,stroke,ink}=paint(ctx);
  const angle=row*Math.PI/4, side=Math.abs(Math.cos(angle));
  const back=Math.sin(angle)<-.5, profile=side>.95;
  const swing=Math.cos(frame*Math.PI/4);
  ctx.save();
  ctx.translate(128,0);
  if(Math.cos(angle)<-1e-6)ctx.scale(-1,1);

  function pack(){
    ctx.save();ctx.translate(-side*42,0);
    shape('M-38 183 Q-40 165 -17 164 L19 164 Q40 165 38 185 L36 223 Q36 236 20 237 L-19 237 Q-37 237 -37 222Z','#6b3a32',5);
    shape('M-34 180 L34 180 L33 203 Q6 219 -33 202Z','#b6653d',3);
    stroke(0,202,0,215,'#efb056',9);
    stroke(-32,175,32,175,ink,24);
    stroke(-32,174,32,174,'#ffe2a1',17);
    for(const x of [-21,21])stroke(x,166,x,182,'#915034',6);
    ctx.restore();
  }
  function arm(sign){
    const start=sign*39*(1-side*.73), end=start+sign*(9+side*24*swing);
    const y=219-6*sign*swing;
    stroke(start,183,end,y,ink,34);
    stroke(start,183,end,y,'#196266',26);
    oval(end,y+2,13,14,'#402c36',3);
    stroke(end-9,y-10,end+9,y-10,'#ffbd55',6);
  }
  if(!back)pack();
  arm(1);
  shape('M-33 168 Q-8 155 32 168 Q47 193 47 232 Q6 249 -46 232 Q-48 193 -33 168Z','#185963',5);
  shape('M-31 176 Q-23 165 32 173 L40 222 Q4 236 -40 222Z','#27888a');
  if(!back){
    const seam=side*32;
    stroke(seam,180,seam,231,'#114750',3);
    for(const y of [198,211,224])oval(seam+4,y,3,3,'#ffd875');
    for(const x of [-30,30])stroke(x,178,x-3,198,'#6d4031',7);
  }
  arm(-1);
  if(back)pack();
  shape('M-22 162 L-41 213 L-24 209 L-13 217 L-5 172Z','#da5b31',4);
  shape('M-51 158 Q1 137 51 157 L49 175 Q16 197 -50 175Z','#ffb32e',5);
  shape('M-46 163 Q0 179 45 161 Q21 188 -44 172Z','#ffdb62');

  // Ears, cheek tufts and the cream mask are separate silhouettes.
  ctx.translate(side*7,0);
  for(const sign of [-1,1]){
    ctx.save();ctx.scale(sign,1);
    ctx.translate(profile && sign===1?-24:0,0);
    shape('M25 56 Q46 23 74 12 Q82 40 74 92 L28 83Z','#db602b',5);
    shape('M48 42 L70 21 Q75 39 70 69Z','#643034');
    shape('M41 58 L65 36 L63 72Z','#ffb38a');
    ctx.restore();
  }
  shape('M-76 98 Q-80 42 -13 42 Q61 35 73 93 L88 112 L76 115 L85 130 L65 132 Q42 166 0 167 Q-49 166 -67 137 L-88 134 L-79 120 L-92 113Z','#bd4929',5);
  shape('M-73 101 Q-77 49 -10 46 Q55 40 70 99 L77 113 Q31 151 -70 124Z','#f17830');
  shape('M-49 67 Q-33 49 9 53 Q-16 55 -34 77Z','#ffa34c');
  if(!back){
    ctx.save();
    ctx.translate(side*22,0);
    if(profile){
      shape('M-44 114 Q-7 140 26 112 L64 111 Q77 126 49 139 Q23 162 -20 158 Q-48 150 -55 130 L-41 133Z','#fff0cc',3);
    }else{
      shape('M-75 114 Q-46 132 -17 117 Q-1 106 17 117 Q44 131 69 113 L65 128 L72 127 Q59 154 10 162 Q-41 166 -70 132 L-59 134Z','#fff0cc');
    }
    for(const sign of profile?[-1]:[-1,1]){
      const x=profile?14:sign*32;
      oval(x,103,7.5,11,ink);
      oval(x+1,99,2.6,3,'#fff4dc');
      oval(x-8,119,9,4,'#f5a075');
      stroke(x-6,84,x+3,82,'#69302b',4);
    }
    ctx.translate(profile?57:side*6,0);
    oval(0,120,10,7,ink);
    oval(-3,118,3,1.7,'#a8736b');
    if(!profile){
      stroke(0,126,0,131,ink,2.5);
      stroke(0,131,-6,134,ink,2.5);
      stroke(0,131,6,134,ink,2.5);
    }
    ctx.restore();
  }else{
    shape('M-73 124 Q-50 144 -20 132 L-23 143 Q7 139 15 129 Q33 144 65 126 Q38 165 -7 163 Q-58 154 -73 124Z','#ed8a41');
  }
  ctx.restore();
}

export function upperAtlas(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const ctx=canvas.getContext('2d');
  for(let row=0;row<8;row++)for(let frame=0;frame<8;frame++){
    ctx.save();
    ctx.translate(frame*256,row*256);
    explorer(ctx,row,frame);
    ctx.restore();
  }
  return canvas;
}

// Project the very same footprint outline used for snow onto the sprite.
const rim=[];
for(const side of [1,-1])for(let i=0;i<=40;i++){
  const x=side*(i/40-.5)*.30;
  rim.push([x,side*width(x)]);
}
export function bootOutline(angle){
  const c=Math.cos(angle),s=Math.sin(angle);
  const points=rim.map(([x,z])=>[x*c-z*s,x*s+z*c]);
  const front=Math.max(...points.map(p=>p[1]));
  return {points,front,c,s};
}

// Draw one leg on an independent card with its foremost sole point at y=258.
export function legFrame(ctx,x,y,boot,sin,near,lift){
  ctx.clearRect(0,0,320,260);
  ctx.save();ctx.translate(160,258);
  const {oval,stroke,ink}=paint(ctx);
  const {points,front,c,s}=boot;
  const base=-200*front*sin;
  const footX=-10*c, footY=base-10*s*sin-22;
  const kneeX=(x+footX)/2+c*(3+lift*64),kneeY=(y+footY)/2-2;
  const cloth=near?'#394d61':'#293749';
  for(const [w,color] of [[32,ink],[25,cloth]]){
    stroke(x,y,kneeX,kneeY,color,w);
    stroke(kneeX,kneeY,footX,footY,color,w);
  }
  const leather=near?'#c46634':'#95462c';
  function layer(h,color,w){
    ctx.beginPath();
    for(const [u,v] of points)ctx.lineTo(200*u,base+200*v*sin-h);
    ctx.closePath();
    ctx.fillStyle=color;ctx.fill();
    ctx.lineWidth=w;ctx.strokeStyle=ink;ctx.stroke();
  }
  layer(0,ink,3);
  layer(5,'#f8b95d',3);
  layer(11,leather,3);
  oval(footX,footY+4,15,14,leather,3);
  oval(17*c,base+17*s*sin-12,7,3,'#f29751');
  stroke(footX-10,footY-6,footX+10,footY-6,'#ffcd77',4);
  ctx.restore();
}
