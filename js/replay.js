// Replay of the last shot: the start position and the strike are kept, and the real engine runs them again.
// Pure: no DOM, no THREE. Coordinates are the engine's (x along the table, y across, z up).
import { TABLE, POCKETS, cloneBalls, strike, stepWorld, isMoving } from './physics.js';

export const STEP = 1 / 480; // must equal the live step, or the replay drifts from the shot it shows
const MAX_SETTLE = 80; // steps: the most the live loop can run in the frame in which the balls stop

const cueBall = (balls) => balls.find((b) => b.id === 0);

/** begin() right before strike() on the live table, end() before anything moves the balls again. */
export function createRecorder() {
  let pending = null;
  let done = null;
  return {
    /** @param shot { angle, speed, a, b, elev, jump, endMass }: exactly what strike() is given */
    begin({ balls, shot }) { pending = { balls: cloneBalls(balls), shot: { ...shot } }; },
    end({ balls }) {
      if (!pending) return;
      done = { ...pending, final: cloneBalls(balls) };
      pending = null;
    },
    clear() { pending = done = null; },
    /** The last finished shot { balls, shot, final }, or null. */
    last: () => done,
  };
}

function struckBalls({ balls, shot }) {
  const copy = cloneBalls(balls);
  strike(cueBall(copy), shot.angle, shot.speed, shot.a, shot.b, shot.elev ?? 0, shot.jump, shot.endMass, shot.stick);
  return copy;
}

/** Playback of a record, already struck. step(dt) takes physics seconds: real dt * rate. */
export function createPlayback(record) {
  const balls = struckBalls(record);
  let acc = 0;
  let simTime = 0;
  let settle = 0;
  let done = false;
  let events = [];

  // The live loop only looks for rest once per frame, so it may run a few steps more; side spin of a ball turning on
  // the spot keeps fading meanwhile. Those steps are repeated until the spin matches too.
  const finished = () => {
    if (isMoving(balls)) { settle = 0; return false; }
    const same = record.final.every((f, i) => f.wz === balls[i].wz);
    return same || ++settle > MAX_SETTLE;
  };

  return {
    balls,
    get events() { return events; }, // those of the latest step() only
    get simTime() { return simTime; },
    get done() { return done; },
    /** How far playback is past its latest step, 0 to 1 of the next one. */
    get share() { return done ? 1 : acc / STEP; },
    /** @param before called with the balls ahead of every step */
    step(dt, before) {
      events = [];
      acc += dt;
      while (!done && acc >= STEP) {
        before?.(balls);
        stepWorld(balls, STEP, events, simTime);
        simTime += STEP;
        acc -= STEP;
        done = finished();
      }
      return events;
    },
  };
}

// ---------- Camera ----------
/** Points the shot is about: the cue ball's path to the first ball and after, that ball's path, its pocket. */
function storyOf(record) {
  const balls = struckBalls(record);
  const events = [];
  const tracks = new Map(balls.map((b) => [b.id, [[b.x, b.y]]]));
  let object = null;
  let t = 0;
  for (let n = 1; isMoving(balls) && t < 40; n++) {
    stepWorld(balls, STEP, events, t);
    t += STEP;
    if (object === null) {
      const first = events.find((e) => e.type === 'ball' && (e.a === 0 || e.b === 0));
      if (first) object = first.a === 0 ? first.b : first.a;
    }
    if (n % 12 === 0) for (const b of balls) if (b.active) tracks.get(b.id).push([b.x, b.y]);
  }
  for (const b of balls) if (b.active) tracks.get(b.id).push([b.x, b.y]);

  const path = object === null ? [] : tracks.get(object);
  const potted = events.find((e) => e.type === 'pocket' && e.id === object);
  let pocket = potted ? POCKETS[potted.pocket] : null;
  if (!pocket && object !== null) {
    // Missed: the pocket the object ball came closest to.
    const gap = (p) => Math.min(...path.map(([x, y]) => Math.hypot(x - p.x, y - p.y)));
    pocket = POCKETS.reduce((best, p) => (gap(p) < gap(best) ? p : best));
  }
  const inside = ([x, y]) => Math.abs(x) <= TABLE.hx && Math.abs(y) <= TABLE.hy; // a ball that jumps off is not chased
  const points = [...tracks.get(0), ...path].filter(inside);
  if (pocket) points.push([pocket.x, pocket.y]);
  return { points, pocket };
}

const MARGIN = 0.88; // share of the frame the action may fill
const LONG_RAIL = TABLE.hy + 0.2; // the camera never comes closer than just outside the rail
const MAX_HEIGHT = 1.9; // stays under the ceiling

function fits({ pos, look, fov }, aspect, points) {
  const fy = pos.y - look.y;
  const fz = pos.z - look.z;
  const d = Math.hypot(fy, fz);
  const tan = Math.tan((fov * Math.PI) / 360) * MARGIN;
  return points.every(([x, y]) => {
    // The camera looks straight across the table: right is +-x, so only y and z mix.
    const depth = ((pos.y - y) * fy + pos.z * fz) / d;
    const up = ((pos.y - y) * fz - pos.z * fy) / d;
    return depth > 0.05 && Math.abs(x - pos.x) <= depth * tan * aspect && Math.abs(up) <= depth * tan;
  });
}

/**
 * A fixed camera above a long rail, facing the target pocket's side, close enough to fill the frame with the shot.
 * @returns { pos: {x, y, z}, look: {x, y, z}, fov } in the engine frame, fov = vertical degrees
 */
export function replayCamera(record, aspect) {
  const { points, pocket } = storyOf(record);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const look = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, z: 0 };
  const side = pocket && pocket.y < 0 ? 1 : -1;
  const fov = aspect >= 1 ? 42 : 70; // a tall screen needs the wider lens to take in the table's length
  let cam;
  for (let d = 0.9; d < 6; d += 0.05) {
    const y = look.y + side * d * Math.cos(0.6);
    cam = { pos: { x: look.x, y, z: Math.min(d * Math.sin(0.6), MAX_HEIGHT) }, look, fov };
    if (side * y >= LONG_RAIL && fits(cam, aspect, points)) break;
  }
  return cam;
}
