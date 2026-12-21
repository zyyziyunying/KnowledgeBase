import {ease,soleDistance} from './footstep.mjs';
import {depression} from './step-print.mjs';

export const SIZE=8, RES=1024, HZ=120, REST=1.65;
const clamp=(x,r)=>Math.max(-r,Math.min(r,x));
const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));

function target(body,side,lead){
  const {x,z,a}=body, c=Math.cos(a), s=Math.sin(a);
  return {x:x+c*lead-s*side*.107,z:z+s*lead+c*side*.107,a,lift:0};
}

// The two initial contacts count as standing, not as steps taken.
export class Walker {
  constructor(x=0,z=0,a=Math.PI/2){
    Object.assign(this,{x,z,a,clock:0,count:0,travel:0,swing:null,next:0,tail:[],brush:[],lastBrush:-1});
    this.feet=[target(this,-1,0),target(this,1,0)];
  }
  tick(dx,dz,fast=false){
    const dt=1/HZ;
    this.clock+=dt;
    for(const queue of [this.tail,this.brush]){
      while(queue.length && this.clock-queue[0].time>=REST)queue.shift();
    }
    const length=Math.hypot(dx,dz),speed=fast?1.95:1.28;
    let moved=0;
    if(length>.001){
      const angle=Math.atan2(dz,dx);
      this.a+=clamp(delta(this.a,angle),dt*10);
      const distance=dt*speed;
      const nx=clamp(this.x+dx*distance/length,3.55);
      const nz=clamp(this.z+dz*distance/length,3.55);
      moved=Math.hypot(nx-this.x,nz-this.z);
      this.x=nx;this.z=nz;this.travel+=moved;
    }
    // Cosmetic sweep between the two ankle paths. One foot always supports
    // this gait. These extra samples never count as landings or stamp snow.
    if(moved && this.travel-this.lastBrush>=.09){
      this.brush.push({x:this.x,z:this.z,a:Math.atan2(dz,dx),time:this.clock,sweep:true});
      this.lastBrush=this.travel;
    }
    if(moved && !this.swing){
      const from=this.feet[this.next];
      this.tail.push({...from,time:this.clock});
      this.swing={index:this.next,from,phase:0};
    }
    const swing=this.swing;
    if(!swing)return;
    const {index,from}=swing;
    // Finish a pending step on release. Never drag the supporting foot.
    const period=fast ? .225 : .30;
    swing.phase=Math.min(1,swing.phase+dt/(moved?period:.14));
    const u=swing.phase,k=ease(u);
    const goal=target(this,index?1:-1,moved?speed*period*.45:0);
    if(u>=1-1e-9){
      this.feet[index]=goal;
      this.next=1-index;
      this.swing=null;
      this.count++;
      return goal;
    }
    this.feet[index]={x:from.x+(goal.x-from.x)*k,z:from.z+(goal.z-from.z)*k,
      a:from.a+delta(from.a,goal.a)*k,lift:.16*Math.sin(Math.PI*u)};
  }
  contacts(sweep){
    // Near ties go to the last writer. Merge both histories chronologically,
    // then let the current feet write last.
    const history=sweep?[...this.brush,...this.tail].sort((a,b)=>a.time-b.time):this.tail;
    const result=history.map(f=>({
      ...f,weight:(f.sweep ? .78 : 1)*(1-ease((this.clock-f.time)/REST))
    }));
    for(const foot of this.feet){
      if(foot.lift<.11)result.push({...foot,weight:1-foot.lift/.11});
    }
    return result;
  }
}

// Timed inputs are identical for all views and storage modes. Pause mid-stride
// just after the final crossing so the wake and the old footprints can be compared.
export const route=[
  [348,1,0],[75,0,0],[348,-1,0],
  [124,0,-1],[348,1,1],[140,0,-1],[108,-1,1]
];
export const routeTicks=route.reduce((n,s)=>n+s[0],0);
export function routeInput(tick){
  for(const [duration,x,z] of route){
    if(tick<duration)return [x,z];
    tick-=duration;
  }
  return [0,0];
}
export function routeStart(){return new Walker(-1.84,0,0)}

function grid(n,stride,offset,storage){
  return {n,stride,offset,data:storage??new Uint8Array(n*n*stride)};
}

// World-space pixel centres, local X points towards the toe.
function visit(layer,foot,radius,write){
  const {n,stride,offset,data}=layer;
  const scale=SIZE/n, c=Math.cos(foot.a), s=Math.sin(foot.a);
  const x0=Math.max(0,Math.floor((foot.x-radius)/scale+n/2));
  const z0=Math.max(0,Math.floor((foot.z-radius)/scale+n/2));
  const x1=Math.min(n,Math.ceil((foot.x+radius)/scale+n/2));
  const z1=Math.min(n,Math.ceil((foot.z+radius)/scale+n/2));
  for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
    const x=(i+.5-n/2)*scale-foot.x,z=(j+.5-n/2)*scale-foot.z;
    write(data,(j*n+i)*stride+offset,x*c+z*s,z*c-x*s,c,s);
  }
}

export class Tracks {
  constructor(mode,previous){
    const packed=mode==='packed', stride=packed?4:2;
    this.mode=mode;
    this.snow=grid(RES,stride,0);
    this.grass=grid(mode==='compact'?256:RES,stride,packed?2:0,packed?this.snow.data:null);
    this.last=[];
    this.sleeping=false;
    const {data,offset}=this.grass;
    for(let i=offset;i<data.length;i+=stride)data[i]=data[i+1]=128;
    if(previous){
      const old=previous.snow;
      for(let j=0;j<RES*RES;j++){
        this.snow.data[stride*j]=old.data[old.stride*j];
        this.snow.data[stride*j+1]=old.data[old.stride*j+1];
      }
    }
  }
  get bytes(){
    return this.snow.data.byteLength+(this.mode==='packed'?0:this.grass.data.byteLength);
  }
  stamp(foot){
    visit(this.snow,foot,.18,(data,i,x,z)=>{
      const d=soleDistance(x,z);
      if(d>=1.15)return;
      const ribs=Math.cos((x-.55*Math.abs(z))*Math.PI*94);
      const mark=(1-ease((d-.87)/.24))*(.35+.65*ease((Math.abs(x+.037)-.01)/.018));
      data[i]=Math.max(data[i],Math.round(255*depression(x,z)/.012));
      data[i+1]=Math.max(data[i+1],Math.round(255*mark*(.8-.2*ribs)));
    });
  }
  bend(walker,sweep=true){
    const idle=!walker.swing && !walker.tail.length && !walker.brush.length;
    if(this.sleeping && idle && this.lastCount===walker.count)return false;
    this.sleeping=idle;
    this.lastCount=walker.count;
    const radius=.27;
    for(const f of this.last)visit(this.grass,f,radius,(data,i)=>{data[i]=data[i+1]=128});
    this.last=walker.contacts(sweep);
    for(const f of this.last)visit(this.grass,f,radius,(data,i,x,z,c,s)=>{
      const w=f.weight*(f.sweep
        ? 1-ease((Math.sqrt(x*x+z*z)-.078)/.145)
        : 1-ease((soleDistance(x,z)-.92)/1.62));
      if(w<=0)return;
      // Strongest contact wins. Equal and opposite footsteps must not cancel.
      if((data[i]-128)**2+(data[i+1]-128)**2>(127*w+.75)**2)return;
      const side=z*8, k=127*w/Math.sqrt(1+side*side);
      data[i]=128+Math.round(k*(c-s*side));
      data[i+1]=128+Math.round(k*(s+c*side));
    });
    return true;
  }
}
