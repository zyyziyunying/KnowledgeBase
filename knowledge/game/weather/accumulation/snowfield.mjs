// Periodic, cell-centred snow depth and ground elevation in metres.
export const SIZE=16, N=320, STEP=SIZE/N;
export const REST=.14, RATE=.19;
const {floor,min,max}=Math;
const fade=t=>t*t*t*(t*(t*6-15)+10);
const wrap=(i,n)=>(i%n+n)%n;
const mix=(a,b,t)=>a+(b-a)*t;

function noiseSource(seed){
  let state=seed|0;
  const cache=new Map();
  function lattice(w,h){
    const key=w*1000+h;
    if(!cache.has(key)){
      const table=Float64Array.from({length:2*w*h},()=>{
        state=(Math.imul(state,1664525)+1013904223)>>>0;
        return state/2147483648-1;
      });
      cache.set(key,table);
    }
    return cache.get(key);
  }
  return (u,v,w,h=w)=>{
    const table=lattice(w,h);
    const x=u*w,z=v*h,i=floor(x),j=floor(z),a=fade(x-i),b=fade(z-j);
    const l=wrap(i,w),r=(l+1)%w,top=wrap(j,h)*w,bot=wrap(j+1,h)*w;
    const dx=x-i,dz=z-j;
    const tl=2*(top+l),tr=2*(top+r),bl=2*(bot+l),br=2*(bot+r);
    return 1.65*mix(
      mix(table[tl]*dx+table[tl+1]*dz,table[tr]*(dx-1)+table[tr+1]*dz,a),
      mix(table[bl]*dx+table[bl+1]*(dz-1),table[br]*(dx-1)+table[br+1]*(dz-1),a),b);
  };
}

export function stats(field){
  let low=Infinity,high=-Infinity,sum=0;
  for(const v of field){low=min(low,v);high=max(high,v);sum+=v;}
  return {low,high,mean:sum/field.length};
}

// Fixed hypothetical site. Cosine lobes meet across the tile boundary.
// Keep the layout independent of both seed and snow depth.
function makeSite(){
  const ground=new Float64Array(N*N),weight=new Float64Array(N*N);
  const wave=x=>Math.cos(2*Math.PI*x/SIZE);
  for(let j=0,k=0;j<N;j++){
    for(let i=0;i<N;i++,k++){
      const x=(i+.5)*STEP-SIZE/2,z=(j+.5)*STEP-SIZE/2;
      const west=Math.exp(3.4*(wave(x+3.65-.95*wave(z-1))-1)+1.12*(wave(z-.45)-1));
      const east=Math.exp(4.3*(wave(x-3.2+.92*wave(z-3))-1)+2.1*(wave(z-2.6)-1));
      const back=Math.exp(.8*(wave(x-2)-1)+2*(wave(z+5.6)-1));
      ground[k]=.28*west+.21*east+.14*back-.035*wave(z-.8);
      weight[k]=min(1,west+east+.72*back);
    }
  }
  return {ground,weight};
}
const site=makeSite();

export function surfaceHeight(depths,terrain){
  return terrain?depths.map((d,k)=>d+site.ground[k]):depths;
}

// The large-scale snow shapes and wind-shaped bands are independent of depth.
export function makePatterns(seed){
  const noise=noiseSource(seed);
  const broad=new Float64Array(N*N),drift=new Float64Array(N*N);
  for(let j=0,k=0;j<N;j++){
    for(let i=0;i<N;i++,k++){
      const u=(i+.5)/N,v=(j+.5)/N;
      const x=u+.059*noise(u,v,4,3)+.014*noise(u,v,9);
      const z=v+.046*noise(u,v,3,4)+.012*noise(u,v,8);
      const a=x+.102*noise(u,v,2,2);
      const b=z+.058*noise(u,v,4,2)+.011*noise(x,z,6,5);
      const land=.63*noise(x,z,3)+.29*noise(x,z,6)+.115*noise(x,z,11);
      const fine=.028*noise(x,z,23)+.011*noise(x,z,45);
      broad[k]=max(.10,1+land+fine);
      // Vary ridge width and break the crest. The shape is a design choice,
      // not a measured wind field. Integer periods keep both edges seamless.
      const mask=.55+.45*noise(x,z,5);
      const band=noise(a,b,4,9)+.24*noise(a,b,9,21);
      const ridge=.55*Math.tanh(band*3.8)+.45*band;
      const ripples=noise(a,b,10,31)+.4*noise(x,z,21,55);
      const raw=broad[k]+(.54+.30*mask)*ridge+.105*mask*ripples;
      drift[k]=.085+Math.log1p(Math.exp(7*(raw-.085)))/7;
    }
  }
  for(const layer of [broad,drift]){
    const {mean}=stats(layer);
    for(let i=0;i<layer.length;i++)layer[i]/=mean;
  }
  // Preserve fine grain in the clearing. Stronger drifts occur in patches.
  const local=broad.map((v,k)=>{
    const u=(k%N+.5)/N,w=(floor(k/N)+.5)/N;
    const edge=site.weight[k];
    const patch=.63+.28*noise(u,w,4,5);
    // A shallow, broken bank along part of the slope, with a soft toe.
    const bank=.34*edge*edge*(1+.65*noise(u,w,6,8));
    return max(.10,1+(.39+.26*edge)*(v-1)+(.065+edge*patch)*(drift[k]-v)
      +bank+.035*noise(u,w,15,17));
  });
  const {mean}=stats(local);
  for(let i=0;i<local.length;i++)local[i]/=mean;
  return {broad,drift,local};
}

// Visit each undirected edge once. Read only the old state for this step.
// Four neighbours * RATE < 1, so even an isolated peak cannot give away
// more than its depth. Boundary flux returns on the opposite side.
export function settle(field,steps,n=N,dx=STEP){
  if(field.length!==n*n||n<3||!(dx>0)||!Number.isInteger(steps)||steps<0)
    throw new RangeError('Invalid snow grid or iteration count');
  let src=Float64Array.from(field),dest=new Float64Array(src.length);
  const limit=REST*dx;
  function exchange(i,j){
    const d=src[i]-src[j];
    const flow=RATE*(d>limit?d-limit:d< -limit?d+limit:0);
    dest[i]-=flow;dest[j]+=flow;
  }
  for(let t=0;t<steps;t++){
    dest.set(src);
    for(let z=0,i=0;z<n;z++){
      for(let x=0;x<n;x++,i++){
        exchange(i,x+1===n?i+1-n:i+1);
        exchange(i,z+1===n?x:i+n);
      }
    }
    const prev=src;src=dest;dest=prev;
  }
  return src;
}

export function buildField(patterns,depth,mode,steps){
  const pattern=mode==='A'?patterns.broad:mode==='D'?patterns.local:patterns.drift;
  const field=pattern.map(v=>depth*v);
  return mode==='C'||mode==='D'?settle(field,steps):field;
}

export function maxChange(field,pattern,depth){
  let delta=0;
  for(let i=0;i<field.length;i++)delta=max(delta,Math.abs(field[i]-depth*pattern[i]));
  return delta;
}
