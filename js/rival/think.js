// The computer choosing its shot. It looks for shots the way a player does (balls that go, then position, then something
// safe), plays them through in the real engine, lets the real rules say what comes of them, and does so again with its
// own errors on top. Nothing here touches the game that is being played: it gets a copy and hands back a plan.
//
// Pure, no DOM: runs in a worker (worker.js), in slices on a browser without one (rival.js), and in the tests.
import { R, POCKETS, createBall, cloneBalls, strike, stepWorld, isMoving } from '../physics.js';
import { inZone, spotPosition, zoneLimits } from '../racks.js';
import { createGame, readShot, touchingCue, watchShot } from '../rules.js';
import { ballSpeed, cueSpec, DEFAULT_GEAR } from '../gear.js';
import { cueElevation, naturalTip } from '../player/cue-pose.js';
import { levelOf } from './levels.js';
import { clearWay, lanes, lineUp, onBed, seesAny, worth } from './see.js';

const D = 2 * R;
const DEG = Math.PI / 180;
// Coarser than the live game (1/480 s). The engine stops at every contact whatever the step is, so the balls end up in
// the same places, seven times sooner.
const DT = 1 / 60;
const LONGEST = 25; // s, no shot rolls longer
const SQUIRT = 0.097; // rad the cue ball turns away for a tip one radius off to the side (2.5 degrees at 0.45 R)
const TOO_STEEP = 24 * DEG; // a cue raised more than this is only used when nothing else goes
const STALE = 16; // shots in a row without a ball down after which it would rather rack again

const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const by = (key) => (p, q) => q[key] - p[key];

/** Normal random number out of a uniform source. */
const bell = (rand) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

/** A game to try things in: as `memory` left it, however often. */
function sandboxOf(memory) {
  const g = createGame({ kind: memory.kind, race: memory.race });
  g.restore(memory);
  return g;
}

const engineBalls = (balls) => Array.from({ length: 16 }, (_, id) => {
  const from = balls.find((b) => b.id === id);
  return Object.assign(createBall(id, from?.x ?? 0, from?.y ?? 0), { active: !!from?.active });
});

