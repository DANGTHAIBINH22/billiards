// The model shot of an exercise as something to watch: played through once by the real engine and kept, so that it can be
// stopped, slowed down and wound to any moment. Pure: no DOM, no THREE.
import { TABLE, cloneBalls, strike, stepWorld, isMoving } from './physics.js';
import { STEP } from './replay.js';
import { thicknessFraction } from './aim.js';
import { watchShot } from './rules.js';

const KEEP = 96; // steps between two kept tables: 0.2 s, the most that is played again after winding
const TRACE = 4; // steps between two points of a drawn path
const LONGEST = 30; // s
const RAIL = { top: 'băng dài', bottom: 'băng dài', left: 'băng ngắn', right: 'băng ngắn' };
const railAt = ({ x, y }) => (TABLE.hy - Math.abs(y) < TABLE.hx - Math.abs(x) ? (y > 0 ? 'top' : 'bottom') : x > 0 ? 'right' : 'left');

/** How full the cue ball meets the first ball, from the engine's own contact: { share: 0-1, side: 'trái' | 'phải' | '' }. */
export function hitOf(events, from) {
  const e = events.find((q) => q.type === 'ball' && (q.a === 0 || q.b === 0));
  if (!e) return null;
  const [cx, cy, ox, oy, id] = e.a === 0 ? [e.ax, e.ay, e.bx, e.by, e.b] : [e.bx, e.by, e.ax, e.ay, e.a];
  const last = events.filter((q) => q.type === 'cushion' && q.id === 0 && q.t < e.t).at(-1) ?? from;
  const [dx, dy] = [cx - last.x, cy - last.y];
  const l = Math.hypot(dx, dy) || 1;
  const off = ((ox - cx) * dy - (oy - cy) * dx) / (l * Math.hypot(ox - cx, oy - cy)); // + = the ball lies to the right of the way
  // A ball to the right is met on its left side, as the player sees it
  return { id, t: e.t, share: 1 - Math.abs(off), side: Math.abs(off) < 0.06 ? '' : off > 0 ? 'trái' : 'phải' };
}

const thickness = (share) => (share < 0.0625 ? 'sát mép' : share > 0.94 ? 'trọn bi' : `${thicknessFraction(share)} bi`);
export const hitText = (hit) => `chạm bi ${hit.id} ${thickness(hit.share)}${hit.side ? `, má ${hit.side}` : ''}`;

/** What happens, in the order it does: [{ t, text }]. */
function tell(events, start) {
  const cue = start.find((b) => b.id === 0);
  const hit = hitOf(events, cue);
  const out = [];
  let rails = 0;
  let after = 0;
  let near = -1;
  let met = false;
  const say = (t, text) => out.push({ t, text });
  for (const e of events) {
    if (e.type === 'cushion' && e.id === 0) {
      if (e.t - near < 0.05) continue; // a rattle in one corner is one rail
      near = e.t;
      if (!hit || e.t < hit.t) say(e.t, `Bi cái vào ${RAIL[railAt(e)]} trước${++rails > 1 ? ` (${rails} băng)` : ''}`);
      else say(e.t, `Bi cái qua ${++after > 1 ? `băng thứ ${after}` : RAIL[railAt(e)]}`);
    } else if (e.type === 'cushion' && hit && e.id === hit.id && !e.held) say(e.t, `Bi ${e.id} tới ${RAIL[railAt(e)]}`);
    else if (e.type === 'ball' && hit && (e.a === 0 || e.b === 0)) {
      const id = e.a === 0 ? e.b : e.a;
      if (id === hit.id) { if (!met) say(e.t, `Bi cái ${hitText(hit)}`); met = true; } // a ball at a rail may be met twice at once
      else say(e.t, `Bi cái chạm bi ${id}`);
    } else if (e.type === 'ball' && hit && e.a !== 0 && e.b !== 0) say(e.t, `Bi ${e.a} chạm bi ${e.b}`);
    else if (e.type === 'pocket' && e.id !== 0) say(e.t, `Bi ${e.id} vào lỗ`);
  }
  return out;
}

/** The follow-through of the cue is kept in an object of its own, which the engine writes to. */
const copy = (balls) => cloneBalls(balls).map((b) => (b.stick ? Object.assign(b, { stick: { ...b.stick } }) : b));

/**
 * @param balls engine balls before the shot  @param shot what strike() is given: { angle, speed, a, b, elev, endMass, stick }
 * Has the face of a playback in replay.js (balls, events, simTime, done, share, step), and seek(t).
 */
export function createFilm({ balls: start, shot }) {
  const run = copy(start);
  const watch = watchShot(run);
  const cue = run.find((b) => b.id === 0);
  strike(cue, shot.angle, shot.speed, shot.a, shot.b, shot.elev ?? 0, false, shot.endMass, shot.stick);
  const events = [];
  const kept = [copy(run)];
  const paths = new Map(run.filter((b) => b.active).map((b) => [b.id, [[b.x, b.y, 0]]]));
  let n = 0;
  while (isMoving(run) && n * STEP < LONGEST) {
    const seen = events.length;
    stepWorld(run, STEP, events, n * STEP);
    watch.step(run, events.slice(seen));
    n++;
    if (n % KEEP === 0) kept.push(copy(run));
    if (n % TRACE === 0) for (const b of run) if (b.active && (b.vx || b.vy)) paths.get(b.id).push([b.x, b.y, n * STEP]);
  }
  for (const b of run) if (b.active) paths.get(b.id).push([b.x, b.y, n * STEP]);
  for (const [id, path] of paths) if (path.length < 3 || Math.hypot(path.at(-1)[0] - path[0][0], path.at(-1)[1] - path[0][1]) + path.length * 1e-4 < 0.004) paths.delete(id);

  const balls = copy(start);
  let at = 0; // steps played
  let acc = 0;
  let fresh = [];
  const show = (from) => copy(from).forEach((b, i) => Object.assign(balls[i], b));
  const film = {
    balls, paths, duration: n * STEP, final: run, all: events,
    story: tell(events, start),
    hit: hitOf(events, start.find((b) => b.id === 0)),
    get events() { return fresh; },
    get simTime() { return at * STEP + acc; },
    get done() { return at >= n; },
    get share() { return at >= n ? 1 : acc / STEP; },
    step(dt, before) {
      fresh = [];
      acc += dt;
      while (at < n && acc >= STEP) {
        if (at === 0) show(kept[0]);
        before?.(balls);
        stepWorld(balls, STEP, fresh, at * STEP);
        at++;
        acc -= STEP;
      }
      if (at >= n) acc = 0;
      return fresh;
    },
    /** Wind to t seconds after the hit; 0 is the table before it. */
    seek(t) {
      const to = Math.max(0, Math.min(n, Math.round(t / STEP)));
      const k = Math.min(kept.length - 1, Math.floor(to / KEEP));
      fresh = [];
      acc = 0;
      if (to === 0) { show(start); at = 0; return; }
      show(kept[k]);
      at = k * KEEP;
      const lost = [];
      while (at < to) { stepWorld(balls, STEP, lost, at * STEP); at++; }
    },
  };
  return film;
}

/** The line that belongs to a moment of the film. */
export const captionAt = (story, t) => story.findLast((s) => s.t <= t + 1e-6)?.text ?? null;
