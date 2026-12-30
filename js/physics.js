// Pure 2D billiards engine with 3-axis spin. Units: SI (m, s, rad/s).
// 2D frame: x along table length, y along width, z up (right-handed).
// Ball-cloth model after Alciatore ("TP A-4", "TP A-5"): sliding friction until
// contact-point velocity u = v + w x r reaches zero, then rolling.
import { resolveContact } from './contact.js';

export const R = 0.028575; // ball radius
export const G = 9.81;
export const TABLE = { hx: 1.27, hy: 0.635 }; // half extents between cushion noses (9ft table)

export const PARAMS = {
  muSlide: 0.2, // ball-cloth sliding friction
  muRoll: 0.01, // rolling resistance: a lag comes back in 7 s, "competition speed" (Jewett). See CLOTH_SPEEDS
  spinDecay: 10, // rad/s^2 decay of vertical (side) spin
  eBall: 0.95, // ball-ball restitution
  // Ball-ball friction mu = (A + B * exp(-C * slip speed)) * scale. A, B, C: Alciatore's fit (TP A-14).
  muBallA: 0.00995,
  muBallB: 0.108,
  muBallC: 1.088,
  muBallScale: 1,
  kHertz: 4.86e8, // N/m^1.5, Hertz stiffness of two phenolic balls (E = 5.4 GPa, nu = 0.34)
  contactDt: 2e-6, // s, step of the contact simulation (a two-ball contact lasts about 0.3 ms)
  contactMax: 0.02, // s, safety limit on one contact window
  eCushion: 0.9, // a rolling ball met square on comes back at 0.82 of its speed up to 3.5 m/s (measured, Mathavan 2009)
  eCushionLoss: 0.02, // of that lost per m/s above it: the rubber gives more than it returns
  // A ball that runs along the rubber as it hits it comes off lower: it loses up to this share of eCushion, all of it from
  // 32 degrees to the rail (cos^2 = 0.72) down. Fitted to the rebounds measured in TP B.11 and to the wide 2-to-1 kick lines,
  // which no fixed restitution matches. Not used at the jaws and facings: a pocket takes hard balls too easily with it.
  glance: 0.36,
  glanceFull: 0.72,
  glancePower: 3,
  muCushionW: 0.45, // ball-cushion friction: the rubber grips. At 0.3 a rolling ball slid along it and fell short of the 2-to-1 kick lines
  ballMass: 0.17, // kg
  cushionHeight: 0.635 * 2 * R, // cushion nose height above the cloth (WPA: 63.5% of ball diameter)
  cushionSteps: 150, // impulse steps for the compression phase
  endMass: 0.0087, // kg of a standard 13 mm shaft that the ball pushes aside (2.5 deg of squirt measured at 0.45 R)
  eLand: 0.5, // vertical restitution of a ball on the table, landing or driven down by an elevated cue (published: 0.5-0.7)
  hopMin: 0.25, // m/s: driven onto the cloth slower than this a ball stays down (it would rise less than 1 mm)
  // Speed a 19 oz playing cue still has after the hit, over the speed it gave the ball: (M - e m) / (M (1 + e)), e = 0.73.
  cueKept: 0.445,
  tipBrake: 20, // m/s^2 at which a player who has to can stop the cue after the hit. Assumed: nothing is published
  tipReach: 0.14, // m the tip travels past the contact point at most
  tipRadius: 0.0065, // m, the end of the cue as the cue ball meets it a second time
  tipFriction: 0.6, // leather on phenolic
  cushionTop: 0.012, // ball centre must be below this height (above rest) to be stopped by a cushion
  pocketTop: 0.01, // balls only drop into a pocket when this close to the cloth
  holeDepth: 0.012, // m a ball must have sunk below the cloth before the slate holds it
  eLiner: 0.3, // restitution of the back of a pocket
};

/**
 * How the table plays. Only the rolling resistance is tied to measurements (lag times of 6, 7 and 8 s); the rest moves
 * within the published ranges, in the direction worn, damp cloth and new, dry cloth are known to move it.
 */
export const CLOTH_SPEEDS = {
  slow: { muRoll: 0.0135, muSlide: 0.24, spinDecay: 14, eCushion: 0.86 },
  medium: { muRoll: 0.01, muSlide: 0.2, spinDecay: 10, eCushion: 0.9 },
  fast: { muRoll: 0.008, muSlide: 0.17, spinDecay: 7, eCushion: 0.915 },
};
export const setClothSpeed = (name) => Object.assign(PARAMS, CLOTH_SPEEDS[name] ?? CLOTH_SPEEDS.medium);

