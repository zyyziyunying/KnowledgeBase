import * as T from '../vendor/three-r180/three.module.min.js';
import {SIZE,RES} from './walk-model.mjs';
import {makePatterns,buildField,surfaceHeight,N,STEP} from '../accumulation/snowfield.mjs';
import {powderGLSL} from '../accumulation/snow-powder.mjs';

const shadow=`
  uniform vec2 body;
  uniform bool shadows;
  uniform vec3 leftFoot,rightFoot;
  float footAO(vec2 p,vec3 foot){
    return exp(-64.*dot(p-foot.xy,p-foot.xy)-foot.z*12.);
  }
  float shade(vec2 p){
    if(!shadows)return 1.;
    vec2 q=p-body;
    float a=clamp(dot(q,vec2(.53,.28))/.36,0.,1.);
    vec2 b=q-a*vec2(.53,.28);
    float silhouette=1.-smoothstep(.125,.32,length(b));
    float feet=footAO(p,leftFoot)+footAO(p,rightFoot);
    return 1.-.34*silhouette-.19*feet-.16*exp(-5.*dot(q,q));
  }
`;

function meadow(uniforms){
  const group=new T.Group();
  let seed=519;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const soil=new T.PlaneGeometry(SIZE,SIZE);
  soil.rotateX(-Math.PI/2);
  group.add(new T.Mesh(soil,new T.ShaderMaterial({
    uniforms,
    vertexShader:`varying vec2 p;
      void main(){
        p=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:shadow+`
      varying vec2 p;
      void main(){
        vec3 c=vec3(.047,.122,.035)*(.93+.12*sin(p.x*3.+p.y*5.));
        gl_FragColor=vec4(c*shade(p),1.);
        #include <colorspace_fragment>
      }`
  })));
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-.63,.58,0,.63,.58,0,0,1,0],3));
  geo.setIndex([0,1,2,1,3,2,2,3,4]);
  const roots=[],traits=[];
  const count=208;
  for(let i=0;i<count;i++)for(let j=0;j<count;j++){
    const x=((i+rand())/count-.5)*SIZE,z=((j+rand())/count-.5)*SIZE;
    const patch=Math.sin(2.43*x+Math.cos(z*4.2))+Math.sin(z*2.8-x*.68)+.5*Math.sin(x*9.-z*5.);
    const height=(.083+.064*rand())*(1+.10*patch);
    const hue=.43+.135*patch+.24*(rand()-.5);
    for(let k=0;k<3;k++){
      const angle=2.094*(k+rand());
      const dx=Math.cos(angle),dz=Math.sin(angle);
      roots.push(x+.011*dx,z+.011*dz,height*(.76+.35*rand()),hue);
      traits.push(dx,dz,.011+.012*rand(),.14+rand()*.52);
    }
  }
  geo.instanceCount=roots.length/4;
  geo.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(roots),4));
  geo.setAttribute('traits',new T.InstancedBufferAttribute(new Float32Array(traits),4));
  const leaves=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:shadow+`
      attribute vec4 root,traits;
      uniform sampler2D grassMap;
      uniform bool packedMode;
      uniform float grassHeight;
      varying vec3 leaf;
      void main(){
        vec4 sampleValue=texture2D(grassMap,root.xy/${SIZE}.+.5);
        vec2 push=((packedMode?sampleValue.ba:sampleValue.rg)*255.-128.)/127.;
        float load=min(1.,length(push));
        float h=position.y;
        vec2 dir=traits.xy;
        vec2 edge=vec2(-dir.y,dir.x)*traits.z*position.x;
        vec2 lean=dir*traits.w*h*(1.-load)+push*(.75+.24*h);
        vec2 p=root.xy+edge+root.z*h*lean;
        float y=grassHeight*root.z*h*mix(1.-.12*h*h,.033,load);
        vec3 tip=mix(vec3(.071,.307,.104),vec3(.693,.805,.133),root.w);
        leaf=mix(vec3(.021,.102,.046),tip,h)*(.84+.16*dir.x)*shade(p);
        leaf*=1.-.62*load;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,y,p.y,1.);
      }`,
    fragmentShader:`varying vec3 leaf;
      void main(){
        gl_FragColor=vec4(leaf,1.);
        #include <colorspace_fragment>
      }`
  }));
  leaves.frustumCulled=false;
  group.add(leaves);
  return group;
}

function courtyard(uniforms){
  const heights=surfaceHeight(buildField(makePatterns(127),.24,'D',50),true);
  function height(x,z){
    const u=x/STEP+(N-1)/2,v=z/STEP+(N-1)/2;
    const i=Math.floor(u),j=Math.floor(v);
    const row=k=>T.MathUtils.lerp(heights[k*N+i],heights[k*N+i+1],u-i);
    return T.MathUtils.lerp(row(j),row(j+1),v-j)-.2;
  }
  const geo=new T.PlaneGeometry(SIZE,SIZE,512,512);
  geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position;
  for(let k=0;k<pos.count;k++)pos.setY(k,height(pos.getX(k),pos.getZ(k)));
  geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      uniform sampler2D snowMap;
      varying vec3 p,n;
      void main(){
        p=position;
        n=normal;
        p.y-=.012*texture2D(snowMap,p.xz/${SIZE}.+.5).r;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:shadow+powderGLSL+`
      varying vec3 p,n;
      uniform sampler2D snowMap;
      void main(){
        vec2 uv=p.xz/${SIZE}.+.5;
        vec2 dx=vec2(1./${RES}.,0.);
        float a=texture2D(snowMap,uv+dx).r-texture2D(snowMap,uv-dx).r;
        float b=texture2D(snowMap,uv+dx.yx).r-texture2D(snowMap,uv-dx.yx).r;
        vec3 normalField=normalize(n+vec3(a,0.,b)*(.006*${RES}./${SIZE}.));
        vec3 powder=snowPowder(p.xz,2.);
        float light=dot(normalField,normalize(vec3(-1.,.36,-.52)));
        float sun=smoothstep(-.1,.78,light+.085*powder.x);
        vec3 snow=vec3(.22,.374,.62)+vec3(.95,.74,.51)*sun;
        snow*=1.+.13*powder.x+.055*powder.y;
        snow+=.26*powder.z;
        snow*=1.-vec3(.73,.61,.4)*texture2D(snowMap,uv).g;
        snow*=mix(vec3(.16,.32,.58),vec3(1.),shade(p.xz));
        gl_FragColor=vec4(snow,1.);
        #include <colorspace_fragment>
      }`
  }));
  return {mesh,height};
}

function texture(grid){
  const tex=new T.DataTexture(grid.data,grid.n,grid.n,grid.stride===4?T.RGBAFormat:T.RGFormat);
  tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

export function terrain(scene){
  const uniforms={
    shadows:{value:true},grassHeight:{value:1},
    body:{value:new T.Vector2()},leftFoot:{value:new T.Vector3()},rightFoot:{value:new T.Vector3()},
    grassMap:{value:null},snowMap:{value:null},packedMode:{value:false}
  };
  const grass=meadow(uniforms), snow=courtyard(uniforms);
  scene.add(grass,snow.mesh);
  const flat=()=>0;
  let current;
  return (w,tracks,winter,grassDirty,snowDirty,options={})=>{
    uniforms.shadows.value=options.shadows!==false;
    uniforms.grassHeight.value=options.tall?2.25:1;
    const {grassMap,snowMap,packedMode,body,leftFoot,rightFoot}=uniforms;
    if(current!==tracks){
      for(const tex of new Set([grassMap.value,snowMap.value]))tex?.dispose();
      packedMode.value=tracks.mode==='packed';
      snowMap.value=texture(tracks.snow);
      grassMap.value=packedMode.value?snowMap.value:texture(tracks.grass);
      current=tracks;
    }else{
      if(grassDirty)grassMap.value.needsUpdate=true;
      if(snowDirty)snowMap.value.needsUpdate=true;
    }
    body.value.set(w.x,w.z);
    const [l,r]=w.feet;
    leftFoot.value.set(l.x,l.z,l.lift);
    rightFoot.value.set(r.x,r.z,r.lift);
    grass.visible=!winter;
    snow.mesh.visible=winter;
    return winter?snow.height:flat;
  };
}
