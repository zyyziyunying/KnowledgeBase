import * as T from '../vendor/three-r180/three.module.min.js';
import {makeShoe} from './step-shoe.mjs';

export function hiker(scene){
  const body=new T.Group(), shoes=[makeShoe(),makeShoe()];
  scene.add(body,...shoes);
  const cloth=0x23727b, coat=0xf49a26, skin=0xffbb82, dark=0x382e3a;
  const sphere=new T.SphereGeometry(1,24,16);
  function part(parent,color,x,y,z,w,h,d){
    const mesh=new T.Mesh(sphere,new T.MeshStandardMaterial({color,roughness:.9}));
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    parent.add(mesh);
    return mesh;
  }
  // Local +X faces forward. The backpack and scarf make turns legible from above.
  part(body,0x293e55,0,.58,0,.154,.145,.193);
  part(body,coat,0,.765,0,.184,.254,.222);
  part(body,0xbd5428,-.192,.76,0,.119,.194,.189);
  part(body,0x893b28,-.27,.72,0,.065,.104,.145);
  part(body,0xf3d49c,-.213,.91,0,.10,.081,.227);
  part(body,0x9d462a,.006,1.103,0,.224,.227,.23);
  part(body,skin,.064,1.10,0,.199,.187,.208);
  part(body,0xd55439,.004,.954,0,.205,.074,.234);
  part(body,0xef6340,.119,.873,.147,.053,.135,.052).rotation.x=.38;
  part(body,cloth,0,1.254,0,.25,.212,.256);
  part(body,0x174856,0,1.22,0,.267,.087,.265);
  part(body,0xffdf9a,0,1.469,0,.08,.079,.08);
  const arms=[],legs=[];
  for(const side of [-1,1]){
    part(body,skin,.009,1.084,side*.21,.049,.055,.036);
    part(body,dark,.244,1.105,side*.078,.022,.036,.021);
    part(body,0xe98d70,.219,1.064,side*.119,.016,.015,.026);
    part(body,0x803c2b,.104,.828,side*.155,.038,.12,.03);
    const arm=new T.Group();
    body.add(arm);
    arm.position.set(0,.89,side*.212);
    part(arm,coat,0,-.127,side*.024,.083,.188,.085);
    part(arm,cloth,.03,-.286,side*.033,.067,.081,.066);
    arms.push(arm);
    legs.push([part(scene,0x34495d,0,0,0,.079,1,.078),part(scene,0x29435a,0,0,0,.065,1,.065)]);
  }
  const up=new T.Vector3(0,1,0);
  function link(limb,start,end){
    const axis=end.clone().sub(start);
    limb.position.lerpVectors(start,end,.5);
    limb.scale.y=axis.length()/2+.045;
    limb.quaternion.setFromUnitVectors(up,axis.normalize());
  }
  return (w,height)=>{
    const s=w.swing, phase=s?Math.sin(s.phase*Math.PI):0;
    body.position.set(w.x,height(w.x,w.z)+phase*.029,w.z);
    body.rotation.y=-w.a;
    body.rotation.z=-phase*.047;
    body.updateMatrixWorld();
    for(let i=0;i<2;i++){
      const f=w.feet[i], side=i?1:-1, shoe=shoes[i];
      shoe.position.set(f.x,height(f.x,f.z)+f.lift,f.z);
      shoe.rotation.y=-f.a;
      const hip=body.localToWorld(new T.Vector3(0,.58,side*.101));
      const ankle=shoe.localToWorld(new T.Vector3(-.064,.117,0));
      const axis=ankle.clone().sub(hip);
      const bend=Math.sqrt(Math.max(.001,.262**2-axis.lengthSq()*.25));
      const forward=new T.Vector3(Math.cos(w.a),0,Math.sin(w.a));
      const line=axis.normalize();
      forward.addScaledVector(line,-forward.dot(line)).normalize();
      const knee=new T.Vector3().lerpVectors(hip,ankle,.5).addScaledVector(forward,bend);
      link(legs[i][0],hip,knee);
      link(legs[i][1],knee,ankle);
      const offset=(f.x-w.x)*Math.cos(w.a)+(f.z-w.z)*Math.sin(w.a);
      arms[i].rotation.z=-T.MathUtils.clamp(offset*2.2,-.6,.6);
    }
  };
}