/** Everything the search shares: the table, the cue, the player's own errors. */
function setting(ctx, rand) {
  const level = levelOf(ctx.level);
  const cues = Object.fromEntries(['play', 'break'].map((k) => [k, cueSpec(k, ctx.gear ?? DEFAULT_GEAR)]));
  const g = sandboxOf(ctx.memory);
  const me = g.current;
  const balls = engineBalls(ctx.balls);
  const sigma = Math.hypot(level.aim, level.stroke, (level.tip / R) * SQUIRT);
  const s = { ctx, level, cues, me, balls, sigma, rand, sims: 0, legal: g.legalFirst(), start: ctx.memory, kind: g.kind, zone: g.zone, inHand: g.ballInHand };

  /** The cue ball somewhere else, where it may be put. */
  s.withCue = (p) => (p ? balls.map((b) => (b.id === 0 ? { ...b, x: p.x, y: p.y, active: true } : b)) : balls);
  s.top = (kind, off = 0) => ballSpeed(100, kind, ctx.gear ?? DEFAULT_GEAR, off, { breakPower: kind === 'break' });
  s.lie = (on, angle, a, b) => cueElevation(on[0], angle, { tipA: a, tipB: b, balls: on });
  s.launch = (cue, shot) => {
    const c = cues[shot.cue ?? 'play'];
    strike(cue, shot.angle, shot.speed, shot.a, shot.b, shot.elev, false, c.endMass, { mass: c.mass, e: c.e });
  };

  /** Play a shot to the end and let the rules judge it. @returns { value, keep, foul, report, balls } */
  s.play = (table, shot, { call = null, pushOut = false, safe = false } = {}) => {
    s.sims++;
    const now = cloneBalls(table);
    const touching = touchingCue(now);
    const watch = watchShot(now);
    const events = [];
    s.launch(now[0], shot);
    const on = now.filter((b) => b.active); // the same balls: those that are down only cost time
    for (let t = 0; t < LONGEST && isMoving(on); t += DT) {
      const seen = events.length;
      stepWorld(on, DT, events, t);
      watch.step(now, events.slice(seen));
    }
    const report = readShot(events, { legal: s.legal, touching, past: watch.past, call, pushOut, safe });
    g.restore(ctx.memory);
    const res = g.endShot(report);
    for (const id of res.respot ?? []) {
      const p = spotPosition(now.filter((b) => b.active && b.id !== id));
      Object.assign(now[id], { x: p.x, y: p.y, active: true });
    }
    return { ...s.rate(now, g, ctx.memory.score), foul: res.foul.length > 0, report, balls: now };
  };

  /** What a table is worth to me, whoever is to shoot, and whether it is me. */
  s.rate = (now, after, score) => {
    const won = after.score.findIndex((n, i) => n > score[i]);
    if (won >= 0) return { value: won === me ? 1 : 0, keep: won === me };
    const forShooter = (who) => {
      const { current } = after;
      after.current = who;
      const w = worth(now, after, sigma, level);
      after.current = current;
      return w;
    };
    const mine = forShooter(after.current);
    if (after.pendingPushout) { // the other side takes the better of the two
      const theirs = Math.max(mine, 1 - forShooter(after.pendingPushout.pusher));
      return { value: 1 - theirs, keep: false };
    }
    return { value: after.current === me ? mine : 1 - mine, keep: after.current === me };
  };

  /** The same shot as it comes out of this player's arm. `more`: rad of extra doubt about the angle, `touch`: see FEEL. */
  s.shaky = (shot, more = 0, touch = 1) => {
    const e = s.errors(more, touch);
    return { ...shot, angle: shot.angle + e.aim + e.angle, speed: shot.speed * e.speed, a: shot.a + e.a, b: shot.b + e.b };
  };
  s.errors = (more = 0, touch = 1) => ({
    aim: bell(rand) * Math.hypot(level.aim * touch, more),
    angle: bell(rand) * level.stroke * touch,
    a: (bell(rand) * level.tip) / R,
    b: (bell(rand) * level.tip) / R,
    speed: Math.max(0.4, 1 + bell(rand) * level.speed * touch),
  });
  return s;
}

/**
 * Angle of the cue at which `target` leaves along `dir`, the throw between the balls, squirt and curve allowed for: only
 * the two balls are followed, and only until they meet. Null when they do not.
 */
export function aimAlong(s, on, id, dir, guess, shot) {
  const leaves = (angle) => {
    const pair = [{ ...on[0] }, { ...on[id] }];
    const events = [];
    s.launch(pair[0], { ...shot, angle });
    for (let t = 0; t < 4 && isMoving(pair); t += DT) {
      stepWorld(pair, DT, events, t);
      const hit = events.find((e) => e.type === 'ball');
      if (hit) return turn(Math.atan2(hit.b === id ? hit.after.by : hit.after.ay, hit.b === id ? hit.after.bx : hit.after.ax) - dir);
      if (events.some((e) => e.type === 'cushion' || e.type === 'pocket')) return null;
    }
    return null;
  };
  let angle = guess;
  let h = 0.0015;
  let f = leaves(angle);
  const full = Math.atan2(on[id].y - on[0].y, on[id].x - on[0].x);
  for (let i = 0; f === null && i < 3; i++) { // squirt takes a thin hit past the ball: come in a little
    angle += turn(full - angle) * 0.08;
    f = leaves(angle);
  }
  for (let i = 0; i < 5 && f !== null && Math.abs(f) > 0.0008; i++) {
    let near = leaves(angle + h);
    if (near === null) { h = -h; near = leaves(angle + h); }
    if (near === null) return null;
    const slope = (near - f) / h;
    if (Math.abs(slope) < 0.2) return null;
    const step = Math.max(-0.06, Math.min(0.06, f / slope));
    let next = leaves(angle - step);
    let k = step;
    for (let j = 0; next === null && j < 4; j++) { k /= 2; next = leaves(angle - k); }
    if (next === null) return null;
    angle -= k;
    f = next;
  }
  return f !== null && Math.abs(f) < 0.006 ? angle : null;
}

