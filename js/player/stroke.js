// Hand-driven stroke: turns pointer travel along the cue into tip travel and, at contact, into cue-ball speed.
// No DOM: the caller feeds timestamps (ms) and pixel deltas, coalesced pointer samples one by one.
import { R } from '../physics.js';
import { shotSpeed } from '../scenario.js';

const MIN_SPEED = shotSpeed(0); // m/s, the slowest shot the power slider knows
const FRAME = 1000 / 60; // ms, the coarsest ordinary pointer; no real stroke gets up to speed in less
const MIN_SAMPLES = 4;
const FLICK = 12; // px: a push this long is a real one, however short it lasted
const SLOPE_POINTS = 16;

// Pixels are CSS pixels. armPull and deadZone are hand travel (px); maxPull is tip travel (m).
export const STROKE_PRESETS = {
  mouse: { inputTop: 3000, metresPerPx: 0.3 / 240, maxPull: 0.3, armPull: 24, deadZone: 3 },
  touch: { inputTop: 1800, metresPerPx: 0.3 / 160, maxPull: 0.3, armPull: 20, deadZone: 6 },
};

const LAST_REACH = 0.03; // m of tip travel in which a crooked push shows at the ball: before that the bridge corrects it
const MAX_STRAY = 0.005; // m
/** How far (m, + = right) the tip has wandered off its line at contact, for a push this much sideways per unit forward. */
export const strayOf = (slope) => Math.max(-MAX_STRAY, Math.min(MAX_STRAY, slope * LAST_REACH));
const PIVOT = 0.25; // m from tip to bridge hand: the cue turns about it, so a tip gone right also points right
/** The shot a stray tip plays instead of the one aimed. */
export const strayed = (shot, stray, limit) => {
  const a = shot.a + stray / R;
  const m = Math.hypot(a, shot.b) / limit;
  return { ...shot, a: m > 1 ? a / m : a, b: m > 1 ? shot.b / m : shot.b, angle: shot.angle - stray / PIVOT };
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v) => (Number.isFinite(v) ? v : 0);

function medianGap(samples) {
  const gaps = [];
  for (let i = 1; i < samples.length; i++) if (samples[i].t > samples[i - 1].t) gaps.push(samples[i].t - samples[i - 1].t);
  return gaps.sort((a, b) => a - b)[gaps.length >> 1] ?? 0;
}

/** Samples since the hand last turned round or stood still, oldest first; the first is where the push started. */
function forwardRun(samples, jitter) {
  // A mouse that is held still sends nothing, so a long gap means "stopped", and the push started just before the next
  // sample. Without this a pause at the back of the stroke would count as slow travel and make every shot weak.
  const frame = Math.max(FRAME, medianGap(samples));
  let start = samples.length - 1;
  let first = null;
  for (let i = start - 1; i >= 0; i--) {
    const s = samples[i];
    if (s.x > samples[start].x + jitter) break; // the hand was coming back here
    // `<` and not `<=`: of equal positions the later one is where the push began.
    if (s.x < samples[start].x) start = i;
    const gap = samples[i + 1].t - s.t;
    if (gap > 3 * frame) {
      start = i;
      first = { ...s, t: samples[i + 1].t - frame };
      break;
    }
  }
  return [first ?? samples[start], ...samples.slice(start + 1)];
}

