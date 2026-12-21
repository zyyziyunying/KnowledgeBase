// Pre-rendered colour sprites, with matching mesh depth for picking and character occlusion.
const FreeView=(()=>{
  const {spec,local,rect,affordances,inside,limit,entry}=Furnish;
  const camera=projection(33),k=W/9.92;
  const project=(p,z=0)=>camera([p.x,p.y,z]);
  function floorPoint(x,y){
    const a=33*D,s=Math.sin(a),c=Math.cos(a);
    const u=(x-W/2)/k,v=((y-H/2)/k-1.52*Math.cos(29*D))/Math.sin(29*D);
    return {x:c*u+s*v,y:s*u-c*v};
  }
  const room=fixed.filter(o=>o.group==='room');
  const meshes={};
  for(const id of Object.keys(spec)){
    meshes[id]=roomParts[id]?room.slice(...roomParts[id]):fixed.filter(o=>o.group===id);
  }
  const patchCache=new Map();
  function patch(f,bare){
    const key=(bare?'bare':f.id)+f.q;
    if(!patchCache.has(key)){
      const depth=new Float32Array(640*640).fill(-Infinity);
      const [cx,cy]=spec[f.id].origin;
      const centre=project({x:0,y:0});
      function atOrigin([x,y,z]){
        const point=local({x:0,y:0,q:f.q},x-cx,y-cy);
        const p=project(point,z);
        return [320+p[0]-centre[0],480+p[1]-centre[1],p[2]-centre[2]];
      }
      const parts=bare?meshes.table.filter((_,i)=>i<8||i>10):meshes[f.id];
      drawMeshes(parts,atOrigin,[0,0,640,640],depth,null,null);
      patchCache.set(key,depth);
    }
    return patchCache.get(key);
  }
  const names=Object.keys(spec);
  function sorted(layout){
    // Place far objects first. A pair separated on both axes in opposite
    // directions has disjoint horizontal projections.
    return Object.values(layout).sort((a,b)=>{
      const u=rect(a),v=rect(b);
      if(u[2]<=v[0])return -1;
      if(v[2]<=u[0])return 1;
      return b.y-a.y;
    });
  }
  function depthMap(layout,bare){
    const depth=new Float32Array(W*H).fill(-Infinity),ids=new Uint8Array(W*H);
    for(const f of Object.values(layout)){
      const [x,y,z]=project(f),dx=Math.round(x)-320,dy=Math.round(y)-480;
      const field=patch(f,bare&&f.id==='table'),id=names.indexOf(f.id)+1;
      for(let j=Math.max(0,-dy);j<Math.min(640,H-dy);j++){
        for(let i=Math.max(0,-dx);i<Math.min(640,W-dx);i++){
          const index=(dy+j)*W+dx+i,d=z+field[j*640+i];
          if(d>depth[index]){depth[index]=d;ids[index]=id}
        }
      }
    }
    return {depth,ids};
  }
  function activity(home){
    const using=home.phase==='use',id=home.action,t=home.elapsed;
    const reach=using&&id!=='sofa'?smooth(t/.48)*smooth((spec[id].duration-t)/.45):0;
    const p={...home.person,floor:.051*smooth((1.25-home.person.x)/.16)*smooth((1.05-home.person.y)/.15)};
    const reading=id==='shelf'||id==='front';
    function prop(mesh,x,y,z,scale){
      return {...mesh,points:mesh.points.map(([a,b,c])=>{
        const u=a*scale+x,v=b*scale+y;
        return [p.x+Math.cos(p.heading)*u-Math.sin(p.heading)*v,
          p.y+Math.sin(p.heading)*u+Math.cos(p.heading)*v,c*scale+z+p.floor];
      })};
    }
    const bare=id==='table'&&reach>.08;
    if(reach){
      p.reach=reach*(reading?1.5:1.35);p.both=reading;
      if(bare){
        const sip=reach*(.5-.5*Math.cos(Math.min(1,Math.max(0,(t-.45)/2.45))*Math.PI*2));
        p.reach+=.62*sip;
        const [a,b]=spec.table.origin;
        p.props=meshes.table.slice(8,11).map(o=>prop({...o,points:o.points.map(([x,y,z])=>
          [x-a-.357,y-b+.123,z-.846])},.225-.13*sip,-.41,.735+.255*sip,.83));
      }else if(reading){
        p.props=meshes.table.slice(5,7).map(o=>prop({...o,points:o.points.map(([x,y,z])=>
          [x+1.408,(y+.54)*.6+(z-.752)*.8,(z-.752)*.6-(y+.54)*.8])},0,-.376,.785,reach));
      }else if(id==='plant'){
        p.props=meshes.table.slice(8,11).map(o=>prop({...o,rgb:[82,186,202],
          points:o.points.map(([x,y,z])=>[x+.643,y+.733,z-.846])},.203,-.42,.72,1.1*reach));
      }
    }
    return {p,bare,reach};
  }
  function drawPolygon(ctx,points,fill,line,width=3){
    ctx.beginPath();points.forEach(([x,y])=>ctx.lineTo(x,y));ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(line){ctx.lineWidth=width;ctx.strokeStyle=line;ctx.stroke()}
  }
  function area(ctx,[l,d,r,u],fill,line){
    drawPolygon(ctx,[[l,d],[r,d],[r,u],[l,u]].map(([x,y])=>project({x,y})),fill,line);
  }
  function shadow(ctx,f){
    const {w,d}=spec[f.id],p=project(f);
    ctx.save();ctx.translate(p[0],p[1]);ctx.scale(1,Math.sin(29*D));ctx.rotate((33-f.q*90)*D);
    ctx.scale(k*(w*.78+.18),k*(d*.72+.16));
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'#582e1b65');g.addColorStop(.58,'#592a1938');g.addColorStop(1,'#552c1700');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function sprite(ctx,images,f,bare=false){
    const [x,y]=project(f);
    ctx.drawImage(images[bare?'bare':f.id],640*f.q,0,640,640,Math.round(x)-320,Math.round(y)-480,640,640);
  }
  function create(canvas,images,makeCanvas){
    const ctx=canvas.getContext('2d');
    const human=makeCanvas(334,500);
    let last,previousBare,map;
    function pick(x,y){return names[map?.ids[Math.floor(y)*W+Math.floor(x)]-1]}
    function paint(home,{selected,drag,route,guide}={}){
      const {p,bare,reach}=activity(home);
      if(last!==home.layout||previousBare!==bare){
        map=depthMap(home.layout,bare);last=home.layout;previousBare=bare;
      }
      const frame=personFrame(p,1,'baked',33,null,true);
      const {rgba,z,shadowDepth,left,y,width,height}=frame;
      const cover=new Set();
      // Fade a blocker only when it crosses the character's face.
      for(let row=0;row<height;row+=4)for(let col=0;col<width;col+=4){
        const i=row*width+col,j=(row+y)*W+col+left;
        if(row<275&&rgba[4*i+3]===255&&z[i]<map.depth[j]-.005)cover.add(map.ids[j]);
      }
      for(let row=0;row<height;row++)for(let col=0;col<width;col++){
        const i=row*width+col,j=(row+y)*W+col+left;
        if(!rgba[i*4+3])continue;
        if((Number.isFinite(z[i])?z[i]:shadowDepth[i])<map.depth[j]-.004){
          rgba[i*4+3]*=cover.has(map.ids[j])?.82:0;
        }
      }
      const g=human.getContext('2d'),img=g.createImageData(width,height);
      img.data.set(rgba);g.putImageData(img,0,0);
      ctx.clearRect(0,0,W,H);ctx.drawImage(images.empty,0,0);
      const items=sorted(home.layout);
      for(const f of items)shadow(ctx,f);
      if(guide||drag){
        area(ctx,entry,'#bc442b42','#fff4d3');
        area(ctx,limit,null,'#fff6da');
        for(const f of items)area(ctx,rect(f),'#4c3c2e2b','#fff9e5');
      }
      const target=home.layout[selected];
      if(target&&!drag)area(ctx,rect(target,.055),'#fff3be62','#fff7b8');
      if(route&&home.path.length){
        ctx.save();ctx.beginPath();ctx.lineCap='round';ctx.setLineDash([12,16]);
        for(const a of [p,...home.path]){const [x,y]=project(a,.06);ctx.lineTo(x,y)}
        ctx.strokeStyle='#26574290';ctx.lineWidth=11;ctx.stroke();
        ctx.strokeStyle='#fff8d3';ctx.lineWidth=6;ctx.stroke();ctx.restore();
      }
      for(const f of items){
        ctx.globalAlpha=drag?.id===f.id?.18:cover.has(names.indexOf(f.id)+1)?.40:1;
        sprite(ctx,images,f,bare&&f.id==='table');ctx.globalAlpha=1;
        if(f.id==='lamp'&&home.lit){
          const [x,y]=project(f,2.05);
          const light=ctx.createRadialGradient(x,y,10,x,y,265);
          light.addColorStop(0,'#fff9bdfa');light.addColorStop(.34,'#ffd6608f');light.addColorStop(1,'#ffbb2500');
          ctx.fillStyle=light;ctx.fillRect(x-265,y-265,530,530);
        }
      }
      ctx.drawImage(human,left,y);
      if(reach&&home.action==='plant'){
        const [x,y]=project(local({x:p.x,y:p.y,q:home.layout.plant.q},0,0),.68);
        const [u,v]=project(home.layout.plant,.44);
        for(let n=0;n<8;n++){
          const t=(home.elapsed*1.3+n/8)%1;
          ctx.fillStyle='#81e9ff';ctx.beginPath();
          ctx.arc(x+(u-x)*t,y+(v-y)*t-38*Math.sin(Math.PI*t),4*reach,0,Math.PI*2);ctx.fill();
        }
      }
      if(drag){
        const bad=home.check(drag),stroke=bad?'#ba3425':'#176850';
        area(ctx,rect(drag),bad?'#f64c3778':'#4bd59480',stroke);
        ctx.save();ctx.globalAlpha=.81;sprite(ctx,images,drag);ctx.restore();
        area(ctx,rect(drag),null,stroke);
      }
      if((guide||drag||home.phase==='blocked')&&target){
        const f=drag||target;
        const nav=drag?Furnish.navigation({...home.layout,[f.id]:f}):home.nav;
        for(const point of affordances(f)){
          const [x,y]=project(point,.055);
          const ok=nav.plan(home.anchor(),[point])&&(!drag||!home.check(drag));
          ctx.fillStyle=ok?'#197456':'#c44024';ctx.strokeStyle='#fff';ctx.lineWidth=4;
          ctx.beginPath();ctx.ellipse(x,y,18,12,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        }
      }
    }
    return {paint,pick};
  }
  return {project,floorPoint,depthMap,activity,create};
})();
