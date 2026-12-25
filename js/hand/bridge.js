// Which bridge the player makes, and where the hand goes. Pure geometry, but the slope it gives the cue is the slope
// the ball is struck with.
import { R, TABLE, POCKETS } from '../physics.js';
import { railDistance, railHeight } from '../player/cue-pose.js';
import { FINGER_NAMES, solvePose, poseAt, palmRods, armRods, sleeveRods, rodDist, shaftRadius, mulMat, rotY, turnAbout, moved } from './rig.js';

export const RAIL_TOP = 0.05; // height of the rails above the cloth (table.js RAIL_H)
const RAIL_WIDTH = 0.19;
const GROOVE = 1.3; // m a groove must open for each metre the shaft is thicker
const BAD_GAP = -0.0003; // baked fits tighter than this would show the shaft inside the hand
const EXTRA = (7 * Math.PI) / 180; // a cue this much steeper than it has to be still looks natural
const DEG = Math.PI / 180;

/** Heights the baked fits really reach at a given cue slope. */
export function reach(table, elev) {
  if (elev > table[table.length - 1].elev + 1.5 * DEG) return null;
  // the pose is blended from the rows on either side, so both must fit
  const above = table.findIndex((t) => t.elev >= elev);
  const rows = above < 0 ? [table[table.length - 1]] : [table[Math.max(0, above - 1)], table[above]];
  let min = 0;
  let max = Infinity;
  for (const row of rows) {
    const good = row.rows.filter((r) => r.gap > BAD_GAP); // always one unbroken run of heights
    if (!good.length) return null;
    min = Math.max(min, good[0].H);
    max = Math.min(max, good[good.length - 1].H);
  }
  return max >= min ? { min, max } : null;
}

/** Height of the shaft's axis above the cloth, `d` metres behind the cue ball's centre. */
export const shaftHeight = (d, elev, tipB) => R + (tipB * R) / Math.cos(elev) + d * Math.tan(elev);

/** Radius of the jump cue `s` metres behind its tip, from cue.js. */
export const jumpRadius = (s) => (s < 0.04 ? 0.0072 : 0.0075 + (0.009 * Math.min(s - 0.04, 0.46)) / 0.46);
/** Where the shaft rests on the hand: the underside of the cue there, in metres above the cloth. */
export const restHeight = (place) => place.surface + place.height - (place.jump ? jumpRadius(place.distance) : shaftRadius(place.distance)) / Math.cos(place.elev);
/** How much thicker the shaft is in the hand than the one the poses were fitted to. */
const extraShaft = (hand, place, offset) => {
  const s = Math.max(place.distance - offset, 0.03);
  return (place.jump ? jumpRadius(s) : shaftRadius(s)) - shaftRadius(hand.tipDist);
};

// A cue too steep for a hand on the table is held in the air, the arm braced against the body (Alciatore, Billiards
// Digest, April 2011). The grip is that of the closed bridge, so its baked hand is used, turned with the cue.
// `round`: how far it is turned about the cue, so that the wrist lies towards the shoulder on its own side.
// `along`: how far up the shaft it holds: where the hand on the cloth was when it leaves it, further up as the cue stands up.
// `thin`, `thick`: how the hand opens for the shaft of a playing cue and of a jump cue, whose gap was measured on the baked skin.
// `longest`: as far up as the arm reaches in comfort, to clear a ball or a rail.
// `own`: from here on it is better than putting the other hand on the table.
// `least`: flatter than this the hand would brush the cloth.
const FREE = { from: 38 * DEG, own: 28 * DEG, least: 14 * DEG, along: [0.2, 0.3], full: 58 * DEG, longest: 0.36, height: 0.056, round: 50, arm: { yaw: -55, pitch: 10 },
  thin: { sink: 1, lift: 2, drop: 0 }, thick: { sink: 0.6, lift: 3.5, drop: 1 } };
/** Which baked hand a bridge is drawn with. */
export const modelOf = (kind) => (kind === 'free' ? 'closed' : kind);

