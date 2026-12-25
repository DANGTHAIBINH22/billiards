// What the player holds: which cue, how hard its tip, how thick its end, how much chalk is left.
// Pure: numbers in, numbers out. Sources and what is only assumed: docs/research/2026-12-25_co-dau-co-va-ban.md
import { PARAMS, squirtOf } from './physics.js';
import { shotSpeed } from './scenario.js';

const OZ = 0.02835; // kg

/** Leather tips. `e`: restitution of tip and ball. Only leather (0.71-0.75) against phenolic (0.81-0.87) is measured; the order within leather is assumed. */
export const TIPS = {
  soft: { label: 'Mềm', e: 0.71, contact: 1.5 },
  medium: { label: 'Vừa', e: 0.73, contact: 1.2 },
  hard: { label: 'Cứng', e: 0.75, contact: 1.1 },
};

/** Diameter of the tip in mm. */
export const TIP_SIZES = { small: 11.8, medium: 12.5, large: 13 };

/**
 * Shafts, by the mass (kg) of the stretch near the tip that the ball has to push aside, at 12.75 mm. That mass is what
 * makes the cue ball squirt; for one build it goes with the area of the end.
 */
export const SHAFTS = {
  maple: { label: 'Gỗ thường', endMass: 0.0084 },
  low: { label: 'Ít bạt (carbon)', endMass: 0.0066 },
};

const PHENOLIC_GRIP = 0.52; // assumed: holds less than leather, but half a radius is still safe with chalk on
const BREAK_CUE = { mass: 19 * OZ, e: 0.85, contact: 0.8, endMass: 0.014, grip: PHENOLIC_GRIP, tipMm: 13 };
const JUMP_CUE = { mass: 8.5 * OZ, e: 0.84, contact: 0.8, endMass: 0.014, grip: PHENOLIC_GRIP, tipMm: 13 };
const LEATHER_GRIP = 0.54; // largest contact offset (in R) that holds with fresh chalk: 0.5 is safe, 0.55 the most ever measured

export const CUES = ['play', 'break', 'jump'];
export const DEFAULT_GEAR = Object.freeze({ tip: 'medium', tipSize: 'large', shaft: 'maple' });

/** The numbers of the cue in hand. `kind` is one of CUES, `gear` the player's own playing cue. */
export function cueSpec(kind = 'play', gear = DEFAULT_GEAR) {
  if (kind === 'break') return BREAK_CUE;
  if (kind === 'jump') return JUMP_CUE;
  const tip = TIPS[gear.tip] ?? TIPS.medium;
  const tipMm = TIP_SIZES[gear.tipSize] ?? TIP_SIZES.large;
  const shaft = SHAFTS[gear.shaft] ?? SHAFTS.maple;
  return { mass: 19 * OZ, e: tip.e, contact: tip.contact, endMass: shaft.endMass * (tipMm / 12.75) ** 2, grip: LEATHER_GRIP, tipMm };
}

/** Ball speed over cue speed for a hit `off` radii from the centre: part of the blow goes into spin and the ball leaves slower. */
export function efficiency({ mass, e }, off = 0) {
  return (1 + e) / (1 + PARAMS.ballMass / mass + 2.5 * off * off);
}

const REFERENCE = efficiency(cueSpec());
const JUMP_REFERENCE = efficiency(JUMP_CUE);

/**
 * What the cue and the tip contact make of a stroke, over what the same stroke gives with the standard cue at the
 * centre of the ball. The power scale of a jump shot is that of the jump cue itself.
 */
export const gearFactor = (kind, gear, off = 0) => efficiency(cueSpec(kind, gear), off) / (kind === 'jump' ? JUMP_REFERENCE : REFERENCE);

/** Speed (m/s) the ball leaves with for a power setting of 0-100. `at`: { jump, breakPower, elev } as in shotSpeed. */
export const ballSpeed = (power, kind, gear, off, { breakPower = false, elev = 0 } = {}) => shotSpeed(power, kind === 'jump', breakPower, elev) * gearFactor(kind, gear, off);

// ---------- Chalk and miscues ----------
const BARE = 0.25; // offset that still holds without any chalk. Assumed: only "very little side spin" is published
const WEAR = 0.032; // of a full chalking, by a shot at half a radius: eight of them bring the limit down to 0.5, as measured

/** Chalk left (0-1) after a shot at `off`. */
export const chalkAfter = (chalk, off) => Math.max(0, chalk - WEAR * (0.3 + 0.7 * Math.min(1, off / 0.5) ** 2));

/** Largest contact offset, in units of R, at which the tip holds. */
export const gripLimit = (spec, chalk = 1) => BARE + (spec.grip - BARE) * Math.sqrt(Math.max(0, Math.min(1, chalk)));

export const SPREAD = 0.015; // R: no two hits are the same
/** Does a hit at `off` slip? `luck` is uniform in 0-1: certain above the limit plus SPREAD, impossible below it less SPREAD. */
export const slips = (off, limit, luck) => off > limit + SPREAD * (2 * luck - 1);

/** Chance (0-1) that it does. */
export const slipChance = (off, limit) => Math.max(0, Math.min(1, (off - limit + SPREAD) / (2 * SPREAD)));

const SLIDING = 0.3; // a tip that slides grips up to this much less than one that sticks (assumed)
/**
 * The shot that comes of a miscue. Nothing is measured, but mechanics leaves little open: once the tip slides, the push
 * lies on the edge of the friction cone around the line from the tip to the ball's centre. That turns the ball away
 * from the side that was hit, and most of the blow goes into shoving the light end of the cue aside.
 * Knocks of the ferrule afterwards are left out.
 * @param shot { angle, speed, a, b, endMass } as meant, with the speed a tip that held would have given
 * @param limit largest offset that holds, luck 0-1 how badly the tip slides, mass kg of the cue
 */
export function miscued(shot, limit, luck, mass = cueSpec().mass) {
  const off = Math.hypot(shot.a, shot.b);
  const side = Math.abs(shot.a) / off;
  const squirt = (a) => Math.atan(squirtOf(a, Math.sqrt(1 - a * a), shot.endMass));
  const normal = Math.asin(Math.min(1, off));
  const grip = Math.tan(Math.asin(limit) - squirt(limit)); // friction that is just used up at the limit
  const cone = Math.atan(grip * (1 - SLIDING * luck));
  const turn = normal - cone;
  const m = PARAMS.ballMass;
  const share = Math.cos(normal) / (Math.cos(cone) + (m / mass) * Math.cos(turn) * Math.cos(normal) + (m / shot.endMass) * Math.sin(turn) * Math.sin(normal));
  const held = 1 / (1 + m / mass + 2.5 * off * off);
  // strike() adds squirt of its own, so ask it for the contact and the line that end up as the ones above
  let hold = Math.sin(cone);
  for (let i = 0; i < 4; i++) hold = Math.sin(cone + side * squirt(hold));
  return {
    ...shot,
    angle: shot.angle + ((turn - side * squirt(hold)) * shot.a) / off,
    speed: shot.speed * Math.min(1, share / held),
    a: (shot.a * hold) / off,
    b: (shot.b * hold) / off,
    miscue: true,
    stick: null, // the tip has gone past the ball
  };
}
