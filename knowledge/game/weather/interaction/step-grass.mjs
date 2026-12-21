import * as T from '../vendor/three-r180/three.module.min.js';
import {pressure,soleDistance,ease} from './footstep.mjs';

export function grass() {
  const group = new T.Group();
  let seed = 515;
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const load = {value:0}, shoe = {value:new T.Vector3()};
  const shade = `
    uniform vec3 shoe;
    float shadow(vec2 p) {
      vec2 q = (p-shoe.xz-vec2(.36,.15)*shoe.y)/vec2(.21,.105);
      return 1.-.58*(1.-smoothstep(.2,1.28+shoe.y*2.,length(q)))*exp(-7.*shoe.y);
    }
  `;
  const soil = new T.Mesh(new T.PlaneGeometry(15,15), new T.ShaderMaterial({
    uniforms:{shoe},
    vertexShader:`
      varying vec2 p;
      void main(){
        p=vec2(position.x,-position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:shade+`
      varying vec2 p;
      void main(){
        float sand=fract(sin(dot(floor(p*480.),vec2(21.71,59.43)))*3173.4);
        float edge=smoothstep(.29,.56,length(p*vec2(.88,1.18)));
        vec3 c=mix(vec3(.049,.090,.026),vec3(.28,.34,.175),edge);
        c*=1.+.06*sin(15.*p.x+5.*sin(p.y*4.))+.11*(sand-.5);
        gl_FragColor=vec4(c*shadow(p),1.);
        #include <colorspace_fragment>
      }`
  }));
  soil.rotation.x=-Math.PI/2;
  group.add(soil);

  // One tapered ribbon in local coordinates, six sections from root to tip.
  const mesh = new T.InstancedBufferGeometry();
  const vertices=[], indices=[], roots=[], traits=[];
  for(let i=0;i<=6;i++){
    for(const side of [-1,1]) vertices.push(side,i/6,0);
    const a=i*2;
    if(i) indices.push(a-2,a-1,a,a,a-1,a+1);
  }
  mesh.setIndex(indices);
  mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  for(let i=0;i<3200;i++){
    const angle=random()*Math.PI*2, r=Math.sqrt(random());
    const cx=.53*r*Math.cos(angle), cz=.395*r*Math.sin(angle);
    const border=1-ease((r-.72)/.28);
    if(random()>.09+border) continue;
    const height=(.047+.043*random())*(.34+.66*border);
    const tint=random()*.6+.2+.2*Math.sin(cx*15+Math.sin(cz*17));
    for(let j=0;j<5;j++){
      const a=random()*Math.PI*2;
      const x=cx+.007*Math.cos(a), z=cz+.007*Math.sin(a);
      const weight=1-ease((soleDistance(x,z)-1)/.87);
      roots.push(x,z,height*(.74+.36*random()),weight);
      traits.push(a,.003+.003*random(),tint,.12+random()*.48);
    }
  }
  mesh.instanceCount=roots.length/4;
  mesh.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(roots),4));
  mesh.setAttribute('traits',new T.InstancedBufferAttribute(new Float32Array(traits),4));
  const material = new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{load,shoe},
    vertexShader:shade+`
      attribute vec4 root, traits;
      uniform float load;
      varying vec3 colorLeaf;
      void main(){
        float h=position.y;
        float bend=load*root.w;
        vec2 dir=vec2(cos(traits.x),sin(traits.x));
        vec2 outDir=normalize(vec2(.22+root.x*2.,root.y*21.)+.16*dir+vec2(.001,0.));
        vec2 w=vec2(-dir.y,dir.x)*traits.y*position.x*(1.-pow(h,1.65));
        vec2 lean=mix(dir*traits.w*h,outDir*(.76+.23*h),bend);
        vec2 p=root.xy+w+root.z*h*lean;
        float y=h*root.z*mix(1.-.18*h*h,.025,bend);
        float sun=.8+.2*dir.x;
        vec3 tip=mix(vec3(.16,.43,.078),vec3(.69,.82,.18),traits.z);
        colorLeaf=mix(vec3(.012,.068,.025),tip,pow(h,.92))*sun;
        colorLeaf*=shadow(p)*(1.-.56*bend);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,y,p.y,1.);
      }`,
    fragmentShader:`
      varying vec3 colorLeaf;
      void main(){
        gl_FragColor=vec4(colorLeaf,1.);
        #include <colorspace_fragment>
      }`
  });
  const patch = new T.Mesh(mesh,material);
  patch.frustumCulled=false;
  group.add(patch);
  return {group, update(s, gradual){
    shoe.value.set(s.x,s.y,0);
    load.value=pressure(s,gradual);
    return '中心倒伏 '+Math.round(100*load.value)+'%';
  }};
}