function freePosture(hand, place, offset) {
  const extra = extraShaft(hand, place, offset);
  const { sink, lift, drop } = place.jump ? FREE.thick : FREE.thin;
  const row = hand.table[0];
  const pose = { ...poseAt(hand.table, FREE.height - sink * extra, row.elev) };
  pose.fingers = { ...pose.fingers };
  const [m, ...bent] = pose.fingers.index.flex;
  pose.fingers.index = { ...pose.fingers.index, flex: [m - (lift * extra) / 0.04 / DEG, ...bent] };
  // nothing under the fingertips, so they curl in; the middle finger only beyond the shaft it carries
  const [m0, m1, m2] = pose.fingers.middle.flex;
  pose.fingers.middle = { ...pose.fingers.middle, rest: false, flex: [m0 + (drop * extra) / 0.04 / DEG, m1 + 24, m2 + 16] };
  pose.fingers.ring = { ...pose.fingers.ring, rest: false, flex: [34, 42, 24] };
  pose.fingers.pinky = { ...pose.fingers.pinky, rest: false, flex: [42, 46, 26] };
  // Tip the hand forward with the cue, then turn it round the cue. The forearm comes up to it from the shoulder.
  const tip = rotY((place.elev - row.elev) / DEG);
  const round = turnAbout([-Math.cos(place.elev), 0, Math.sin(place.elev)], FREE.round);
  return moved(solvePose(pose), mulMat(round, tip), [0, 0, FREE.height], [0, 0, place.height], FREE.arm);
}

/**
 * A placement on its way from one to the next: `k` = 0 where it was, 1 where it is wanted. Hand and cue rise and slide
 * together, always on the line of the shot. Another kind of bridge, surface or hand is not slid into but made afresh.
 */
export function glide(from, to, k, cue) {
  if (!from || !to || from.kind !== to.kind || from.surface !== to.surface || from.mirror !== to.mirror) return to;
  const behind = (p) => (cue.x - p.x) * Math.cos(p.angle) + (cue.y - p.y) * Math.sin(p.angle);
  const mix = (a, b) => a + (b - a) * k;
  const shift = (1 - k) * (behind(to) - behind(from));
  return {
    ...to, elev: mix(from.elev, to.elev), height: mix(from.height, to.height), distance: mix(from.distance, to.distance), armLift: mix(from.armLift, to.armLift),
    x: to.x + shift * Math.cos(to.angle), y: to.y + shift * Math.sin(to.angle),
  };
}

/** Engine coordinates of a point in the hand's own frame. */
function toTable(place, x, y) {
  const cos = Math.cos(place.angle);
  const sin = Math.sin(place.angle);
  const v = place.mirror ? -y : y;
  return [place.x + x * cos - v * sin, place.y + x * sin + v * cos];
}
const EDGE_ROUND = 0.05; // m, the table's outer corners are rounded (table.js cornerCasting)
/** How far a point is outside the table's outer edge; negative over the table. */
function overEdge(x, y) {
  const a = Math.abs(x) - TABLE.hx - RAIL_WIDTH + EDGE_ROUND;
  const b = Math.abs(y) - TABLE.hy - RAIL_WIDTH + EDGE_ROUND;
  return (a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)) - EDGE_ROUND;
}
/** Distance beyond the cushion's nose line; negative over the cloth. */
const beyond = (x, y) => Math.max(Math.abs(x) - TABLE.hx, Math.abs(y) - TABLE.hy);

/**
 * The skeleton for a placement. `offset`: how far the cue is drawn back (+) or pushed through (-); the groove gives way
 * to the thicker part of the shaft.
 */
export function posture(hand, place, offset = 0) {
  if (place.kind === 'free') return freePosture(hand, place, offset);
  const extra = extraShaft(hand, place, offset);
  const open = place.kind === 'open' || place.kind === 'raised';
  // a copy: at the ends of the table poseAt hands out the stored pose itself
  const pose = { ...poseAt(hand.table, place.height - (open ? GROOVE * extra : place.kind === 'closed' ? extra : 0), place.elev) };
  if (!open) { // a loop widens: the index lifts, and beside the shaft on a rail the hand moves over
    const [m, ...rest] = pose.fingers.index.flex;
    const lifted = m - (2 * extra) / 0.04 / DEG; // 4 cm from the knuckle to the shaft
    pose.fingers = { ...pose.fingers, index: { ...pose.fingers.index, flex: [lifted, ...rest] } };
    if (place.kind === 'rail') pose.wrist = [pose.wrist[0], pose.wrist[1] + extra, pose.wrist[2]];
  }
  if (place.armLift) pose.arm = { ...pose.arm, pitch: pose.arm.pitch + place.armLift };
  // on a rail the fingertips follow the slope of the cushion
  const ground = place.surface > 0 ? (x, y) => railHeight(Math.max(0, beyond(...toTable(place, x, y)))) - place.surface : null;
  return solvePose(pose, ground);
}

