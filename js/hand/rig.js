// Skeleton of the bridge hand. Pure maths: shared by the bake tool, the tests and the game.
//
// Bridge frame (right-handed player, so a LEFT hand): x = shot direction, y = left, z = up from the surface the hand
// rests on. The cue's axis runs through (0, 0, H): the hand is posed so the shaft lies in its groove there.
// Hand frame: x from the wrist to the fingers, y away from the thumb, z out of the back of the hand. Metres, degrees.

const D = Math.PI / 180;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const apply = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const mulMat = (a, b) => {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6];
  return o;
};
const rotX = (t) => { const c = Math.cos(t * D); const s = Math.sin(t * D); return [1, 0, 0, 0, c, -s, 0, s, c]; };
export const rotY = (t) => { const c = Math.cos(t * D); const s = Math.sin(t * D); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rotZ = (t) => { const c = Math.cos(t * D); const s = Math.sin(t * D); return [c, -s, 0, s, c, 0, 0, 0, 1]; };

/** Adult male proportions (hand length about 190 mm). `r`: radius at the knuckle, the two joints and the tip. */
export const FINGERS = {
  index: { mcp: [0.092, -0.027, 0.001], len: [0.044, 0.026, 0.0215], r: [0.0098, 0.0089, 0.0078, 0.0064] },
  middle: { mcp: [0.095, -0.005, 0.004], len: [0.049, 0.030, 0.0225], r: [0.0100, 0.0091, 0.0080, 0.0066] },
  ring: { mcp: [0.089, 0.016, 0.002], len: [0.045, 0.028, 0.0225], r: [0.0094, 0.0085, 0.0075, 0.0062] },
  pinky: { mcp: [0.080, 0.035, -0.003], len: [0.036, 0.021, 0.0195], r: [0.0084, 0.0074, 0.0066, 0.0054] },
};
export const THUMB = { cmc: [0.020, -0.022, -0.006], len: [0.046, 0.034, 0.026], r: [0.0135, 0.0110, 0.0100, 0.0076] };
export const FINGER_NAMES = ['index', 'middle', 'ring', 'pinky'];

/** Shaft radius `s` metres behind the tip, from the cue model in cue.js. */
const SHAFT = [[0.037, 0.0063], [0.16, 0.00655], [0.3, 0.0072], [0.45, 0.0088], [0.6, 0.0108], [0.757, 0.0125]];
export function shaftRadius(s) {
  if (s <= SHAFT[0][0]) return SHAFT[0][1];
  for (let i = 1; i < SHAFT.length; i++) {
    const [z0, r0] = SHAFT[i - 1];
    const [z1, r1] = SHAFT[i];
    if (s <= z1) return r0 + ((r1 - r0) * (s - z0)) / (z1 - z0);
  }
  return SHAFT[SHAFT.length - 1][1];
}

/** `side` bends each joint sideways as well; only the thumb can. */
function chain(base, rot, len, flex, side = null) {
  const pts = [base];
  const mats = [];
  let m = rot;
  let p = base;
  for (let i = 0; i < len.length; i++) {
    m = mulMat(m, rotY(flex[i]));
    if (side) m = mulMat(m, rotZ(side[i]));
    mats.push(m);
    p = add(p, apply(m, [len[i], 0, 0]));
    pts.push(p);
  }
  return { pts, mats };
}

/** Knuckle bend that brings the fingertip down onto the surface, keeping the other joints as given. */
function bendToSurface(base, rot, f, flex, ground) {
  let lo = -40;
  let hi = 115;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const tip = chain(base, rot, f.len, [mid, flex[1], flex[2]]).pts[3];
    if (tip[2] - (ground ? ground(tip[0], tip[1]) : 0) > f.r[3] - 0.0008) lo = mid; else hi = mid;
  }
  return [(lo + hi) / 2, flex[1], flex[2]];
}

/**
 * Joint positions and orientations for a pose.
 * pose: { yaw, pitch, roll, wrist: [x, y, z], fingers: { name: { splay, flex: [3], rest } },
 *         thumb: { rot: [3], flex: [3], side: [3] }, arm: { yaw, pitch } }.
 * `rest` fingers are bent until their tip touches the surface: z = 0, or ground(x, y) where that is not flat.
 */
export function solvePose(pose, ground = null) {
  const base = mulMat(mulMat(rotZ(pose.yaw), rotY(-pose.pitch)), rotX(pose.roll));
  const at = (p) => add(pose.wrist, apply(base, p));
  const fingers = {};
  for (const name of FINGER_NAMES) {
    const f = FINGERS[name];
    const q = pose.fingers[name];
    const rot = mulMat(base, rotZ(q.splay));
    const mcp = at(f.mcp);
    fingers[name] = { ...chain(mcp, rot, f.len, q.rest ? bendToSurface(mcp, rot, f, q.flex, ground) : q.flex), r: f.r };
  }
  const [ty, tp, tr] = pose.thumb.rot;
  const thumb = { ...chain(at(THUMB.cmc), mulMat(base, mulMat(mulMat(rotZ(ty), rotY(tp)), rotX(tr))), THUMB.len, pose.thumb.flex, pose.thumb.side), r: THUMB.r };
  // The forearm's own +x points from the elbow to the wrist, like the hand's.
  const arm = mulMat(rotZ(pose.arm.yaw), rotY(pose.arm.pitch));
  return { base, wrist: [...pose.wrist], at, fingers, thumb, arm };
}