// ---------- Looking for shots ----------
/** Ways to send ball `id` into another ball so that this one goes: lanes again, only narrower. */
function combos(s, on, id) {
  const out = [];
  const first = on[id];
  for (const t of on) {
    if (!t.active || t.id === 0 || t.id === id) continue;
    if (s.kind === 8 && (t.id === 8 || !s.legal.includes(t.id))) continue;
    if (Math.hypot(t.x - first.x, t.y - first.y) > 0.9) continue;
    for (const w of lanes(on, t)) {
      const dx = w.ghost.x - first.x;
      const dy = w.ghost.y - first.y;
      const dist = Math.hypot(dx, dy);
      const dir = dist > 0.004 ? Math.atan2(dy, dx) : w.dir;
      const cut = Math.abs(turn(w.dir - dir));
      if (cut > 60 * DEG || !clearWay(on, first, w.ghost, [id, t.id, 0])) continue;
      const ghost = { x: first.x - D * Math.cos(dir), y: first.y - D * Math.sin(dir) };
      if (!onBed(ghost, 0.002)) continue;
      out.push({ pocket: w.pocket, dir, dist, tol: Math.min(0.5, (w.tol * D * Math.cos(cut)) / Math.max(dist, D)), ghost, sinks: t.id });
    }
  }
  return out;
}

/** Off one cushion into a pocket: the pocket seen in the mirror. The rebound is not that of a mirror, see bankAim. */
function banks(s, on, id) {
  const out = [];
  const b = on[id];
  const { xmax: wx, ymax: wy } = zoneLimits('table');
  POCKETS.forEach((p, pocket) => {
    const mouth = { x: Math.max(-wx, Math.min(wx, p.x)), y: Math.max(-wy, Math.min(wy, p.y)) };
    for (const [axis, wall] of [['x', wx], ['x', -wx], ['y', wy], ['y', -wy]]) {
      if (Math.sign(mouth[axis]) === Math.sign(wall) && mouth[axis] !== 0) continue; // it lies on that very rail
      const image = { ...mouth, [axis]: 2 * wall - mouth[axis] };
      const dx = image.x - b.x;
      const dy = image.y - b.y;
      const dist = Math.hypot(dx, dy);
      const k = (wall - b[axis]) / (image[axis] - b[axis]);
      const at = { x: b.x + dx * k, y: b.y + dy * k };
      const other = axis === 'x' ? Math.abs(at.y) < wy - 0.1 : Math.abs(at.x) < wx - 0.1 && Math.abs(at.x) > 0.12;
      if (!other || k < 0.05 || dist > 2.6 || !clearWay(on, b, at, [id, 0]) || !clearWay(on, at, mouth, [id, 0])) continue;
      const ghost = { x: b.x - (D * dx) / dist, y: b.y - (D * dy) / dist };
      if (onBed(ghost, 0.002)) out.push({ pocket, dir: Math.atan2(dy, dx), dist, tol: 0.016 / dist, ghost, bank: true });
    }
  });
  return out;
}

/** All the balls that can be made from where the cue ball lies at `cue` (null: where it is), easiest first. */
function pots(s, on, cue, all) {
  const out = [];
  const add = (id, lane, type) => {
    const seen = lineUp(on, on[0], on[id], lane, s.sigma);
    if (seen && seen.chance > 0.02) out.push({ type, first: id, lane, cue, on, ...seen, call: { ball: lane.sinks ?? id, pocket: lane.pocket } });
  };
  for (const id of s.legal) {
    if (!on[id]?.active) continue;
    for (const lane of all?.get(id) ?? lanes(on, on[id])) add(id, lane, 'pot');
    if (s.level.knows.includes('combo')) for (const lane of combos(s, on, id)) add(id, lane, 'combo');
  }
  return out.sort(by('chance'));
}