// The hole in the slate at each pocket: how far its centre lies beyond both nose lines (one, at the side) and its radius.
// They leave the WPA shelf between the mouth and the drop: corner 1 to 2.25 in (here 29 mm), side 0 to 3/8 in (3 mm).
// A ball falls when its centre passes the edge; until then the facings can still turn it away.
export const CORNER_HOLE = { off: 0.034, r: 0.08 };
export const SIDE_HOLE = { off: 0.063, r: 0.06 };
export const POCKETS = [
  { x: -TABLE.hx - CORNER_HOLE.off, y: -TABLE.hy - CORNER_HOLE.off, r: CORNER_HOLE.r },
  { x: TABLE.hx + CORNER_HOLE.off, y: -TABLE.hy - CORNER_HOLE.off, r: CORNER_HOLE.r },
  { x: -TABLE.hx - CORNER_HOLE.off, y: TABLE.hy + CORNER_HOLE.off, r: CORNER_HOLE.r },
  { x: TABLE.hx + CORNER_HOLE.off, y: TABLE.hy + CORNER_HOLE.off, r: CORNER_HOLE.r },
  { x: 0, y: -TABLE.hy - SIDE_HOLE.off, r: SIDE_HOLE.r },
  { x: 0, y: TABLE.hy + SIDE_HOLE.off, r: SIDE_HOLE.r },
];

// Jaw knuckles: the cushion nose stops here and the pocket mouth opens.
// Without them the cushion line ran straight across the mouth and only a ~8 cm window dropped balls in the side pockets.
// Mouths are the tight end of the WPA range, measured between the knuckle surfaces: corner 4.5 in (11.43 cm),
// side 5 in (12.70 cm). They used to be 9.4 cm and 10.8 cm, tighter than any real table.
export const KNUCKLE_R = 0.004;
export const SIDE_K = 0.0675; // |x| of the side-pocket knuckles: 2 * SIDE_K - 2 * KNUCKLE_R = 0.127
export const CORNER_K = 0.0865; // nose-line corner to each corner knuckle: CORNER_K * sqrt(2) - 2 * KNUCKLE_R = 0.1143
export const KNUCKLES = [];
for (const sx of [-1, 1]) {
  for (const sy of [-1, 1]) {
    KNUCKLES.push({ x: sx * TABLE.hx, y: sy * (TABLE.hy - CORNER_K) });
    KNUCKLES.push({ x: sx * (TABLE.hx - CORNER_K), y: sy * TABLE.hy });
  }
  KNUCKLES.push({ x: sx * SIDE_K, y: TABLE.hy }, { x: sx * SIDE_K, y: -TABLE.hy });
}

// WPA pocket facings, as the angle between the cushion nose and the cut into the pocket.
export const CORNER_FACING = (142 * Math.PI) / 180;
export const SIDE_FACING = (104 * Math.PI) / 180;
/**
 * The cut end of each cushion: a wall from its knuckle (x, y) along (dx, dy) into the pocket, facing (nx, ny). It stands
 * KNUCKLE_R in front of that line, so that knuckle and facing are one smooth surface.
 */
export const FACINGS = KNUCKLES.map(({ x, y }) => {
  const sx = Math.sign(x);
  const sy = Math.sign(y);
  let d;
  if (Math.abs(x) === SIDE_K) d = [-sx * Math.cos(Math.PI - SIDE_FACING), sy * Math.sin(Math.PI - SIDE_FACING)];
  else {
    const [along, out] = [Math.cos(Math.PI - CORNER_FACING), Math.sin(Math.PI - CORNER_FACING)];
    d = Math.abs(x) === TABLE.hx ? [sx * out, sy * along] : [sx * along, sy * out];
  }
  const pocket = POCKETS.reduce((p, q) => (Math.hypot(x - q.x, y - q.y) < Math.hypot(x - p.x, y - p.y) ? q : p));
  const turn = Math.sign(d[0] * (pocket.y - y) - d[1] * (pocket.x - x));
  return { x, y, dx: d[0], dy: d[1], nx: -d[1] * turn, ny: d[0] * turn };
});
const FACING_LENGTH = 0.09; // m, past the edge of the hole

const STOP_SPEED = 0.002;
const atRest = (b) => b.vx === 0 && b.vy === 0 && b.vz === 0;

export function createBall(id, x = 0, y = 0) {
  // `stick` is there from the start, and never deleted: an object that loses a field is four times slower to work with.
  return { id, x, y, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, fall: 0, stick: null, active: true };
}

export function cloneBalls(balls) {
  return balls.map((b) => ({ ...b }));
}

export function isMoving(balls) {
  return balls.some((b) => b.active && (b.vx !== 0 || b.vy !== 0 || b.z > 0 || b.vz !== 0 || b.fall > 0));
}

/**
 * The ball meets the table at `down` m/s: it rebounds, and the cloth rubs with an impulse of at most mu times the normal
 * one, or whatever stops the slip. Speed and spin therefore change together, as they do while sliding.
 * `most`: upward speed it cannot exceed because something is in the way.
 */
function meetCloth(b, down, most = Infinity) {
  const up = down < PARAMS.hopMin ? 0 : Math.min(down * PARAMS.eLand, most);
  const ux = b.vx - R * b.wy;
  const uy = b.vy + R * b.wx;
  const u = Math.hypot(ux, uy);
  if (u > 1e-9) {
    const push = Math.min(PARAMS.muSlide * (down + up), u / 3.5);
    const dx = (-push * ux) / u;
    const dy = (-push * uy) / u;
    b.vx += dx;
    b.vy += dy;
    b.wx += (2.5 / R) * dy;
    b.wy -= (2.5 / R) * dx;
  }
  b.vz = up;
}

