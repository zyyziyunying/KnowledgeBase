import * as T from '../vendor/three-r180/three.module.min.js';
import {makePatterns,buildField,surfaceHeight,N,STEP} from '../accumulation/snowfield.mjs';
import {powderGLSL} from '../accumulation/snow-powder.mjs';
import {soleDistance} from './footstep.mjs';
import {footprint,depression} from './step-print.mjs';

export function snow(){
  const field=buildField(makePatterns(127),.24,'D',50);
  const heights=surfaceHeight(field,true);
  // Only refine the rows and columns through the print (5 mm near the sole).
  // Interpolate the same W11 heights in both modes. Cache both sets of normals.
  function axis(center,radius){
    const points=[];
    for(let i=0;i<N;i++){
      const parts=i>=center-radius && i<center+radius ? 10 : 1;
      for(let k=0;k<parts;k++) points.push(i+k/parts);
    }
    return points;
  }
  const xs=axis(165,4), zs=axis(150,2);
  const surface=new T.PlaneGeometry(1,1,xs.length-1,zs.length-1);
  const pos=surface.attributes.position;
  const distance=new T.BufferAttribute(new Float32Array(pos.count),1);
  let i=0;
  for(const v of zs) for(const u of xs){
    const x=(u-165)*STEP,z=(v-150)*STEP;
    const a=Math.floor(u), b=Math.floor(v), c=Math.min(N-1,a+1);
    const row=j=>T.MathUtils.lerp(heights[j*N+a],heights[j*N+c],u-a);
    const h=T.MathUtils.lerp(row(b),row(Math.min(N-1,b+1)),v-b)-heights[150*N+165];
    pos.setXYZ(i,x,h,z);
    distance.setX(i++,soleDistance(x,z));
  }
  surface.setAttribute('sole',distance);
  surface.computeVertexNormals();
  const pressed=pos.clone(), restNormal=surface.attributes.normal.clone();
  for(let k=0;k<pos.count;k++){
    pressed.setY(k,pos.getY(k)-depression(pos.getX(k),pos.getZ(k)));
  }
  surface.setAttribute('position',pressed);
  surface.computeVertexNormals();
  const pressedNormal=surface.attributes.normal;
  function setShape(dent){
    surface.setAttribute('position',dent?pressed:pos);
    surface.setAttribute('normal',dent?pressedNormal:restNormal);
  }

  const shoe={value:new T.Vector3()}, stamp={value:0};
  const mat=new T.ShaderMaterial({
    uniforms:{shoe,stamp},
    vertexShader:`
      attribute float sole;
      varying vec3 p,n;
      varying float d;
      void main(){
        d=sole;
        p=position;
        n=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 p,n;
      varying float d;
      uniform vec3 shoe;
      uniform float stamp;
      ${powderGLSL}
      void main(){
        vec3 grain=snowPowder(p.xz+vec2(.275,-.475),length(cameraPosition-p));
        vec3 light=normalize(vec3(-1.,.31,-.48));
        float sun=smoothstep(-.03,.68,dot(normalize(n),light)+.12*grain.x);
        vec3 col=vec3(.22,.38,.63)+vec3(.99,.76,.52)*sun;
        col*=1.+.15*grain.x+.06*grain.y;
        col+=.29*grain.z;
        vec2 q=(p.xz-shoe.xz-vec2(.36,.15)*shoe.y)/vec2(.197,.09);
        float shadow=(1.-smoothstep(.38,1.23+shoe.y*2.,length(q)))*exp(-8.*shoe.y);
        col*=1.-vec3(.7,.58,.39)*shadow;
        float x=p.x,z=p.z;
        float tread=1.-smoothstep(.21,.36,abs(fract((x-.55*abs(z))*47.)-.5));
        float mask=1.-smoothstep(.88,1.11,d+grain.x*.12);
        float contact=mix(.37,1.,smoothstep(.011,.026,abs(x+.037)));
        col*=1.-stamp*mask*contact*(.67+.33*tread)*vec3(.65,.51,.34);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  });
  const group=new T.Mesh(surface,mat);
  return {group,update(s,keep,dent){
    shoe.value.set(s.x,s.y,0);
    const print=footprint(s,keep);
    setShape(dent && print.visible);
    stamp.value=print.visible?1:0;
    return '盖印 '+print.count+' 次 · '+(print.visible?'有印':'无印');
  }};
}
