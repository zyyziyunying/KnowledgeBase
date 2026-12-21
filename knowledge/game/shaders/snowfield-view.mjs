import * as T from './vendor/three-r180/three.module.min.js';
import {SIZE,N,STEP,makePatterns,buildField,surfaceHeight,stats,maxChange} from './snowfield.mjs';

const $=s=>document.querySelector(s);
const canvas=$('canvas');
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio));
renderer.setClearColor(0,0);
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(44,1,.035,125);
const top=new T.OrthographicCamera(-8,8,8,-8,.1,60);
top.position.set(0,15,0);top.up.set(0,0,-1);top.lookAt(0,0,0);
let seed=127,mode='D',view='slope',highLight=false,map=false,holding=false;
let pitch,yaw,distance,patterns,field,heights,terrain=true,scale,depth;
const presets={slope:[.264,.02,5.1],low:[.115,.12,4.3],top:[Math.PI/2,0,16]};
const $depth=$('#depth'),$steps=$('#steps');

// One surface. Outside the 16 m sample the mesh repeats with progressively
// wider spacing; the same boundary value and central difference meet at each seam.
const margin=65,side=N+2*margin;
const axis=Int32Array.from({length:side},(_,i)=>{
  const k=i-margin,t=Math.max(-k,k-N+1,0);
  const far=t+Math.round(t*t*t*.0024);
  return k<0?-far:k>=N?N-1+far:k;
});
const geometry=new T.PlaneGeometry(SIZE,SIZE,side-1,side-1);
geometry.deleteAttribute('uv');
const pos=geometry.attributes.position,norm=geometry.attributes.normal;
const shade=new T.BufferAttribute(new Float32Array(side*side*3),3);
geometry.setAttribute('shade',shade);
const source=new Uint32Array(side*side);
const wrap=i=>(i%N+N)%N;
for(let z=0,k=0;z<side;z++){
  for(let x=0;x<side;x++,k++){
    source[k]=wrap(axis[z])*N+wrap(axis[x]);
    pos.setXYZ(k,(axis[x]+.5)*STEP-SIZE/2,0,(axis[z]+.5)*STEP-SIZE/2);
  }
}

const material=new T.ShaderMaterial({
  uniforms:{lightDir:{value:new T.Vector3()},heat:{value:false},ceiling:{value:1},zenith:{value:0}},
  vertexShader:`
    attribute vec3 shade;
    varying vec3 wp, wn;
    varying vec2 illumination;
    varying float snowDepth;
    void main(){
      wp=position;
      wn=normal;
      illumination=shade.xy;
      snowDepth=shade.z;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `,
  fragmentShader:`
    uniform vec3 lightDir;
    uniform bool heat;
    uniform float ceiling,zenith;
    varying vec3 wp,wn;
    varying vec2 illumination;
    varying float snowDepth;
    float hash(vec2 p){
      vec3 v=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
      v+=dot(v,v.yzx+19.19);
      return fract((v.x+v.y)*v.z);
    }
    float valueNoise(vec2 p){
      vec2 q=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(q),hash(q+vec2(1,0)),f.x),
                 mix(hash(q+vec2(0,1)),hash(q+1.),f.x),f.y);
    }
    vec3 thickness(){
      float u=clamp(snowDepth/ceiling,0.,1.);
      vec3 a=mix(vec3(.011,.036,.127),vec3(.104,.54,.59),min(1.,2.*u));
      vec3 col=mix(a,vec3(1.,.897,.632),max(0.,2.*u-1.));
      float h=snowDepth*10.;
      float slope=max(fwidth(h),.0001);
      float line=1.-smoothstep(.2,1.1,abs(fract(h+.5)-.5)/slope);
      col*=1.-.26*line*(1.-smoothstep(.15,.55,slope));
      float outer=max(abs(wp.x),abs(wp.z));
      return mix(col,vec3(.73,.82,.90),smoothstep(7.96,8.,outer));
    }
    vec3 snow(){
      vec3 v=cameraPosition-wp;
      float dist=length(v);
      v/=dist;
      vec3 n=normalize(wn);
      vec2 p=wp.xz;
      // World-fixed powder and small wind-swept striations, shaded only.
      float nearFade=1.-smoothstep(6.,17.,dist);
      float grain=valueNoise(p*178.);
      float grit=valueNoise(p*60.);
      vec2 f=vec2(p.x*.78+p.y*.32,p.y-.18*p.x);
      f.y+=.083*valueNoise(p*2.5)+.028*valueNoise(p*7.);
      float wind=valueNoise(f*vec2(4.,30.))-.5;
      float rough=(.52*(grain-.5)+.33*(grit-.5)+.15*wind)*nearFade;
      float NoL=dot(n,lightDir);
      float diffuse=smoothstep(-.12,.68,NoL+rough*.10);
      float lit=illumination.x;
      float occ=clamp(illumination.y,0.,1.);
      float facing=clamp(dot(n,v),0.,1.);
      float rim=pow(1.-facing,3.);
      vec3 ambient=mix(vec3(.087,.16,.35),vec3(.26,.434,.687),.42+.44*n.y-.57*occ);
      ambient*=.83-.2*occ+.12*n.y;
      vec3 direct=mix(vec3(1.19,.797,.42),vec3(.69,.612,.53),zenith);
      float sun=lit*(.047+.88*diffuse);
      vec3 col=ambient+direct*sun;
      col+=vec3(.046,.073,.094)*rim*(.64+.36*lit);
      col+=vec3(.08,.054,.026)*lit*pow(max(0.,dot(n,normalize(lightDir+v))),20.);
      col*=1.+rough*.17+.046*wind*nearFade;
      float flash=pow(hash(floor(p*260.)),95.)*nearFade;
      col+=flash*vec3(1.,.94,.82)*(.08+.79*sun);
      vec3 hot=max(vec3(0.),col-.75);
      col=min(vec3(.75),col)+.25*(1.-exp(-4.*hot));
      float fog=1.-exp(-.0027*pow(max(0.,length(wp.xz-cameraPosition.xz)-4.),2.));
      vec3 air=mix(vec3(.425,.591,.79),vec3(.91,.827,.788),smoothstep(14.,36.,dist));
      return mix(col,air,fog);
    }
    void main(){
      gl_FragColor=vec4(heat?thickness():snow(),1.);
      #include <colorspace_fragment>
    }
  `
});
const surface=new T.Mesh(geometry,material);
scene.add(surface);

