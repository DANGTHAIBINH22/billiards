// Skin of the bridge hand as a smooth distance field around the skeleton, plus the pose solver that fits it to a cue.
// Used only when baking (tools/bake-hand.mjs) and in tests; the game loads the baked meshes.
import { FINGERS, FINGER_NAMES, PALM_ROOTS, add, apply, palmRods, armRods, rodDist as segDist, solvePose, shaftRadius, mixPose } from '../js/hand/rig.js';

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export { rodDist as segDist, ARM_LEN } from '../js/hand/rig.js';

/** Distance to the skin (negative inside). `skip`: leave out one finger while solving. */
export function skinField(s, { skip = null } = {}) {
  const F = s.fingers;
  const { rods: palmSegs, web } = palmRods(s);
  const tendons = FINGER_NAMES.map((n) => [s.at(add(PALM_ROOTS[n], [0.02, 0, 0.0125])), add(F[n].pts[0], apply(s.base, [-0.006, 0, FINGERS[n].r[0] - 0.0006])), 0.0022, 0.0026]);
  const arms = armRods(s);
  const digits = FINGER_NAMES.filter((n) => n !== skip).map((n) => F[n]);
  return (p) => {
    let palm = 1;
    for (const g of palmSegs) palm = smin(palm, segDist(p, g[0], g[1], g[2], g[3]), 0.012);
    for (const g of tendons) palm = smin(palm, segDist(p, g[0], g[1], g[2], g[3]), 0.007);
    for (const g of arms) palm = smin(palm, segDist(p, g[0], g[1], g[2], g[3]), 0.016);
    palm = smin(palm, segDist(p, web[0], web[1], web[2], web[3]), 0.012);
    let th = 1;
    for (let i = 0; i < 3; i++) th = smin(th, segDist(p, s.thumb.pts[i], s.thumb.pts[i + 1], s.thumb.r[i], s.thumb.r[i + 1]), 0.004);
    let d = smin(palm, th, 0.010);
    let fingers = 1;
    for (const f of digits) {
      let q = 1;
      for (let i = 0; i < 3; i++) q = smin(q, segDist(p, f.pts[i], f.pts[i + 1], f.r[i], f.r[i + 1]), 0.003);
      fingers = Math.min(fingers, smin(palm, q, 0.009));
    }
    d = smin(d, fingers, 0.0015);
    return Math.max(d, 0.0003 - p[2]); // pressed flat where it meets the surface
  };
}

/** Smallest gap between skin and shaft. The shaft's axis passes (0, 0, H), rising backwards at `elev` radians. */
export function shaftGap(field, H, elev, tipDist, { from = -0.13, to = 0.16 } = {}) {
  let best = Infinity;
  for (let x = from; x <= to; x += 0.003) {
    const p = [x, 0, H - x * Math.tan(elev)];
    if (p[2] < 0) break;
    best = Math.min(best, field(p) - shaftRadius(tipDist - x));
  }
  return best;
}

const clonePose = (p) => structuredClone(p);
/** Slide the hand sideways to where the shaft has most room: the bottom of the groove, or the middle of the loop. */
function centre(pose, H, o) {
  const gap = (dy) => { const q = clonePose(pose); q.wrist[1] += dy; return shaftGap(skinField(solvePose(q), o), H, o.elev, o.tipDist, o); };
  let bestDy = 0; let best = -Infinity;
  for (const [span, step] of [[o.slide, 0.002], [0.002, 0.0004]]) {
    const c = bestDy;
    for (let dy = c - span; dy <= c + span + 1e-9; dy += step) { const g = gap(dy); if (g > best) { best = g; bestDy = dy; } }
  }
  const out = clonePose(pose); out.wrist[1] += bestDy;
  return { pose: out, gap: best };
}

export const TOUCH = 0.0004; // skin to shaft where they meet

/** Largest k in [0, 1] for which `ok(k)` holds, assuming it stops holding somewhere above. */
function furthest(ok, n = 13) {
  if (ok(1)) return 1;
  let lo = 0; let hi = 1;
  for (let i = 0; i < n; i++) { const k = (lo + hi) / 2; if (ok(k)) lo = k; else hi = k; }
  return lo;
}

/** Like furthest, but stops at the first obstacle on the way up: a finger must not pass through the shaft to its far side. */
function firstStop(ok, steps = 40) {
  for (let i = 0; i <= steps; i++) {
    if (ok(i / steps)) continue;
    if (i === 0) return 0;
    let lo = (i - 1) / steps; let hi = i / steps;
    for (let q = 0; q < 8; q++) { const k = (lo + hi) / 2; if (ok(k)) lo = k; else hi = k; }
    return lo;
  }
  return 1;
}

// What the thumb may do to reach the index: [read, write, least, most] in degrees.
const THUMB_JOINTS = [['rot', 0, -40, 12], ['rot', 1, -25, 30], ['flex', 1, -15, 45], ['flex', 2, -25, 60], ['side', 1, -10, 25], ['side', 2, -8, 15]];