/** Position (forward x, sideways y) at time t on the straight-line path through the samples. */
function at(run, t) {
  let i = 1;
  while (i < run.length - 1 && run[i].t < t) i++;
  const a = run[i - 1];
  const b = run[i];
  const k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 1;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

/**
 * Hand velocity at contact in px/s: { forward, sideways } or null when there is nothing to measure.
 *
 * The least-squares line is fitted to the path resampled at even times, not to the raw samples. That makes the answer
 * independent of the pointer rate: a 60 Hz mouse has five samples in 80 ms, a 1000 Hz one has eighty, and coalesced
 * samples come in bunches. A push shorter than the window is measured over what there is of it:
 *  - two or more forward samples: only those (the step out of the turn is part backswing or pause, so it is left out);
 *  - one (the whole push inside a single 60 Hz step): the turning point is used as well;
 *  - less than one 60 Hz frame in all: travel over a whole frame, so that a 1 px twitch of a 1000 Hz mouse is not
 *    read as 1000 px/s, unless the hand clearly travelled. This can only underestimate.
 */
function handSpeed(samples, overshoot, windowMs, jitter) {
  let run = forwardRun(samples, jitter);
  if (run.length < 2) return null;
  if (run.length > 2) run = run.slice(1);
  const a = run[0];
  const z = run[run.length - 1];
  const span = z.t - a.t;
  if (span < FRAME && (run.length < MIN_SAMPLES || z.x - a.x < FLICK)) return { forward: ((z.x - a.x) / FRAME) * 1000, sideways: ((z.y - a.y) / FRAME) * 1000 };

  // Contact falls inside the last sample's step; what comes after it is not part of the stroke.
  const p = run[run.length - 2];
  const end = p.t + (z.t - p.t) * clamp(1 - overshoot / Math.max(z.x - p.x, 1e-9), 0, 1);
  const from = Math.max(a.t, Math.min(end - windowMs, end));
  const dur = end - from;
  if (dur <= 0) return { forward: ((z.x - a.x) / span) * 1000, sideways: ((z.y - a.y) / span) * 1000 };
  let sx = 0;
  let sy = 0;
  let tt = 0;
  for (let i = 0; i < SLOPE_POINTS; i++) {
    const u = i / (SLOPE_POINTS - 1) - 0.5;
    const q = at(run, from + (u + 0.5) * dur);
    sx += u * q.x;
    sy += u * q.y;
    tt += u * u;
  }
  return { forward: (sx / tt / dur) * 1000, sideways: (sy / tt / dur) * 1000 };
}

/**
 * One player's stroke.
 * grip(t) takes hold of the cue; move(t, dForward, dSideways) follows the hand, + = towards the cue ball; release(t)
 * lets go, which before contact cancels. move() returns { strike: true, speed (m/s), drift (m) } once, when the tip reaches the
 * ball after having been drawn back at least armPull; drawing back and stopping short may be repeated freely.
 * @param top cue-ball speed (m/s) at a hand speed of inputTop px/s
 */
export function createStroke({
  top,
  inputTop = STROKE_PRESETS.mouse.inputTop,
  exponent = 0.85,
  windowMs = 80,
  metresPerPx = STROKE_PRESETS.mouse.metresPerPx,
  maxPull = STROKE_PRESETS.mouse.maxPull,
  armPull = STROKE_PRESETS.mouse.armPull,
  deadZone = STROKE_PRESETS.mouse.deadZone,
}) {
  const maxPx = maxPull / metresPerPx;
  const armPx = Math.min(armPull, maxPx); // a short bridge must not make shooting impossible
  let phase = 'idle';
  let pullPx = 0; // kept in pixels: whole numbers, so "back 100, forward 100" is exactly at the ball again
  let drawnPx = 0; // furthest pull since the grip or the last arrival at the ball
  let slack = 0; // travel still inside the dead zone; null once the hand has left it
  let samples = [];

  function reset(next) {
    phase = next;
    pullPx = 0;
    drawnPx = 0;
    slack = 0;
    samples = [];
  }

  function record(tMs, dx, dy) {
    const last = samples[samples.length - 1];
    const t = Number.isFinite(tMs) ? Math.max(tMs, last.t) : last.t; // a clock that steps back counts as standing still
    const x = last.x + dx;
    const y = last.y + dy;
    const prev = samples[samples.length - 2];
    // Same instant, same direction: one sample. A turn within one instant is kept, or the backswing would hide it.
    if (t === last.t && prev && (last.x - prev.x) * dx >= 0) Object.assign(last, { x, y });
    else samples.push({ t, x, y });
    while (samples.length > 2 * MIN_SAMPLES && samples[1].t < t - 2 * windowMs) samples.shift();
  }

  /** The hand's travel minus the dead zone it has to leave first (once per grip). */
  function pastDeadZone(dx) {
    if (slack === null) return dx;
    slack += dx;
    if (Math.abs(slack) <= deadZone) return 0;
    const rest = slack - Math.sign(slack) * deadZone;
    slack = null;
    return rest;
  }

  return {
    get phase() { return phase; },
    /** Metres the tip is drawn back from the ball. */
    get pull() { return pullPx * metresPerPx; },
    /** True when pushing through now would be a shot. */
    get armed() { return phase === 'gripped' && drawnPx >= armPx; },

    grip(tMs) {
      reset('gripped');
      samples = [{ t: finite(tMs), x: 0, y: 0 }];
    },

    move(tMs, dForwardPx, dSidewaysPx = 0) {
      if (phase !== 'gripped') return { strike: false };
      const dx = finite(dForwardPx);
      record(tMs, dx, finite(dSidewaysPx));
      const want = pullPx - pastDeadZone(dx);
      // Clamped, not accumulated: after over-pulling, the first push forward moves the cue at once.
      pullPx = clamp(want, 0, maxPx);
      drawnPx = Math.max(drawnPx, pullPx);
      if (want > 0 || dx <= 0) return { strike: false };

      const armed = drawnPx >= armPx;
      drawnPx = 0;
      if (!armed) return { strike: false };
      const v = handSpeed(samples, -want, windowMs, deadZone);
      if (!v || v.forward <= 0 || Math.abs(v.sideways) > v.forward) return { strike: false };
      phase = 'struck';
      return { strike: true, speed: clamp(top * (v.forward / inputTop) ** exponent, MIN_SPEED, top), drift: strayOf(v.sideways / v.forward) };
    },

    /** Let go. Before contact this cancels: no strike, and the cue is back at its address point. */
    release() {
      reset('idle');
    },
  };
}

/** Power setting (1-100) whose shotSpeed is closest to `speed`; the way a hand stroke is reported to the player. */
export function powerFromSpeed(speed, jump = false, breakPower = false, elev = 0) {
  const lo = shotSpeed(0, jump, breakPower, elev);
  const hi = shotSpeed(100, jump, breakPower, elev);
  return clamp(Math.round((100 * (finite(speed) - lo)) / (hi - lo)), 1, 100);
}
