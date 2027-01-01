// Where the player's eye is: standing behind the shot, or down on the cue. Engine frame, metres; fov in degrees.
import { R } from '../physics.js';

export const WALK_IN = 0.7; // s from standing to down
export const STANCE_FOV = { down: 38, standing: 50 }; // vertical, on a landscape screen

const DEG = Math.PI / 180;
// lead: how far beyond the cue ball the eye looks, on the shot line.
// Down on the cue the head goes closer to the ball or further back over the butt: m from the cue ball. At 'near' it is still
// behind the bridge hand, at 'far' still over the cue, which is 1.45 m long.
// 'usual' is measured on real players: 0.68, 0.71, 0.73 and 0.75 m (T-019). It is what makes an overlap look as it does at a
// table: the nearer the eye, the wider the cue ball looks against the object ball, and the thinner a player hits.
export const REACH = { near: 0.42, usual: 0.72, far: 1.3 };
const STANCES = {
  down: { lead: 0.15 },
  standing: {
    // Leaning over the middle of the cue, where the eye is when down too: the player then drops straight down (T-019)
    over: { back: 0.765, height: 0.65, lead: 0.355, tall: 0.22 }, // on a tall screen the lead is shorter: the bar reaches higher there
    // and upright behind its butt
    upright: { back: 1.25, height: 0.77, lead: 0.45 },
    near: { lead: 0.3 }, // right over the cue ball: look on, or a far object ball leaves the picture
  },
};
// Standing, the player steps in and back along the shot line to judge the hit: m from the cue ball.
export const STEP = { near: 0.4, usual: STANCES.standing.over.back, upright: STANCES.standing.upright.back, far: 2.6 };
const CARRIED = 1.4; // from here on the cue would end in front of the player, so it is carried
const LET_GO = 1.9; // and here it no longer has any say in where the head is
const PORTRAIT_H_FOV = 35; // horizontal, where the vertical angle would leave too narrow a strip of table
const MAX_FOV = 75; // beyond this balls near the edge stretch visibly
const MIN_FOV = 20;
const MAX_EYE = 1;
const STANDING_ROOM = 0.12; // m between the cue's axis and the eye while standing
// Eye height when down, for crouch 0 (as low as anyone gets) and 1 (hardly bent).
const LOWEST = 0.11;
const HIGHEST = 0.46;
export const DEFAULT_CROUCH = 0.21; // 13 cm over the cue: between a chin on it (10) and an upright pool stance (16), see T-019
/** Eye of the aiming view ("Ngắm má"): the same distance, as low as a chin on the cue allows. m from the cue ball, m above the cloth */
export const CHEEK_EYE = Object.freeze({ dist: REACH.usual, h: 0.15 });
// Least room between the cue's axis and the eye, by slope of the cue: head tilted down to a level cue, further off over
// a rail (10 cm on video), further still when the bridge hand is raised over a ball.
const HEAD_ROOM = [[4.5 * DEG, 0.06], [12 * DEG, 0.09], [20 * DEG, 0.12]];
// What must stay in frame when down: the bridge hand on the cloth, and the top of a ball at the far end of the shot.
const HAND_BACK = 0.25;
const FAR_BALL = 1.6;
const MARGIN = 2 * DEG;
const BALL_MARGIN = 6 * DEG; // below the cue ball, for the play bar
const LABEL_MARGIN = 5 * DEG; // above the far ball, for the label on it
const MAX_DOWN = 80 * DEG;
const MAX_UP = 20 * DEG;

// A steep cue stands in front of the face, so the head goes beside it and looks down at the ball. A right-handed player
// holds the butt out on the right and stands to the left of the shot, on the side the bridge hand comes from. The change
// is made between these slopes.
const BESIDE = [30 * DEG, 44 * DEG];
const MASSE = {
  // back: at 45 degrees and at 85. The steeper the cue, the further the player leans over it, or the hand hides the ball.
  down: { back: [0.4, 0.25], side: 0.3, height: 0.9, lead: 0.12 },
  standing: { back: [0.4, 0.25], side: 0.34, height: MAX_EYE, lead: 0.3 },
};

