// Raising and lowering the bridge hand with the tip held still (T-021). The tip is one end of the cue and the hand
// carries it 20 cm behind, so a higher bridge is a steeper cue: the same thing as lifting the butt, in finer steps. Only when
// the cue already lies as flat as rail and hand let it does a lower bridge take the tip down with it, and on the way up
// the tip first goes back to where it was. Pure logic, metres and radians.
import { shiftTip } from './cue-pose.js';

const DEG = Math.PI / 180;
export const STEP = 0.001 / 0.2; // tangent of the slope one step adds: 1 mm at the ordinary bridge length
const FELT = 0.0003; // m: less than this is no change of height
const LEAP = 8 * DEG; // the slope may jump this far where one kind of bridge ends and the next begins
const HUNT = 3 * DEG;

/**
 * One step of the bridge, up (`dir` 1) or down (-1).
 * @param now { b, raise, free, home }: tip offset (units of R); slope asked for; whether the tip was left to the game;
 *   `home`: { b, free } where the tip belongs while it is down with the bridge, or held off centre in place of the game, else null
 * @param table { lie(b, raise) -> { elev, height, kind }: how cue and hand come to lie; a: side offset of the tip;
 *   low: the `raise` that stands for "as flat as it goes"; top: steepest }
 * @returns the same four, and `end`: null, 'high', 'low' (no further) or 'slip' (the tip would slip off the ball)
 */
export function moveBridge(now, dir, { lie, a = 0, low = 0, top = 85 * DEG }) {
  const { b, raise, home } = now;
  const stay = (end) => ({ ...now, end });
  // The game puts a tip that is left to it lower on the ball for a steeper cue. So a tip it has put off centre is held
  // for as long as the cue is tilted, and let go again when the cue lies flat.
  const held = now.free && b !== 0 ? { b, free: true } : home?.free && home.b === b ? home : null;
  const tilt = (r) => (held && r > low ? { b, raise: r, free: false, home: held, end: null } : { b, raise: r, free: now.free || !!held, home: null, end: null });
  const flattest = raise <= low;
  if (dir > 0 && home && flattest && b < home.b) {
    const next = shiftTip(b, 1, a).b;
    return next < home.b - 1e-9 ? { ...now, b: next, free: false, end: null } : { b: home.b, raise, free: home.free, home: null, end: null };
  }
  const here = lie(b, raise);
  const slope = Math.tan(here.elev);
  if (dir > 0) {
    for (let n = 1; ; n++) {
      const r = Math.atan(slope + n * STEP);
      if (r > top || r > here.elev + LEAP) return stay('high');
      const there = lie(b, r);
      if (here.kind && here.kind !== 'free' && (!there.kind || there.kind === 'free')) return stay('high'); // off the table is no bridge
      if (there.height > here.height + FELT) return tilt(r);
    }
  }
  const flat = lie(b, low);
  if (here.elev > flat.elev + 0.02 * DEG) {
    let flatter = null; // steep cues are held nearer to the ball, so flatter is not always lower
    for (let n = 1; ; n++) {
      const r = Math.atan(slope - n * STEP);
      if (r <= flat.elev + 0.01 * DEG) return tilt(flatter ?? low);
      if (flatter !== null && r < here.elev - HUNT) return tilt(flatter);
      const there = lie(b, r);
      if (there.elev > here.elev - 0.05 * DEG) continue; // the hand holds it up
      if (there.height < here.height - FELT) return tilt(r);
      flatter ??= r;
    }
  }
  const next = shiftTip(b, -1, a);
  if (next.end) return stay('slip');
  const there = lie(next.b, low);
  if ((flat.kind && !there.kind) || there.kind === 'free' || there.height > flat.height - FELT) return stay('low'); // only the tip would move, not the bridge
  return { b: next.b, raise: low, free: false, home: home ?? { b, free: now.free }, end: null };
}

/** As many steps as it takes to bring the bridge to `height` (m), or as near as it goes. */
export function moveBridgeTo(now, height, table) {
  const seen = new Map();
  const lie = (b, raise) => {
    const key = `${b} ${raise}`;
    if (!seen.has(key)) seen.set(key, table.lie(b, raise));
    return seen.get(key);
  };
  let at = { ...now, end: null };
  const dir = Math.sign(height - lie(at.b, at.raise).height);
  for (let n = 0; n < 400 && dir; n++) {
    if ((height - lie(at.b, at.raise).height) * dir < 0.0005) break;
    at = moveBridge(at, dir, { ...table, lie });
    if (at.end) break;
  }
  return at;
}
