import * as T from '../../weather/vendor/three-r180/three.module.min.js';
import {W,H,pitch,lane,corners,ground,rng,roots,slabs,pressure} from './yard.mjs';

// Merge static, flat-shaded triangles so details do not cost a draw each.
function batch(){
  const pos=[],colors=[];
  const cube=new T.BoxGeometry().toNonIndexed(), stone=new T.DodecahedronGeometry(1,0);
  function point(x,y,z,c){pos.push(x,y,z); colors.push(c.r,c.g,c.b)}
  function shape(g,x,y,z,w,h,d,color,angle=0){
    const c=new T.Color(color), p=g.attributes.position, sn=Math.sin(angle),cs=Math.cos(angle);
    for(let i=0;i<p.count;i++){
      const a=p.getX(i)*w,b=p.getY(i)*h;
      point(x+a*cs-b*sn,y+a*sn+b*cs,z+p.getZ(i)*d,c);
    }
  }
  function mesh(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    const m=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true}));
    m.castShadow=m.receiveShadow=true;
    return m;
  }
  return {point,box:(...a)=>shape(cube,...a),ball:(...a)=>shape(stone,...a),mesh};
}
export function meadow(map,edit){
  const b=batch(), random=rng(107);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const c=map.cells[j*W+i], y=corners(map,i,j);
    const tint=new T.Color(edit&&c.block?0xdb6043:edit&&c.zone?0x3cc8bb:c.soil?0xd6ae77:0x90b954);
    tint.multiplyScalar(.86+.2*random());
    for(const k of [0,2,1,1,2,3])
      b.point((i+k%2)*pitch-5,y[k],(j+(k>>1))*pitch-3,tint);
  }
  return b.mesh();
}
export function garden(map,hideDeck){
  const {box,ball,mesh}=batch(),rand=rng(433);
  const earth=(x,z)=>ground(map,x,z).y;
  // Retaining wall, cedar fence and a little tiled garden shed.
  const wood=0x995737, beam=0x623e34, tile=0x32505a;
  for(let i=0;i<21;i++){
    const x=i*.48-4.8, y=earth(x,-2.8);
    box(x,y+.48,-2.84,.46,1.12,.11,0xc58351);
    if(i%4===0)box(x,y+.58,-2.72,.17,1.35,.21,beam);
    box(x,y+.83,-2.71,.49,.1,.09,wood);
  }
  for(const s of slabs){
    const deck=s.layer==='deck',x=(s.a+s.b)/2,w=s.b-s.a;
    if(deck&&hideDeck)continue;
    if(deck){
      for(const a of [-.9,.9])for(const z of [-1.94,-1.34])box(a,.495,z,.115,.99,.115,wood);
    }else box(x,s.y/2-.065,s.z,w,s.y+.07,s.width,0x8e7860);
    const count=deck?9:Math.ceil(w/.48);
    for(let i=0;i<count;i++)
      box(s.a+w*(i+.5)/count,s.y-.03,s.z,w/count-.01,.06,s.width+.025,
        deck?0xba7847:[0xdfbc8f,0xe5c799,0xd4b48f][i%3]);
  }
  box(2.6,.93,-1.94,2.52,1.96,1.7,0xffd89e);
  for(const x of [1.37,2.15,3.12,3.83])box(x,.95,-1.06,.11,1.94,.15,wood);
  box(2.6,.13,-1.07,2.55,.25,.18,beam);
  box(2.63,.74,-1,.86,1.48,.1,0x317573);
  for(let i=0;i<6;i++)box(2.29+i*.135,.71,-.94,.012,1.4,.014,0x28595d);
  ball(2.88,.7,-.9,.055,.055,.045,0xffc857);
  for(const x of [1.77,3.48]){
    box(x,1,-1,.56,.73,.1,beam);
    box(x,1,-.94,.44,.6,.06,0xffb959);
    box(x,1,-.89,.046,.68,.06,wood);
    box(x,1,-.89,.47,.046,.06,wood);
    box(x,.62,-.89,.69,.09,.28,wood);
  }
  for(let i=0;i<14;i++){
    const w=1.29-i*.091;
    box(2.6,1.89+i*.052,-1.94,w*2,.056,1.72,0xffd89e);
  }
  for(const d of [-1,1]){
    box(2.6+d*.8,2.16,-1.94,1.89,.18,2.4,tile,-d*.48);
    for(let j=0;j<12;j++)box(2.6+d*.8,2.25,-3+j*.2,1.9,.09,.1,0x437077,-d*.48);
  }
  box(2.6,2.72,-1.94,.22,.18,2.53,tile);
  box(3.4,2.48,-2.22,.35,.87,.39,0xa6553a);
  box(3.4,2.93,-2.22,.44,.12,.49,beam);
  function tree(x,z,h){
    const y=earth(x,z);
    box(x,y+h*.4,z,.27,h*.85,.27,wood);
    for(const side of [-1,1])box(x+.26*side,y+h*.62,z,.17,h*.5,.18,beam,-side*.61);
    for(let i=0;i<24;i++){
      const a=rand()*6.28,r=rand()*1.1;
      ball(x+Math.cos(a)*r,y+h+.75-r*.67+rand()*.21,z+Math.sin(a)*r,.65,.58,.62,
        [0x487b48,0x689435,0x84a835,0x4c893e][i%4]);
    }
    for(let i=0;i<12;i++)ball(x+rand()*1.9-.95,y+h+rand()*.5,z+.78+rand()*.4,.1,.118,.1,0xff733d);
  }
  tree(-3.45,-1.55,1.96);tree(4.51,-1.78,1.66);
  for(let i=0;i<96;i++){
    const x=rand()*9.6-4.8,z=rand()*5.7-2.85;
    if(Math.abs(z-lane)<1.28||Math.abs(x)<1.15&&z<0)continue;
    const r=.11+.29*rand(),y=earth(x,z);
    ball(x,y+r*.42,z,r*1.3,r,r,i%4?0x518744:0x998f75);
    for(let j=0;j<5;j++)ball(x+rand()*r*1.4-r*.7,y+r*1.33,z+rand()*r,.061,.048,.061,
      [0xffbd35,0xfff0bc,0xf27357][i%3]);
  }
  for(let i=0;i<400;i++){
    const x=rand()*9.95-4.98,z=rand()*5.95-2.98;
    if(x>-.8&&x<2.73&&Math.abs(z-lane)<1)continue;
    const y=earth(x,z);
    ball(x,y,z,.02+.056*rand(),.014,.034,i%2?0xd9bd80:0x8f924a);
  }
  return mesh();
}
export function blades(m,density){
  const list=roots(m,density),g=new T.BufferGeometry(),n=list.length*3;
  const p=new T.BufferAttribute(new Float32Array(n*15),3).setUsage(T.DynamicDrawUsage);
  const indices=[],colors=[];
  for(let i=0;i<n;i++){
    const k=i*5;
    indices.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4);
    for(const c of [0x446534,0x446534,0x80ad39,0x80ad39,i%3?0xb8ce59:0xf1d774])colors.push(...new T.Color(c).toArray());
  }
  g.setAttribute('position',p);g.setIndex(indices);
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  // Winding toward +Z. Use an upward shading normal to avoid flashing as tips bend.
  const normals=new Float32Array(n*15);
  for(let i=1;i<normals.length;i+=3)normals[i]=1;
  g.setAttribute('normal',new T.BufferAttribute(normals,3));
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.receiveShadow=true;mesh.frustumCulled=false;
  function tick(time,feet,dt,wind,relax,tall){
    let count=0,k=0;
    for(const r of list){
      r.bend=pressure(r.bend,r,feet,dt,relax);
      if(r.bend>.08)count++;
      const wave=wind*(.18+.29*Math.sin(3*time-1.9*r.x+r.z)+.08*Math.sin(6*time+r.z*13));
      for(let j=-1;j<=1;j++){
        const h=r.size*tall*(1-.21*Math.abs(j)),dx=h*(j*.42+wave+.89*r.bend);
        const x=r.x+j*.021,y=r.y-.01,z=r.z;
        const dy=h*(1-.87*r.bend);
        p.setXYZ(k++,x-.021,y,z);p.setXYZ(k++,x+.021,y,z);
        p.setXYZ(k++,x+dx*.28-.014,y+.59*dy,z);p.setXYZ(k++,x+dx*.28+.014,y+.59*dy,z);
        p.setXYZ(k++,x+dx,y+dy,z);
      }
    }
    p.needsUpdate=true;return count;
  }
  return {mesh,tick,total:list.length};
}