const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));

/** Vertical degrees for this screen, from the angle the stance would have on a landscape one. */
export function verticalFov(stance, fov, aspect) {
  const base = STANCE_FOV[stance];
  const wanted = Number.isFinite(fov) ? fov : base;
  // On a portrait screen the player's fov setting scales the horizontal angle instead.
  const h = PORTRAIT_H_FOV * (wanted / base) * DEG;
  const fromWidth = (2 * Math.atan(Math.tan(h / 2) / (aspect > 0 ? aspect : 1))) / DEG;
  return clamp(Math.max(wanted, fromWidth), MIN_FOV, MAX_FOV);
}

function headRoom(elev) {
  const [first, ...rest] = HEAD_ROOM;
  let [e0, h0] = first;
  if (elev <= e0) return h0;
  for (const [e1, h1] of rest) {
    if (elev < e1) return h0 + ((h1 - h0) * (elev - e0)) / (e1 - e0);
    [e0, h0] = [e1, h1];
  }
  return h0;
}

/** Lowest the eye can get over a cue this steep, and how far behind the ball it is then (m). */
function lowest(elev, reach = REACH.usual) {
  const slope = Math.tan(clamp(elev, 0, 80 * DEG));
  const room = headRoom(elev);
  // Over a steep cue the player rises with it and, once upright, steps in until the cue is under the chin again.
  const back = Math.min(clamp(reach, REACH.near, REACH.far), (MAX_EYE - R - room) / Math.max(slope, 1e-6));
  return { z: R + back * slope + room, back };
}

/** The crouch level (0-1) below which this cue holds the head up. */
export const crouchLimit = (elev, reach) => clamp((lowest(elev, reach).z - LOWEST) / (HIGHEST - LOWEST), 0, 1);
/** Where the eye is when down: { z, back }, for this cue, crouch level and distance from the ball (m). */
export function headAt(elev, crouch = DEFAULT_CROUCH, reach = REACH.usual) {
  const { z, back } = lowest(elev, reach);
  return { z: Math.max(z, LOWEST + clamp(crouch, 0, 1) * (HIGHEST - LOWEST)), back };
}
/** Beside a steep cue there is only one place to lean. */
export const besideCue = (elev) => elev >= BESIDE[1];

/** The nearest a standing player gets to the ball: beside a steep cue there is only one place to stand. */
export const nearLimit = (elev) => (elev > BESIDE[0] ? STEP.upright : STEP.near);
export const carriesCue = (away) => away > CARRIED;

/**
 * Eye position, look-at point and vertical fov for a stance.
 * @param stance 'down' | 'standing'
 * @param fov vertical degrees this stance would have on a landscape screen
 * @param pitch rad added to the line of sight, + = look up
 * @param lead metres beyond the cue ball to look at (when down, limited so that hand and far ball stay in frame)
 * @param elev butt elevation; a cue that has to go steeply over a rail lifts the eye with it
 * @param mirror the bridge hand is the right one
 * @param away standing: how far behind the cue ball (STEP)
 * @param reach down: how far behind the cue ball (REACH)
 * @param crouch how low the player likes to be when down: 0 = lowest, 1 = hardly bent; the cue may keep the eye higher
 */
export function eyeFor(stance, cue, angle, opts = {}) {
  const { elev = 0, away = STEP.usual } = opts;
  const eye = eyeAt(stance, cue, angle, opts);
  if (stance !== 'standing' || away <= STEP.upright || elev <= 0) return eye;
  // Stepping back, the player leaves the place the cue asks for and gets onto the line behind the shot.
  return blendStance(eye, eyeAt(stance, cue, angle, { ...opts, elev: 0 }), (away - STEP.upright) / (LET_GO - STEP.upright));
}

