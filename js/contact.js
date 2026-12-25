// Ball-ball contact as a short compliant simulation of every ball that touches (Hertz spring + Coulomb friction).
//
// Why not impulses: a tight rack is one many-body contact. Pairwise impulses give an order-dependent answer and no
// rebound of the cue ball off the pack. Here the whole group is integrated together for the fraction of a millisecond
// the contact lasts, so the rebound, the spread of the pack, throw and spin transfer all come from the same forces.
//
// The window is treated as instantaneous by the caller: the group's balls end it a few millimetres ahead of where
// they started (at most window x speed), which is far below what the table geometry can resolve.
//
// Balls may be in the air. A ball resting on the cloth cannot be pushed down; the lift that friction between two resting
// balls gives them (a hop of a millimetre or two) is left out.

const NEAR = 1e-4; // m: a ball this close to the group takes part (racked balls a hair apart, rounded share links)
const PAIR_RANGE = 5e-4; // m: pairs closer than this are force candidates until the next rescan
const RESCAN = 16; // steps between neighbour rescans; RESCAN * dt * top speed stays below PAIR_RANGE
const QUIET_STEPS = 50; // steps without any contact before the window closes (lets a ball cross a hair gap)
const HOP = 0.003; // m: below this a ball is only skimming the cloth, not flying
const STICK_SPEED = 0.005; // m/s: friction ramps up to full over this slip speed instead of chattering at zero

/**
 * Resolve the contact that starts between balls[i] and balls[j].
 * @param balls every ball of the table; the active ones that touch join the group
 * @param c { R, mass, k, e, muA, muB, muC, muScale, dt, tMax }
 * @returns contacts in the order they began: [{ a, b, ax, ay, bx, by, before, after }] (a, b = ball ids)
 */
