// How the cue lies and moves: butt elevation that keeps the shaft out of the rails, and the timing of a stroke.
// The elevation is also what the ball is struck with (ADR-0004). Engine frame, metres, radians, seconds.
import { PARAMS, R, TABLE } from '../physics.js';
import { TIP_LIMIT } from '../scenario.js';

// Cross-section of the drawn rail as [distance beyond the nose line, height], a hair outside the curve of
// cushionTopAt() in table.js: over the rubber nose, up the sloping cushion, then the flat wood.
const RAIL_SHAPE = [[0, 0.0365], [0.0012, 0.0394], [0.004, 0.0408], [0.052, 0.0501], [1, 0.0501]];
const CLEARANCE = 0.002; // m of air between the shaft and whatever it passes over
const CUE_LENGTH = 1.45;
const FOLLOW = PARAMS.tipReach; // m the tip travels past the contact point
const FOLLOW_TIME = 0.6; // s: a soft stroke ends sooner instead of creeping on
const DRAW = 0.3; // m, longest backstroke
const MIN_SPEED = 0.4; // m/s, slowest shot
const TIP_SPEED_RATIO = 1.3; // cue ball leaves faster than the tip that hits it (heavy cue, light ball)
const MAX_ELEVATION = (85 * Math.PI) / 180;
export const MIN_ELEVATION = (2 * Math.PI) / 180;

// makeCue() in cue.js as [distance from the tip, radius], never getting thinner: rings and wrap are taken as the
// thickness of everything behind them.
const PROFILE = [[0, 0.0062], [0.037, 0.0063], [0.757, 0.0125], [0.757, 0.0135], [0.787, 0.0135], [0.9, 0.014], [0.9, 0.0168], [1.0, 0.0172], [CUE_LENGTH, 0.0172]];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function radiusAt(u) {
  if (u <= 0) return PROFILE[0][1];
  for (let i = PROFILE.length - 1; i >= 0; i--) {
    const [u0, r0] = PROFILE[i];
    if (u < u0) continue;
    const next = PROFILE[i + 1];
    return next && next[0] > u0 ? r0 + ((next[1] - r0) * (u - u0)) / (next[0] - u0) : r0;
  }
  return PROFILE[0][1];
}

/** The cue's axis at elevation e, as poseCue in main.js draws it: tip offsets are measured square to the tilted cue. */
function axis(cue, angle, e, tipA, tipB) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const c = Math.cos(e);
  const s = Math.sin(e);
  return {
    x: cue.x + R * (tipA * dy + tipB * s * dx),
    y: cue.y + R * (-tipA * dx + tipB * s * dy),
    z: R + R * tipB * c,
    bx: -dx * c, // tip -> butt
    by: -dy * c,
    bz: s,
  };
}

/** Height of the rail `u` metres beyond the nose line; the cloth (0) in front of it. */
export function railHeight(u) {
  if (u < 0) return 0;
  let i = 1;
  while (i < RAIL_SHAPE.length - 1 && RAIL_SHAPE[i][0] < u) i++;
  const [u0, z0] = RAIL_SHAPE[i - 1];
  const [u1, z1] = RAIL_SHAPE[i];
  return z0 + ((z1 - z0) * Math.min(u - u0, u1 - u0)) / (u1 - u0);
}

/** Distance to the rail's surface from a point `u` beyond the nose line at height z; negative inside. */
export function railDistance(u, z) {
  if (u <= 0 && z <= RAIL_SHAPE[0][1]) return -u;
  let gap = Infinity;
  let over = false;
  for (let i = 1; i < RAIL_SHAPE.length; i++) {
    const [u0, z0] = RAIL_SHAPE[i - 1];
    const [u1, z1] = RAIL_SHAPE[i];
    const du = u1 - u0;
    const dz = z1 - z0;
    const k = clamp(((u - u0) * du + (z - z0) * dz) / (du * du + dz * dz), 0, 1);
    gap = Math.min(gap, Math.hypot(u - u0 - k * du, z - z0 - k * dz));
    over ||= (z - z0) * du > (u - u0) * dz; // outside a convex shape: on the free side of at least one edge
  }
  return over ? gap : -Math.min(gap, Math.max(u, 0)); // the way out may also be back through the face
}

/** The same for the cue's axis, `s` metres along it. */
const railGap = (a, wall, s) => railDistance(wall.nx * (a.x + a.bx * s) + wall.ny * (a.y + a.by * s) - wall.half, a.z + a.bz * s);

const WALLS = [
  { nx: 1, ny: 0, half: TABLE.hx },
  { nx: -1, ny: 0, half: TABLE.hx },
  { nx: 0, ny: 1, half: TABLE.hy },
  { nx: 0, ny: -1, half: TABLE.hy },
];