function eyeAt(stance, { x, y }, angle, { fov, aspect = 16 / 9, pitch = 0, lead, elev = 0, crouch = DEFAULT_CROUCH, mirror = false, away = STEP.usual, reach = REACH.usual } = {}) {
  const s = STANCES[stance];
  const vertical = verticalFov(stance, fov, aspect);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let back;
  let z;
  let ahead;
  if (stance === 'down') {
    ({ z, back } = headAt(elev, crouch, reach));
    ahead = lead ?? s.lead;
  } else {
    const slope = Math.tan(clamp(elev, 0, 80 * DEG));
    back = Math.min(Math.max(away, nearLimit(elev)), (MAX_EYE - R - STANDING_ROOM) / Math.max(slope, 1e-6));
    const rise = clamp((back - s.over.back) / (s.upright.back - s.over.back), 0, 1); // stepping back, the player straightens up
    z = Math.max(mix(s.over.height, s.upright.height, rise), R + back * slope + STANDING_ROOM);
    const close = clamp((s.over.back - back) / (s.over.back - STEP.near), 0, 1);
    ahead = lead ?? mix(mix(aspect < 1 ? s.over.tall : s.over.lead, s.upright.lead, rise), s.near.lead, close);
  }

  let down = Math.atan2(z - R, back + Math.max(ahead, 0));
  if (stance === 'down') {
    const half = (vertical * DEG) / 2;
    const hand = Math.atan2(z, Math.max(back - HAND_BACK, 0.05));
    const far = Math.atan2(z - 2 * R, back + FAR_BALL);
    // Where both do not fit, the ball being aimed at matters more than the hand.
    down = Math.min(Math.max(down, hand - half + MARGIN), far + half - LABEL_MARGIN);
    down = Math.max(down, Math.atan2(z - R, back) - half + BALL_MARGIN); // and the cue ball more than either
  }
  down = clamp(down - pitch, -MAX_UP, MAX_DOWN);

  const eye = [x - dx * back, y - dy * back, z];
  const flat = Math.cos(down);
  const over = { pos: eye, look: [eye[0] + dx * flat, eye[1] + dy * flat, z - Math.sin(down)], fov: vertical };
  const k = clamp((elev - BESIDE[0]) / (BESIDE[1] - BESIDE[0]), 0, 1);
  return k > 0 ? blendStance(over, beside(MASSE[stance], { x, y }, dx, dy, mirror ? -1 : 1, pitch, vertical, elev), k) : over;
}

/** Beside a steep cue; `hand` is +1 when the bridge hand comes from the left. */
function beside({ back: [flat45, steep], side, height, lead }, { x, y }, dx, dy, hand, pitch, fov, elev) {
  const back = flat45 + (steep - flat45) * clamp((elev - 45 * DEG) / (40 * DEG), 0, 1);
  const left = side * hand;
  const pos = [x - dx * back - dy * left, y - dy * back + dx * left, height];
  const to = [x + dx * lead - pos[0], y + dy * lead - pos[1]];
  const far = Math.hypot(...to);
  const down = clamp(Math.atan2(height - R, far) - pitch, -MAX_UP, MAX_DOWN);
  const flat = Math.cos(down) / far;
  return { pos, look: [pos[0] + to[0] * flat, pos[1] + to[1] * flat, height - Math.sin(down)], fov };
}

const mix = (a, b, k) => a + (b - a) * k;

/** Between two eyes; k is plain elapsed time / WALK_IN (0-1), the easing happens here. */
export function blendStance(a, b, k) {
  const t = clamp(k, 0, 1);
  const e = t * t * t * (t * (6 * t - 15) + 10); // no jolt at either end
  return {
    pos: a.pos.map((v, i) => mix(v, b.pos[i], e)),
    look: a.look.map((v, i) => mix(v, b.look[i], e)),
    fov: mix(a.fov, b.fov, e),
  };
}
