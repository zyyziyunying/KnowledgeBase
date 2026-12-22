// Hand-authored six drawings. LF/RF/LH/RH are anatomical. Distances in ground units.
export const feet = ['LF','RF','LH','RH'];
export const animals = {
  dog: {stride:36, hip:16, width:7, poses:[
    [[1,6],[-2,0],[10,0],[-8,0]],
    [[10,0],[-8,0],[4,0],[-11,4]],
    [[4,0],[-11,5],[-2,0],[1,7]],
    [[-2,0],[1,6],[-8,0],[10,0]],
    [[-8,0],[10,0],[-11,4],[4,0]],
    [[-11,5],[4,0],[1,7],[-2,0]]
  ]},
  cat: {stride:30, hip:19, width:5, poses:[
    [[2,5],[-2,0],[8,0],[-7,0]],
    [[8,0],[-7,0],[3,0],[-9,3]],
    [[3,0],[-9,4],[-2,0],[2,5]],
    [[-2,0],[2,5],[-7,0],[8,0]],
    [[-7,0],[8,0],[-9,3],[3,0]],
    [[-9,4],[3,0],[2,5],[-2,0]]
  ]}
};
// Independent review labels, S support, - swing, ? visible but ambiguous, x obscured.
// Read rows in frame order, one character per foot.
export const review = ['-SSS','SSS-','S-S-','S-SS','SS-S','-S-S'];
const edits = {
  dog:{0:['-SSS','?SS-','S-Sx','S-SS','SS-S','-S?S'],
       45:['-SSS','SSS-','S-Sx','?-SS','SS-S','-S-S'],
       90:['-Sxx','SSxx','S-xx','S-xx','SSxx','-Sxx'],
       135:['-SSS','SSS?','S-S-','S-Sx','SS-S','-S-S'],
       180:['-SSS','S?S-','S-S-','S-SS','SS-S','-S-x']},
  cat:{0:['-SSS','SSS-','S-S-','?-SS','SS-S','-S-S'],
       45:['-SSS','SSS-','S-Sx','S-SS','SS-S','-S-S'],
       90:['-Sxx','SSxx','S-xx','S-xx','SSxx','-Sxx'],
       135:['-SSS','SSS-','S-S-','S-Sx','SS-S','-S-S'],
       180:['-SSS','SSS-','S-S-','S-?S','SS-S','-S-S']}
};
export const hz=30, last=420, squash=.55;
export const stone={x:0,z:-36,w:60,d:74};
export const pathY=i=>i*50-19+(i>0?48:0);
export function material(x,z) {
  return x>=stone.x && x<stone.x+stone.w && z>=stone.z && z<stone.z+stone.d ? 'stone':'grass';
}
export const elevation=(x,z,local)=>local && material(x,z)==='stone'? 1.6 : 0;
export function drawing(kind,angle,frame) {
  const a=animals[kind], c=Math.cos(angle*Math.PI/180), s=Math.sin(angle*Math.PI/180);
  const labels=frame===8?'xxxx':frame===7?(angle===90?'SSxx':'SSSS'):
    (edits[kind][angle]||review)[frame-1];
  return feet.map((id,i)=>{
    const [offset,lift]=frame>6?[frame===8?(i<2?8:-4):0,0]:a.poses[frame-1][i];
    const f=(i<2?a.hip:-a.hip)+offset, side=i%2?a.width:-a.width;
    const x=c*f-s*side,z=s*f+c*side;
    return {id,x,z,lift,y:z*squash-lift,label:labels[i],visible:labels[i]!=='x'};
  });
}
// Each leg of the route starts a new directional clip. Attempted motion through a barrier at 4..5 s.
export function route(i) {
  const t=i/hz;
  let x=-134,z=0,angle=0,travel=0,clock=0,action='walk',pan=0;
  if(t<3) {
    travel= t<1?24*t*t : t<2.5?24+(t-1)*48:96+48*(t-2.5)-48*(t-2.5)**2;
    x+=travel; clock=t;
  } else if(t<4) {
    x=-26; action='stand';
  } else if(t<5) {
    x=-26; action='blocked'; clock=t-4;
  } else if(t<7) {
    travel=(t-5)*54; x=-26+travel; clock=t-4;
  } else if(t<8) {
    x=82; angle=Math.min(180,Math.floor((t-7)*5)*45); action='turn';
  } else if(t<10) {
    angle=180; travel=(t-8)*60; x=82-travel; clock=t-8;
  } else if(t<11.5) {
    angle=45; travel=(t-10)*44; x=-38+travel/Math.SQRT2; z=travel/Math.SQRT2; clock=t-10;
  } else {
    angle=90; x=-38+66/Math.SQRT2; travel=Math.min(1,t-11.5)*45;
    z=66/Math.SQRT2+travel; clock=t-11.5;
    if(t>=12.5) {action=t<13.5?'stand':'lie';pan=24*Math.min(1,t-12.5);}
  }
  return {x:x+16,z,angle,travel,clock,action,pan};
}
export function trace(kind='dog',mode='marked') {
  const rows=[];
  for(let i=0;i<=last;i++) {
    const r=route(i), prev=rows.at(-1);
    const dx=prev?r.x-prev.x:0,dz=prev?r.z-prev.z:0;
    const timed=mode==='timer';
    const phase=timed?r.clock*1.25:r.travel/animals[kind].stride;
    const frame=r.action==='lie'?8:r.action==='walk'||(timed&&r.action==='blocked')?
      Math.floor(phase*6+1e-8)%6+1:7;
    const paws=drawing(kind,r.angle,frame).map((p,j)=>{
      const old=prev?.paws[j];
      const label=r.action==='turn'&&p.visible?'?':p.label;
      const candidate=p.visible?{x:r.x+p.x,z:r.z+p.z}:null;
      const support=label==='S';
      const hold=support && prev?.angle===r.angle && old?.anchor &&
        (prev.action===r.action || (frame===7 && prev.frame===7));
      const anchor=support?(hold?old.anchor:candidate):null;
      // A newly visible paw is not a witnessed touchdown.
      const touchdown=support&&r.action==='walk'&&prev?.action==='walk'&&
        prev.angle===r.angle&&old.label==='-';
      const point=anchor||candidate;
      return {id:p.id,visible:p.visible,label,candidate,anchor,touchdown,
        pixel:p.visible?[64+p.x,80+p.y]:null,
        surface:point?material(point.x,point.z):null};
    });
    rows.push({i,t:i/hz,dx,dz,...r,frame,phase,kind,mode,paws});
  }
  return rows;
}
export function roots(seed=39) {
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const all=[];
  for(let j=0;j<1800;j++){
    const x=rand()*366-183,z=rand()*156-42;
    if(material(x,z)==='grass') all.push({x,z,h:4+8*rand(),lean:rand()*5-2.5,color:j%4});
  }
  return all.sort((a,b)=>a.z-b.z);
}
export function presses(row,input) {
  if(input==='body')return material(row.x,row.z)==='grass'?[{x:row.x,z:row.z,r:32}]:[];
  return row.paws.filter(p=>p.anchor&&p.surface==='grass').map(p=>({...p.anchor,r:11}));
}
export function update(grass,state,points) {
  for(let i=0;i<grass.length;i++) {
    const {x,z}=grass[i];
    let target=0;
    for(const p of points) {
      const dx=x-p.x,dz=z-p.z;
      if(Math.abs(dx)<p.r&&Math.abs(dz)<p.r)
        target=Math.max(target,1-Math.sqrt(dx*dx+dz*dz)/p.r);
    }
    state[i]=target+(state[i]-target)*Math.exp(-1/hz/(target>state[i] ? .05 : .6));
  }
}
export function light(time,x) {
  const [sun,alpha,soft,tint,mix]={
    dawn:[45,.27,2,'#ffab45',.19], noon:[6,.3,1,'#ffe587',.09],
    late:[-48,.3,2,'#ee853b',.24],cloud:[6,.105,7,'#7a91b3',.17],
    snow:[-28,.14,5,'#6873ad',.28]
  }[time];
  const shade=Math.max(0,Math.min(1,1-Math.abs(x+78)/43));
  return {sun,alpha:alpha*(1-shade*.9),soft,tint,mix,shade};
}
