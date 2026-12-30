// What a player sees at a glance: which balls go into which pockets, how likely, and what a table is worth to whoever
// is to shoot. Geometry only, no engine: it is asked thousands of times while one shot is being chosen.
import { R, TABLE, POCKETS } from '../physics.js';
import { mouthAimPoint } from '../aim.js';
import { inZone } from '../racks.js';

const D = 2 * R;
const STEEPEST = 78 * (Math.PI / 180); // a cut nobody plays on purpose beyond
const HOLD = 1.4; // of the half mouth: how far off the middle a ball may come and still drop, off a jaw as well (fitted to the engine)

/** Is the way of a ball from p to q clear of every ball but those named? */
export function clearWay(balls, p, q, skip = []) {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const l2 = dx * dx + dy * dy || 1e-12;
  for (const b of balls) {
    if (!b.active || skip.includes(b.id)) continue;
    const k = Math.max(0, Math.min(1, ((b.x - p.x) * dx + (b.y - p.y) * dy) / l2));
    const ex = b.x - p.x - k * dx;
    const ey = b.y - p.y - k * dy;
    if (ex * ex + ey * ey < D * D * 0.998) return false;
  }
  return true;
}

export const onBed = (p, slack = 1e-6) => Math.abs(p.x) <= TABLE.hx - R + slack && Math.abs(p.y) <= TABLE.hy - R + slack;

/** The error function, good to 1e-4 or so. */
function erf(x) {
  const t = 1 / (1 + 0.47047 * Math.abs(x));
  return Math.sign(x) * (1 - t * (0.3480242 - t * (0.0958798 - t * 0.7478556)) * Math.exp(-x * x));
}
/** Chance that a normal error of spread `sigma` stays within `limit`. */
export const within = (limit, sigma) => (limit <= 0 ? 0 : erf(limit / (Math.SQRT2 * Math.max(sigma, 1e-9))));

const seen = new Map();
/** Where each pocket is best entered from here. Most balls lie still from one try to the next, so it is kept by ball. */
function mouths(ball) {
  const kept = seen.get(ball.id);
  if (kept && kept.x === ball.x && kept.y === ball.y) return kept.list;
  const list = POCKETS.map((p) => mouthAimPoint(ball, p));
  seen.set(ball.id, { x: ball.x, y: ball.y, list });
  return list;
}

/** Every pocket a ball has a clear way to: { pocket, dir, dist, tol (rad the ball may be off), ghost }. */
export function lanes(balls, ball) {
  const out = [];
  mouths(ball).forEach((m, pocket) => {
    const dx = m.x - ball.x;
    const dy = m.y - ball.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-6) return;
    const spare = m.room - R; // m the ball can be off at the mouth
    if (spare <= 0 || !clearWay(balls, ball, m, [ball.id, 0])) return;
    const [ux, uy] = [dx / dist, dy / dist];
    const ghost = { x: ball.x - D * ux, y: ball.y - D * uy };
    if (!onBed(ghost, 0.002)) return;
    out.push({ pocket, dir: Math.atan2(uy, ux), dist, tol: Math.asin(Math.min(1, (HOLD * spare) / dist)), ghost });
  });
  return out;
}

const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** A lane seen from where the cue ball lies: { angle, cut, chance }, or null when it cannot be played from there. */
export function lineUp(balls, cue, ball, lane, sigma) {
  const dx = lane.ghost.x - cue.x;
  const dy = lane.ghost.y - cue.y;
  const d = Math.hypot(dx, dy);
  const angle = d > 0.004 ? Math.atan2(dy, dx) : lane.dir; // the cue ball already lies there
  const cut = Math.abs(turn(lane.dir - angle));
  if (cut > STEEPEST || !clearWay(balls, cue, lane.ghost, [0, ball.id])) return null;
  // An error of the cue is stretched by the way to the ball over the ball's own width, and more so the thinner the cut
  const off = (sigma * Math.max(d, 0.1)) / (D * Math.cos(cut));
  return { angle, cut, chance: within(lane.tol, Math.hypot(off, 0.0035)) }; // even a perfect hit is thrown a little
}

/** How surely a ball can be made from a good place for the cue ball: what it takes later on in the rack. */
function openness(ball, ways, sigma) {
  let best = 0;
  for (const w of ways) best = Math.max(best, within(w.tol, Math.hypot((sigma * 0.55) / (D * 0.92), 0.0035)));
  return ways.length ? best : 0.25; // it has to be broken out first
}

