import test from 'node:test';
import assert from 'node:assert/strict';
import { createStroke, powerFromSpeed, STROKE_PRESETS } from '../js/player/stroke.js';
import { shotSpeed } from '../js/scenario.js';

const formula = (pxPerS, { top = 7, inputTop = 3000 } = {}) => Math.min(top, Math.max(0.4, top * (pxPerS / inputTop) ** 0.85));
const near = (got, want, tol, msg = '') => assert.ok(Math.abs(got / want - 1) <= tol, `${msg} got ${got}, want ${want} ±${tol * 100}%`);

/** Play a hand path pos(ms) (px, + = forward) sampled at `hz`; returns every strike. */
function play(stroke, pos, ms, hz, { side = () => 0, round = false, phase = 0 } = {}) {
  const q = (v) => (round ? Math.round(v) : v);
  const strikes = [];
  stroke.grip(0);
  let x = q(pos(0));
  let y = q(side(0));
  for (let t = phase || 1000 / hz; t <= ms; t += 1000 / hz) {
    const nx = q(pos(t));
    const ny = q(side(t));
    const r = stroke.move(t, nx - x, ny - y);
    if (r.strike) strikes.push(r.speed);
    x = nx;
    y = ny;
  }
  return strikes;
}

/** Back `px` in 400 ms, hold, then an even push at `v` px/s. */
const evenPush = (v, px = 160, hold = 0) => (t) => (t < 400 ? (-px * t) / 400 : t < 400 + hold ? -px : -px + (v * (t - 400 - hold)) / 1000);

test('AC8: an even push gives the speed of the formula at 60, 125 and 1000 Hz', () => {
  for (const v of [250, 600, 1200, 2000, 2900]) {
    for (const hz of [60, 125, 1000]) {
      for (const phase of [0, 0.3, 0.7]) {
        const s = play(createStroke({ top: 7 }), evenPush(v), 1400, hz, { phase: (phase * 1000) / hz });
        assert.equal(s.length, 1, `${v} px/s at ${hz} Hz`);
        near(s[0], formula(v), 0.02, `${v} px/s at ${hz} Hz, phase ${phase}:`);
      }
    }
  }
});

test('AC8: whole-pixel deltas, a pause at the back and the break speed stay within 2%', () => {
  for (const v of [600, 1500, 2700]) {
    for (const hz of [60, 1000]) {
      const s = play(createStroke({ top: 10.5 }), evenPush(v, 200, 300), 1600, hz, { round: true });
      assert.equal(s.length, 1);
      near(s[0], formula(v, { top: 10.5 }), 0.02, `${v} px/s at ${hz} Hz:`);
    }
  }
});

test('an accelerating push reads nearly the same at 60 and 1000 Hz', () => {
  const pos = (t) => (t < 400 ? (-200 * t) / 400 : -200 + 0.5 * 0.012 * (t - 400) ** 2);
  const fine = play(createStroke({ top: 7 }), pos, 800, 1000)[0];
  for (const phase of [2, 6, 10, 14]) near(play(createStroke({ top: 7 }), pos, 800, 60, { phase })[0], fine, 0.04, `phase ${phase}:`);
});

test('a flick too fast for four samples at 60 Hz still counts', () => {
  const s = createStroke({ top: 7 });
  s.grip(0);
  for (let i = 1; i <= 10; i++) s.move(i * 16.7, -12);
  s.move(184, 45);
  assert.equal(s.phase, 'gripped');
  s.move(200.7, 45);
  const r = s.move(217.4, 45);
  assert.equal(r.strike, true);
  near(r.speed, formula(45 / 0.0167), 0.02);
});

test('speed is clamped to [0.4, top]', () => {
  assert.deepEqual(play(createStroke({ top: 5.5 }), evenPush(9000), 900, 1000), [5.5]);
  assert.deepEqual(play(createStroke({ top: 7 }), evenPush(20, 40), 4000, 60), [0.4]);
});

test('a twitch of a fast mouse next to the ball is a soft shot, not a hard one', () => {
  const s = createStroke({ top: 7 });
  s.grip(0);
  for (let t = 1; t <= 100; t++) s.move(t, -1);
  for (let t = 101; t <= 196; t++) s.move(t, 1); // short of the ball: the dead zone took 3 px
  assert.ok(s.pull > 0);
  s.move(900, 0.5);
  const r = s.move(901, 1);
  assert.equal(r.strike, true);
  assert.ok(r.speed < 0.6, `speed ${r.speed}`);
});

test('AC9: pushing short, letting go and stopping never strike', () => {
  const s = createStroke({ top: 7 });
  const strikes = play(s, (t) => (t < 300 ? (-120 * t) / 300 : -120 + 100 * Math.min((t - 300) / 100, 1)), 900, 125);
  assert.deepEqual(strikes, []);
  assert.ok(s.pull > 0 && s.armed);
  s.release(901);
  assert.deepEqual([s.phase, s.pull, s.armed], ['idle', 0, false]);
  assert.deepEqual(s.move(902, 500), { strike: false });
  assert.equal(s.pull, 0);
});

