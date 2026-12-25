// Cues, tips, chalk and miscues (T-012). Sources: docs/research/2026-12-25_co-dau-co-va-ban.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, isMoving, stepWorld, strike, cloneBalls } from '../js/physics.js';
import { CUES, DEFAULT_GEAR, SHAFTS, SPREAD, TIPS, TIP_SIZES, ballSpeed, chalkAfter, cueSpec, efficiency, gearFactor, gripLimit, miscued, slipChance, slips } from '../js/gear.js';
import { predict } from '../js/aim.js';
import { TIP_LIMIT, TIP_MAX, shotSpeed } from '../js/scenario.js';
import { STEP, createPlayback, createRecorder } from '../js/replay.js';
import { strayOf, strayed } from '../js/player/stroke.js';
import { DEFAULT_SETTINGS } from '../js/player/settings.js';

const DEG = Math.PI / 180;
const near = (v, want, tol, what) => assert.ok(Math.abs(v - want) <= tol, `${what}: ${v} instead of ${want}`);
const squirt = (spec, a) => { const b = createBall(0); strike(b, 0, 2, a, 0, 0, false, spec.endMass); return Math.atan2(b.vy, b.vx) / DEG; };
const every = (fn) => { for (const kind of CUES) for (const tip of Object.keys(TIPS)) for (const tipSize of Object.keys(TIP_SIZES)) for (const shaft of Object.keys(SHAFTS)) fn(kind, { tip, tipSize, shaft }); };

test('AC8 squirt at 0.453 R: 2.5 degrees with a wooden shaft, about 1.9 with a low-deflection one', () => {
  const mid = { ...DEFAULT_GEAR, tipSize: 'medium' };
  near(squirt(cueSpec('play', mid), 0.453), 2.5, 0.2, 'wood');
  near(squirt(cueSpec('play', { ...mid, shaft: 'low' }), 0.453), 1.9, 0.2, 'low');
  near(squirt(cueSpec('play', mid), -0.453), -2.5, 0.2, 'wood, other side');
});

test('AC8 a hit at half a radius sends the ball off with 68 % of the speed of a centre hit', () => {
  const s = cueSpec();
  near(efficiency(s, 0.5) / efficiency(s, 0), 0.68, 0.02, 'share');
  assert.equal(gearFactor('play', DEFAULT_GEAR), 1, 'the power scale is that of the standard cue');
  near(ballSpeed(60, 'play', DEFAULT_GEAR, 0), shotSpeed(60, false, false, 0), 1e-12, 'speed');
});

test('AC8 a thicker tip squirts more, a break cue most of all and is 5 to 10 % faster', () => {
  const at = (tipSize) => squirt(cueSpec('play', { ...DEFAULT_GEAR, tipSize }), 0.4);
  assert.ok(at('small') < at('medium') && at('medium') < at('large'));
  assert.ok(squirt(cueSpec('break'), 0.4) > at('large') + 0.5);
  near(gearFactor('break', DEFAULT_GEAR), 1.075, 0.025, 'break cue');
});

test('AC9 a soft tip gives no more spin for the speed than a hard one, and only a little less speed', () => {
  const ratio = (tip) => { const b = createBall(0); strike(b, 0, ballSpeed(50, 'play', { ...DEFAULT_GEAR, tip }, 0.4), 0.4, 0, 0, false, cueSpec('play', { ...DEFAULT_GEAR, tip }).endMass); return b.wz / Math.hypot(b.vx, b.vy); };
  near(ratio('soft'), ratio('hard'), 1e-9, 'spin over speed');
  const gain = gearFactor('play', { ...DEFAULT_GEAR, tip: 'hard' }) / gearFactor('play', { ...DEFAULT_GEAR, tip: 'soft' });
  assert.ok(gain > 1.01 && gain < 1.04, `hard over soft ${gain}`);
});