/** Places for the cue ball in hand, each with the shot it is meant for. */
function placings(s) {
  const out = [];
  const g = s.start;
  const bare = s.withCue({ x: 9, y: 9 }).map((b) => (b.id === 0 ? { ...b, active: false } : b));
  for (const id of s.legal) {
    if (!bare[id]?.active) continue;
    const list = [...lanes(bare, bare[id]), ...(s.level.knows.includes('combo') ? combos(s, bare, id) : [])];
    for (const lane of list) {
      for (const cut of [0.12, -0.12, 0.35, -0.35, 0.65, -0.65]) {
        for (const d of [0.22, 0.45, 0.8]) {
          const a = lane.dir + cut;
          const cue = { x: lane.ghost.x - d * Math.cos(a), y: lane.ghost.y - d * Math.sin(a) };
          if (!inZone(g.zone, cue.x, cue.y) || bare.some((b) => b.active && Math.hypot(b.x - cue.x, b.y - cue.y) < D + 0.004)) continue;
          const on = s.withCue(cue);
          const seen = lineUp(on, on[0], on[id], lane, s.sigma);
          if (seen && s.lie(on, seen.angle, 0, 0) < TOO_STEEP) out.push({ type: lane.sinks ? 'combo' : 'pot', first: id, lane, cue, on, ...seen, call: { ball: lane.sinks ?? id, pocket: lane.pocket } });
        }
      }
    }
  }
  // Several ways to play each of the good ones, rather than eighteen to play the easiest
  const used = new Map();
  return out.sort(by('chance')).filter((p) => {
    const key = `${p.first}-${p.lane.sinks}-${p.lane.pocket}`;
    used.set(key, (used.get(key) ?? 0) + 1);
    return used.get(key) <= 4;
  }).slice(0, 14);
}

/** With nothing to go for: a few open places for the cue ball to play safe from. */
function quietPlaces(s) {
  const { xmin, xmax, ymax } = zoneLimits(s.zone);
  const out = [];
  for (let i = 0; i < 60 && out.length < 5; i++) {
    const cue = { x: xmin + 0.1 + s.rand() * (xmax - xmin - 0.12), y: (s.rand() * 2 - 1) * (ymax - 0.02) };
    const on = s.withCue(cue);
    if (on.some((b) => b.active && b.id !== 0 && Math.hypot(b.x - cue.x, b.y - cue.y) < D + 0.004)) continue;
    if (s.legal.some((id) => on[id].active && seesAny(on, on[0], on[id]))) out.push({ cue, on });
  }
  return out;
}

const SPEEDS = [1.9, 1.4, 2.5, 1.05, 3.2, 4.2, 0.8, 5.4];
/** Ways to play one shot, the plain ones first. */
function manners(s) {
  const side = s.level.knows.includes('side') ? [0, 0.28, -0.28] : [0];
  const height = s.level.plan > 0.3 ? [0, 0.3, -0.35, -0.18] : [0];
  const out = [];
  for (const [i, speed] of SPEEDS.entries()) for (const [j, b] of height.entries()) for (const [k, a] of side.entries()) out.push({ speed, a, b, odd: i * 0.6 + j * 0.8 + (k ? 2.6 : 0) });
  return out.sort((p, q) => p.odd - q.odd);
}

/** The tip contact a cue can lie flat with, and its slope there; null when it would have to stand too steep. */
function settle(s, on, angle, a, b, steep = TOO_STEEP) {
  let elev = s.lie(on, angle, a, b);
  if (elev > 13 * DEG) { // over a rail or a ball the player goes up on the cue ball
    const flat = naturalTip(on[0], angle, { balls: on });
    if (flat > b) { b = Math.min(flat, Math.sqrt(0.24 - a * a)); elev = s.lie(on, angle, a, b); }
  }
  return elev > steep ? null : { a, b, elev };
}

/** Fit one way of playing to a shot: the cue laid so that the ball leaves for the pocket. */
function addressed(s, pot, { speed, a, b }) {
  const lie = settle(s, pot.on, pot.angle, a, b);
  if (!lie || speed > s.top('play', Math.hypot(lie.a, lie.b))) return null;
  const shot = { cue: 'play', speed, ...lie };
  const angle = aimAlong(s, pot.on, pot.first, pot.lane.dir, pot.angle, shot);
  return angle === null ? null : { ...shot, angle };
}