/** Tangent of the squirt angle for a tip `a` to the side and `back` behind the centre, in units of R (Alciatore, TP A-31). */
export const squirtOf = (a, back, endMass) => (2.5 * a * back) / (1 + PARAMS.ballMass / endMass + 2.5 * (1 - a * a));

/**
 * Cue strike along the cue's own axis.
 * @param angle aim direction (rad), v0 speed (m/s) the cue gives the ball along its axis
 * @param a side offset in units of R (+ = right of aim), b vertical offset (+ = above centre), both square to the cue
 * @param elev how far the butt is raised (rad). The ball is then driven into the table and hops, and side spin tilts
 *   forward or back, which makes the ball curve.
 * @param light a jump cue: light and held back, so the ball gets away from it. A playing cue follows through and is on
 *   top of the ball when that bounces: it can only rise as fast as keeps it ahead of the tip, which from about 48
 *   degrees is not at all. Without this a masse would fly instead of curve.
 * @param endMass kg of the cue's end that takes part in the hit: more of it, more squirt
 * @param stick { mass, e } of the whole cue, if its follow-through is to matter: see secondHit
 */
export function strike(cue, angle, v0, a, b, elev = 0, light = false, endMass = PARAMS.endMass, stick = null) {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const ce = Math.cos(elev);
  const se = Math.sin(elev);
  // Squirt: the push is not quite along the cue but turned away from the side that is hit, so a ball hit on the right
  // leaves a little to the left (y is to the left of x).
  const back = Math.sqrt(Math.max(1 - a * a - b * b, 0));
  const off = squirtOf(a, back, endMass);
  const n = v0 / Math.hypot(1, off);
  const px = n * (ce * ca - off * sa);
  const py = n * (ce * sa + off * ca);
  const pz = -n * se;
  // Where the tip touches, from the centre in units of R: a to the right, b square to the cue, the rest back along it.
  const rx = a * sa + b * se * ca - back * ce * ca;
  const ry = -a * ca + b * se * sa - back * ce * sa;
  const rz = b * ce + back * se;
  // Spin = 2.5 / R^2 * (offset x velocity); b = 0.4 with a level cue gives natural roll.
  const k = 2.5 / R;
  cue.vx = px;
  cue.vy = py;
  cue.wx = k * (ry * pz - rz * py);
  cue.wy = k * (rz * px - rx * pz);
  cue.wz = k * (rx * py - ry * px);
  cue.vz = 0;
  if (se > 0) meetCloth(cue, -pz, light ? Infinity : Math.max(0, (v0 * (ce * ce - PARAMS.cueKept)) / se));
  cue.stick = null;
  if (stick) {
    const out = 1 + PARAMS.tipRadius / R; // the tip is a small ball touching the big one where the cue meets it
    const m = PARAMS.ballMass / stick.mass;
    const speed = v0 * ((1 + m + 2.5 * (a * a + b * b)) / (1 + stick.e) - m); // what the cue has left
    // A cue that points down has to be stopped before it goes into the cloth.
    const room = se > 0 ? Math.max(cue.z + R + R * out * rz - PARAMS.tipRadius, 1e-4) / se : Infinity;
    if (speed > 0) {
      cue.stick = {
        ...stick, speed, met: false,
        brake: Math.max(PARAMS.tipBrake, (speed * speed) / (2 * Math.min(PARAMS.tipReach, room))),
        x: cue.x + R * out * rx, y: cue.y + R * out * ry, z: cue.z + R * out * rz, dx: ce * ca, dy: ce * sa, dz: -se,
      };
    }
  }
}

/**
 * The cue goes on after the hit, at 0.4 to 0.8 of the speed of the ball, and takes a moment to stop. A cue ball that is
 * held up at once by a ball or a cushion close by is caught by it: the double hit. ball.stick is that tip on its way,
 * replaced rather than changed, so that copies of a ball can share it. It is left out of account until the cue ball has
 * met something: what happens between tip and ball before that is the stroke itself, see strike().
 */
function moveStick(b, dt) {
  const s = b.stick;
  const t = Math.min(dt, s.speed / s.brake);
  const way = s.speed * t - 0.5 * s.brake * t * t;
  if (t < dt) b.stick = null; // it has stopped, and the player takes it away
  else b.stick = { ...s, x: s.x + s.dx * way, y: s.y + s.dy * way, z: s.z + s.dz * way, speed: s.speed - s.brake * t };
}

/**
 * Tip and ball meet again. As in strike(), the push is along the cue, or on the edge of the friction cone where the tip
 * would slide. It is worked out from how fast the leather and the spot it touches close in on each other, which on a
 * spinning ball is not how fast the ball's centre does: pushing with the latter would give the ball energy from nowhere.
 */
