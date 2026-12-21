import {LAND,ease,soleDistance} from './footstep.mjs';

// Replay a single event, not a stamp per frame. A seek reconstructs history.
export function footprint(s,keep) {
  const count=Number(s.hit && s.t>=LAND);
  return {count,visible:count===1 && (keep || s.down)};
}

export function depression(x,z){
  const edge = ease((1.14-soleDistance(x,z))/.48);
  const arch = .38+.62*ease((Math.abs(x+.037)-.01)/.019);
  return .012*edge*arch;
}