/**
 * Whether the cue clears one obstacle through the whole stroke. Both the axis and the taper are straight between the
 * profile's corners, so the gap can only be smallest at such a corner or where the axis passes closest to a corner of
 * the obstacle (`near`).
 */
function clears(gap, near, depth) {
  const reach = depth + DRAW + CUE_LENGTH;
  const at = (s) => {
    if (s < depth || s > reach) return true;
    // Thickness with the cue pushed all the way through: the fattest it gets at this place.
    return gap(s) >= radiusAt(s - depth + FOLLOW) + CLEARANCE;
  };
  for (const s of near) if (!at(clamp(s, depth, reach))) return false;
  for (const [u] of PROFILE) if (!at(u + depth - FOLLOW)) return false;
  return at(reach);
}

function railClear(a, wall, depth) {
  const out = wall.nx * a.bx + wall.ny * a.by;
  const inside = wall.half - (wall.nx * a.x + wall.ny * a.y);
  const near = RAIL_SHAPE.map(([u, z]) => (out * (inside + u) + a.bz * (z - a.z)) / Math.max(out * out + a.bz * a.bz, 1e-12));
  return clears((s) => railGap(a, wall, s), near, depth);
}

function ballClear(a, ball, depth) {
  const px = ball.x - a.x;
  const py = ball.y - a.y;
  const pz = R - a.z;
  const near = px * a.bx + py * a.by + pz * a.bz;
  if (near < depth) return true; // beside or in front of the cue ball
  return clears((s) => Math.hypot(px - a.bx * s, py - a.by * s, pz - a.bz * s) - R, [near], depth);
}

const contactDepth = (tipA, tipB) => R * Math.sqrt(Math.max(1 - tipA * tipA - tipB * tipB, 0));

/**
 * Smallest butt elevation (rad, never under `minimum`) at which the shaft passes over the rails and over any ball lying
 * behind the cue ball. One value holds for the whole stroke, from a full backstroke to the end of the follow-through.
 * The rail counts as solid from the nose line outwards, pocket mouths included.
 * @param tipB, tipA tip offsets in units of R (+ = above centre, + = right of aim)
 * @param balls engine balls; the cue ball (id 0) and inactive ones are skipped
 */
export function cueElevation(cue, angle, { tipB = 0, tipA = 0, balls = [], minimum = MIN_ELEVATION } = {}) {
  const depth = contactDepth(tipA, tipB);
  let best = minimum;
  const raise = (isClear) => {
    if (isClear(axis(cue, angle, best, tipA, tipB))) return;
    let lo = best;
    let hi = Math.max(best, MAX_ELEVATION);
    while (hi - lo > 1e-4) {
      const mid = (lo + hi) / 2;
      if (isClear(axis(cue, angle, mid, tipA, tipB))) hi = mid;
      else lo = mid;
    }
    best = hi;
  };
  for (const w of WALLS) raise((a) => railClear(a, w, depth));
  for (const b of balls) if (b.id !== 0 && b.active !== false) raise((a) => ballClear(a, b, depth));
  return best;
}

const FLAT_CUE = (12.5 * Math.PI) / 180; // about the slope good players keep next to a rail (measured on video: 10 +- 2)

/**
 * Where to meet the ball when the player has not said: the centre, or as far above it as keeps the cue flat over a rail
 * or a ball behind. The cushion hides the lower half of a frozen ball, so hitting its centre would need 37 degrees.
 * `raise`: slope (rad) the player has asked for. A steeper cue may meet the ball lower, down to the centre.
 * @returns tipB in units of R, from 0 to TIP_LIMIT
 */