function secondHit(b, events, t) {
  const s = b.stick;
  const m = PARAMS.ballMass;
  const gap = Math.hypot(b.x - s.x, b.y - s.y, b.z - s.z);
  const n = [(b.x - s.x) / gap, (b.y - s.y) / gap, (b.z - s.z) / gap];
  const d = [s.dx, s.dy, s.dz];
  const dot3 = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  let { speed } = s;
  /** How fast tip and ball close in along u, at the spot where they touch. */
  const closingAlong = (u) => {
    const spin = cross([b.wx, b.wy, b.wz], n);
    return speed * dot3(d, u) - (b.vx * u[0] + b.vy * u[1] + b.vz * u[2]) + R * dot3(spin, u);
  };
  const pushAlong = (u) => {
    const lever = cross(n, u);
    const along = dot3(d, u);
    const push = ((1 + s.e) * closingAlong(u)) / ((1 + 2.5 * dot3(lever, lever)) / m + (along * along) / s.mass);
    b.vx += (push * u[0]) / m;
    b.vy += (push * u[1]) / m;
    b.vz += (push * u[2]) / m;
    const k = (2.5 * push) / (m * R);
    b.wx -= k * lever[0];
    b.wy -= k * lever[1];
    b.wz -= k * lever[2];
    speed -= (push * along) / s.mass;
  };
  const closing = closingAlong(n);
  const dot = dot3(d, n);
  const hold = 1 / Math.hypot(1, PARAMS.tipFriction);
  let u = d;
  if (dot < hold) {
    const across = Math.sqrt(Math.max(1 - dot * dot, 1e-12));
    u = d.map((v, i) => n[i] * hold + ((v - dot * n[i]) / across) * PARAMS.tipFriction * hold);
  }
  if (closingAlong(u) > 0) pushAlong(u);
  if (closingAlong(n) > 0) pushAlong(n); // the spin has carried the spot along, but the ball itself is still in the way
  if (b.z <= 0 && b.vz < 0) meetCloth(b, -b.vz);
  if (speed > 0) b.stick = { ...s, speed };
  else b.stick = null;
  if (events) events.push({ type: 'tip', t, id: b.id, x: b.x, y: b.y, speed: closing });
}

/**
 * Where a ball struck like this goes once it has stopped sliding: friction pulls steadily against the slip, so the
 * velocity it ends up rolling with is known at once, whatever the curve on the way (Coriolis).
 */
export function rollVelocity(b) {
  return { vx: b.vx - (2 / 7) * (b.vx - R * b.wy), vy: b.vy - (2 / 7) * (b.vy + R * b.wx) };
}

function advance(b, dt, events, tNow) {
  if (dt <= 0) return;
  if (atRest(b) && b.wx === 0 && b.wy === 0 && b.wz === 0 && b.z === 0 && !(b.fall > 0)) return; // most balls, most of the time
  if (b.fall > 0) { // past the edge of a hole: nothing under it, so nothing slows it (see overHole)
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.fall += dt;
    return;
  }
  if (b.z > 0 || b.vz !== 0) { // a hit can leave a ball touching the cloth and still going down: it lands at once
    // Free flight: no cloth friction, spin is preserved.
    const land = (b.vz + Math.sqrt(b.vz * b.vz + 2 * G * b.z)) / G;
    const t = Math.min(dt, land);
    b.x += b.vx * t;
    b.y += b.vy * t;
    b.z += b.vz * t - 0.5 * G * t * t;
    b.vz -= G * t;
    if (land > dt) return;
    b.z = 0;
    const down = -b.vz;
    if (events) events.push({ type: 'land', t: tNow + t, id: b.id, x: b.x, y: b.y, vz: down });
    meetCloth(b, down);
    advance(b, dt - t, events, tNow + t);
    return;
  }
  let t = atRest(b) && b.wx === 0 && b.wy === 0 ? 0 : dt; // a ball at rest only loses its side spin
  const ux = b.vx - R * b.wy;
  const uy = b.vy + R * b.wx;
  const um = t > 0 ? Math.hypot(ux, uy) : 0;

  if (um > 1e-4) {
    const mg = PARAMS.muSlide * G;
    const tSlip = um / (3.5 * mg);
    const ts = Math.min(t, tSlip);
    const ax = (-mg * ux) / um;
    const ay = (-mg * uy) / um;
    b.x += b.vx * ts + 0.5 * ax * ts * ts;
    b.y += b.vy * ts + 0.5 * ay * ts * ts;
    b.vx += ax * ts;
    b.vy += ay * ts;
    b.wx += (2.5 / R) * ay * ts;
    b.wy -= (2.5 / R) * ax * ts;
    t -= ts;
    if (ts === tSlip) {
      b.wy = b.vx / R;
      b.wx = -b.vy / R;
    }
  }

  if (t > 0) {
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0) {
      const dv = PARAMS.muRoll * G * t;
      if (sp <= dv || sp < STOP_SPEED) {
        const tStop = sp / (PARAMS.muRoll * G);
        b.x += 0.5 * b.vx * Math.min(t, tStop);
        b.y += 0.5 * b.vy * Math.min(t, tStop);
        b.vx = b.vy = b.wx = b.wy = 0;
      } else {
        const f = (sp - dv) / sp;
        const vx1 = b.vx * f;
        const vy1 = b.vy * f;
        b.x += 0.5 * (b.vx + vx1) * t;
        b.y += 0.5 * (b.vy + vy1) * t;
        b.vx = vx1;
        b.vy = vy1;
        b.wy = vx1 / R;
        b.wx = -vy1 / R;
      }
    }
  }

  const dw = PARAMS.spinDecay * dt;
  b.wz = Math.abs(b.wz) <= dw ? 0 : b.wz - Math.sign(b.wz) * dw;
}

