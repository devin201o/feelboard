// Hand-written motion primitives: a damped spring and the tween easings.

/** Advance a unit-mass spring toward `target`. bounce 0 = critically damped, 0.9 = very wobbly. */
export function springStep(x: number, v: number, target: number, stiffness: number, bounce: number, dt: number): [number, number] {
  const damping = 2 * Math.sqrt(stiffness) * (1 - bounce);
  // Sub-step so stiff springs stay stable at 60fps.
  const n = Math.ceil(dt / (1 / 240));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    v += (-stiffness * (x - target) - damping * v) * h;
    x += v * h;
  }
  return [x, v];
}

function bezier(x1: number, y1: number, x2: number, y2: number) {
  const c = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x: number) => {
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 20; i++) { // bisection: monotonic in x, plenty precise
      t = (lo + hi) / 2;
      if (c(x1, x2, t) < x) lo = t; else hi = t;
    }
    return c(y1, y2, t);
  };
}

export const easings: Record<string, (t: number) => number> = {
  linear: (t) => t,
  'ease-out': (t) => 1 - (1 - t) ** 3,
  settle: bezier(0.2, 0.8, 0.2, 1),
};