/** Whether a hand in the air keeps clear of the balls and the rails around it. */
function clearInTheAir(hand, place, balls) {
  const s = posture(hand, place);
  const { rods, web } = palmRods(s);
  const digits = [...FINGER_NAMES.map((n) => s.fingers[n]), s.thumb].flatMap((f) => [0, 1, 2].map((i) => [f.pts[i], f.pts[i + 1], f.r[i], f.r[i + 1]]));
  const near = balls.filter((b) => b.active && Math.hypot(b.x - place.x, b.y - place.y) < 0.6);
  return [...digits, ...rods, web, ...armRods(s), ...sleeveRods(s)].every(([a, b, ra, rb]) => {
    const [p, q] = [a, b].map((v) => [...toTable(place, v[0], v[1]), v[2]]);
    if (near.some((o) => rodDist([o.x, o.y, R + o.z], p, q, ra, rb) < R)) return false;
    return along.every((t) => {
      const [x, y, z] = p.map((v, i) => v + (q[i] - v) * t);
      const r = ra + (rb - ra) * t;
      return z > r && railDistance(beyond(x, y), z) > r;
    });
  });
}

const PALM = [-0.03, 0.045]; // a spot in the hand's own frame that every flat bridge covers
const LIFTS = [0, 4, 8, 12, 16, 20, 25, 30, 35]; // degrees the elbow may come up to clear a rail or a ball
const EASY_LIFT = 20; // more than this only when nothing else works
const along = [0, 0.25, 0.5, 0.75, 1];

/** Whether the hand and arm touch nothing but what they rest on. Returns the elbow lift needed, or null. */
function fits(hand, place, balls, maxLift) {
  // Most places fail on the obvious, and posing the fingers is the expensive part.
  const u0 = beyond(place.x, place.y);
  if (place.surface > 0 ? u0 < 0 : u0 > -0.02) return null;
  const [px, py] = toTable(place, ...PALM);
  if (place.kind !== 'raised' && balls.some((b) => b.active && Math.hypot(b.x - px, b.y - py) < R)) return null;
  const s = posture(hand, place);
  const world = (p) => [...toTable(place, p[0], p[1]), p[2] + place.surface];
  // the cue ball counts too: on a short bridge the fingertips reach it
  const near = balls.filter((b) => b.active && Math.hypot(b.x - place.x, b.y - place.y) < 0.75);
  const free = (rods, slack) => rods.every(([a, b, ra, rb]) => {
    const p = world(a);
    const q = world(b);
    if (near.some((o) => rodDist([o.x, o.y, R + o.z], p, q, ra, rb) < R)) return false;
    return along.every((t) => {
      const [x, y, z] = p.map((v, i) => v + (q[i] - v) * t);
      const u = beyond(x, y);
      return u < -0.06 || railDistance(u, z) > ra + (rb - ra) * t - slack;
    });
  });
  // what carries weight must have something under it
  let spare = place.surface > 0 && maxLift > EASY_LIFT ? 1 : 0; // cramped at a pocket, one finger may reach out over the hole
  const { fingers } = hand.table[0].rows[0].pose; // which ones rest is the same in every pose
  for (const f of [...FINGER_NAMES.map((n) => ({ ...s.fingers[n], rest: fingers[n].rest })), { pts: [0, 0, 0, s.at([0.03, 0.02, 0])], r: [0, 0, 0, 0.03], heel: true }]) {
    const [x, y, z] = world(f.pts[3]);
    const u = beyond(x, y);
    // a finger too short to reach the surface would dangle
    if (f.rest && z - f.r[3] > (place.surface > 0 ? railHeight(Math.max(0, u)) : 0) + 0.003) return null;
    // the heel of a flat hand may just reach past the edge of the table, not hang over the floor
    if (f.heel && place.surface > 0 && place.kind !== 'raised' && overEdge(x, y) > 0.01) return null;
    if (!f.rest && z - f.r[3] > place.surface + 0.006) continue;
    if (place.surface > 0 && (f.heel ? u < 0 : u < 0.003 || overEdge(x, y) > -0.005)) return null;
    if (POCKETS.some((h) => Math.hypot(x - h.x, y - h.y) < h.r) && (f.heel || spare-- <= 0)) return null;
  }
  const digits = [...FINGER_NAMES.map((n) => s.fingers[n]), s.thumb].flatMap((f) => [0, 1, 2].map((i) => [f.pts[i], f.pts[i + 1], f.r[i], f.r[i + 1]]));
  const { rods, web } = palmRods(s);
  // the heel of the hand is pressed flat on whatever it lies on
  if (!free(digits, place.surface > 0 ? 0.0015 : 0) || !free([...rods, web], place.surface > 0 ? 0.007 : 0)) return null;
  for (const lift of LIFTS) {
    if (lift > maxLift) break;
    const arm = mulMat(s.arm, rotY(lift));
    const raised = { ...s, arm };
    // the skin blends the two rods into one thicker arm; on a rail, cloth and skin give a little
    if (free(armRods(raised), place.surface > 0 ? 0.004 : -0.004) && free(sleeveRods(raised), place.surface > 0 ? 0.006 : 0)) return lift;
  }
  return null;
}