/**
 * Ball-cushion impact after Mathavan, Jackson & Parkin (2010), as implemented in pooltool: the cushion touches the
 * ball above its centre, friction acts at both the cushion contact and the cloth contact, and the impulse is integrated
 * in small steps (compression, then restitution until the work reaches e^2 of the compression work).
 * Top/back spin and side spin therefore change at the cushion, and the ball keeps its remaining slip (the curve after
 * a bounce) instead of being forced back to rolling.
 * Frame: y = into the cushion, x = along it (y cross z), z up. (mx, my) = unit normal pointing into the table.
 * `cut`: a jaw or facing of a pocket rather than the straight rail.
 */
function cushion(b, mx, my, events, t, cut = false) {
  const vn = b.vx * mx + b.vy * my;
  if (vn >= 0) return;
  const yx = -mx;
  const yy = -my;
  const xx = yy;
  const xy = -yx;
  let vx = b.vx * xx + b.vy * xy;
  let vy = b.vx * yx + b.vy * yy;
  let wx = b.wx * xx + b.wy * xy;
  let wy = b.wx * yx + b.wy * yy;
  let wz = b.wz;

  const M = PARAMS.ballMass;
  const muW = PARAMS.muCushionW;
  const muS = PARAMS.muSlide;
  const sinT = (PARAMS.cushionHeight - R) / R;
  const cosT = Math.sqrt(1 - sinT * sinT);
  const factor = 5 / (2 * M * R);
  // Speed along the rubber, for the loss at a glancing hit. Running side rolls the ball along it instead of rubbing: half
  // of what it takes off the rub counts, which is what keeps the corner-5 and plus systems right.
  const rub = (Math.sign(vx) * (vx + wy * R * sinT - wz * R * cosT)) / (1 + sinT); // the ball's own speed if it rolls without side
  const run = Math.max(0, Math.min(Math.abs(vx), (Math.abs(vx) + rub) / 2));
  const along = (run * run) / (run * run + vn * vn);
  const glance = cut ? 1 : 1 - PARAMS.glance * Math.min(1, along / PARAMS.glanceFull) ** PARAMS.glancePower;
  const e = glance * Math.max(0.6, PARAMS.eCushion - PARAMS.eCushionLoss * Math.max(0, -vn - 3.5));
  const dp = (M * vy) / PARAMS.cushionSteps;
  // Coulomb friction would chatter around zero slip: ramp it up over a small slip speed.
  const ramp = (s) => Math.min(1, s / 0.01);

  let work = 0;
  let target = Infinity;
  for (let i = 0; i < 6 * PARAMS.cushionSteps; i++) {
    const vxI = vx + wy * R * sinT - wz * R * cosT;
    const vyI = -vy * sinT + wx * R;
    const vxC = vx - wy * R;
    const vyC = vy + wx * R;
    const sI = Math.hypot(vxI, vyI);
    const sC = Math.hypot(vxC, vyC);
    const cI = sI > 1e-9 ? (vxI / sI) * ramp(sI) : 0;
    const sIn = sI > 1e-9 ? (vyI / sI) * ramp(sI) : 0;
    const cC = sC > 1e-9 ? (vxC / sC) * ramp(sC) : 0;
    const sCn = sC > 1e-9 ? (vyC / sC) * ramp(sC) : 0;
    const k = sinT + muW * sIn * cosT;

    work += dp * Math.abs(vy) * cosT;
    vx -= ((muW * cI + muS * cC * k) / M) * dp;
    vy -= ((cosT - muW * sinT * sIn + muS * sCn * k) / M) * dp;
    wx -= factor * (muW * sIn + muS * sCn * k) * dp;
    wy -= factor * (muW * cI * sinT - muS * cC * k) * dp;
    wz += factor * muW * cI * cosT * dp;

    if (target === Infinity && vy <= 0) { target = e * e * work; work = 0; } // compression done; count rebound work afresh
    else if (target !== Infinity && work >= target) break;
  }

  b.vx = vx * xx + vy * yx;
  b.vy = vx * xy + vy * yy;
  b.wx = wx * xx + wy * yx;
  b.wy = wx * xy + wy * yy;
  b.wz = wz;
  if (events) events.push({ type: 'cushion', t, id: b.id, x: b.x, y: b.y, speed: -vn });
}

function bounceOffJaws(b, events, t) {
  const min = R + KNUCKLE_R;
  for (const k of KNUCKLES) {
    const dx = b.x - k.x;
    const dy = b.y - k.y;
    if (Math.abs(dx) >= min || Math.abs(dy) >= min) continue; // far from most of them
    const d = Math.hypot(dx, dy);
    if (d >= min || d < 1e-9) continue;
    b.x = k.x + (dx / d) * min;
    b.y = k.y + (dy / d) * min;
    cushion(b, dx / d, dy / d, events, t, true);
  }
  for (const f of FACINGS) {
    if (Math.abs(b.x - f.x) > 0.13 || Math.abs(b.y - f.y) > 0.13) continue;
    const gap = facingGap(b, f);
    if (gap >= -1e-9 || gap < -R || !onFacing(b.x, b.y, f)) continue;
    b.x -= gap * f.nx;
    b.y -= gap * f.ny;
    cushion(b, f.nx, f.ny, events, t, true);
  }
}