export function naturalTip(cue, angle, { balls = [], raise = 0 } = {}) {
  const flat = (tipB) => cueElevation(cue, angle, { tipB, balls }) <= Math.max(FLAT_CUE, raise);
  if (flat(0)) return 0;
  if (!flat(TIP_LIMIT)) return TIP_LIMIT;
  let lo = 0;
  let hi = TIP_LIMIT;
  while (hi - lo > 1e-3) {
    const mid = (lo + hi) / 2;
    if (flat(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/**
 * How far (m, 0 to 0.14) the tip can go on past the contact point before it meets the cushion ahead or, tilted down,
 * the cloth. Pass it as maxFollow.
 */
export function followRoom(cue, angle, elevation, { tipA = 0, tipB = 0 } = {}) {
  const a = axis(cue, angle, elevation, tipA, tipB);
  const depth = contactDepth(tipA, tipB);
  const r = PROFILE[0][1];
  let room = FOLLOW;
  if (a.bz > 0) room = Math.min(room, depth + (a.z - r - CLEARANCE) / a.bz);
  for (const w of WALLS) {
    const towards = -(w.nx * a.bx + w.ny * a.by);
    if (towards < 1e-6) continue;
    const inside = w.half - (w.nx * a.x + w.ny * a.y);
    room = Math.min(room, depth + (inside - r - CLEARANCE) / towards);
  }
  return Math.max(room, 0);
}

/**
 * The slope (degrees) one press asks for: 2 degrees steeper or flatter than the cue lies now, or 0 to let it lie as flat
 * as it goes. All in degrees. `asked`: what the player has asked for so far, `lies`: how it lies, `flattest`: how flat rails
 * and balls let it lie; there is nothing to lower beyond that.
 */
export function raiseStep(asked, lies, sign, least, flattest = 0) {
  if (sign > 0) return Math.max(least, Math.round(Math.max(asked, lies)) + 2);
  return asked - 2 < Math.max(least, flattest) ? 0 : asked - 2;
}

/**
 * Bridge and cue moved `mm` up (+) or down (-) together, parallel to where they were. That is the same thing as meeting
 * the ball so much higher or lower: whole millimetres from its centre, no further out than the tip can go without slipping.
 * @returns { b, end } the new contact in units of R, and +1 / -1 when it cannot go on that way
 */
export function shiftTip(b, mm, a = 0, limit = TIP_LIMIT) {
  const room = Math.sqrt(Math.max(limit * limit - a * a, 0));
  const want = (Math.round(b * R * 1000) + mm) / 1000 / R;
  return { b: clamp(want, -room, room), end: want > room + 1e-9 ? 1 : want < -room - 1e-9 ? -1 : 0 };
}

const tipSpeed = (speed) => Math.max(Number.isFinite(speed) ? speed : 0, MIN_SPEED) / TIP_SPEED_RATIO;

/**
 * The tip after contact, for a hand stroke: offsetAt(t) in metres (0 at contact, then negative = through the ball), t in
 * seconds since contact. It starts at the speed the hit has left it, a good half of what it had, and eases to rest.
 */
export function followThrough(speed, { maxFollow = FOLLOW } = {}) {
  const kept = Math.max(Number.isFinite(speed) ? speed : 0, MIN_SPEED) * PARAMS.cueKept;
  const length = Math.min(clamp(maxFollow, 0, FOLLOW), (kept * FOLLOW_TIME) / 3);
  const duration = (3 * length) / kept; // the cubic below then starts at exactly that speed
  return {
    duration,
    offsetAt(t) {
      if (t <= 0 || length === 0) return 0;
      const k = 1 - Math.min(t / duration, 1);
      return -length * (1 - k * k * k);
    },
  };
}

const BACKSWING = 0.5;
const PAUSE = 0.1;

/** How far (m) the cue is drawn back for a shot at `speed`, or part of the way there while the power is being loaded. */
export function pullFor(speed, { maxPull = Infinity, share = 1 } = {}) {
  const v = Math.max(Number.isFinite(speed) ? speed : 0, MIN_SPEED);
  return Math.min(share * (0.1 + (0.2 * v) / 7), maxPull);
}

/**
 * A shot fired by the button: offsetAt(t) in metres along the cue (+ = drawn back, 0 = tip on the ball, - = through it),
 * t in seconds since the button. The tip reaches the ball at contactAt; everything is at rest again at total.
 * @param drawn m the cue is back already: it then comes forward at once
 */
export function strokeTimeline(speed, { maxPull = Infinity, maxFollow = FOLLOW, drawn } = {}) {
  const v = Math.max(Number.isFinite(speed) ? speed : 0, MIN_SPEED);
  const ready = drawn !== undefined;
  const length = Math.max(ready ? drawn : pullFor(v, { maxPull }), 0.01);
  const swingAt = ready ? 0 : BACKSWING + PAUSE;
  const foreswing = (2 * length) / tipSpeed(v); // even acceleration from rest ends at the tip speed
  const contactAt = swingAt + foreswing;
  const after = followThrough(v, { maxFollow });
  return {
    length,
    contactAt,
    total: contactAt + after.duration,
    offsetAt(t) {
      if (t <= 0) return ready ? length : 0;
      if (!ready && t < BACKSWING) {
        const k = t / BACKSWING;
        return length * k * k * (3 - 2 * k);
      }
      if (t < swingAt) return length;
      if (t < contactAt) {
        const k = (t - swingAt) / foreswing;
        return length * (1 - k * k);
      }
      return after.offsetAt(t - contactAt);
    },
  };
}