const range = (a, b, step) => Array.from({ length: Math.floor(Math.abs(b - a) / Math.abs(step) + 1e-6) + 1 }, (_, i) => a + i * step);
// Bridge lengths to try, best first: 20 cm is ordinary, shorter when cramped.
const LENGTHS = {
  cloth: [...range(0.20, 0.09, -0.01), 0.22, 0.24],
  rail: [...range(0.18, 0.34, 0.01), ...range(0.17, 0.11, -0.01)],
  raised: [...range(0.16, 0.09, -0.01), ...range(0.17, 0.32, 0.01)], // long ones reach over a ball behind the cue ball
};
const lengthsFor = (kind, surface) => (surface > 0 ? LENGTHS.rail : kind === 'raised' ? LENGTHS.raised : LENGTHS.cloth);
const FREE_RISE = 1 * DEG; // lifting the butt this little for the hand is not worth another bridge length
const LENGTH_COST = 15 * DEG; // per metre away from the ordinary length: 1 cm is worth 0.15 degrees of slope

/**
 * Pick a bridge for the cue ball and direction.
 * @param hands { kind: header of the baked file: { table, tipDist } }  @param opts { preferred: 'open'|'closed', tipA, tipB, elev, jump, lefty, previous }
 * `elev` is the slope the cue needs to clear the table; the result may ask for a little more to fit the hand under it.
 * @returns a placement { kind, distance, elev, height, surface, x, y, angle, mirror, armLift, ... } or null when no hand fits
 */