const IN_HAND_CUTS = [0, 0.35, -0.35, 0.7, -0.7];
/** Best chance at a ball with the cue ball in hand. */
function inHandChance(balls, ball, way, zone, sigma) {
  for (const c of IN_HAND_CUTS) {
    for (const d of [0.35, 0.7]) {
      const a = way.dir + c;
      const p = { x: way.ghost.x - d * Math.cos(a), y: way.ghost.y - d * Math.sin(a) };
      if (!inZone(zone, p.x, p.y) || balls.some((b) => b.active && b.id !== 0 && Math.hypot(b.x - p.x, b.y - p.y) < D)) continue;
      const seen = lineUp(balls, p, ball, way, sigma);
      if (seen) return seen.chance;
    }
  }
  return 0;
}

/** The balls the shooter still has to make, in the order the game asks for where it does. */
function toMake(g) {
  const left = [...g.onTable].sort((a, b) => a - b);
  if (g.kind !== 8) return { mine: left, theirs: left };
  const group = g.players[g.current].group;
  if (!group) return { mine: null, theirs: null };
  const of = (grp) => [...left.filter((id) => (grp === 'solid' ? id < 8 : id > 8)), 8];
  return { mine: of(group), theirs: of(group === 'solid' ? 'stripe' : 'solid') };
}

/**
 * What the table is worth to whoever is to shoot: roughly the chance to win the rack, 0-1.
 * @param balls engine balls  @param g the game, or its sandbox: whose turn, which balls may be hit, ball in hand
 * @param sigma rad, how true that player hits  @param level run and safety are used
 */
export function worth(balls, g, sigma, { run, safety }) {
  const cue = balls[0];
  const inHand = g.ballInHand || !cue.active;
  const legal = g.legalFirst();
  const ways = new Map();
  for (const b of balls) if (b.active && b.id !== 0) ways.set(b.id, lanes(balls, b));
  const open = new Map([...ways].map(([id, w]) => [id, openness(balls[id], w, sigma)]));

  /** Chance to go on and finish `ids` from good position. */
  const finish = (ids) => ids.reduce((p, id) => p * run ** 0.5 * (open.get(id) ?? 0.5) ** 0.5, 1);
  const groups = (() => {
    const { mine, theirs } = toMake(g);
    if (mine) return () => [mine, theirs];
    const solids = [...[1, 2, 3, 4, 5, 6, 7].filter((id) => g.onTable.has(id)), 8];
    const stripes = [...[9, 10, 11, 12, 13, 14, 15].filter((id) => g.onTable.has(id)), 8];
    return (id) => (id > 8 ? [stripes, solids] : [solids, stripes]);
  })();

  let best = 0;
  for (const id of legal) {
    const ball = balls[id];
    if (!ball?.active) continue;
    const [mine, theirs] = groups(id);
    const rest = finish(mine.filter((q) => q !== id));
    const after = mine.length <= 1 ? 1 : 0.5 + 0.5 * rest; // the shot is still mine then
    const miss = 0.46 - 0.3 * finish(theirs); // what is left when it does not go in
    for (const w of ways.get(id)) {
      const chance = inHand ? inHandChance(balls, ball, w, g.zone ?? 'table', sigma) : lineUp(balls, cue, ball, w, sigma)?.chance ?? 0;
      if (chance > 0.02) best = Math.max(best, chance * after + (1 - chance) * miss);
    }
  }
  // With nothing to pot there is still a hit to be had, or not even that
  const visible = inHand || legal.some((id) => balls[id]?.active && seesAny(balls, cue, balls[id]));
  const quiet = visible ? safety + (inHand ? 0.1 : 0) : safety * 0.8;
  return Math.max(best, quiet);
}

/** Can any part of the ball be hit straight away? */
export function seesAny(balls, cue, ball) {
  const d = Math.hypot(ball.x - cue.x, ball.y - cue.y);
  const [ux, uy] = [(ball.x - cue.x) / d, (ball.y - cue.y) / d];
  return [0, 0.9, -0.9, 0.45, -0.45].some((k) => {
    const back = D * Math.sqrt(1 - k * k);
    const p = { x: ball.x - ux * back - uy * k * D, y: ball.y - uy * back + ux * k * D };
    return onBed(p, 0.004) && clearWay(balls, cue, p, [0, ball.id]);
  });
}