test('AC10 half a radius never slips with fresh chalk, 0.58 always does, and eight wide hits use the chalk up', () => {
  const s = cueSpec();
  for (const luck of [0, 0.5, 1]) {
    assert.equal(slips(TIP_LIMIT, gripLimit(s), luck), false);
    assert.equal(slips(0.58, gripLimit(s), luck), true);
    assert.equal(slips(TIP_MAX, gripLimit(s), luck), true);
  }
  let chalk = 1;
  let shots = 0;
  while (slipChance(TIP_LIMIT, gripLimit(s, chalk)) === 0) { chalk = chalkAfter(chalk, 0.5); shots++; }
  assert.ok(shots >= 5 && shots <= 15, `first risk after ${shots} shots`);
  let plain = 1;
  for (let i = 0; i < 40; i++) plain = chalkAfter(plain, 0);
  assert.equal(slipChance(0.2, gripLimit(s, plain)), 0, 'hits near the centre hold for a long time');
  assert.equal(slipChance(0.2, gripLimit(s, 0)), 0);
  assert.ok(gripLimit(cueSpec('break')) < gripLimit(s), 'phenolic holds less');
  for (const kind of ['break', 'jump']) assert.equal(slips(TIP_LIMIT, gripLimit(cueSpec(kind)), 0), false, kind);
});

test('AC10 the chance shown is the share of lucks that slip', () => {
  for (const off of [0.5, 0.53, 0.54, 0.548, 0.6]) {
    let n = 0;
    for (let i = 0; i < 1000; i++) n += slips(off, 0.54, (i + 0.5) / 1000);
    near(n / 1000, slipChance(off, 0.54), 0.002, `at ${off}, spread ${SPREAD}`);
  }
});

/** How the ball leaves: degrees off the aim (left is positive), speed, spin per speed. */
const leaves = (shot) => {
  const ball = createBall(0);
  strike(ball, shot.angle, shot.speed, shot.a, shot.b, shot.elev, shot.jump, shot.endMass);
  for (const v of Object.values(ball)) if (typeof v === 'number') assert.ok(Number.isFinite(v));
  const speed = Math.hypot(ball.vx, ball.vy);
  return { turn: Math.atan2(ball.vy, ball.vx) / DEG, speed, spin: Math.hypot(ball.wx, ball.wy, ball.wz) / speed };
};
const meant = (kind, a, b = 0) => ({ angle: 0, speed: ballSpeed(50, kind, DEFAULT_GEAR, Math.hypot(a, b)), a, b, elev: 0, jump: kind === 'jump', endMass: cueSpec(kind).endMass });

test('AC10 a miscue starts where the clean hit ends: right at the limit both send the ball off alike', () => {
  for (const kind of CUES) for (const chalk of [1, 0.4]) {
    const limit = gripLimit(cueSpec(kind), chalk);
    const clean = leaves(meant(kind, limit));
    const slip = leaves(miscued(meant(kind, limit), limit, 0, cueSpec(kind).mass));
    near(slip.turn, clean.turn, 0.1, `${kind} direction`);
    near(slip.speed / clean.speed, 1, 0.02, `${kind} speed`);
    near(slip.spin / clean.spin, 1, 0.02, `${kind} spin`);
  }
});

test('AC10 the further out the tip slips and the worse it slides, the more the ball is turned away and slowed down', () => {
  for (const kind of CUES) {
    const limit = gripLimit(cueSpec(kind));
    const go = (off, luck, side = 1) => leaves(miscued(meant(kind, side * off), limit, luck, cueSpec(kind).mass));
    const share = (off, luck) => go(off, luck).speed / meant(kind, off).speed;
    for (const luck of [0, 0.5, 1]) {
      assert.ok(go(0.6, luck).turn > go(0.56, luck).turn + 1);
      assert.ok(share(0.6, luck) < share(0.56, luck));
    }
    for (const off of [0.56, 0.6]) {
      assert.ok(go(off, 1).turn > go(off, 0).turn + 3 && share(off, 1) < share(off, 0));
      assert.ok(go(off, 1).turn < 20 && share(off, 1) > 0.3);
      assert.ok(go(off, 0.5).spin < leaves(meant(kind, limit)).spin, 'no more spin than the last hit that holds');
      near(go(off, 0.5, -1).turn, -go(off, 0.5).turn, 1e-9, 'both sides alike');
    }
  }
  for (const b of [0.58, -0.58]) near(leaves(miscued(meant('play', 0, b), 0.54, 0.5)).turn, 0, 1e-9, 'too high or too low: no sideways turn');
});