export function chooseBridge(balls, angle, hands, { preferred = 'open', tipA = 0, tipB = 0, elev = 3 * DEG, jump = false, lefty = false, previous = null } = {}) {
  const cue = balls.find((b) => b.id === 0);
  const other = preferred === 'open' ? 'closed' : 'open';
  // [bridge, surface it stands on]: with the ball near a cushion the whole hand moves up onto the rail
  const flat = [[preferred, 0], ['rail', RAIL_TOP], [preferred, RAIL_TOP], [other, 0], [other, RAIL_TOP]];
  const options = (elev > 10 * DEG ? [['raised', 0], ...flat, ['raised', RAIL_TOP]] : [...flat, ['raised', 0], ['raised', RAIL_TOP]])
    .filter(([kind]) => !jump || kind === 'open' || kind === 'raised'); // nobody closes a hand round the thick jump cue
  // Stay with the bridge already on the table while it still fits, so small aim changes do not make the hand jump.
  // Not when the player has just asked for another one.
  const rank = previous && previous.preferred === preferred ? options.findIndex(([k, z]) => k === previous.kind && z === previous.surface) : -1;
  const steep = elev >= FREE.own && !jump;
  if (rank >= 0 && !(steep && previous.mirror !== lefty)) {
    const keep = tryPlace(previous.kind, previous.distance, previous.surface, previous.mirror, EXTRA);
    // ... and go back to the ordinary hand, bridge and length as soon as there is room for them again
    const usual = ([k, z]) => lengths(k, z).slice(0, 4);
    const cramped = !usual(options[rank]).some((d) => Math.abs(d - previous.distance) < 1e-6);
    const wished = options.slice(0, previous.mirror !== lefty || cramped ? rank + 1 : rank);
    const better = keep && wished.some((o) => usual(o).some((d) => tryPlace(o[0], d, o[1], lefty, EXTRA)));
    if (keep && !better) return keep;
  }
  // A hand in the air comes down only where it can stay down when the aim moves a little, or it would go up and down.
  const inAir = steep && previous?.kind === 'free' && previous.preferred === preferred && previous.mirror === lefty;
  const roomy = (p, extra) => [-1, 1].every((side) => tryPlace(p.kind, p.distance, p.surface, p.mirror, extra, angle + side * DEG));
  // With a cushion or balls where the arm would be, players switch hands; failing that they raise the butt further.
  for (const extra of steep ? [EXTRA] : [EXTRA, 3 * EXTRA]) {
    for (const mirror of steep ? [lefty] : [lefty, !lefty]) {
      for (const [kind, surface] of options) {
        for (const d of lengths(kind, surface)) {
          const p = tryPlace(kind, d, surface, mirror, extra);
          if (p && (!inAir || roomy(p, extra))) return p;
        }
      }
    }
  }
  // A jump cue is held like that only when it is too steep for any hand on the cloth.
  if (steep || (jump && elev >= FREE.from)) return inTheAir();
  // Too steep for a hand in front of the ball that lies behind, too flat for one that reaches over it: in the air as well.
  return !jump && elev >= FREE.least ? inTheAir(true) : null;

  /** Further up the shaft is higher, too: as far as it takes to clear the balls and the rail, or the usual place if nothing does. */
  function inTheAir(must = false) {
    const [near, far] = FREE.along;
    const usual = near + (far - near) * Math.min(Math.max((elev - FREE.from) / (FREE.full - FREE.from), 0), 1);
    for (let d = usual; d < FREE.longest; d += 0.01) {
      const place = airPlace(d);
      if (clearInTheAir(hands.closed, place, balls)) return place;
    }
    return must ? null : airPlace(usual);
  }
  function airPlace(distance) {
    const d = distance * Math.cos(elev);
    const side = tipA * R;
    return {
      kind: 'free', preferred, distance, elev, surface: 0, angle, mirror: lefty, jump, armLift: 0,
      height: R + tipB * R * Math.cos(elev) + (distance + R) * Math.sin(elev),
      x: cue.x - (d + R * Math.cos(elev) - tipB * R * Math.sin(elev)) * Math.cos(angle) + side * Math.sin(angle),
      y: cue.y - (d + R * Math.cos(elev) - tipB * R * Math.sin(elev)) * Math.sin(angle) - side * Math.cos(angle),
    };
  }

  /** Slope the hand needs at this length, or null. */
  function slopeAt(kind, d, surface, extra) {
    let e = elev;
    for (let i = 0; i < 4; i++) {
      const r = reach(hands[kind].table, e);
      if (!r) return null;
      const H = shaftHeight(d, e, tipB) - surface;
      if (H > r.max) return null;
      if (H >= r.min) break;
      e = Math.atan(Math.tan(e) + (r.min - H) / d); // lift the butt until the hand fits underneath
      if (e > elev + extra) return null;
    }
    const height = shaftHeight(d, e, tipB) - surface;
    const r = reach(hands[kind].table, e);
    return !r || height < r.min - 1e-4 || height > r.max ? null : e;
  }

  /** Bridge lengths, best first: the ordinary one unless another keeps the cue noticeably flatter. */
  function lengths(kind, surface) {
    const all = lengthsFor(kind, surface);
    const cost = new Map(all.map((d) => {
      const e = slopeAt(kind, d, surface, Infinity);
      return [d, e === null ? Infinity : Math.max(0, e - elev - FREE_RISE) + LENGTH_COST * Math.abs(d - all[0])];
    }));
    return [...all].sort((a, b) => (cost.get(a) - cost.get(b)) || 0); // stable, so ties and misfits keep their order
  }

  function tryPlace(kind, d, surface, mirror, extra, aim = angle) {
    const e = slopeAt(kind, d, surface, extra);
    if (e === null) return null;
    const height = shaftHeight(d, e, tipB) - surface;
    // side spin moves the whole cue over, and the hand with it
    const side = tipA * R;
    const place = {
      kind, preferred, distance: d, elev: e, height, surface, angle: aim, mirror, jump, armLift: 0,
      x: cue.x - d * Math.cos(aim) + side * Math.sin(aim), y: cue.y - d * Math.sin(aim) - side * Math.cos(aim),
    };
    const lift = fits(hands[kind], place, balls, extra > EXTRA ? Infinity : EASY_LIFT);
    return lift === null ? null : { ...place, armLift: lift };
  }
}
