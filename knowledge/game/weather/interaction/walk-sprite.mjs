import * as T from '../vendor/three-r180/three.module.min.js';
import {SIZE} from './walk-model.mjs';
import {upperAtlas,legFrame,bootOutline} from './walk-sprite-art.mjs';

export function frameOf(w){
  const row=(Math.round(w.a*4/Math.PI)%8+8)%8;
  const phase=w.swing?w.swing.index+w.swing.phase:w.next;
  return {row,column:Math.round(phase*4)%8};
}

// Match the linearly filtered R channel in the snow vertex shader.
export function snowDrop(grid,x,z){
  const {n,data,stride}=grid;
  const u=(x/SIZE+.5)*n-.5,v=(z/SIZE+.5)*n-.5;
  const i=Math.floor(u),j=Math.floor(v);
  const row=k=>{
    const start=(k*n+i)*stride;
    return T.MathUtils.lerp(data[start],data[start+stride],u-i);
  };
  return .012*T.MathUtils.lerp(row(j),row(j+1),v-j)/255;
}

export function footAnchor(f,height,snow){
  const drop=snow?snowDrop(snow,f.x,f.z):0;
  // Place the vertical card near the visible rim of the boot, not at its heel.
  const boot=bootOutline(f.a);
  return {boot,x:f.x,z:f.z+boot.front,y:height(f.x,f.z)-drop+f.lift+.004};
}

// Camera is orthographic, looking along -Z with fixed screen-right +X.
// Use vertical cards with a constant projected size so grass can pass in front.
function card(group,canvas,width,height){
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=false;
  map.minFilter=T.LinearFilter;
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,alphaTest:.14});
  const geometry=new T.PlaneGeometry(width,height);
  geometry.translate(0,height/2,0);
  const mesh=new T.Mesh(geometry,material);
  group.add(mesh);
  return mesh;
}

export function sprite(group){
  const upper=card(group,upperAtlas(),1.18,1.18);
  const atlas=upper.material.map;
  atlas.repeat.set(1/8,1/8);
  upper.renderOrder=4;
  const legs=[0,1].map(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=320;canvas.height=260;
    return {ctx:canvas.getContext('2d'),mesh:card(group,canvas,1.6,1.30)};
  });
  return (w,height,grid,tilt,options)=>{
    const {row,column}=frameOf(w);
    atlas.offset.set(column/8,(7-row)/8);
    const sin=Math.sin(tilt),cos=Math.cos(tilt);
    const base=height(w.x,w.z);
    const bob=w.swing ? Math.sin(w.swing.phase*Math.PI)*.026 : 0;
    const lift=options.float ? .12 : 0;
    const feet=w.feet.map(f=>footAnchor(f,height,grid));
    upper.position.set(w.x,base+lift+(.19+bob)/cos,w.z);
    upper.scale.y=1/cos;
    upper.material.depthTest=options.depth;
    for(let i=0;i<2;i++){
      const {ctx,mesh}=legs[i], f=feet[i], side=i?1:-1;
      const near=i===(feet[0].z>feet[1].z?0:1);
      const hipX=w.x-side*.094*Math.sin(w.a);
      const hipY=.325+bob+(base-f.y)*cos+(f.z-w.z)*sin;
      legFrame(ctx,(hipX-f.x)*200,-hipY*200,f.boot,sin,near,w.feet[i].lift);
      mesh.material.map.needsUpdate=true;
      mesh.material.depthTest=options.depth;
      mesh.renderOrder=near?3:2;
      mesh.position.set(f.x,f.y+lift-.01/cos,f.z);
      mesh.scale.y=1/cos;
    }
  };
}