const MAX_TRAVEL = 0.01; // m a ball may move between boundary checks (a 10 m/s break covers 21 mm per 1/480 s)
const MAX_CONTACTS = 64; // contact windows per step before giving up on finding more
const MIN_APPROACH = 1e-3; // m/s: touching balls closing slower than this are resting, not colliding

const WALL_X = TABLE.hx - R;
const WALL_Y = TABLE.hy - R;

/** Distance between a ball and the plane of a facing, and whether a point is level with the facing itself. */
const facingGap = (b, f) => (b.x - f.x) * f.nx + (b.y - f.y) * f.ny - R - KNUCKLE_R;
const onFacing = (x, y, f) => {
  const s = (x - f.x) * f.dx + (y - f.y) * f.dy;
  return s > 0 && s < FACING_LENGTH;
};

/** Time until a gap closes, for a gap and closing speed that hold now; Infinity when it does not within `span`. */
const closes = (gap, speed, span) => (speed > 1e-9 && gap <= speed * span ? Math.max(gap, 0) / speed : Infinity);

/** Where a circle of radius `min` around the origin is met by a point at p moving at w, or Infinity. */
function meets(px, py, pz, wx, wy, wz, min, span) {
  const pw = px * wx + py * wy + pz * wz;
  if (pw >= 0) return Infinity; // not closing
  const d2 = px * px + py * py + pz * pz;
  const c = d2 - min * min;
  if (c <= 0) return -pw / Math.sqrt(d2) < MIN_APPROACH ? Infinity : 0;
  const a = wx * wx + wy * wy + wz * wz;
  const disc = pw * pw - a * c;
  if (disc < 0) return Infinity;
  const tau = (-pw - Math.sqrt(disc)) / a;
  return tau <= span ? tau : Infinity;
}

/**
 * The next thing that happens within `span`, taking the motion as straight: two balls touch (j set), or a ball reaches
 * a cushion or a jaw (nx, ny = the way back into the table; k = the jaw).
 */
function nextEvent(balls, span) {
  let best = null;
  const offer = (tau, event) => { if (tau <= span && (!best || tau < best.tau)) best = { tau, ...event }; };
  for (let i = 0; i < balls.length; i++) {
    const A = balls[i];
    if (!A.active) continue;
    const still = atRest(A);
    for (let j = i + 1; j < balls.length; j++) {
      const B = balls[j];
      if (!B.active || (still && atRest(B))) continue;
      const tau = meets(B.x - A.x, B.y - A.y, B.z - A.z, B.vx - A.vx, B.vy - A.vy, B.vz - A.vz, 2 * R, span);
      if (tau !== Infinity) offer(tau, { i, j });
    }
    if (A.stick?.met) {
      const s = A.stick;
      const tau = meets(A.x - s.x, A.y - s.y, A.z - s.z, A.vx - s.speed * s.dx, A.vy - s.speed * s.dy, A.vz - s.speed * s.dz, R + PARAMS.tipRadius, span);
      if (tau !== Infinity) offer(tau, { i, tip: true });
    }
    if (A.z > PARAMS.cushionTop) continue;
    const ax = Math.abs(A.x);
    const ay = Math.abs(A.y);
    if (ax < WALL_X - 2 * MAX_TRAVEL && ay < WALL_Y - 2 * MAX_TRAVEL) continue;
    if (ax <= WALL_X) {
      const s = Math.sign(A.x);
      const tau = closes(WALL_X - ax, s * A.vx, span);
      if (tau !== Infinity && Math.abs(A.y + A.vy * tau) < TABLE.hy - CORNER_K) offer(tau, { i, nx: -s, ny: 0 });
    }
    if (ay <= WALL_Y) {
      const s = Math.sign(A.y);
      const tau = closes(WALL_Y - ay, s * A.vy, span);
      const x = Math.abs(A.x + A.vx * tau);
      if (tau !== Infinity && x > SIDE_K && x < TABLE.hx - CORNER_K) offer(tau, { i, nx: 0, ny: -s });
    }
    for (const k of KNUCKLES) {
      if (Math.abs(A.x - k.x) > 0.06 || Math.abs(A.y - k.y) > 0.06) continue;
      const tau = meets(A.x - k.x, A.y - k.y, 0, A.vx, A.vy, 0, R + KNUCKLE_R, span);
      if (tau !== Infinity) offer(tau, { i, k });
    }
    for (const f of FACINGS) {
      if (Math.abs(A.x - f.x) > 0.13 || Math.abs(A.y - f.y) > 0.13) continue;
      const gap = facingGap(A, f);
      if (gap < -R) continue; // behind the cut: on the bed beside the cushion
      const tau = closes(gap, -(A.vx * f.nx + A.vy * f.ny), span);
      if (tau !== Infinity && onFacing(A.x + A.vx * tau, A.y + A.vy * tau, f)) offer(tau, { i, f });
    }
  }
  return best;
}