/** A bank goes by what the rubber really does: try directions either side of the mirror's and take the middle of what drops. */
function* bankAim(s, pot, late) {
  const speed = 2.6;
  const good = [];
  for (let k = -7; k <= 7 && !late(0.6); k++) {
    const lane = { ...pot.lane, dir: pot.lane.dir + k * 0.018 };
    const shot = addressed(s, { ...pot, lane }, { speed, a: 0, b: 0 });
    if (shot && s.play(pot.on, shot, { call: pot.call }).report.pocketed.some((p) => p.id === pot.first && p.pocket === pot.call.pocket)) good.push(lane.dir);
    yield;
  }
  if (!good.length) return null;
  return { ...pot, lane: { ...pot.lane, dir: good[good.length >> 1] } };
}

/**
 * Thin and full, soft and firm at a ball: what is left for the other one decides.
 * @param tables [{ cue, on }] to play from
 */
function* quiet(s, tables, budget, late) {
  const out = [];
  const list = [];
  for (const { cue, on } of tables) {
    for (const id of s.legal) {
      const t = on[id];
      if (!t?.active || !seesAny(on, on[0], t)) continue;
      const d = Math.hypot(t.x - on[0].x, t.y - on[0].y);
      const mid = Math.atan2(t.y - on[0].y, t.x - on[0].x);
      for (const off of [0, 0.35, -0.35, 0.65, -0.65, 0.88, -0.88]) {
        const back = D * Math.sqrt(1 - off * off);
        const p = { x: t.x - Math.cos(mid) * back - Math.sin(mid) * off * D, y: t.y - Math.sin(mid) * back + Math.cos(mid) * off * D };
        if (!clearWay(on, on[0], p, [0, id])) continue;
        const angle = mid - Math.asin(Math.max(-1, Math.min(1, (-off * D) / Math.max(d, D))));
        for (const speed of [0.7, 1, 1.4, 1.9, 2.6, 3.6]) for (const b of [0, -0.3, 0.3]) list.push({ cue, on, first: id, angle, speed, b, order: s.rand() });
      }
    }
  }
  list.sort((p, q) => p.order - q.order);
  for (const c of list.slice(0, budget)) {
    if (late(0.6)) break;
    const lie = settle(s, c.on, c.angle, 0, c.b, 60 * DEG);
    if (!lie) continue;
    const shot = { cue: 'play', angle: c.angle, speed: c.speed, ...lie };
    const type = s.level.knows.includes('safe') ? 'safe' : 'hit';
    const r = s.play(c.on, shot, { safe: saysSafe(s, type) });
    yield;
    if (!r.foul) out.push({ type, first: c.first, cue: c.cue, on: c.on, shot, call: null, guess: r.value });
  }
  return out;
}

/** A safety is called in 8-ball; 10-ball has no such call (6.5). */
const saysSafe = (s, type) => s.kind === 8 && type === 'safe';

/** Nothing can be hit straight away: off the cushions. Turn once round the table and see where the cue ball arrives. */
function* kicks(s, on, late) {
  const found = [];
  const fan = Math.round(Math.max(120, Math.min(360, 1.4 * s.level.tries)));
  for (const speed of [2.2, 3.4]) {
    let run = null;
    for (let i = 0; i <= fan && !late(0.6); i++) {
      const angle = (i / fan) * 2 * Math.PI;
      const met = firstMet(s, on, { cue: 'play', angle, speed, a: 0, b: 0.1, elev: 3 * DEG });
      if (i % 6 === 0) yield;
      const good = met && s.legal.includes(met.id);
      if (good && run && run.id === met.id && run.rails === met.rails) run.to = angle;
      else {
        if (run) found.push(run);
        run = good ? { id: met.id, rails: met.rails, from: angle, to: angle, speed } : null;
      }
    }
    if (run) found.push(run);
  }
  const out = [];
  const width = (r) => (r.to - r.from) / (1 + r.rails);
  for (const r of found.sort((p, q) => width(q) - width(p)).slice(0, 7)) {
    for (const speed of [r.speed * 0.8, r.speed, r.speed * 1.3]) {
      if (late(0.6)) break;
      const angle = (r.from + r.to) / 2;
      const lie = settle(s, on, angle, 0, 0.1, 60 * DEG);
      if (!lie) continue;
      const shot = { cue: 'play', angle, speed, ...lie };
      const p = s.play(on, shot);
      yield;
      out.push({ type: 'kick', first: r.id, cue: null, on, shot, call: null, rails: r.rails, guess: p.value * (p.foul ? 0.6 : 1) });
    }
  }
  return out;
}

