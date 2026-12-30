// Where the computer's player stands for a shot, how it gets there, and where the person sits to watch. Engine frame, metres.
import { TABLE } from '../physics.js';
import { lap, nearestOnTrack, trackAt } from '../player/roam.js';
import { STANCE_FOV, verticalFov } from '../player/stance.js';

const EDGE = 0.19; // m from the nose of a cushion to the outside of the table, as in roam.js
const HIPS = 0.17; // m a body keeps from the table
const BACK = 1.24; // m from the cue ball to the hips when down on a shot
const ASIDE = 0.14; // m the body is to the left of the cue: a right-handed player
const LANE = 0.42; // m from the table where one walks
const PACE = 1.35; // m/s

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** How far outside the table a point is; negative over it. */
export const outside = ({ x, y }) => {
  const dx = Math.abs(x) - TABLE.hx - EDGE;
  const dy = Math.abs(y) - TABLE.hy - EDGE;
  return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
};

/** Out of the table by at least `off`, the shortest way. */
export function clearOfTable({ x, y }, off = HIPS) {
  if (outside({ x, y }) >= off) return { x, y };
  const wx = TABLE.hx + EDGE + off;
  const wy = TABLE.hy + EDGE + off;
  return wx - Math.abs(x) < wy - Math.abs(y) ? { x: (Math.sign(x) || 1) * wx, y } : { x, y: (Math.sign(y) || 1) * wy };
}

/** Where the hips are for a shot from `cue` along `angle`. */
export function standFor(cue, angle) {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  return clearOfTable({ x: cue.x - dx * BACK - dy * ASIDE, y: cue.y - dy * BACK + dx * ASIDE });
}

/** The walk from one place to another, round the table: { length, seconds, at(share) → { x, y, heading } }. */
export function walkBetween(from, to) {
  const s0 = nearestOnTrack(from, LANE);
  const whole = lap(LANE);
  let way = nearestOnTrack(to, LANE) - s0;
  way -= Math.round(way / whole) * whole; // the short way round
  const direct = Math.hypot(to.x - from.x, to.y - from.y);
  const length = Math.max(Math.abs(way), direct);
  const lead = Math.min(0.6, length / 2); // m in which it gets on to the lane, and off it again
  const point = (k) => {
    if (Math.abs(way) < 0.35) return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    const p = trackAt(s0 + way * k, LANE);
    // On to the lane at the start and off it at the end
    const ease = (e) => e * e * (3 - 2 * e);
    const a = ease(clamp(1 - (k * length) / lead, 0, 1));
    const b = ease(clamp(1 - ((1 - k) * length) / lead, 0, 1));
    const start = trackAt(s0, LANE);
    const end = trackAt(s0 + way, LANE);
    return { x: p.x + (from.x - start.x) * a + (to.x - end.x) * b, y: p.y + (from.y - start.y) * a + (to.y - end.y) * b };
  };
  return {
    length,
    seconds: length / (PACE + 0.08 * length), // nobody dawdles all the way round
    at(k) {
      const p = point(k);
      const [q0, q1] = [point(Math.max(0, k - 0.01)), point(Math.min(1, k + 0.01))];
      return { ...p, heading: Math.atan2(q1.y - q0.y, q1.x - q0.x), moved: Math.hypot(q1.x - q0.x, q1.y - q0.y) > 1e-5 };
    },
  };
}

const EYE = { wide: 0.95, upright: 1.5 }; // m above the cloth: standing back, looking on; held upright, a screen needs more of an overview
/**
 * Where to watch from: out of the way of whoever plays, with the shot in front and not far from where the eye is now.
 * @param now where the eye is, engine frame  @param kept the same once one has sat down: null is returned while it will do
 * @param player where the other one stands  @param balls what matters: cue ball, target
 * @returns an eye in the form the stances use
 */
export function seatFor({ now, kept = null, player, balls, aspect }) {
  const upright = aspect < 0.85; // held upright, a screen shows the table only lengthways
  const off = upright ? 2 : 1.25;
  const high = upright ? EYE.upright : EYE.wide;
  const total = lap(off);
  let best = null;
  const rate = (p) => {
    const end = Math.abs(p.x) > TABLE.hx + EDGE;
    const apart = Math.hypot(p.x - player.x, p.y - player.y);
    const far = Math.hypot(p.x - now.x, p.y - now.y);
    // Someone between the eye and the ball is in the picture
    const hidden = balls.some((b) => {
      const l = Math.hypot(b.x - p.x, b.y - p.y);
      const k = ((player.x - p.x) * (b.x - p.x) + (player.y - p.y) * (b.y - p.y)) / (l * l);
      return k > 0 && k < 1 && Math.abs((player.x - p.x) * (b.y - p.y) - (player.y - p.y) * (b.x - p.x)) / l < 0.35;
    });
    return 0.5 * far + 2 * Math.max(0, 2 - apart) + (hidden ? 2 : 0) + (upright ? 2 * !end + 2 * Math.abs(p.y) : 0) + (!upright && end ? 0.5 : 0);
  };
  if (kept && rate(kept) < 1) return null;
  for (let i = 0; i < 24; i++) {
    const p = trackAt((i / 24) * total, off);
    const score = rate(p);
    if (!best || score < best.score) best = { ...p, score };
  }
  const mid = balls.reduce((m, b) => ({ x: m.x + b.x / balls.length, y: m.y + b.y / balls.length }), { x: 0, y: 0 });
  // At what goes on: the shot and whoever plays it
  const look = { x: 0.45 * mid.x + 0.35 * clamp(player.x, -TABLE.hx, TABLE.hx), y: 0.45 * mid.y + 0.35 * clamp(player.y, -TABLE.hy, TABLE.hy) };
  if (upright) { look.x = Math.sign(best.x) * 0.1; look.y *= 0.5; }
  const [dx, dy] = [look.x - best.x, look.y - best.y];
  const d = Math.hypot(dx, dy, high);
  return { pos: [best.x, best.y, high], look: [best.x + dx / d, best.y + dy / d, high - high / d], fov: verticalFov('standing', STANCE_FOV.standing, aspect) };
}
