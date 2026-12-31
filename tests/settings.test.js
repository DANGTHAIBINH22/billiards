import test from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS_KEY, DEFAULT_SETTINGS, CHOICES, RANGES, eyeIsStandard, hasOldEye, loadSettings, saveSettings, normalizeSettings } from '../js/player/settings.js';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
}

test('defaults when nothing is stored', () => {
  for (const s of [fakeStorage(), null]) {
    const got = loadSettings(s);
    assert.deepEqual(got, { ...DEFAULT_SETTINGS });
    assert.deepEqual([got.assist, got.bridge, got.glove, got.hand], ['aim', 'open', true, 'right']);
  }
  const one = loadSettings(null);
  one.assist = 'real';
  assert.equal(loadSettings(null).assist, 'aim', 'callers get their own copy');
});

test('AC5: a choice is remembered', () => {
  const s = fakeStorage();
  const mine = { ...DEFAULT_SETTINGS, bridge: 'closed', assist: 'real', glove: false, hand: 'left', skin: 'dark', fov: 45, sensitivity: 1.4, volume: 0, muted: true, quality: 'low' };
  assert.equal(saveSettings(mine, s), true);
  assert.deepEqual(Object.keys(s.data), [SETTINGS_KEY]);
  assert.deepEqual(loadSettings(s), mine);
});

test('corrupt or foreign data reads as the defaults', () => {
  for (const raw of ['not json', '[]', 'null', '5', '"x"', '{"v":2,"assist":"real"}', '{"assist":"real"}']) {
    assert.deepEqual(loadSettings(fakeStorage({ [SETTINGS_KEY]: raw })), { ...DEFAULT_SETTINGS }, raw);
  }
});

test('one bad field does not cost the others', () => {
  const got = normalizeSettings({ assist: 'cheat', bridge: 'closed', glove: 'yes', hand: 1, fov: '40', sensitivity: NaN, volume: 7, muted: 0, quality: 'ultra', extra: 1 });
  assert.deepEqual(got, { ...DEFAULT_SETTINGS, bridge: 'closed', volume: 1 });
  assert.equal(normalizeSettings({ fov: 5 }).fov, RANGES.fov[0]);
});

test('every offered choice and range end is accepted, and the defaults are valid', () => {
  for (const [key, values] of Object.entries(CHOICES)) for (const v of values) assert.equal(normalizeSettings({ [key]: v })[key], v);
  for (const [key, ends] of Object.entries(RANGES)) for (const v of ends) assert.equal(normalizeSettings({ [key]: v })[key], v);
  assert.deepEqual(normalizeSettings(DEFAULT_SETTINGS), { ...DEFAULT_SETTINGS });
});

test('blocked or full storage never throws', () => {
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  assert.deepEqual(loadSettings(bad), { ...DEFAULT_SETTINGS });
  assert.equal(saveSettings(DEFAULT_SETTINGS, bad), false);
  assert.equal(saveSettings(DEFAULT_SETTINGS, null), false);
});

test('T-010: crouch and what the space bar does are kept, and old saved settings get the defaults', () => {
  const s = fakeStorage();
  saveSettings({ ...DEFAULT_SETTINGS, crouch: 0.1, space: 'hold', ghost: true }, s);
  const got = loadSettings(s);
  assert.deepEqual([got.crouch, got.space, got.ghost], [0.1, 'hold', true]);
  const old = loadSettings(fakeStorage({ [SETTINGS_KEY]: '{"v":1,"bridge":"closed","skin":"dark"}' }));
  assert.deepEqual([old.bridge, old.skin, old.crouch, old.space, old.ghost], ['closed', 'dark', DEFAULT_SETTINGS.crouch, 'preset', false]);
  assert.deepEqual([normalizeSettings({ crouch: -3 }).crouch, normalizeSettings({ space: 'x' }).space], [0, 'preset']);
});

test('T-011: the lines on the cloth are drawn unless switched off', () => {
  assert.equal(DEFAULT_SETTINGS.marks, true);
  assert.equal(normalizeSettings({ marks: false }).marks, false);
  assert.equal(normalizeSettings({ marks: 'no' }).marks, true);
});

test('T-014: the distance from the ball when down is kept, within reach', () => {
  assert.equal(normalizeSettings({}).reach, DEFAULT_SETTINGS.reach);
  assert.deepEqual([normalizeSettings({ reach: 0.9 }).reach, normalizeSettings({ reach: 0 }).reach, normalizeSettings({ reach: 9 }).reach, normalizeSettings({ reach: 'x' }).reach], [0.9, 0.42, 1.3, 0.72]);
});

test('T-019: whoever played before the new standard eye gets it once, and keeps everything else', () => {
  const before = { v: 1, bridge: 'closed', cloth: 'green', fov: 45, crouch: 0.25, reach: 0.66 };
  const s = fakeStorage({ [SETTINGS_KEY]: JSON.stringify(before) });
  assert.equal(hasOldEye(s), true);
  const got = loadSettings(s);
  assert.deepEqual([got.crouch, got.reach, got.bridge, got.cloth, got.fov], [DEFAULT_SETTINGS.crouch, DEFAULT_SETTINGS.reach, 'closed', 'green', 45]);
  assert.equal(eyeIsStandard(got), true);
  // From here on what the player chooses stays, the old position included.
  got.reach = 0.66;
  saveSettings(got, s);
  assert.equal(hasOldEye(s), false);
  assert.equal(loadSettings(s).reach, 0.66);
  assert.equal(eyeIsStandard(loadSettings(s)), false);
});

test('T-019: a new player has the standard eye and nothing to be told', () => {
  for (const s of [fakeStorage(), null, fakeStorage({ [SETTINGS_KEY]: '{broken' })]) {
    assert.equal(hasOldEye(s), false);
    assert.equal(eyeIsStandard(loadSettings(s)), true);
  }
});