/** The first ball the cue ball meets, and after how many cushions. */
function firstMet(s, on, shot) {
  const now = cloneBalls(on.filter((b) => b.active));
  const events = [];
  s.launch(now[0], shot);
  let rails = 0;
  for (let t = 0; t < 8 && isMoving(now); t += DT) {
    const seen = events.length;
    stepWorld(now, DT, events, t);
    for (const e of events.slice(seen)) {
      if (e.type === 'pocket') return null;
      if (e.type === 'cushion' && ++rails > 4) return null;
      if (e.type === 'ball') return { id: e.a === 0 ? e.b : e.a, rails };
    }
  }
  return null;
}

// ---------- The break ----------
/** Where it breaks from and how: tried out with tools/rival-league.mjs, see T-018. y in m from the long string. */
export const BREAKS = {
  15: { y: 0.25, b: 0.12 },
  '9high': { y: 0.2, b: 0.06 },
  '9low': { y: 0.55, b: 0.12 },
  10: { y: 0.25, b: 0.06 },
};
const BREAK_DOUBT = 1.4; // a hard stroke goes less true

function breakShot(s) {
  const apex = s.balls.filter((b) => b.active && b.id !== 0).reduce((p, q) => (q.x < p.x ? q : p));
  const rack = s.kind === 9 ? (apex.x < 0.6 ? '9high' : '9low') : s.kind === 8 ? '15' : '10';
  const way = s.ctx.breakWay ?? BREAKS[rack];
  const { xmax, ymax } = zoneLimits(s.zone);
  const sideways = Math.min(way.y, ymax - 0.002) * (s.rand() < 0.5 ? 1 : -1);
  const cue = { x: xmax - 0.002 - (way.back ?? 0), y: sideways };
  const on = s.withCue(cue);
  const angle = Math.atan2(apex.y - cue.y, apex.x - cue.x);
  const lie = settle(s, on, angle, 0, way.b, 60 * DEG);
  const speed = Math.min(s.level.power, s.top('break', way.b));
  return { type: 'break', first: apex.id, cue, on, shot: { cue: 'break', angle, speed, ...lie }, call: null };
}

// ---------- Choosing ----------
/**
 * Choose a shot. A generator, so that it can be run in slices: every step is a shot or so tried out.
 * @param ctx { balls: [{ id, x, y, active }], memory: game.save(), level, gear, breakWay }
 * @param rand uniform 0-1  @param late (share) => whether that share of the time is over: looking stops then, with the best so far
 * @returns the plan: { type, cue: {x, y} to put the cue ball, or null, shot: { cue, angle, speed, a, b, elev }, call, pushOut, safe,
 *   chance, first, dir, naive, error: { aim, angle, a, b, speed }, sims }. `error` is what this player's arm makes of it:
 *   aim goes into where the cue is laid, the rest happens while it is swung.
 */
