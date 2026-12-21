import * as T from '../vendor/three-r180/three.module.min.js';
import {width} from './footstep.mjs';

// A small hiking shoe with a flat outsole. Local origin is the sole centre.
export function makeShoe(){
  const shoe=new T.Group();
  const rubber=0x343336, leather=0xc35522, cream=0xffde95;
  function add(geometry,color,x=0,y=0,z=0){
    const part=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.82}));
    part.position.set(x,y,z);
    shoe.add(part);
    return part;
  }
  function layer(bottom,thickness,scale,color){
    const shape=new T.Shape();
    for(const side of [1,-1]){
      for(let i=0;i<=72;i++){
        const x=side*(i/240-.15);
        if(i===0 && side===1) shape.moveTo(x,0);
        else shape.lineTo(x,width(x)*side);
      }
    }
    shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{depth:thickness-.004,bevelSize:.002,
      bevelThickness:.002,bevelSegments:3});
    g.rotateX(-Math.PI/2);
    add(g,color,0,bottom+.002).scale.set(scale,1,scale);
  }
  layer(0,.016,1,rubber);
  layer(.015,.012,.99,cream);
  layer(.026,.024,.95,leather);
  function oval(x,y,z,a,b,c,color){
    add(new T.SphereGeometry(1,36,20),color,x,y,z).scale.set(a,b,c);
  }
  oval(.046,.045,0,.099,.034,.056,leather);
  oval(-.049,.057,0,.092,.055,.046,leather);
  oval(-.092,.074,0,.057,.057,.045,leather);
  const cuff=add(new T.TorusGeometry(.039,.012,16,48),0x572e27,-.092,.128);
  cuff.rotation.x=Math.PI/2;
  cuff.scale.x=1.17;
  oval(-.092,.131,0,.04,.005,.032,0x271d1c);
  for(let i=0;i<4;i++){
    const x=.028-i*.021, y=.089+i*.009;
    const path=new T.CatmullRomCurve3([
      new T.Vector3(x-.004,y-.027,-.051),new T.Vector3(x,y,0),new T.Vector3(x+.004,y-.027,.051)
    ]);
    add(new T.TubeGeometry(path,16,.0038,8,false),cream);
    for(const side of [-1,1]) oval(x+side*.004,y-.027,side*.051,.006,.006,.003,rubber);
  }
  return shoe;
}
