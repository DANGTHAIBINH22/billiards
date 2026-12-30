// Where a ball goes once it has left the bed: down a pocket, where it comes to lie on the others, or over the rail and on
// to the floor. The engine and the rules are done with it by then; this is for the eye and the ear only, so it may be
// rough where nobody can tell. Pure: no DOM, no Three. Coordinates are the engine's, z = 0 for a ball lying on the cloth.
import { G, POCKETS, R, TABLE } from './physics.js';

const STEP = 1 / 240;
const CUP = 0.15; // m from the cloth down to the bottom of the bucket, see addPocket() in table.js
const BOTTOM = -CUP; // z of a ball lying there (its centre is R above the bottom, and z is counted from R)
const TAPER = 0.075; // m below the cloth the bucket starts to close in
/** Balls a pocket shows before the first of them is taken out: one more would stand above the slate. */
export const ROOM_IN = { corner: 5, side: 3 };
const LEATHER = 0.25; // what a ball keeps of its speed off the bucket, and off a ball lying in it
const FLOOR_Z = -0.8;
const FLOOR_E = 0.5; // phenolic on floorboards
const RAIL_TOP = 0.05;
const RAIL_W = 0.19; // see table.js
const HALL = { x: 6.9, y: 5.4 }; // walls, less a ball
const QUIET = 0.02; // m/s
const REST = 0.25; // s below that before the ball counts as lying still
const FALL = 0.45; // s in which a ball is down in the bucket, or well clear of the table
const LONGEST = 2; // s: a full pocket jostles on for ever, too little to see

const isCorner = (p) => POCKETS[p].x !== 0;

/** Greatest distance of a ball's centre from the axis of its pocket, at height z. */
function reach(r, z) {
  const down = Math.min(Math.max(-z, 0), R);
  const past = Math.sqrt(R * R - (R - down) ** 2); // it has to clear the edge of the slate first
  const low = Math.max(0, -z - R - TAPER + 0.01) / (CUP - TAPER);
  return Math.max(0.002, r - past - 0.22 * r * Math.min(1, low));
}

function onRail(b) {
  const [ax, ay] = [Math.abs(b.x), Math.abs(b.y)];
  return ax < TABLE.hx + RAIL_W && ay < TABLE.hy + RAIL_W;
}