test('practice strokes: only the push through strikes, and only once', () => {
  const s = createStroke({ top: 7 });
  const pos = (t) => (t < 250 ? (-100 * t) / 250 : -60 - 40 * Math.cos((2 * Math.PI * (t - 250)) / 500)); // short by 20 px
  assert.deepEqual(play(s, pos, 1500, 125), []);
  assert.equal(s.armed, true);
  let n = 0;
  for (let i = 1; i <= 20; i++) if (s.move(1500 + i * 8, 10).strike) n++;
  assert.equal(n, 1);
  assert.equal(s.phase, 'struck');
});

test('a push without a real backstroke is not a shot; arriving at the ball disarms', () => {
  const s = createStroke({ top: 7 });
  s.grip(0);
  s.move(10, -20);
  assert.equal(s.move(20, 60).strike, false);
  assert.equal(s.pull, 0);
  s.move(30, -23); // 17 before + 23 now would arm it if the count were not started afresh
  assert.equal(s.armed, false);
  s.move(40, -1);
  assert.equal(s.armed, true);
});

test('pull is never negative before contact, and over-pulling leaves no backlog', () => {
  const s = createStroke({ top: 7 });
  s.grip(0);
  s.move(10, 200);
  assert.equal(s.pull, 0);
  s.move(20, -50);
  assert.ok(s.pull > 0, 'the earlier push must not have to be undone');
  s.move(30, -5000);
  assert.ok(Math.abs(s.pull - 0.3) < 1e-12);
  s.move(40, 10);
  assert.ok(Math.abs(s.pull - (0.3 - 10 * STROKE_PRESETS.mouse.metresPerPx)) < 1e-12);
});

test('the dead zone swallows a trembling hand once per grip', () => {
  const s = createStroke({ top: 7 });
  s.grip(0);
  for (let i = 1; i < 20; i++) s.move(i, i % 2 ? -2 : 2);
  assert.equal(s.pull, 0);
  s.move(21, -5);
  assert.ok(s.pull > 0 && s.pull <= 5 * STROKE_PRESETS.mouse.metresPerPx);
});

test('mostly sideways travel is not a stroke', () => {
  const pos = evenPush(800);
  assert.deepEqual(play(createStroke({ top: 7 }), pos, 1000, 125, { side: (t) => Math.max(0, t - 400) * 1.2 }), []);
  assert.equal(play(createStroke({ top: 7 }), pos, 1000, 125, { side: (t) => Math.max(0, t - 400) * 0.3 }).length, 1);
});

test('bad clocks: equal, backwards and missing timestamps never give NaN or a second strike', () => {
  for (const clock of [() => 5, (i) => 100 - i, () => NaN, (i) => Math.floor(i / 7) * 7]) {
    const s = createStroke({ top: 7 });
    s.grip(0);
    const got = [];
    for (let i = 0; i < 40; i++) got.push(s.move(clock(i), i < 20 ? -8 : 10));
    const strikes = got.filter((r) => r.strike);
    assert.equal(strikes.length, 1);
    assert.ok(strikes[0].speed >= 0.4 && strikes[0].speed <= 7);
  }
  const s = createStroke({ top: 7 });
  s.grip(0);
  s.move(1, NaN, undefined);
  assert.equal(s.pull, 0);
});

test('coalesced batches give the same answer as single samples', () => {
  const one = play(createStroke({ top: 7 }), evenPush(1500), 900, 1000)[0];
  // The same hand, but every other timestamp doubled up as a coarse clock would report it.
  const s = createStroke({ top: 7 });
  const pos = evenPush(1500);
  s.grip(0);
  let hit = null;
  for (let t = 1; t <= 900 && !hit; t++) {
    const r = s.move(2 * Math.ceil(t / 2), pos(t) - pos(t - 1));
    if (r.strike) hit = r;
  }
  near(hit.speed, one, 0.03);
});

test('a small tremor against the push does not cut the measurement short', () => {
  const s = createStroke({ top: 7 });
  s.grip(0);
  for (let t = 1; t <= 150; t++) s.move(t, -1);
  let hit = null;
  for (let t = 151; !hit && t < 400; t++) {
    const r = s.move(t, t % 10 === 0 ? -1 : 2);
    if (r.strike) hit = r;
  }
  near(hit.speed, formula(1700), 0.02);
});

test('a bridge shorter than the arming travel can still shoot', () => {
  const s = createStroke({ top: 7, maxPull: 0.02 });
  s.grip(0);
  s.move(10, -200);
  assert.equal(s.armed, true);
  assert.equal(s.move(30, 50).strike, true);
});

test('gripping again after a shot starts a new stroke', () => {
  const s = createStroke({ top: 7 });
  play(s, evenPush(1500), 900, 125);
  assert.equal(s.phase, 'struck');
  assert.deepEqual(s.move(950, 100), { strike: false });
  s.release(960);
  assert.equal(s.phase, 'idle');
  assert.equal(play(s, evenPush(1500), 900, 125).length, 1);
});

test('AC10: powerFromSpeed undoes shotSpeed on all three scales', () => {
  for (const [jump, brk] of [[false, false], [true, false], [false, true]]) {
    for (let p = 1; p <= 100; p++) assert.equal(powerFromSpeed(shotSpeed(p, jump, brk), jump, brk), p);
  }
  assert.equal(powerFromSpeed(0), 1);
  assert.equal(powerFromSpeed(99), 100);
  assert.equal(powerFromSpeed(NaN), 1);
});