/** The balls slow down and curve on the way: correct the moment of an event by what the straight line got wrong. */
function refine(event, balls, span) {
  const { i, j, k, f, nx } = event;
  let { tau } = event;
  if (tau === 0 || event.tip) return tau;
  for (let n = 0; n < 2; n++) {
    const A = { ...balls[i] };
    advance(A, tau, null, 0);
    let gap;
    let speed;
    if (nx !== undefined) {
      gap = nx ? WALL_X - Math.abs(A.x) : WALL_Y - Math.abs(A.y);
      speed = nx ? -nx * A.vx : -event.ny * A.vy;
    } else if (f) {
      gap = facingGap(A, f);
      speed = -(A.vx * f.nx + A.vy * f.ny);
    } else {
      const B = k ? { x: k.x, y: k.y, z: A.z, vx: 0, vy: 0, vz: A.vz } : { ...balls[j] };
      if (!k) advance(B, tau, null, 0);
      const p = [B.x - A.x, B.y - A.y, B.z - A.z];
      const d = Math.hypot(...p);
      gap = d - (k ? R + KNUCKLE_R : 2 * R);
      speed = -(p[0] * (B.vx - A.vx) + p[1] * (B.vy - A.vy) + p[2] * (B.vz - A.vz)) / d;
    }
    if (!(speed > 1e-6)) break; // it only just gets there
    tau = Math.max(0, Math.min(span, tau + gap / speed));
  }
  return tau;
}

function contactWindow(balls, hit, events, t) {
  const contacts = resolveContact(balls, hit.i, hit.j, {
    R,
    mass: PARAMS.ballMass,
    k: PARAMS.kHertz,
    e: PARAMS.eBall,
    muA: PARAMS.muBallA,
    muB: PARAMS.muBallB,
    muC: PARAMS.muBallC,
    muScale: PARAMS.muBallScale,
    dt: PARAMS.contactDt,
    tMax: PARAMS.contactMax,
  });
  if (!events) return;
  for (const c of contacts) events.push({ type: 'ball', t, a: c.a, b: c.b, ax: c.ax, ay: c.ay, bx: c.bx, by: c.by, air: c.air, before: c.before, after: c.after, spin: c.spin });
}

/** Safety net: a ball that got past the nose line without an event (it was put there, or came down there) goes back. */
function rails(b, events, t) {
  if (Math.abs(b.x) > WALL_X + 1e-9 && Math.abs(b.y) < TABLE.hy - CORNER_K) {
    const s = Math.sign(b.x);
    b.x = s * WALL_X;
    cushion(b, -s, 0, events, t);
  }
  if (Math.abs(b.y) > WALL_Y + 1e-9 && Math.abs(b.x) > SIDE_K && Math.abs(b.x) < TABLE.hx - CORNER_K) {
    const s = Math.sign(b.y);
    b.y = s * WALL_Y;
    cushion(b, 0, -s, events, t);
  }
}

const GONE = 0.13; // m beyond the nose line: past every hole

/** How far a ball sinking past the edge of a hole has gone down: it falls, but not through the edge it rolls over. */
export function sunk(b) {
  if (!(b.fall > 0)) return 0;
  let edge = 0;
  for (const p of POCKETS) edge = Math.max(edge, p.r - Math.hypot(b.x - p.x, b.y - p.y));
  const over = Math.min(Math.max(edge, 0), R);
  return Math.min(0.5 * G * b.fall * b.fall, R - Math.sqrt(R * R - over * over));
}

/** How a ball was moving as it left the bed, for whoever follows it from there (js/drops.js). */
const leaving = (b) => ({ x: b.x, y: b.y, z: b.z - sunk(b), vx: b.vx, vy: b.vy, vz: b.vz - G * b.fall, wx: b.wx, wy: b.wy, wz: b.wz });

function drop(b, p, events, t) {
  const speed = Math.hypot(b.vx, b.vy, b.vz);
  const ball = events && leaving(b);
  b.active = false;
  b.vx = b.vy = b.vz = b.z = b.wx = b.wy = b.wz = 0;
  if (events) events.push({ type: 'pocket', t, id: b.id, x: p.x, y: p.y, pocket: POCKETS.indexOf(p), speed, ball });
}

/**
 * A ball whose centre is past the edge of the hole sinks for as long as it is there. A slow one is gone at once; a very
 * fast one can cross to the back of the pocket, come off it and be out again before it has sunk far enough to be held.
 */
function overHole(b, p, events, t) {
  if (!(b.fall > 0)) b.fall = 1e-9;
  if (0.5 * G * b.fall * b.fall > PARAMS.holeDepth) { drop(b, p, events, t); return; }
  const dx = b.x - p.x;
  const dy = b.y - p.y;
  const d = Math.hypot(dx, dy);
  const out = (b.vx * dx + b.vy * dy) / Math.max(d, 1e-9);
  const behind = p.x === 0 ? dy * p.y > 0 : dx * p.x + dy * p.y > 0; // the open side is towards the table
  if (!behind || d <= p.r - R || out <= 0) return;
  const k = (out * (1 + PARAMS.eLiner)) / d;
  b.vx -= k * dx;
  b.vy -= k * dy;
}

// Further in than this a ball is clear of every nose, jaw, facing and hole. The prediction runs at every move of the
// aim, on phones too, and most balls are out here most of the time.
const CLEAR_X = TABLE.hx - R - 2 * KNUCKLE_R;
const CLEAR_Y = TABLE.hy - R - 2 * KNUCKLE_R;

