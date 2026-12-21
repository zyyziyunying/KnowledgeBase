// One deterministic step, measured in metres and seconds. Seek in either direction.
export const LAND = 1, LIFT = 2.2, END = 4;
export function ease(t) {
  t = Math.min(1, Math.max(0, t));
  return t*t*(3-2*t);
}

// Half-width of the sole at x. The toe points along +X.
const cap = x => Math.max(0, (-x-.108)/.042, (x-.092)/.058);
const radius = x => .047 + .013*ease((x+.045)/.09) - .006*Math.exp(-((x+.045)**2)/.001);
export function width(x) {
  return radius(x)*Math.sqrt(Math.max(0,1-cap(x)**2));
}

// Dimensionless. The outline is at 1 for both the toe and the heel.
export function soleDistance(x,z) {
  return Math.hypot(cap(x),z/radius(x));
}

export function step(t, high=false, horizontalOnly=false) {
  const x = .41*(ease(t/.53)-1 + ease((t-2.55)/.68));
  const clearance = .21*(1-ease((t-.53)/.47) + ease((t-LIFT)/.35));
  const y = high ? .21 : clearance;
  const hit = !high || horizontalOnly;
  return {t,x,y, hit, down: hit && t>=LAND && t<=LIFT,
    // Counterexample: discard the actual altitude and replay the ground step.
    gap: horizontalOnly ? clearance : y};
}

// The instantaneous case is still limited by headroom until the shoe clears
// the tips. Both cases are identical throughout descent and stance.
export function pressure(step, gradual) {
  const {t,gap,hit} = step;
  if (!hit) return 0;
  const load = Math.max(0, 1-gap/.10);
  if (t<=LIFT || !gradual) return load;
  return Math.max(load, 1-ease((t-LIFT)/1.05));
}