const play = (balls, shot) => {
  strike(balls[0], shot.angle, shot.speed, shot.a, shot.b, shot.elev, shot.jump, shot.endMass);
  for (let t = 0; t < 30 && isMoving(balls); t += STEP) stepWorld(balls, STEP, [], t);
  return balls;
};

test('AC11 the predicted path is the one the ball takes, for every cue, tip, thickness and shaft', () => {
  const table = [createBall(0, -0.5, 0.1), createBall(1, 0.4, 0.05), createBall(2, 0.8, -0.3)];
  every((kind, gear) => {
    const shot = { angle: -0.05, speed: ballSpeed(45, kind, gear, 0.4), a: 0.35, b: -0.2, elev: 0.05, jump: kind === 'jump', endMass: cueSpec(kind, gear).endMass };
    const { sim } = predict(cloneBalls(table), shot, 30);
    const live = play(cloneBalls(table), shot);
    const path = sim.paths[0].at(-1);
    if (live[0].active) assert.ok(Math.hypot(path[0] - live[0].x, path[1] - live[0].y) < 0.01, `${kind} ${JSON.stringify(gear)}: ${path} and ${live[0].x}, ${live[0].y}`);
  });
});

test('AC11 a replay shows the cue that was used, and the miscue that happened', () => {
  for (const shot of [
    { angle: 0.1, speed: 4, a: 0.45, b: 0, elev: 0, jump: false, endMass: cueSpec('break').endMass },
    miscued({ angle: 0.1, speed: 4, a: 0.56, b: 0, elev: 0, jump: false, endMass: cueSpec().endMass }, 0.54, 0.3),
  ]) {
    const balls = [createBall(0, -0.6, 0), createBall(1, 0.3, 0.05)];
    const recorder = createRecorder();
    recorder.begin({ balls, shot });
    play(balls, shot);
    recorder.end({ balls });
    const p = createPlayback(recorder.last());
    while (!p.done) p.step(1 / 60);
    for (const [i, b] of p.balls.entries()) {
      assert.equal(b.active, balls[i].active);
      if (b.active) assert.ok(Math.hypot(b.x - balls[i].x, b.y - balls[i].y) < 1e-9, `ball ${i} ends elsewhere`);
    }
  }
});

test('AC12 a stroke pushed sideways hits off the mark on that side, a straight one does not', () => {
  const shot = { angle: 0, speed: 3, a: 0, b: -0.2, elev: 0 };
  assert.deepEqual(strayed(shot, strayOf(0), TIP_MAX), shot);
  const right = strayed(shot, strayOf(0.1), TIP_MAX);
  const left = strayed(shot, strayOf(-0.1), TIP_MAX);
  assert.ok(right.a > 0 && right.angle < 0 && left.a < 0 && left.angle > 0);
  near(right.a, -left.a, 1e-12, 'both sides alike');
  near(right.a * 28.575, 3, 1e-9, 'mm');
  const wild = strayed({ ...shot, a: 0.55 }, strayOf(5), TIP_MAX);
  assert.ok(Math.hypot(wild.a, wild.b) < TIP_MAX + 1e-9, 'never past the edge');
});

test('the settings offer exactly what the gear knows', () => {
  for (const [key, value] of Object.entries(DEFAULT_GEAR)) assert.equal(DEFAULT_SETTINGS[key], value);
});
