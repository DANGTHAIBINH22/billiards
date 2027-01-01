// The player's own preferences for the first-person game, kept in this browser.
// Storage is injected so the logic runs in tests.
import { browserStorage } from '../site/progress.js';
import { DEFAULT_CROUCH, REACH } from './stance.js';
import { CLOTH_SPEEDS } from '../physics.js';
import { DEFAULT_GEAR, SHAFTS, TIPS, TIP_SIZES } from '../gear.js';
import { CLOTHS, DEFAULT_CLOTH, DEFAULT_TABLE, TABLES } from '../table-style.js';

export const SETTINGS_KEY = 'bida.play.v1';

export const CHOICES = {
  assist: ['real', 'aim', 'full'],
  bridge: ['open', 'closed'],
  hand: ['right', 'left'],
  space: ['preset', 'hold'],
  skin: ['light', 'tan', 'brown', 'dark'],
  quality: ['auto', 'low', 'medium', 'high'],
  table: Object.keys(TABLES),
  cloth: Object.keys(CLOTHS),
  tip: Object.keys(TIPS),
  tipSize: Object.keys(TIP_SIZES),
  shaft: Object.keys(SHAFTS),
  clothSpeed: Object.keys(CLOTH_SPEEDS),
};

/** The settings that say where the eye is when down on the shot. How wide the picture is does not change what overlaps what. */
export const EYE_KEYS = ['crouch', 'reach'];
const EYE_STANDARD = 3; // which standard position the stored eye belongs to; 3 = second round of T-019

// fov: vertical degrees when down on the shot. crouch: 0 = lowest. reach: m from the cue ball to the eye when down. sensitivity: 1 = the stroke preset's own inputTop.
export const RANGES = { fov: [28, 60], crouch: [0, 1], reach: [REACH.near, REACH.far], sensitivity: [0.4, 2.5], volume: [0, 1] };

export const DEFAULT_SETTINGS = Object.freeze({
  v: 1,
  assist: 'aim',
  bridge: 'open',
  glove: true,
  hand: 'right',
  skin: 'tan',
  eye: EYE_STANDARD,
  fov: 38,
  crouch: DEFAULT_CROUCH,
  reach: REACH.usual,
  ghost: false, // see-through cue ball when down, with assistance on
  space: 'preset', // what the space bar does: play the power on the slider, or load it while held
  sensitivity: 1,
  volume: 0.8,
  muted: false,
  quality: 'auto',
  table: DEFAULT_TABLE,
  cloth: DEFAULT_CLOTH,
  marks: true, // lines on the cloth
  details: false, // the whole table of numbers about the shot, not only its headline
  tip: DEFAULT_GEAR.tip,
  tipSize: DEFAULT_GEAR.tipSize,
  shaft: DEFAULT_GEAR.shaft,
  clothSpeed: 'medium',
  autoChalk: true,
  rivalFast: false, // the computer's turn at three times its pace
  handError: true, // with no assistance, a stroke pushed sideways hits the ball off the mark
});

/** A complete, valid settings object: wrong values fall back to the default, numbers out of range are clamped. */
export function normalizeSettings(raw) {
  const out = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, allowed] of Object.entries(CHOICES)) if (allowed.includes(raw[key])) out[key] = raw[key];
  for (const [key, [lo, hi]] of Object.entries(RANGES)) {
    if (typeof raw[key] === 'number' && Number.isFinite(raw[key])) out[key] = Math.max(lo, Math.min(hi, raw[key]));
  }
  for (const key of ['glove', 'muted', 'ghost', 'marks', 'autoChalk', 'handError', 'details', 'rivalFast']) if (typeof raw[key] === 'boolean') out[key] = raw[key];
  return out;
}

export function loadSettings(storage = browserStorage()) {
  if (!storage) return normalizeSettings(null);
  try {
    const raw = JSON.parse(storage.getItem(SETTINGS_KEY));
    const known = normalizeSettings(raw?.v === 1 ? raw : null);
    // Every setting is stored with the first one changed, so an old eye is there whether it was chosen or not: a new
    // standard position replaces it, once.
    if (raw?.eye !== EYE_STANDARD) for (const key of EYE_KEYS) known[key] = DEFAULT_SETTINGS[key];
    return known;
  } catch {
    return normalizeSettings(null);
  }
}

/** This browser still holds an eye from before the present standard position. Ask before the settings are saved. */
export function hasOldEye(storage = browserStorage()) {
  try {
    const raw = JSON.parse(storage.getItem(SETTINGS_KEY));
    return raw?.v === 1 && raw.eye !== EYE_STANDARD;
  } catch {
    return false;
  }
}

/** The eye is where a player has it unless told otherwise. */
export const eyeIsStandard = (settings) => EYE_KEYS.every((key) => Math.abs(settings[key] - DEFAULT_SETTINGS[key]) < 0.005);

/** Returns false when nothing could be stored; the choice then only lasts for this visit. */
export function saveSettings(settings, storage = browserStorage()) {
  if (!storage) return false;
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)));
    return true;
  } catch {
    return false;
  }
}
