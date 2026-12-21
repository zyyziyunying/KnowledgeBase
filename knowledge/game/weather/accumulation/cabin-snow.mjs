import * as T from '../vendor/three-r180/three.module.min.js';
import {contactField,windProfile} from './snow-contact.mjs';
import {N,STEP,buildField,makePatterns,surfaceHeight} from './snowfield.mjs';

const smooth=T.MathUtils.smoothstep;
const mix=T.MathUtils.lerp;

function hash(x,z){
  const a=Math.sin(x*127.1+z*311.7)*43758.5453;
  return a-Math.floor(a);
}
export function noise(x,z){
  const i=Math.floor(x), j=Math.floor(z);
  const a=smooth(x-i,0,1), b=smooth(z-j,0,1);
  return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b);
}

// Use a smooth shape for the cap and a sharper mask for powder, which can persist
// below the shoulder of the cap, without pushing the silhouette out.
export function rockLayers(up,grain,depth) {
  const cap=smooth(up+.065*(grain-.5),.63,.91);
  const dust=smooth(up+1.34*(grain-.5),.64,.81);
  return {lift:Math.min(depth*.78,23)*cap*(.96+.08*grain),
    white:cap*smooth(depth,0,7), powder:dust*smooth(depth,0,18)};
}

export function contactMaps(plane, solids, tufts,wall=null){
  const body=contactField(plane,solids,66);
  const grass=contactField(plane,tufts,28);
  const p=plane.attributes.position;
  const base=new Float32Array(p.count);
  const modulation=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), z=p.getZ(i);
    base[i]=.56*noise(x/168,z/168)+.34*noise(x/65,z/65)+.10*noise(x/24,z/24);
    modulation[i]=.38+.62*noise(x/75+2,z/54-3);
  }
  const wallEdge=wall?contactField(plane,[wall],58).weights:null;
  return {plane,base,body,grass,modulation,wallEdge};
}

export function shape(maps,mode,angle,link=true){
  const {plane,body,grass,modulation}=maps;
  if(mode==='yard')return yardBanks(maps,angle,link);
  const extra=new Float32Array(body.weights.length);
  if(mode==='flat')return extra;
  const flow=mode==='drift'?windProfile(plane,body,grass,angle,true):null;
  let peak=0;
  for(let i=0;i<extra.length;i++){
    const w=flow ? modulation[i]*flow.post[i]+flow.tuft[i]*.22
      : Math.max(body.weights[i],grass.weights[i]*.22);
    extra[i]=w;
    peak=Math.max(peak,w);
  }
  // Match global grid peaks, not the snow volume or individual visible maxima.
  if(peak>0)for(let i=0;i<extra.length;i++){
    const normalized=extra[i]/peak;
    // Fill only unused headroom at a sheltered tuft. Switching this term
    // off must not rescale unrelated parts of the garden.
    const local=flow&&link ? Math.min(1,1.45*flow.tuft[i]*flow.shelter[i]) : 0;
    extra[i]=normalized+(1-normalized)*local;
  }
  return extra;
}

// Bilinear sampling of the cell-centred field. Cabin coordinates are in cm.
function samplePatch(values,x,z){
  const u=x/(100*STEP)+N/2-.5,v=z/(100*STEP)+N/2-.5;
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const l=(i%N+N)%N,r=(l+1)%N,t=(j%N+N)%N*N,d=(t+N)%(N*N);
  return mix(mix(values[t+l],values[t+r],a),mix(values[d+l],values[d+r],a),b);
}
let patterns,ground;
// Reuse the same courtyard and seed with the house and other props fixed.
export function courtyard(plane,depth){
  patterns??=makePatterns(127);
  ground??=surfaceHeight(new Float64Array(N*N),true);
  const layer=buildField(patterns,depth/100,'D',50);
  const {width,height}=plane.parameters,p=plane.attributes.position;
  const terrain=new Float32Array(p.count),snow=new Float32Array(p.count);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    const edge=smooth(Math.min(width/2-Math.abs(x),height/2-Math.abs(z)),0,120);
    terrain[i]=edge*45*Math.max(0,samplePatch(ground,x,z));
    snow[i]=mix(depth*.42,100*samplePatch(layer,x,z),edge);
  }
  return {terrain,snow,depth};
}