export function* think(ctx, { rand = Math.random, late = () => false } = {}) {
  const s = setting(ctx, rand);
  const { level } = s;
  const g = sandboxOf(ctx.memory);
  if (g.isBreak) return finished(s, breakShot(s), BREAK_DOUBT);

  const free = g.ballInHand;
  const bare = s.balls;
  let found = free ? placings(s) : pots(s, bare, null);
  const picks = []; // shots worth a second look
  const ways = manners(s);

  if (!free && level.knows.includes('bank') && !(found[0]?.chance > 0.45)) {
    const seen = [];
    for (const id of s.legal) if (bare[id]?.active) for (const lane of banks(s, bare, id)) {
      const line = lineUp(bare, bare[0], bare[id], lane, s.sigma);
      if (line) seen.push({ type: 'bank', first: id, lane, cue: null, on: bare, ...line, call: { ball: id, pocket: lane.pocket } });
    }
    for (const b of seen.sort(by('chance')).slice(0, 3)) {
      const aimed = yield* bankAim(s, b, late);
      if (aimed) found.push(aimed);
    }
  }

  found = found.slice(0, 16);
  const each = Math.max(3, Math.round(level.tries / Math.max(found.length, 3)));
  for (const pot of found) {
    if (late(0.6)) break;
    const mine = [];
    for (const way of ways.slice(0, each)) {
      if (late(0.6)) break;
      const shot = addressed(s, pot, way);
      if (!shot) continue;
      const r = s.play(pot.on, shot, { call: pot.call });
      yield;
      const made = r.keep ? pot.chance * r.value + (1 - pot.chance) * 0.38 : 0.7 * r.value * level.plan;
      mine.push({ ...pot, shot, guess: level.plan * made + (1 - level.plan) * (r.keep ? pot.chance : 0) });
    }
    picks.push(...mine.sort(by('guess')).slice(0, 3)); // of one shot no more than three manners
  }
  picks.sort(by('guess'));

  const visible = free || s.legal.some((id) => bare[id]?.active && seesAny(bare, bare[0], bare[id]));
  const sure = picks[0]?.guess ?? 0;
  if (!visible) picks.push(...(yield* kicks(s, bare, late)));
  else if (!picks.length || (level.knows.includes('safe') && sure < 0.66)) {
    const tables = free ? quietPlaces(s) : [{ cue: null, on: bare }];
    const safe = yield* quiet(s, tables, Math.round(level.tries * (picks.length ? 0.6 : 0.8)), late);
    picks.push(...safe.sort(by('guess')).slice(0, 4));
    if (!safe.length && !picks.length) picks.push(...(yield* kicks(s, bare, late)));
  }
  if (g.canPushOut() && level.knows.includes('push') && sure < 0.5) picks.push(...(yield* pushes(s, bare, late)));

  // Once more, each several times over, now with the hand it has
  let best = null;
  for (const p of picks.sort(by('guess')).slice(0, 6)) {
    if (best && late(1)) break;
    let value = 0;
    let kept = 0;
    for (let i = 0; i < level.again; i++) {
      const r = s.play(p.on, s.shaky(p.shot, doubt(level, p), feel(p)), { call: aloud(p), pushOut: p.type === 'push', safe: saysSafe(s, p.type) });
      value += r.value / level.again;
      kept += r.keep / level.again;
      yield;
    }
    const good = level.plan * value + (1 - level.plan) * (p.type === 'pot' ? kept : 0.2 * value) + bell(rand) * level.whim;
    if (!best || good > best.good) best = { ...p, good, chance: kept, value };
  }
  return finished(s, best ?? lastResort(s, free));
}

/** What it says before the shot: only what is not obvious (1.7). A ball that goes straight in calls itself. */
const aloud = (p) => (p.type === 'combo' || p.type === 'bank' ? p.call : null);

const FEEL = 1.7;
/** Leaving two balls just so is practised less, and forgives less, than sending one into a pocket. */
const feel = (p) => (p.type !== 'pot' && p.type !== 'combo' && p.type !== 'bank' && p.type !== 'break' ? FEEL : 1);
/** What a player is less sure about than a straight shot. */
const doubt = (level, p) => (p.type === 'kick' ? level.rails * Math.sqrt(Math.max(p.rails, 1)) : p.type === 'bank' ? level.rails * 0.12 : 0);

/** After the break the ball may be left anywhere, hit or not: somewhere the other one likes no better than I do (5.4, 6.4). */
function* pushes(s, on, late) {
  const out = [];
  for (let i = 0; i < 26; i++) {
    const angle = ((i + s.rand()) / 26) * 2 * Math.PI;
    for (const speed of [0.6, 1, 1.5, 2.1]) {
      if (late(0.6)) return out;
      const lie = settle(s, on, angle, 0, 0);
      if (!lie) continue;
      const shot = { cue: 'play', angle, speed, ...lie };
      const r = s.play(on, shot, { pushOut: true });
      yield;
      if (!r.foul) out.push({ type: 'push', first: null, cue: null, on, shot, call: null, guess: r.value });
    }
  }
  return out.sort(by('guess')).slice(0, 3);
}