/** Rotation by `t` degrees about a unit vector. */
export function turnAbout([x, y, z], t) {
  const c = Math.cos(t * D);
  const s = Math.sin(t * D);
  const k = 1 - c;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
}

/** The whole hand turned by `turn` about the point `from`, which ends up at `to`. The forearm gets its own direction. */
export function moved(s, turn, from, to, arm) {
  const at = (p) => add(to, apply(turn, sub(p, from)));
  const digit = (f) => ({ ...f, pts: f.pts.map(at), mats: f.mats.map((m) => mulMat(turn, m)) });
  return {
    base: mulMat(turn, s.base), wrist: at(s.wrist), at: (p) => at(s.at(p)), thumb: digit(s.thumb),
    fingers: Object.fromEntries(FINGER_NAMES.map((n) => [n, digit(s.fingers[n])])),
    arm: mulMat(rotZ(arm.yaw), rotY(arm.pitch)),
  };
}

export const PALM_ROOTS = { index: [0.012, -0.016, 0], middle: [0.008, -0.005, 0.002], ring: [0.008, 0.007, 0.001], pinky: [0.012, 0.017, -0.003] };
export const ARM_LEN = 0.12; // skin baked behind the wrist; a sleeve covers the rest

/** The palm as tapered rods [from, to, radius, radius]: towards each knuckle, the heel, and the web to the thumb. */
export function palmRods(s) {
  const rods = FINGER_NAMES.map((n) => [s.at(PALM_ROOTS[n]), s.fingers[n].pts[0], 0.0160, FINGERS[n].r[0] + 0.0020]);
  rods.push([s.at([0.018, 0.020, -0.010]), s.at([0.062, 0.031, -0.008]), 0.0135, 0.0105]);
  return { rods, web: [s.at([0.050, -0.024, -0.004]), s.thumb.pts[1], 0.0108, 0.0096] };
}

/** The forearm as two rods side by side. */
export function armRods(s) {
  const side = apply(s.arm, [0, 0.0125, 0]);
  const back = add(s.wrist, apply(s.arm, [-ARM_LEN, 0, 0]));
  return [1, -1].map((k) => [add(s.wrist, scale(side, k)), add(back, scale(side, k * 1.35)), 0.0172, 0.0235]);
}

/** Distance from p to a rod; negative inside. */
/** The sleeve, `d` metres behind the cuff's edge: half its width and half its thickness, folds left out. */
export const SLEEVE = { start: 0.066, length: 0.62, cuff: 0.058, folds: 0.004 };
export function sleeveSize(d) {
  const t = Math.min(1, Math.max(0, (d - SLEEVE.cuff) / 0.05));
  const loose = t * t * (3 - 2 * t);
  return { wide: 0.0405 + 0.032 * (d / SLEEVE.length) + 0.004 * loose, thick: 0.0290 + 0.038 * (d / SLEEVE.length) + 0.005 * loose };
}
/** The sleeve as rods, side by side as its oval is. */
export function sleeveRods(s) {
  const at = (d, side) => add(s.wrist, apply(s.arm, [-SLEEVE.start - d, side, 0]));
  const cuts = [0, SLEEVE.cuff, SLEEVE.cuff + 0.05, 0.36];
  return cuts.slice(1).flatMap((to, i) => [1, -1].map((k) => {
    const [p, q] = [cuts[i], to].map((d) => ({ d, ...sleeveSize(d) }));
    const fold = (d) => (d > SLEEVE.cuff ? SLEEVE.folds : 0.0015);
    return [at(p.d, k * (p.wide - p.thick)), at(q.d, k * (q.wide - q.thick)), p.thick + fold(p.d), q.thick + fold(q.d)];
  }));
}
export function rodDist(p, a, b, ra, rb) {
  const bx = b[0] - a[0]; const by = b[1] - a[1]; const bz = b[2] - a[2];
  const px = p[0] - a[0]; const py = p[1] - a[1]; const pz = p[2] - a[2];
  const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
}

const mix = (a, b, k) => a + (b - a) * k;
/** Blend two poses joint by joint. */
export function mixPose(a, b, k) {
  if (Array.isArray(a)) return a.map((v, i) => mixPose(v, b[i], k));
  if (typeof a === 'number') return mix(a, b, k);
  if (typeof a === 'object') return Object.fromEntries(Object.keys(a).map((n) => [n, mixPose(a[n], b[n], k)]));
  return a;
}

/** Blend between the entries of a list ordered by `key`, clamped at both ends. */
function between(list, key, x, get) {
  if (x <= list[0][key]) return get(list[0]);
  for (let i = 1; i < list.length; i++) {
    if (x <= list[i][key]) return mixPose(get(list[i - 1]), get(list[i]), (x - list[i - 1][key]) / (list[i][key] - list[i - 1][key]));
  }
  return get(list[list.length - 1]);
}

/** Pose for shaft height H and cue slope `elev` from the baked table [{ elev, rows: [{ H, pose }] }]. */
export const poseAt = (table, H, elev) => between(table, 'elev', elev, (row) => between(row.rows, 'H', H, (r) => r.pose));

/** Bones in a fixed order: forearm, palm, 4 x 3 finger bones, 3 thumb bones. Each { p: origin, m: rotation }. */
export function bonesOf(s) {
  const out = [{ p: s.wrist, m: s.arm }, { p: s.wrist, m: s.base }];
  for (const f of [...FINGER_NAMES.map((n) => s.fingers[n]), s.thumb]) for (let i = 0; i < 3; i++) out.push({ p: f.pts[i], m: f.mats[i] });
  return out;
}
