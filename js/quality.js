// Quality tiers and the frame-time monitor that suggests moving between them. Pure logic: no DOM, no Three.

/**
 * pixelRatio: cap for renderer.setPixelRatio; shadowMap: texels per side of the lamp shadow map;
 * areaLight: long rectangular lamp instead of a point-like spot; analyticShadow: soft ball and cue shadows computed
 * in the shader (off = the shadow map does it); ballReflection: 0 lamp only, 1 lamp + cloth + cushions,
 * 2 also the other balls and their shadows; clothDetail: 0 plain, 1 weave, 2 weave relief + fuzz.
 */
export const TIERS = {
  low: { pixelRatio: 1, shadowMap: 1024, areaLight: false, analyticShadow: false, ballReflection: 0, clothDetail: 0 },
  medium: { pixelRatio: 1.5, shadowMap: 1024, areaLight: true, analyticShadow: true, ballReflection: 1, clothDetail: 1 },
  high: { pixelRatio: 1.75, shadowMap: 2048, areaLight: true, analyticShadow: true, ballReflection: 2, clothDetail: 2 },
};
export const TIER_ORDER = ['low', 'medium', 'high'];

/** First guess before any frame has been measured. Unknown values (undefined) never raise the tier. */
export function pickInitialTier({ coarsePointer = false, cores = 4, memory = 4, width = 1280 } = {}) {
  if (cores <= 2 || memory <= 2) return 'low';
  if (coarsePointer) return width <= 480 && (cores < 6 || memory < 4) ? 'low' : 'medium';
  return cores >= 8 && memory >= 8 ? 'high' : 'medium';
}

/** The tier `step` places away, clamped to the ends. */
export function stepTier(tier, step) {
  const i = TIER_ORDER.indexOf(tier) + step;
  return TIER_ORDER[Math.max(0, Math.min(TIER_ORDER.length - 1, i))];
}

/** Shares of a tier's resolution. Fewer pixels cost no new shaders, so nobody sees the change happen. */
export const SHARPNESS = [0.7, 0.85, 1];

/**
 * What the frame monitor's -1 or +1 leads to from `now` ({ tier, sharp }): the resolution gives way first, and only when
 * that is not enough does the picture get plainer, which has to compile shaders and is felt.
 */
export function adjust(now, step) {
  const i = SHARPNESS.indexOf(now.sharp) + step;
  if (SHARPNESS[i] !== undefined) return { tier: now.tier, sharp: SHARPNESS[i] };
  const tier = stepTier(now.tier, step);
  if (tier === now.tier) return now;
  return { tier, sharp: step < 0 ? 0.85 : SHARPNESS[0] };
}

const LEARNED_KEY = 'bida.quality.v1';
/** What this device turned out to manage last time, or null. */
export function loadLearned(storage) {
  try {
    const q = JSON.parse(storage?.getItem(LEARNED_KEY));
    return TIER_ORDER.includes(q?.tier) && SHARPNESS.includes(q?.sharp) ? { tier: q.tier, sharp: q.sharp } : null;
  } catch { return null; }
}
export function saveLearned(q, storage) {
  try { storage?.setItem(LEARNED_KEY, JSON.stringify(q)); } catch { /* it will be found out again */ }
}

const p95 = (list) => [...list].sort((a, b) => a - b)[Math.ceil(list.length * 0.95) - 1];

/**
 * sample(ms) takes the time between two frames and returns -1 (go down a tier), +1 (go up) or 0.
 * Going down needs `slowWindows` bad windows in a row. Going up needs many good ones, and each time a raise is
 * followed by another drop the wait doubles, so a machine between two tiers settles on the lower one.
 */
export function createFrameMonitor({ window = 90, slowMs = 24, fastMs = 17.5, slowWindows = 2, fastWindows = 10, ignoreMs = 250 } = {}) {
  let times = [];
  let slow = 0;
  let fast = 0;
  let wait = fastWindows;
  let raised = false;
  let settle = 0;

  const restart = () => { times = []; slow = 0; fast = 0; settle = window; };

  return {
    /** Call after changing the tier by hand. */
    reset() { restart(); wait = fastWindows; raised = false; },
    sample(ms) {
      if (!(ms > 0) || ms > ignoreMs) return 0; // tab was hidden, or a one-off stall
      if (settle > 0) { settle -= 1; return 0; } // shaders recompile right after a change
      times.push(ms);
      if (times.length < window) return 0;
      const p = p95(times);
      times = [];
      if (p > slowMs) { slow += 1; fast = 0; } else if (p <= fastMs) { fast += 1; slow = 0; } else { slow = 0; fast = 0; }
      if (slow >= slowWindows) {
        if (raised) wait *= 2;
        raised = false;
        restart();
        return -1;
      }
      if (fast >= wait) {
        raised = true;
        restart();
        return 1;
      }
      return 0;
    },
  };
}
