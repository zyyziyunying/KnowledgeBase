import * as T from './vendor/three-r180/three.module.min.js';
import {contactField,windProfile} from './snow-contact.mjs';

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

export function contactMaps(plane, solids, tufts){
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
  return {plane,base,body,grass,modulation};
}

export function shape(maps,mode,angle,link=true){
  const {plane,body,grass,modulation}=maps;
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

export function snowHeight(depth,base,extra) {
  return depth+Math.min(depth*.6,13)*(base-.5)+Math.min(22,depth*.96)*extra;
}

// The walkable deck is a solid, raised slab. Apply a ceiling only below
// its footprint. A buried lower stair remains a legitimate intersection.
export function updateSurface(maps,extra,depth,deck=null){
  const {plane,base}=maps;
  const p=plane.attributes.position;
  for(let i=0;i<p.count;i++){
    const h=snowHeight(depth,base[i],extra[i]);
    const under=deck && p.getX(i)>=deck.min.x && p.getX(i)<=deck.max.x
      && p.getZ(i)>=deck.min.z && p.getZ(i)<=deck.max.z;
    p.setY(i,under?Math.min(h,deck.min.y):h);
  }
  p.needsUpdate=true;
  plane.computeVertexNormals();
  plane.computeBoundingBox();
  plane.computeBoundingSphere();
}