export function createDrops() {
  /** @type {Map<number, object>} in the order they went down */
  const out = new Map();

  function take(e) {
    const b = { ...e.ball, id: e.id, pocket: e.type === 'pocket' ? e.pocket : null, still: 0, age: 0 };
    out.delete(e.id);
    if (b.pocket !== null) {
      const there = [...out.values()].filter((o) => o.pocket === b.pocket);
      if (there.length >= (isCorner(b.pocket) ? ROOM_IN.corner : ROOM_IN.side)) out.delete(there[0].id);
      for (const o of there) o.still = o.age = 0;
      b.vz = Math.min(b.vz, 0);
    }
    out.set(e.id, b);
  }

  function stepPocket(list, dt) {
    const p = POCKETS[list[0].pocket];
    for (const b of list) {
      b.vz -= G * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
    }
    for (let pass = 0; pass < 6; pass++) {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const [a, b] = [list[i], list[j]];
        const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        const deep = 2 * R - d;
        if (deep <= 0) continue;
        const [nx, ny, nz] = [dx / d, dy / d, dz / d];
        a.x -= nx * deep * 0.5; a.y -= ny * deep * 0.5; a.z -= nz * deep * 0.5;
        b.x += nx * deep * 0.5; b.y += ny * deep * 0.5; b.z += nz * deep * 0.5;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
        if (vn >= 0) continue;
        const k = 0.5 * (1 + (vn < -0.3 ? LEATHER : 0)) * vn;
        a.vx += k * nx; a.vy += k * ny; a.vz += k * nz;
        b.vx -= k * nx; b.vy -= k * ny; b.vz -= k * nz;
      }
      for (const b of list) {
        const [dx, dy] = [b.x - p.x, b.y - p.y];
        const d = Math.hypot(dx, dy);
        const most = reach(p.r, b.z);
        if (d > most) {
          const [nx, ny] = [dx / d, dy / d];
          b.x = p.x + nx * most;
          b.y = p.y + ny * most;
          const vn = b.vx * nx + b.vy * ny;
          if (vn > 0) { b.vx -= (1 + LEATHER) * vn * nx; b.vy -= (1 + LEATHER) * vn * ny; }
        }
        if (b.z < BOTTOM) {
          b.z = BOTTOM;
          if (b.vz < 0) b.vz = b.vz < -0.3 ? -b.vz * LEATHER : 0;
        }
      }
    }
    // The leather and the other balls hold it: it does not roll about in there for long.
    const drag = Math.exp(-6 * dt);
    for (const b of list) if (b.z < -R) { b.vx *= drag; b.vy *= drag; }
  }

  function stepLoose(b, dt, knocks) {
    b.vz -= G * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (onRail(b) && b.z < RAIL_TOP && b.z > -R) { // over the wood of the rail
      b.z = RAIL_TOP;
      if (b.vz < 0) b.vz *= -0.4;
    } else if (b.z < FLOOR_Z) {
      b.z = FLOOR_Z;
      if (b.vz < -0.25) {
        knocks.push({ x: b.x, y: b.y, speed: -b.vz });
        b.vz *= -FLOOR_E;
        const grip = 5 / 7; // it lands without the right spin for rolling
        b.vx *= grip;
        b.vy *= grip;
      } else {
        b.vz = 0;
        const v = Math.hypot(b.vx, b.vy);
        const k = v > 0 ? Math.max(0, v - 0.35 * dt) / v : 0;
        b.vx *= k;
        b.vy *= k;
      }
    }
    if (Math.abs(b.x) > HALL.x) { b.x = Math.sign(b.x) * HALL.x; b.vx *= -0.4; }
    if (Math.abs(b.y) > HALL.y) { b.y = Math.sign(b.y) * HALL.y; b.vy *= -0.4; }
  }

  let rest = 0;
  return {
    /** Balls that left the bed in these events of the engine. */
    take(events) { for (const e of events) if (e.ball) take(e); },

    /** @returns knocks on the floor: [{ x, y, speed }] */
    step(dt) {
      const knocks = [];
      const awake = [...out.values()].filter((b) => b.still < REST);
      if (!awake.length) { rest = 0; return knocks; }
      for (rest += dt; rest >= STEP; rest -= STEP) {
        const cups = new Map();
        for (const b of out.values()) {
          if (b.pocket === null) { if (b.still < REST) stepLoose(b, STEP, knocks); } else cups.set(b.pocket, [...(cups.get(b.pocket) ?? []), b]);
        }
        for (const list of cups.values()) if (list.some((b) => b.still < REST)) stepPocket(list, STEP);
        for (const b of out.values()) {
          const slow = Math.hypot(b.vx, b.vy, b.vz) < QUIET + G * STEP;
          b.age += STEP;
          b.still = slow ? b.still + STEP : 0;
          if (b.pocket !== null && b.age > LONGEST) b.still = REST;
          // Whatever carries it, it turns as if it rolled there.
          const k = Math.min(1, 10 * STEP);
          b.wx += (-b.vy / R - b.wx) * k;
          b.wy += (b.vx / R - b.wy) * k;
          b.wz -= b.wz * k;
          if (b.still >= REST) b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0;
        }
      }
      return knocks;
    },

    get: (id) => out.get(id),
    remove: (id) => out.delete(id),
    /** Somebody has picked up what lay on the floor. */
    sweep() { for (const b of [...out.values()]) if (b.pocket === null) out.delete(b.id); },
    clear() { out.clear(); },
    /** Some ball is still on its way down. */
    get falling() { return [...out.values()].some((b) => b.age < FALL); },
    get moving() { return [...out.values()].some((b) => b.still < REST); },
    save: () => [...out.values()].map((b) => ({ ...b })),
    restore(list) { out.clear(); for (const b of list) out.set(b.id, { ...b }); },
  };
}