// Unit light points from each cell towards the sky. The horizon query also
// includes other snow crests. Cache it on the grid, independent of camera.
function upload(){
  const altitude=highLight ? .80 : .205;
  material.uniforms.lightDir.value.set(-1,altitude,-.48).normalize();
  material.uniforms.zenith.value=highLight?1:0;
  const data=new Float32Array(N*N*4);
  const along=Int32Array.from([1,2,3,4,5,6,8,10,12,15,18,22,27,33,40,49,60,74,90,110,135,165]);
  for(let j=0,k=0;j<N;j++){
    const up=wrap(j-1)*N,down=wrap(j+1)*N;
    for(let i=0;i<N;i++,k++){
      const h=heights[k],a=heights[j*N+wrap(i-1)],b=heights[j*N+wrap(i+1)],c=heights[up+i],d=heights[down+i];
      data[4*k]=(a-b)/(2*STEP);
      data[4*k+1]=(c-d)/(2*STEP);
      let horizon=-1;
      for(let m=0;m<along.length;m++){
        const dx=along[m],z=j-dx*.48,z0=Math.floor(z),dz=z-z0;
        const col=wrap(i-dx),lo=heights[wrap(z0)*N+col],hi=heights[wrap(z0+1)*N+col];
        horizon=Math.max(horizon,(lo+(hi-lo)*dz-h-.009)/(dx*STEP));
      }
      data[4*k+2]=T.MathUtils.smoothstep(altitude-horizon,-.105,.085);
      let concavity=0;
      for(const r of [4,11,25]){
        const diff=heights[j*N+wrap(i-r)]+heights[j*N+wrap(i+r)]+heights[wrap(j-r)*N+i]+heights[wrap(j+r)*N+i]-4*h;
        concavity+=Math.max(0,diff)/(4*r*STEP);
      }
      data[4*k+3]=Math.min(1,concavity*1.6);
    }
  }
  for(let k=0;k<source.length;k++){
    const s=source[k],i=4*s;
    pos.setY(k,heights[s]);norm.setXYZ(k,data[i],1,data[i+1]);
    shade.setXYZ(k,data[i+2],data[i+3],field[s]);
  }
  pos.needsUpdate=norm.needsUpdate=shade.needsUpdate=true;
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
}

