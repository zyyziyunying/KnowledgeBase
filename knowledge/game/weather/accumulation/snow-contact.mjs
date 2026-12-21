import * as T from '../vendor/three-r180/three.module.min.js';

// World coordinates in centimetres. Static triangle meshes only. Select the
// lower endpoint on the plane so that feet resting exactly on it count too.
export function groundCuts(mesh) {
  mesh.updateWorldMatrix(true, false);
  const { index, attributes: { position } } = mesh.geometry;
  const plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const points = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const ends = [new T.Vector3(), new T.Vector3()];
  const edge = new T.Line3(), cuts = [];
  for (let i = 0; i < (index || position).count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const p = points[k].fromBufferAttribute(position, index ? index.getX(i + k) : i + k);
      p.applyMatrix4(mesh.matrixWorld);
      if (Math.abs(p.y) < 1e-6) p.y = 0;
    }
    let n = 0;
    for (let k = 0; k < 3; k++) {
      const a = points[k], b = points[(k + 1) % 3];
      if ((a.y <= 0) === (b.y <= 0)) continue;
      plane.intersectLine(edge.set(a, b), ends[n++]);
    }
    if (n === 2 && ends[0].distanceToSquared(ends[1]) > 1e-12) {
      cuts.push(new T.Line3().set(ends[0], ends[1]));
    }
  }
  return cuts;
}

// Grid coordinates run from -X to +X, then -Z to +Z, on a rotated PlaneGeometry.
// Build the two envelopes separately so depth changes do not rescan triangles.
export function contactField(grid, meshes, radius) {
  const {width, height, widthSegments: nx, heightSegments: nz} = grid.parameters;
  const sx = width / nx, sz = height / nz;
  const weights = new Float32Array((nx + 1) * (nz + 1));
  const cuts = meshes.flatMap(groundCuts);
  const p = new T.Vector3(), q = new T.Vector3();
  for (const line of cuts) {
    const {start: a, end: b} = line;
    const x0 = Math.max(0, Math.ceil((Math.min(a.x,b.x) - radius + width/2) / sx));
    const x1 = Math.min(nx, Math.floor((Math.max(a.x,b.x) + radius + width/2) / sx));
    const z0 = Math.max(0, Math.ceil((Math.min(a.z,b.z) - radius + height/2) / sz));
    const z1 = Math.min(nz, Math.floor((Math.max(a.z,b.z) + radius + height/2) / sz));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        p.set(x*sx - width/2, 0, z*sz - height/2);
        line.closestPointToPoint(p, true, q);
        const w = 1 - T.MathUtils.smoothstep(p.distanceTo(q), 0, radius);
        const i = z*(nx+1) + x;
        weights[i] = Math.max(weights[i], w);
      }
    }
  }
  return { cuts, weights, radius };
}

// Sample the original contact envelopes at upwind offsets in world cm.
// Each call rebuilds one static hypothesis. No feedback from deformed heights.
export function windProfile(grid, wood, grass, angle, together) {
  const {width, height, widthSegments:nx, heightSegments:nz}=grid.parameters;
  const stride=nx+1, sx=width/nx, sz=height/nz;
  const radians=angle*Math.PI/180;
  const dx=Math.cos(radians)/sx, dz=Math.sin(radians)/sz;
  const post=new Float32Array(wood.weights.length);
  const tuft=new Float32Array(post.length);
  const shelter=new Float32Array(post.length);
  function sample(field,x,z) {
    if(x<0 || z<0 || x>nx || z>nz)return 0;
    const ix=Math.min(nx-1,Math.floor(x)), iz=Math.min(nz-1,Math.floor(z));
    const i=iz*stride+ix, tx=x-ix, tz=z-iz;
    const w=field.weights;
    return (1-tz)*((1-tx)*w[i]+tx*w[i+1])+
      tz*((1-tx)*w[i+stride]+tx*w[i+stride+1]);
  }
  // Retain part of the original shoulder, then extend a tapered downwind tail.
  function profile(field,x,z,i) {
    const rx=field.radius*dx, rz=field.radius*dz;
    return .26*field.weights[i]+.41*sample(field,x-.4*rx,z-.4*rz)
      +.23*sample(field,x-.85*rx,z-.85*rz)+.10*sample(field,x-1.3*rx,z-1.3*rz);
  }
  for(let z=0;z<=nz;z++) {
    for(let x=0;x<=nx;x++) {
      const i=z*stride+x;
      const edge=Math.min(x*sx,(nx-x)*sx,z*sz,(nz-z)*sz);
      const fade=T.MathUtils.smoothstep(edge,0,12);
      post[i]=fade*profile(wood,x,z,i);
      tuft[i]=fade*profile(grass,x,z,i);
      if(together && tuft[i]>0) {
        const reach=.85*wood.radius;
        shelter[i]=fade*sample(wood,x-reach*dx,z-reach*dz);
      }
    }
  }
  return {post,tuft,shelter,together};
}

export function deform(grid, wood, grass, depth, enabled, wind=null) {
  const pos = grid.attributes.position;
  const postPeak = Math.min(12, depth * 0.65);
  const tuftPeak = Math.min(3.5, depth * 0.21);
  for (let i = 0; i < pos.count; i++) {
    const post=postPeak*(wind ? wind.post[i] : wood.weights[i]);
    const tuft=tuftPeak*(wind ? wind.tuft[i] : grass.weights[i]);
    // D changes only the merge rule. A lone material gives exactly C.
    const extra=wind?.together
      ? post + tuft*(1 + .65*wind.shelter[i])
      : Math.max(post,tuft);
    pos.setY(i, depth + (enabled ? extra : 0));
  }
  pos.needsUpdate = true;
  grid.computeVertexNormals();
  grid.computeBoundingSphere();
  grid.computeBoundingBox();
}
