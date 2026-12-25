// Hold to load the power, let go to shoot: up to full, back down to nothing, and up again for as long as it is held.
// No DOM and no clock of its own: the caller passes event timestamps (ms), so the frame rate cannot change a shot.
const RISE = 1500; // ms from nothing to full, and from full back to nothing
export const MIN_CHARGE = 0.03; // let go below this and nothing is played

export function createCharge() {
  let start = null;
  /** Power now, 0 to 1. */
  const powerAt = (t) => {
    if (start === null) return 0;
    const k = (Math.max(t - start, 0) / RISE) % 2;
    return k <= 1 ? k : 2 - k;
  };
  return {
    get held() { return start !== null; },
    powerAt,
    /** Key repeat and a second finger press again while held: the first press counts. */
    press(t) { if (start === null) start = t; },
    /** Let go: the power to shoot with, or null when there is nothing to shoot. */
    release(t) {
      const power = powerAt(t);
      const held = start !== null;
      start = null;
      return held && power >= MIN_CHARGE ? power : null;
    },
    cancel() { start = null; },
  };
}