/** Bring the tip of the thumb to the tip of the index, passing under the shaft: that is what closes the loop. */
function pinch(pose, H, o) {
  const cos = Math.cos(o.elev); const sin = Math.sin(o.elev);
  const cost = (q) => {
    const s = solvePose(q);
    const tip = s.thumb.pts[3]; const goal = s.fingers.index.pts[3];
    let c = Math.abs(Math.hypot(tip[0] - goal[0], tip[1] - goal[1], tip[2] - goal[2]) - s.thumb.r[3] - FINGERS.index.r[3] + 0.001);
    for (let i = 0; i < 3; i++) for (let k = 0; k <= 4; k++) {
      const p = s.thumb.pts[i].map((v, a) => v + (s.thumb.pts[i + 1][a] - v) * (k / 4));
      const r = s.thumb.r[i] + (s.thumb.r[i + 1] - s.thumb.r[i]) * (k / 4);
      const t = -p[0] * cos + (p[2] - H) * sin; // along the shaft, towards the butt
      const gap = Math.hypot(p[0] + cos * t, p[1], p[2] - H - sin * t) - r - shaftRadius(o.tipDist + t);
      c += 8 * Math.max(0, 0.0012 - gap) + 8 * Math.max(0, r - 0.001 - p[2]);
    }
    // stay near the hand's natural shape when several poses do
    for (const [a, i] of THUMB_JOINTS) c += 2e-6 * (q.thumb[a][i] - pose.thumb[a][i]) ** 2;
    return c;
  };
  let best = clonePose(pose);
  best.thumb = { rot: [-24, 12, 0], flex: [0, 6, 6], side: [0, 4, 4] }; // reaching across under the shaft
  let least = cost(best);
  for (let step = 8; step > 0.2; step /= 2) for (let turn = 0; turn < 12; turn++) {
    const before = least;
    for (const [a, i, lo, hi] of THUMB_JOINTS) for (const d of [-step, step]) {
      const q = clonePose(best); q.thumb[a][i] = Math.max(lo, Math.min(hi, q.thumb[a][i] + d));
      const c = cost(q); if (c < least) { least = c; best = q; }
    }
    if (least === before) break;
  }
  return best;
}

/**
 * Fit a recipe to shaft height H. The hand goes from its `low` pose towards its `high` one until its groove carries
 * the shaft (or, on a rail, slides in until it touches the shaft's side); a loop then closes the index over the top.
 */
export function fitPose(recipe, H, elev = recipe.elevs[recipe.bindElev]) {
  // under a steep cue the hand tips forward with it, wrist above the knuckles
  const lean = (recipe.lean ?? 0) * Math.max(0, elev / (Math.PI / 180) - 16);
  const tilt = (p) => { const q = clonePose(p); q.pitch -= lean; q.wrist[2] += 0.09 * Math.sin((lean * Math.PI) / 180); q.arm.pitch += lean * 0.8; return q; };
  const low = tilt(recipe.low);
  const high = recipe.high && tilt(recipe.high);
  const o = { elev, tipDist: recipe.tipDist, slide: recipe.slide, skip: recipe.loop ? 'index' : null };
  const gapOf = (pose, skip) => shaftGap(skinField(solvePose(pose), { skip }), H, o.elev, o.tipDist);
  let pose;
  if (recipe.side) {
    const at = (k) => { const q = clonePose(low); q.wrist[1] -= recipe.side * k; return q; };
    // keep a hair more room here: the base of the hooked index swells towards the shaft
    pose = at(furthest((k) => gapOf(at(k), o.skip) > 0.0022));
  } else {
    const k = furthest((v) => centre(mixPose(low, high, v), H, o).gap > TOUCH);
    pose = centre(mixPose(low, high, k), H, o).pose;
  }
  if (recipe.loop) {
    const { lift, curl } = recipe.loop;
    const index = (m, c) => { const q = clonePose(pose); q.fingers.index.flex = [m, curl[0][0] + (curl[1][0] - curl[0][0]) * c, curl[0][1] + (curl[1][1] - curl[0][1]) * c]; return q; };
    // the first bone comes down onto the shaft, then the rest of the finger wraps round it
    const m = lift[0] + (lift[1] - lift[0]) * firstStop((k) => gapOf(index(lift[0] + (lift[1] - lift[0]) * k, 0), null) > TOUCH);
    const clear = (q) => solvePose(q).fingers.index.pts[3][2] > FINGERS.index.r[3]; // nor into the wood
    const holds = (q) => clear(q) && gapOf(q, null) > TOUCH;
    pose = index(m, firstStop((c) => holds(index(m, c))));
    // the last joint goes on curling after the middle one has met the shaft
    const wrapped = pose;
    const last = wrapped.fingers.index.flex[2];
    const tip = (k) => { const q = clonePose(wrapped); q.fingers.index.flex[2] = last + (Math.max(last, 80) - last) * k; return q; };
    pose = tip(firstStop((k) => holds(tip(k))));
  }
  if (recipe.loop?.pinch) pose = pinch(pose, H, o);
  // an index bent back over the hand to get past the shaft is not a bridge anyone makes: report it as not fitting
  if (recipe.loop && pose.fingers.index.flex[0] < recipe.loop.strained) return { H, pose, gap: -0.01 };
  return { H, pose, gap: gapOf(pose, null) };
}