function boundaries(balls, events, t) {
  for (const b of balls) {
    if (!b.active) continue;
    if (Math.abs(b.x) < CLEAR_X && Math.abs(b.y) < CLEAR_Y) { b.fall = 0; continue; }
    const hole = b.z < PARAMS.pocketTop ? POCKETS.find((p) => Math.hypot(b.x - p.x, b.y - p.y) < p.r) : undefined;
    if (hole) overHole(b, hole, events, t);
    else b.fall = 0;
    if (!b.active) continue;
    if (b.z <= PARAMS.cushionTop && (Math.abs(b.x) > TABLE.hx + GONE || Math.abs(b.y) > TABLE.hy + GONE)) {
      // It skimmed over the mouth: the back of the pocket stops it. The mouths are the only way out at this height.
      const near = POCKETS.reduce((p, q) => (Math.hypot(b.x - q.x, b.y - q.y) < Math.hypot(b.x - p.x, b.y - p.y) ? q : p));
      drop(b, near, events, t);
      continue;
    }
    if (b.z > PARAMS.cushionTop) {
      // Flying over the cushion: gone if it clears the rail completely.
      if (Math.abs(b.x) > TABLE.hx + R || Math.abs(b.y) > TABLE.hy + R) {
        const ball = events && leaving(b);
        b.active = false;
        b.vx = b.vy = b.vz = 0;
        if (events) events.push({ type: 'off', t, id: b.id, x: b.x, y: b.y, ball });
      }
      continue;
    }
    bounceOffJaws(b, events, t);
    // Cushion segments exist only between the knuckles; inside a pocket mouth the ball runs on to the hole.
    rails(b, events, t);
  }
}

/**
 * Advance the table by dt. The step is cut at every moment two balls touch or a ball reaches a cushion, so both are
 * resolved at the real point of contact whatever dt is, and into chunks short enough that a fast ball cannot skip a
 * pocket check.
 */
export function stepWorld(balls, dt, events, t = 0) {
  let left = dt;
  let now = t;
  let windows = 0;
  const count = balls.length;
  while (left > 1e-12) {
    let fastest = null;
    let top = 0;
    let chased = null;
    for (let i = 0; i < count; i++) {
      const b = balls[i];
      if (b.stick) chased ??= b;
      if (!b.active || atRest(b)) continue;
      const v2 = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz; // Math.hypot is slow, and this runs for every ball at every step
      if (v2 > top || !fastest) { top = v2; fastest = b; }
    }
    const vmax = fastest ? Math.hypot(fastest.vx, fastest.vy, fastest.vz) : 0;
    let span = vmax * left > MAX_TRAVEL ? MAX_TRAVEL / vmax : left;
    const hit = fastest && windows < MAX_CONTACTS ? nextEvent(balls, span) : null;
    if (hit) span = refine(hit, balls, span);
    if (span > 0) {
      for (let i = 0; i < count; i++) if (balls[i].active) advance(balls[i], span, events, now);
      if (chased) moveStick(chased, span);
    }
    now += span;
    left -= span;
    const [vx, vy] = chased ? [chased.vx, chased.vy] : [];
    if (hit) {
      windows++;
      const b = balls[hit.i];
      if (hit.j !== undefined) contactWindow(balls, hit, events, now);
      else if (hit.tip) { if (b.stick) secondHit(b, events, now); }
      else if (hit.k) {
        const d = Math.hypot(b.x - hit.k.x, b.y - hit.k.y);
        cushion(b, (b.x - hit.k.x) / d, (b.y - hit.k.y) / d, events, now, true);
      } else if (hit.f) cushion(b, hit.f.nx, hit.f.ny, events, now, true);
      else {
        if (hit.nx) b.x = -hit.nx * WALL_X;
        else b.y = -hit.ny * WALL_Y;
        cushion(b, hit.nx, hit.ny, events, now);
      }
    }
    boundaries(balls, events, now);
    if (chased?.stick && !chased.stick.met && (chased.vx !== vx || chased.vy !== vy)) chased.stick = { ...chased.stick, met: true };
    if (chased && !chased.active) chased.stick = null;
  }
}

/**
 * Run the engine on a copy of `start`. Same code path as the live game, so the
 * prediction matches the real shot.
 */
export function simulate(start, { tMax = 3, dt = 1 / 480, sampleEvery = 6 } = {}) {
  const balls = cloneBalls(start);
  const events = [];
  const paths = {};
  for (const b of balls) if (b.active) paths[b.id] = [[b.x, b.y, 0, b.z]];

  let t = 0;
  let n = 0;
  while (t < tMax) {
    stepWorld(balls, dt, events, t);
    t += dt;
    n++;
    if (n % sampleEvery === 0) {
      for (const b of balls) if (b.active && paths[b.id] && (b.vx !== 0 || b.vy !== 0 || b.z > 0)) paths[b.id].push([b.x, b.y, t, b.z]);
    }
    if (!isMoving(balls)) break;
  }
  for (const b of balls) if (b.active && paths[b.id]) paths[b.id].push([b.x, b.y, t, b.z]);
  for (const e of events) if (e.type === 'pocket' && paths[e.id]) paths[e.id].push([e.x, e.y, e.t, 0]);
  return { paths, events, final: balls, duration: t };
}