// Original side-view cutouts. Each leg pivots about its paw; the torso has a separate depth.
function cutout(draw){
  const c=document.createElement('canvas');c.width=512;c.height=384;
  const ctx=c.getContext('2d');ctx.scale(4,4);
  const oval=(x,y,w,h,color,angle=0)=>{
    ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,w,h,angle,0,Math.PI*2);ctx.fill();
  };
  const poly=(color,...coords)=>{
    ctx.fillStyle=color;ctx.beginPath();
    for(let i=0;i<coords.length;i+=2)ctx.lineTo(coords[i],coords[i+1]);
    ctx.closePath();ctx.fill();
  };
  draw(oval,poly);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshLambertMaterial({map,alphaTest:.48,side:T.DoubleSide});
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),material);
  mesh.receiveShadow=mesh.castShadow=true;
  return mesh;
}
export function puppy(scene){
  const rust='#db641e',honey='#ff9431',milk='#fff4d5',dark='#372536';
  const body=cutout((o,p)=>{
    o(21,49,19,10,honey,.69);o(11,41,8,9,milk);
    o(56,56,39,21,rust);o(54,52,35,16,honey);
    o(65,66,28,12,milk);o(84,58,14,18,milk);
    o(84,52,15,8,'#158887',.35);
    p(rust,68,36,71,6,91,26,103,7,111,35);
    p('#ffb289',74,27,74,14,85,26);
    o(90,36,23,19,honey);
    o(101,43,18,11,milk);o(91,38,6,13,milk,-.25);
    o(87,34,3.7,4.6,dark);o(105,33,2.6,3.4,dark);
    o(88,33,1.3,1.3,'white');o(115,39,4.8,3.4,dark);
    o(104,50,4,5,'#ff7470');o(80,42,5,2.5,'#f27843');
    o(94,60,4,4,'#ffd75c');
  });
  const legs=[],shadows=[];
  scene.add(body);
  for(let i=0;i<4;i++){
    const near=i>1;
    const leg=cutout((o)=>{
      o(61,36,31,46,near?honey:'#af501f');
      o(64,79,36,17,near?milk:'#dfa979');
    });
    leg.geometry.translate(0,.5,0);
    const shade=new T.Mesh(new T.CircleGeometry(.13,22),
      new T.MeshBasicMaterial({color:0x392521,transparent:true,depthWrite:false}));
    shade.scale.y=.69;scene.add(leg,shade);legs.push(leg);shadows.push(shade);
  }
  const parts=[body,...legs];
  const lit=parts.map(m=>m.material);
  const flat=lit.map(m=>new T.MeshBasicMaterial({map:m.map,alphaTest:.48}));
  return (pose,settings)=>{
    const {x,y,tilt,feet}=pose;
    parts.forEach((m,i)=>{
      m.material=settings.lit?lit[i]:flat[i];
      m.castShadow=settings.cast;
      m.material.depthTest=settings.depth;
      m.renderOrder=settings.depth?0:(i===0?3:i<=2?2:4);
    });
    body.position.set(x,y,lane); body.scale.set(1.6,1.2,1);body.rotation.z=tilt;
    feet.forEach((f,i)=>{
      const leg=legs[i],shadow=shadows[i];
      const dx=f.root-f.x,dy=y+(f.root-x)*Math.tan(tilt)-f.y-.035;
      leg.position.set(f.x,f.y+.006,f.z);
      leg.scale.set(.31,Math.hypot(dx,dy),1);leg.rotation.z=-Math.atan2(dx,dy);
      shadow.visible=settings.contact&&f.stance;
      shadow.position.set(f.x,f.contact.y+.009,f.z);
      shadow.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...f.contact.normal));
      shadow.material.opacity=.23+f.load*.7;
    });
  };
}
