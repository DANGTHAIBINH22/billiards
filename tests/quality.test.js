import test from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, TIER_ORDER, pickInitialTier, stepTier, createFrameMonitor, SHARPNESS, adjust, loadLearned, saveLearned } from '../js/quality.js';

/** Feed `n` frames and collect the non-zero suggestions. */
const feed = (m, ms, n) => Array.from({ length: n }, (_, i) => m.sample(typeof ms === 'function' ? ms(i) : ms)).filter(Boolean);

test('tiers never get heavier going down', () => {
  assert.deepEqual(Object.keys(TIERS), TIER_ORDER);
  for (let i = 1; i < TIER_ORDER.length; i++) {
    for (const key of Object.keys(TIERS.low)) assert.ok(Number(TIERS[TIER_ORDER[i - 1]][key]) <= Number(TIERS[TIER_ORDER[i]][key]), key);
  }
});

test('initial tier follows the device', () => {
  assert.equal(pickInitialTier({ coarsePointer: false, cores: 8, memory: 8, width: 1440 }), 'high');
  assert.equal(pickInitialTier({ coarsePointer: false, cores: 4, memory: 8, width: 1440 }), 'medium');
  assert.equal(pickInitialTier({ coarsePointer: true, cores: 8, memory: 8, width: 390 }), 'medium');
  assert.equal(pickInitialTier({ coarsePointer: true, cores: 4, memory: 4, width: 375 }), 'low');
  assert.equal(pickInitialTier({ coarsePointer: false, cores: 2, memory: 8, width: 1440 }), 'low');
  assert.equal(pickInitialTier(), 'medium'); // nothing known
  assert.equal(pickInitialTier({ coarsePointer: true, cores: undefined, memory: undefined, width: 375 }), 'low');
});

test('stepTier clamps at both ends', () => {
  assert.equal(stepTier('high', -1), 'medium');
  assert.equal(stepTier('low', -1), 'low');
  assert.equal(stepTier('high', 1), 'high');
});

test('steady 60 Hz on a new monitor never asks for less', () => {
  assert.ok(feed(createFrameMonitor(), 16.7, 5000).every((s) => s === 1));
});

test('a short stall is not sustained trouble', () => {
  const m = createFrameMonitor();
  assert.deepEqual(feed(m, 16.7, 90), []);
  assert.deepEqual(feed(m, 40, 90), []); // one bad window
  assert.deepEqual(feed(m, 16.7, 90), []);
  assert.deepEqual(feed(m, 40, 90), []);
});

test('sustained slow frames step down once, then wait for the new tier to settle', () => {
  const m = createFrameMonitor();
  assert.deepEqual(feed(m, 33, 180), [-1]);
  assert.deepEqual(feed(m, 33, 90 + 179), []);
  assert.deepEqual(feed(m, 33, 1), [-1]);
});

test('p95 decides: 4 % slow frames pass, 10 % do not', () => {
  assert.ok(!feed(createFrameMonitor(), (i) => (i % 25 === 0 ? 40 : 16), 720).includes(-1));
  assert.ok(feed(createFrameMonitor(), (i) => (i % 10 === 0 ? 40 : 16), 720).includes(-1));
});

test('hidden tab and nonsense samples are ignored', () => {
  assert.deepEqual(feed(createFrameMonitor(), 1000, 1000), []);
  assert.deepEqual(feed(createFrameMonitor(), NaN, 1000), []);
});

test('hysteresis: each raise that fails doubles the wait for the next one', () => {
  const m = createFrameMonitor();
  const framesToRaise = () => { let n = 0; while (m.sample(16) !== 1) n += 1; return n; };
  const first = framesToRaise();
  while (m.sample(33) !== -1);
  const second = framesToRaise();
  while (m.sample(33) !== -1);
  const third = framesToRaise();
  assert.ok(second > 1.7 * first, `${first} -> ${second}`);
  assert.ok(third > 1.7 * second, `${second} -> ${third}`);
});

test('the resolution gives way before the picture gets plainer, and comes back the same way', () => {
  let q = { tier: 'high', sharp: 1 };
  const down = [];
  for (let i = 0; i < 9; i++) { q = adjust(q, -1); down.push(`${q.tier} ${q.sharp}`); }
  assert.deepEqual(down.slice(0, 3), ['high 0.85', 'high 0.7', 'medium 0.85']);
  assert.equal(down.at(-1), `low ${SHARPNESS[0]}`);
  for (let i = 0; i < 12; i++) q = adjust(q, 1);
  assert.deepEqual(q, { tier: 'high', sharp: 1 });
});

test('what the device managed is remembered, and nonsense in the store is ignored', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(loadLearned(storage), null);
  saveLearned({ tier: 'medium', sharp: 0.85 }, storage);
  assert.deepEqual(loadLearned(storage), { tier: 'medium', sharp: 0.85 });
  for (const bad of ['{', 'null', '{"tier":"ultra","sharp":1}', '{"tier":"low","sharp":3}']) {
    store.set([...store.keys()][0], bad);
    assert.equal(loadLearned(storage), null, bad);
  }
  assert.equal(loadLearned(null), null);
  assert.doesNotThrow(() => saveLearned({ tier: 'low', sharp: 1 }, null));
});
