// Walking round the table: the player keeps to a track around it, a rounded rectangle at arm's length from the rails,
// and looks in over the table. Engine frame, metres, radians; fov in degrees.
import { TABLE } from '../physics.js';

const OUTER = { x: TABLE.hx + 0.19, y: TABLE.hy + 0.19 }; // half size of the table with its rails
export const NEAR = 0.25; // m from the edge of the table to the eye, leaning in
export const FAR = 1.3;
const EYE = 0.8; // m above the cloth: a head at 1.6 m
const WALK = 1.15; // m/s
const STEP_IN = 0.7; // m/s towards the table and away from it
const EASE = 7; // 1/s: how fast the feet get up to speed and stop
const MAX_TURN = 1.4; // rad the head turns away from the table
const PITCH = [-0.45, 0.4];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (v, n) => ((v % n) + n) % n;

/** Track length at distance `off` from the table. */
export const lap = (off) => 4 * (OUTER.x + OUTER.y) + 2 * Math.PI * off;

/** Point `s` metres along the track, counter-clockwise from the middle of the +x end, with the way out from the table. */
export function trackAt(s, off) {
  const { x: hx, y: hy } = OUTER;
  const arc = (Math.PI / 2) * off;
  let r = wrap(s, lap(off));
  // [length, position and outward angle along it]: half an end, then corner and side in turn, then the other half end
  const legs = [
    [hy, (k) => [hx + off, k, 0]],
    [arc, (k) => [hx, hy, k / off]],
    [2 * hx, (k) => [hx - k, hy + off, Math.PI / 2]],
    [arc, (k) => [-hx, hy, Math.PI / 2 + k / off]],
    [2 * hy, (k) => [-hx - off, hy - k, Math.PI]],
    [arc, (k) => [-hx, -hy, Math.PI + k / off]],
    [2 * hx, (k) => [-hx + k, -hy - off, 1.5 * Math.PI]],
    [arc, (k) => [hx, -hy, 1.5 * Math.PI + k / off]],
    [hy, (k) => [hx + off, -hy + k, 0]],
  ];
  for (let i = 0; i < legs.length; i++) {
    const [length, at] = legs[i];
    if (r > length && i < legs.length - 1) { r -= length; continue; }
    const [x, y, out] = at(Math.min(r, length));
    // corners are given by their centre
    return i % 2 ? { x: x + off * Math.cos(out), y: y + off * Math.sin(out) } : { x, y };
  }
  return null;
}

/** Where on the track someone at (x, y) would step onto it. */
export function nearestOnTrack({ x, y }, off) {
  let best = 0;
  let gap = Infinity;
  const total = lap(off);
  const at = (s) => { const p = trackAt(s, off); return Math.hypot(p.x - x, p.y - y); };
  for (let s = 0; s < total; s += 0.05) if (at(s) < gap) { gap = at(s); best = s; }
  return best;
}

/** What the player faces with the head straight: the closest spot on the table's long axis. No jump at the corners. */
function facing({ x, y }) {
  const reach = OUTER.x - OUTER.y;
  return Math.atan2(-y, clamp(x, -reach, reach) - x);
}

export function createRoam() {
  let off = 0.5;
  let s = 0;
  let speed = 0; // along the track
  let closing = 0; // towards the table
  let turn = 0;
  let pitch = 0;
  return {
    /** Step onto the track from where the eye is now. */
    enter(pos) {
      s = nearestOnTrack({ x: pos[0], y: pos[1] }, off);
      speed = closing = turn = pitch = 0;
    },
    /** @param side + = to the player's right along the table  @param forward + = towards the table */
    walk(dt, side, forward) {
      const k = 1 - Math.exp(-dt * EASE);
      speed += (side * WALK - speed) * k;
      closing += (forward * STEP_IN - closing) * k;
      const next = clamp(off - closing * dt, NEAR, FAR);
      // Keep the same place beside the table while the track gets longer or shorter.
      if (next !== off) { s = nearestShift(s, off, next); off = next; }
      s = wrap(s + speed * dt, lap(off)); // facing the table, the player's right is counter-clockwise
    },
    look(dTurn, dPitch) {
      turn = clamp(turn + dTurn, -MAX_TURN, MAX_TURN);
      pitch = clamp(pitch + dPitch, ...PITCH);
    },
    /** Turn the head to a spot on the table, as far as it goes. */
    face({ x, y }) {
      const p = trackAt(s, off);
      const aside = Math.atan2(y - p.y, x - p.x) - facing(p);
      turn = clamp(Math.atan2(Math.sin(aside), Math.cos(aside)), -MAX_TURN, MAX_TURN);
      pitch = clamp(Math.atan2(EYE, off + 0.75) - Math.atan2(EYE, Math.hypot(x - p.x, y - p.y)), ...PITCH);
    },
    /** The eye, in the form the stances use. */
    eye(fov) {
      const p = trackAt(s, off);
      const a = facing(p) + turn;
      // straight ahead is the middle of the table's near half
      const down = Math.atan2(EYE, off + 0.75) - pitch;
      return { pos: [p.x, p.y, EYE], look: [p.x + Math.cos(a) * Math.cos(down), p.y + Math.sin(a) * Math.cos(down), EYE - Math.sin(down)], fov };
    },
  };
}

/** The same leg and share of it on the track at another distance. */
function nearestShift(s, from, to) {
  const { x, y } = trackAt(s, from);
  return Math.abs(from - to) < 1e-9 ? s : refineOnTrack({ x, y }, s * (lap(to) / lap(from)), to);
}

/** Like nearestOnTrack, but only looks around `guess` and gives an exact place, so stepping in does not shuffle. */
function refineOnTrack({ x, y }, guess, off) {
  const at = (s) => { const p = trackAt(s, off); return Math.hypot(p.x - x, p.y - y); };
  let lo = guess - 0.6;
  let hi = guess + 0.6;
  for (let i = 0; i < 40; i++) {
    const a = lo + (hi - lo) / 3;
    const b = hi - (hi - lo) / 3;
    if (at(a) < at(b)) hi = b;
    else lo = a;
  }
  return wrap((lo + hi) / 2, lap(off));
}