/** Never at a loss: straight at the nearest ball that may be hit. */
function lastResort(s, free) {
  const cue = free ? quietPlaces(s)[0]?.cue ?? null : null;
  const on = s.withCue(cue);
  const far = (b) => Math.hypot(b.x - on[0].x, b.y - on[0].y);
  const t = on.filter((b) => b.active && s.legal.includes(b.id)).sort((p, q) => far(p) - far(q))[0];
  const angle = Math.atan2(t.y - on[0].y, t.x - on[0].x);
  const lie = settle(s, on, angle, 0, 0.1, 85 * DEG) ?? { a: 0, b: 0.1, elev: 10 * DEG };
  return { type: 'hit', first: t.id, cue, on, shot: { cue: 'play', angle, speed: 2.4, ...lie }, call: null };
}

function finished(s, p, wild = 1) {
  const e = s.errors(doubt(s.level, p), feel(p));
  // Aimed as if the balls did not rub: what whoever has not learnt it yet gets wrong, always to the same side
  const misread = p.lane ? turn(p.angle - p.shot.angle) * (1 - s.level.reads) : 0;
  return {
    type: p.type, cue: p.cue && { x: p.cue.x, y: p.cue.y }, shot: p.shot, call: aloud(p), pushOut: p.type === 'push', safe: saysSafe(s, p.type),
    first: p.first, dir: p.lane?.dir ?? null, chance: p.chance ?? null, value: p.value ?? null, sims: s.sims,
    error: { ...e, aim: e.aim * wild + misread, angle: e.angle * wild, speed: p.type === 'break' ? Math.min(1.05, 1 + (e.speed - 1) * 0.4) : e.speed },
  };
}

/**
 * Lay the cue once more, now that it is known how it really lies: bridge hand and rail may keep it a little steeper than
 * reckoned. @param shot { cue, angle, speed, a, b, elev } as it lies  @returns the angle
 */
export function relay(ctx, plan, shot) {
  if (plan.dir === null) return shot.angle;
  const s = setting(ctx, Math.random);
  return aimAlong(s, s.withCue(plan.cue), plan.first, plan.dir, shot.angle, shot) ?? shot.angle;
}

/**
 * Answers to what the rules ask of a player. `memory` and `balls` are the game as it stands, the one asked being
 * `memory.current`. True = the first of the two answers in the game's own words.
 */
export function answer(question, ctx) {
  const level = levelOf(ctx.level);
  const g = sandboxOf(ctx.memory);
  const balls = engineBalls(ctx.balls);
  const sigma = Math.hypot(level.aim, level.stroke, (level.tip / R) * SQUIRT);
  const me = g.current;
  const at = (who, more = {}) => { Object.assign(g, { current: who, ...more }); const w = worth(balls, g, sigma, level); g.restore(ctx.memory); return w; };
  const mine = () => at(me);
  switch (question) {
    case 'playOn': return mine() > 0.5; // 8-ball: an illegal break of the other one, or have it racked again
    case 'keepEight': return mine() > 0.45; // 8 down on the break: spot it and go on, or break again
    case 'breakSelf': return true;
    case 'fromHere': return at(me, { ballInHand: false }) > at(me, { ballInHand: true, zone: 'kitchen' }) + 0.03;
    case 'takeShot': return mine() >= 1 - at(g.pendingPushout?.pusher ?? 1 - me); // after a push-out, or a ball in the wrong pocket
    case 'takeTable': return mine() >= 0.48; // three-ball rule: otherwise the breaker goes on, and may push out
    case 'spotBall': return true; // every ball lies behind the line: there is nothing to be hit without it
    case 'rackAgain': return (ctx.memory.dry ?? 0) >= STALE / 2;
    default: throw new Error(`unknown question "${question}"`);
  }
}

/** Time to offer the other one a new rack: so many shots without a ball down that nobody is getting anywhere (1.13). */
export const goesNowhere = (g) => (g.dry ?? 0) >= STALE;

/** Run a generator to its end at once. */
export function drain(it) {
  for (;;) { const { done, value } = it.next(); if (done) return value; }
}