function render(){
  if(!field)return;
  const aspect=camera.aspect;
  material.uniforms.heat.value=map;
  if(map){
    const y0=$('main').classList.contains('clean')?0:$('header').getBoundingClientRect().bottom;
    const y1=$('main').classList.contains('clean')?canvas.clientHeight:$('footer').getBoundingClientRect().top;
    const reserve=$('main').classList.contains('clean')?12:canvas.clientWidth-$('#legend').getBoundingClientRect().left+8;
    const px=Math.max(80,Math.min(y1-y0-16,canvas.clientWidth-2*reserve));
    const unit=SIZE/px;
    top.left=-unit*canvas.clientWidth/2;top.right=-top.left;
    top.top=(y0+y1)*.5*unit;top.bottom=top.top-unit*canvas.clientHeight;
    top.updateProjectionMatrix();
    renderer.render(scene,top);
    return;
  }
  const r=distance*Math.cos(pitch);
  const x=r*Math.sin(yaw),z=r*Math.cos(yaw);
  const here=heights[wrap(Math.floor((z+SIZE/2)/STEP))*N+wrap(Math.floor((x+SIZE/2)/STEP))];
  const level=Math.max(depth+distance*Math.sin(pitch),here+.29);
  camera.position.set(x,level,z);
  camera.lookAt(0,depth,0);
  camera.updateProjectionMatrix();
  const angle=Math.atan2(level-depth,r);
  const horizon=Math.max(0,50-50*Math.tan(angle)/Math.tan(camera.fov*Math.PI/360));
  const blue=highLight?'#87b8e1':'#8aaedb';
  canvas.style.background='linear-gradient('+blue+',#d6e4f3 '+horizon*.56+'%,#f8eae3 '+horizon+'%)';
  renderer.render(scene,camera);
}
function updateHint(){
  const compare=mode==='D'?' · 按住空格看 C':mode==='C'?' · 按住空格看沉降前':'';
  $('#hint').textContent=map?'只看雪厚 · 等厚线间隔 10 cm':'拖动环视 · 滚轮缩放'+compare;
}
function refresh(){
  depth=Number($depth.value)*.01;
  const steps=Number($steps.value);
  const stage=holding?(mode==='D'?'C':'B'):mode;
  field=buildField(patterns,depth,stage,steps);
  scale=Math.ceil(depth*Math.max(stats(patterns.drift).high,stats(patterns.broad).high,stats(patterns.local).high)*10)/10;
  material.uniforms.ceiling.value=scale;
  $('#high').textContent=Math.round(scale*100)+' cm';
  $('#depthOut').value=$depth.value+' cm';
  $('#stepsOut').value=steps;
  $steps.disabled=mode!=='C'&&mode!=='D';
  const {low,high}=stats(field);
  $('#stats').textContent='最薄 '+(100*low).toFixed(1)+'　最厚 '+(100*high).toFixed(1)+' cm';
  if(stage==='C'||stage==='D'){
    const before=stage==='D'?patterns.local:patterns.drift;
    $('#stats').textContent+='　沉降最大变化 '+(100*maxChange(field,before,depth)).toFixed(1)+' cm';
  }
  $('#caption').textContent=({A:'基础缓坡',B:'风积雪脊',C:'雪坡沉降',D:'庭院积雪'})[stage];
  updateHint();
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',stage===b.dataset.mode);
  $('#light').textContent=highLight?'换低位光':'换高位光';
  updateSurface();
}
function updateSurface(){
  $('#terrain').setAttribute('aria-pressed',terrain);
  heights=surfaceHeight(field,terrain);
  upload();render();
}
function selectView(name){
  map=name==='map';
  if(!map){
    view=name;
    [pitch,yaw,distance]=presets[view];
  }
  for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',!map&&view===b.dataset.view);
  $('#map').setAttribute('aria-pressed',map);
  $('#legend').hidden=!map;
  $('#light').disabled=map;
  updateHint();
  render();
}
function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w===0||h===0)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;render();
}
function reset(){
  seed=127;patterns=makePatterns(seed);
  mode='D';holding=false;highLight=false;
  terrain=true;$depth.value=20;$steps.value=50;
  selectView('slope');refresh();
}
function clean(on){
  $('main').classList.toggle('clean',on);$('#restore').hidden=!on;render();
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;holding=false;refresh();};
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>selectView(b.dataset.view);
$('#map').onclick=()=>selectView(map?view:'map');
$('#seed').onclick=()=>{seed+=137;patterns=makePatterns(seed);refresh();};
$('#light').onclick=()=>{highLight=!highLight;refresh();};
$('#terrain').onclick=()=>{terrain=!terrain;updateSurface();};
$('#reset').onclick=reset;
$('#hide').onclick=()=>clean(true);
$('#restore').onclick=()=>clean(false);
let pending;
$depth.oninput=$steps.oninput=()=>{
  cancelAnimationFrame(pending);pending=requestAnimationFrame(refresh);
};
let drag=null;
canvas.onpointerdown=e=>{
  if(map)return;
  canvas.setPointerCapture(e.pointerId);
  drag=[e.clientX,e.clientY,pitch,yaw];
};
canvas.onpointermove=e=>{
  if(!drag||map)return;
  yaw=drag[3]-(e.clientX-drag[0])*.006;
  pitch=T.MathUtils.clamp(drag[2]+(e.clientY-drag[1])*.004,.06,Math.PI/2);
  render();
};
canvas.onlostpointercapture=()=>drag=null;
canvas.onwheel=e=>{
  if(map)return;
  e.preventDefault();
  distance=T.MathUtils.clamp(distance*Math.exp(.001*e.deltaY),1.4,19);render();
};
function release(){if(holding){holding=false;refresh();}}
window.onkeydown=e=>{
  if(e.key==='Escape')clean(false);
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.code==='Space'&&(mode==='C'||mode==='D')){
    e.preventDefault();if(!holding){holding=true;refresh();}
  }else if(['a','b','c','d'].includes(e.key)&&!e.repeat){mode=e.key.toUpperCase();holding=false;refresh();}
};
window.onkeyup=e=>{if(e.code==='Space')release();};
window.onblur=release;
resize();reset();
$('#message').hidden=true;
new ResizeObserver(resize).observe(canvas);
