// Which shots have to be called in 8- and 10-ball. A ball sent straight into a pocket is obvious and needs no call; a
// bank, a combination, a carom or a kick has to be said beforehand (WPA 1.7: "unless obvious"). Pure logic.
import { POCKETS, R } from './physics.js';
import { clearWay } from './rival/see.js';

const NEAR = 0.12; // m a ball may head past the middle of a pocket and still be meant for it: about the width of a mouth
const AT_BALL = 3 * R; // m from the ball: a rail met this close to it is part of hitting a ball that lies along the rail
const ROUGHLY = 10 * (Math.PI / 180);

/** Where ball `id` was at a contact, and how it left. */
const partOf = (e, id) => (e.a === id ? [e.ax, e.ay, e.after.ax, e.after.ay] : [e.bx, e.by, e.after.bx, e.after.by]);
/** The first ball the cue ball met without going round by a rail: { id, t, x, y }. Null for a kick or a miss. */
function hitStraight(events, first) {
  const hit = events.find((e) => e.type === 'ball' && (e.a === 0 || e.b === 0) && (first === undefined || e.a === first || e.b === first));
  if (!hit) return null;
  const id = hit.a === 0 ? hit.b : hit.a;
  const [x, y] = id === hit.a ? [hit.ax, hit.ay] : [hit.bx, hit.by];
  const round = events.some((e) => e.type === 'cushion' && e.id === 0 && e.t < hit.t && Math.hypot(e.x - x, e.y - y) > AT_BALL);
  return round ? null : { id, t: hit.t, x, y, hit };
}

/** How far past the middle of `pocket` a ball at (x, y) goes that leaves along (vx, vy); Infinity when it goes away from it. */
function missBy(x, y, vx, vy, pocket) {
  const v = Math.hypot(vx, vy);
  const dx = pocket.x - x;
  const dy = pocket.y - y;
  return v > 1e-9 && dx * vx + dy * vy > 0 ? Math.abs(dx * vy - dy * vx) / v : Infinity;
}

/**
 * What an uncalled shot counts as having called: the ball that was hit first, when the cue ball sent it straight towards
 * the pocket it dropped in. What it brushed on its way does not matter (WPA 1.7).
 * @param first the ball the rules take as hit first
 * @returns { ball, pocket }, or null when nothing dropped that way
 */
export function plainPot(events, first) {
  const s = hitStraight(events, first);
  const down = s && events.find((e) => e.type === 'pocket' && e.id === s.id);
  if (!down) return null;
  // The last touch of that moment has the speed it left with: next to other balls there may be several
  const left = events.filter((e) => e.type === 'ball' && Math.abs(e.t - s.t) < 1e-9 && (e.a === s.id || e.b === s.id) && e.after).at(-1);
  if (!left) return null;
  const [x, y, vx, vy] = partOf(left, s.id);
  return missBy(x, y, vx, vy, POCKETS[down.pocket]) <= NEAR ? { ball: s.id, pocket: down.pocket } : null;
}

/**
 * Before the shot, as anyone at the table would see it: is some ball being sent more or less straight at a pocket, with
 * nothing in between? Rough on purpose: it must not tell a player whether the aim is good.
 * @param events of the prediction  @param balls as they lie
 */
export function looksPlain(events, balls) {
  const s = hitStraight(events);
  if (!s) return false;
  const c = s.hit.a === 0 ? { x: s.hit.ax, y: s.hit.ay } : { x: s.hit.bx, y: s.hit.by };
  const [vx, vy] = [s.x - c.x, s.y - c.y];
  return POCKETS.some((p) => {
    const off = missBy(s.x, s.y, vx, vy, p);
    return (off <= NEAR || off <= Math.sin(ROUGHLY) * Math.hypot(p.x - s.x, p.y - s.y)) && clearWay(balls, s, p, [0, s.id]);
  });
}
