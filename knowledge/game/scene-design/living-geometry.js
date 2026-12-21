// Shared fixed-camera projection, mesh decoding and articulated character.

const W=1600,H=1280,D=Math.PI/180;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
function unpack(source){
  const result=[];
  for(const [group,text] of Object.entries(source.groups)){
    const data=Uint8Array.from(atob(text),c=>c.charCodeAt(0));
    const words=new DataView(data.buffer);
    let offset=0;
    const read=()=>{const v=words.getInt16(offset,true);offset+=2;return v};
    while(offset<data.length){
      const color=source.colors[read()],nv=read(),nf=read();
      const rgb=color.match(/../g).map(v=>parseInt(v,16));
      const points=[];
      for(let i=0;i<nv;i+=3)points.push([read()/1000,read()/1000,read()/1000]);
      const faces=Array.from({length:nf},read);
      result.push({group,points,faces,rgb});
    }
  }
  return result;
}
const all=unpack(livingSet);
const fixed=all.filter(o=>['room','table','front'].includes(o.group));
const actor=all.filter(o=>!fixed.includes(o));
function projection(deg){
  const a=deg*D,c=Math.cos(a),s=Math.sin(a),u=Math.cos(29*D),v=Math.sin(29*D);
  const scale=W/9.92;
  return ([x,y,z])=>{
    const f=s*x-c*y;
    return [W/2+scale*(c*x+s*y),H/2+scale*(v*f-u*(z-1.52)),u*f+v*(z-1.52)];
  };
}
function joint(group,p,size){
  const side=group.endsWith('-1')?-1:1;
  const phase=p.travel*Math.PI*2/(.84*size);
  const swing=Math.sin(phase)*side*p.weight;
  // The supporting shoe travels backwards relative to the hip while the body advances.
  const cycle=((phase/(2*Math.PI)+(side>0?0:.5)+.25)%1);
  const stride=cycle<.5?cycle-.25:.25-.5*smooth((cycle-.5)*2);
  const bend=cycle<.5?0:Math.sin((cycle-.5)*Math.PI*2)*.43;
  const leg=Math.asin(stride*.84/.507)*p.weight;
  const thigh=leg-bend*p.weight-p.sit*Math.PI/2;
  const shin=leg+bend*p.weight;
  const arm=-swing*.51-.79*p.sit-(p.reach||0)*(p.both||side===1?1:0);
  const c=Math.cos(p.heading),s=Math.sin(p.heading);
  const offset=p.floor*(1-p.sit)+(.526-.365*size)*p.sit;
  function pitch(y,z,angle){
    return [Math.cos(angle)*y-Math.sin(angle)*z,Math.sin(angle)*y+Math.cos(angle)*z];
  }
  return ([x,y,z])=>{
    if(group.startsWith('arm')){
      [y,z]=pitch(y,z-.813,arm);z+=.813;
    }else if(group.startsWith('shin')){
      [y,z]=pitch(y,z-.269,shin);
      const [dy,dz]=pitch(0,-.238,thigh);
      y+=dy;z+=.507+dz;
    }else if(group.startsWith('thigh')){
      [y,z]=pitch(y,z-.507,thigh);z+=.507;
    }else if(group==='head'){
      [y,z]=pitch(y,z-.91,p.sit*.11);z+=.91;
    }
    z-=p.weight*.042*Math.sin(phase)**2;
    return [p.x+size*(c*x-s*y),p.y+size*(s*x+c*y),offset+size*z];
  };
}
// Orthographic software rasterizer. A static depth buffer is shared by the two spatial modes.
function drawMeshes(objects,project,rect,depth,image,transform,flat=false){
  const [left,top,width,height]=rect;
  for(const {points,faces,group,rgb} of objects){
    const map=transform?.(group);
    const positions=map?points.map(map):points;
    const pix=positions.map(project);
    for(let j=0;j<faces.length;j+=3){
      const a=faces[j],b=faces[j+1],c=faces[j+2];
      const [ax,ay,az]=pix[a],[bx,by,bz]=pix[b],[cx,cy,cz]=pix[c];
      const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay;
      const area=dx*ey-dy*ex;
      if(area>=-1e-6)continue;
      const x0=Math.max(left,Math.floor(Math.min(ax,bx,cx))),x1=Math.min(left+width-1,Math.ceil(Math.max(ax,bx,cx)));
      const y0=Math.max(top,Math.floor(Math.min(ay,by,cy))),y1=Math.min(top+height-1,Math.ceil(Math.max(ay,by,cy)));
      let light=1;
      if(image){
        const u=positions[a],v=positions[b],w=positions[c];
        const m=v[0]-u[0],n=v[1]-u[1],l=v[2]-u[2],r=w[0]-u[0],h=w[1]-u[1],k=w[2]-u[2];
        const X=n*k-l*h,Y=l*r-m*k,Z=m*h-n*r;
        const norm=Math.hypot(X,Y,Z);
        const dot=(-.47*X-.48*Y+.74*Z)/norm;
        light=flat?(dot>.58?1.12:dot>.04?1:.825):.785+.315*Math.max(0,dot)+.115*Z/norm+.045*X/norm;
      }
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const q=((x+.5-ax)*ey-(y+.5-ay)*ex)/area,t=(dx*(y+.5-ay)-dy*(x+.5-ax))/area;
        if(q<0||t<0||q+t>1)continue;
        const z=az+q*(bz-az)+t*(cz-az),index=(y-top)*width+x-left;
        if(depth[index]>=z)continue;
        depth[index]=z;
        if(image){
          const i=index*4;
          image[i]=rgb[0]*light;image[i+1]=rgb[1]*light;image[i+2]=rgb[2]*light;image[i+3]=255;
        }
      }
    }
  }
}
function personFrame(p,size,mode,deg,buffer,top){
  const project=projection(deg);
  const [footX,footY]=project([p.x,p.y,p.floor]);
  const left=Math.floor(footX)-167,y=Math.floor(footY)-415,width=334,height=500;
  const rgba=new Uint8ClampedArray(width*height*4);
  const z=new Float32Array(width*height).fill(-Infinity);
  const [sx,sy,sz]=project([p.x,p.y,p.sit>.55 ? .526 : p.floor]);
  for(let j=-35;j<=35;j++)for(let i=-88;i<=88;i++){
    const a=Math.max(0,1-(i/(79*size))**2-(j/(32*size))**2);
    if(a<=0)continue;
    const k=(Math.round(sy)+j-y)*width+Math.round(sx)+i-left;
    z[k]=sz-.001*j+.04;
    rgba[k*4]=52;rgba[k*4+1]=25;rgba[k*4+2]=17;rgba[k*4+3]=105*a*a;
  }
  // A contact shadow may darken the floor, but must not cut through a shoe.
  const shadowDepth=z.slice();
  z.fill(-Infinity);
  drawMeshes(actor,project,[left,y,width,height],z,rgba,g=>joint(g,p,size),mode==='flat');
  if(p.props)drawMeshes(p.props,project,[left,y,width,height],z,rgba,null,false);
  if(buffer&&!top)for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const k=j*width+i;
    if((Number.isFinite(z[k])?z[k]:shadowDepth[k])<buffer[(j+y)*W+i+left]-.003)rgba[4*k+3]=0;
  }
  return {rgba,left,y,width,height,z,shadowDepth};
}
