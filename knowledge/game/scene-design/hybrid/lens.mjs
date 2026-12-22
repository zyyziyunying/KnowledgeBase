import * as T from '../../weather/vendor/three-r180/three.module.min.js';
export function lens(angle,perspective,width=10.8,x=0,y=1.39,z=0){
  const a=angle*Math.PI/180,d=12,h=width*9/16;
  const c=perspective?new T.PerspectiveCamera(360/Math.PI*Math.atan(h/(2*d)),16/9,.1,40):
    new T.OrthographicCamera(-width/2,width/2,h/2,-h/2,.1,40);
  c.position.set(x,y+d*Math.sin(a),z+d*Math.cos(a));
  c.lookAt(x,y,z);c.updateMatrixWorld();
  return c;
}
export const marks=[[-4,.32,-2],[4,0,-2],[-4,.32,2],[4,0,2],[2.6,2.72,-1.94]];
export function project(camera){
  return marks.map(p=>{
    const v=new T.Vector3(...p).project(camera);
    return [(v.x+1)*480,(1-v.y)*270];
  });
}

// Frozen synthetic plate in pixels. Keep independent of runtime camera edits.
export const reference=[
  [180.90856,261.55761],[775.67543,281.92950],[86.27824,461.66820],
  [867.82349,485.39122],[693.69655,94.17653]
];