export function resolveContact(balls, i, j, c) {
  const n = balls.length;
  const D = 2 * c.R;
  const inertia = 0.4 * c.mass * c.R * c.R;
  const e2 = c.e * c.e;
  const resting = balls.map((b) => b.z === 0 && b.vz === 0);

  const member = new Array(n).fill(false);
  const group = [];
  const join = (k) => { member[k] = true; group.push(k); };
  join(i);
  join(j);
  const grow = () => {
    for (let q = 0; q < group.length; q++) {
      const A = balls[group[q]];
      for (let k = 0; k < n; k++) {
        if (member[k] || !balls[k].active) continue;
        const dx = balls[k].x - A.x;
        const dy = balls[k].y - A.y;
        const dz = balls[k].z - A.z;
        if (dx * dx + dy * dy + dz * dz < (D + NEAR) * (D + NEAR)) join(k);
      }
    }
  };

  // Rest length per pair. Two balls that already overlap when first seen (positions rounded in a share link, a
  // contact noticed late) keep that distance as their rest length, so no stored spring energy is released.
  const rest = new Map();
  const restOf = (a, b, d) => {
    const key = a < b ? a * n + b : b * n + a;
    let r = rest.get(key);
    if (r === undefined) { r = Math.min(D, d); rest.set(key, r); }
    return r;
  };

  let pairs = [];
  const scan = () => {
    grow();
    pairs = [];
    for (let p = 0; p < group.length; p++) {
      for (let q = p + 1; q < group.length; q++) {
        const A = balls[group[p]];
        const B = balls[group[q]];
        const d = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z);
        if (d < D + PAIR_RANGE) { restOf(group[p], group[q], d); pairs.push(group[p], group[q]); }
      }
    }
  };

  const fx = new Float64Array(n);
  const fy = new Float64Array(n);
  const fz = new Float64Array(n);
  const tx = new Float64Array(n);
  const ty = new Float64Array(n);
  const tz = new Float64Array(n);
  const started = new Map();
  const contacts = [];
  const vel = (b) => [b.vx, b.vy];

  let quiet = 0;
  for (let step = 0; step * c.dt < c.tMax; step++) {
    if (step % RESCAN === 0) scan();
    let touching = false;
    for (let p = 0; p < pairs.length; p += 2) {
      const ia = pairs[p];
      const ib = pairs[p + 1];
      const A = balls[ia];
      const B = balls[ib];
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const dz = B.z - A.z;
      const d = Math.hypot(dx, dy, dz);
      const pen = restOf(ia, ib, d) - d;
      if (pen <= 0 || d === 0) continue;
      touching = true;
      const nx = dx / d;
      const ny = dy / d;
      const nz = dz / d;
      const rvx = B.vx - A.vx;
      const rvy = B.vy - A.vy;
      const rvz = B.vz - A.vz;
      const vn = rvx * nx + rvy * ny + rvz * nz;
      const key = ia * n + ib;
      if (!started.has(key)) {
        const rec = { a: A.id, b: B.id, ia, ib, ax: A.x, ay: A.y, bx: B.x, by: B.y, before: { ax: A.vx, ay: A.vy, bx: B.vx, by: B.vy }, air: Math.max(A.z, B.z) > HOP };
        started.set(key, rec);
        contacts.push(rec);
      }
      // Stiffer while the balls close than while they part: restitution e for any impact speed.
      const fn = c.k * pen * Math.sqrt(pen) * (vn < 0 ? 1 : e2);

      // Slip of B's surface relative to A's at the contact point: relative velocity less its part along n, less
      // (wA + wB) x R n.
      const wx = A.wx + B.wx;
      const wy = A.wy + B.wy;
      const wz = A.wz + B.wz;
      const sx = rvx - vn * nx - c.R * (wy * nz - wz * ny);
      const sy = rvy - vn * ny - c.R * (wz * nx - wx * nz);
      const sz = rvz - vn * nz - c.R * (wx * ny - wy * nx);
      const slip = Math.hypot(sx, sy, sz);
      let gx = 0;
      let gy = 0;
      let gz = 0;
      if (slip > 1e-9) {
        // Ball-ball friction falls with sliding speed (Alciatore, TP A-14): big throw on soft shots, little on hard ones.
        const mu = (c.muA + c.muB * Math.exp(-c.muC * slip)) * c.muScale * Math.min(1, slip / STICK_SPEED);
        const g = (mu * fn) / slip;
        gx = g * sx;
        gy = g * sy;
        gz = g * sz;
      }
      // A is dragged along the slip, B against it; the friction torque is the same on both balls.
      const ax = gx - fn * nx;
      const ay = gy - fn * ny;
      const az = resting[ia] && resting[ib] ? 0 : gz - fn * nz;
      fx[ia] += ax; fy[ia] += ay; fz[ia] += az;
      fx[ib] -= ax; fy[ib] -= ay; fz[ib] -= az;
      const mx = c.R * (ny * gz - nz * gy);
      const my = c.R * (nz * gx - nx * gz);
      const mz = c.R * (nx * gy - ny * gx);
      tx[ia] += mx; ty[ia] += my; tz[ia] += mz;
      tx[ib] += mx; ty[ib] += my; tz[ib] += mz;
    }
    for (let q = 0; q < group.length; q++) {
      const k = group[q];
      const b = balls[k];
      if (touching) {
        b.vx += (fx[k] / c.mass) * c.dt;
        b.vy += (fy[k] / c.mass) * c.dt;
        b.vz += (fz[k] / c.mass) * c.dt;
        b.wx += (tx[k] / inertia) * c.dt;
        b.wy += (ty[k] / inertia) * c.dt;
        b.wz += (tz[k] / inertia) * c.dt;
        fx[k] = fy[k] = fz[k] = tx[k] = ty[k] = tz[k] = 0;
      }
      b.x += b.vx * c.dt;
      b.y += b.vy * c.dt;
      if (b.z > 0 || b.vz > 0) b.z = Math.max(0, b.z + b.vz * c.dt);
      if (resting[k] && b.z === 0 && b.vz < 0) b.vz = 0; // the table holds it
    }
    quiet = touching ? 0 : quiet + 1;
    if (quiet >= QUIET_STEPS) break;
  }

  for (const rec of contacts) {
    const [avx, avy] = vel(balls[rec.ia]);
    const [bvx, bvy] = vel(balls[rec.ib]);
    rec.after = { ax: avx, ay: avy, bx: bvx, by: bvy };
    rec.spin = [rec.ia, rec.ib].map((n) => [balls[n].wx, balls[n].wy]); // what bends each path until the ball rolls
    delete rec.ia;
    delete rec.ib;
  }
  return contacts;
}