// Smooth only the local shoulder. Two passes of a compact tent kernel join
// nearby feet without displacing the far field or smearing the grass itself.
function soften(plane,values){
  const {widthSegments:nx,heightSegments:nz,width,height}=plane.parameters;
  const stride=nx+1,temp=new Float32Array(values.length);
  function pass(src,dest,step,n,rad){
    for(let i=0;i<src.length;i++){
      const at=Math.floor(i/step)%(n+1);
      let sum=0;
      for(let j=-rad;j<=rad;j++)
        if(at+j>=0&&at+j<=n)sum+=src[i+j*step]*(rad+1-Math.abs(j));
      dest[i]=sum/((rad+1)*(rad+1));
    }
  }
  pass(values,temp,1,nx,Math.round(40*nx/width));
  pass(temp,values,stride,nz,Math.round(40*nz/height));
}

function yardBanks({plane,body,grass,modulation,wallEdge},angle,link){
  const flow=windProfile(plane,body,grass,angle,link);
  const bank=body.weights.map((w,i)=>(.29*w+.71*flow.post[i])*(.48+.52*modulation[i]));
  soften(plane,bank);
  const p=plane.attributes.position;
  for(let i=0;i<bank.length;i++){
    const blades=.38*grass.weights[i]+.62*flow.tuft[i];
    const clump=blades*(.22+.32*flow.shelter[i]);
    bank[i]+=clump*(1-bank[i]);
    // The rounded wall flares above its footprint. Follow its higher cut
    // with a narrow, uneven lip, leaving gaps along the wider wind bank.
    if(wallEdge?.[i]){
      const x=p.getX(i),z=p.getZ(i);
      const patch=smooth(.7*noise(x/53,z/53)+.3*noise(x/21,z/21),.21,.81);
      bank[i]+=wallEdge[i]**2*(.18+.78*patch)*(.42+.58*flow.post[i]);
    }
  }
  return bank;
}

export function snowHeight(depth,base,extra) {
  return depth+Math.min(depth*.6,13)*(base-.5)+Math.min(22,depth*.96)*extra;
}

// The walkable deck is a solid, raised slab. Apply a ceiling only below
// its footprint. A buried lower stair remains a legitimate intersection.
export function updateSurface(maps,extra,depth,deck=null,yard=null){
  const {plane,base}=maps;
  const p=plane.attributes.position;
  for(let i=0;i<p.count;i++){
    let h;
    if(yard){
      const {patch,terrain,banks,landing}=yard;
      h=patch.snow[i]+(terrain?patch.terrain[i]:0);
      if(banks)h+=Math.min(18,depth*.82)*extra[i];
      // Soften the approach to a raised entrance. Leave the sides unshovelled.
      if(landing){
        const x=(p.getX(i)-landing.x)/landing.rx,z=(p.getZ(i)-landing.z)/landing.rz;
        const keep=smooth(Math.hypot(x,z),.86,1.56);
        h=mix(Math.min(h,landing.limit),h,keep);
      }
    }else h=snowHeight(depth,base[i],extra[i]);
    const under=deck && p.getX(i)>=deck.min.x && p.getX(i)<=deck.max.x
      && p.getZ(i)>=deck.min.z && p.getZ(i)<=deck.max.z;
    p.setY(i,under?Math.min(h,deck.min.y):h);
  }
  p.needsUpdate=true;
  plane.computeVertexNormals();
  plane.computeBoundingBox();
  plane.computeBoundingSphere();
}

// Match the two rendered triangles of a PlaneGeometry cell, including the
// diagonal between its bottom left and top right vertices.
export function heightAt(plane,x,z){
  const {width,height,widthSegments:nx,heightSegments:nz}=plane.parameters;
  const u=T.MathUtils.clamp((x/width+.5)*nx,0,nx);
  const v=T.MathUtils.clamp((z/height+.5)*nz,0,nz);
  const i=Math.min(Math.floor(u),nx-1),j=Math.min(Math.floor(v),nz-1);
  const p=plane.attributes.position,k=j*(nx+1)+i,b=k+nx+1;
  const dx=u-i,dz=v-j;
  if(dx+dz<=1)return (1-dx-dz)*p.getY(k)+dx*p.getY(k+1)+dz*p.getY(b);
  return (dx+dz-1)*p.getY(b+1)+(1-dx)*p.getY(b)+(1-dz)*p.getY(k+1);
}
