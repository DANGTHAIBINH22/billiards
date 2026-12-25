// Masse: a playing cue raised steeply (T-011). Reference: Alciatore, TP A.19 (Coriolis' result) and Billiards Digest 11/2005.
import test from 'node:test';
import assert from 'node:assert/strict';
import { G, PARAMS, R, createBall, stepWorld, strike } from '../js/physics.js';
import { masseAim, predict } from '../js/aim.js';
import { shotSpeed, validateScenario, scenarioFromState, shotToState } from '../js/scenario.js';

const DEG = Math.PI / 180;
const MPH = 0.44704;

/** Coriolis: the ball ends up rolling along the line from its base to where the cue's axis meets the cloth. */
function coriolis(angle, a, b, elev) {
  const [ca, sa, ce, se] = [Math.cos(angle), Math.sin(angle), Math.cos(elev), Math.sin(elev)];
  const back = Math.sqrt(1 - a * a - b * b);
  const x = a * sa + b * se * ca - back * ce * ca;
  const y = -a * ca + b * se * sa - back * ce * sa;
  const down = (1 + b * ce + back * se) / se;
  return Math.atan2(y + ce * sa * down, x + ce * ca * down);
}

/** Play it alone on an endless cloth until it rolls. */
function roll(angle, v, a, b, elev, light) {
  const c = createBall(0);
  strike(c, angle, v, a, b, elev, light);
  let hop = 0;
  let t = 0;
  let side = 0;
  const far = 40; // the engine has cushions: keep the ball near the middle by playing in slices
  let ox = 0;
  let oy = 0;
  for (; t < far; t += 1 / 480) {
    stepWorld([c], 1 / 480, [], t);
    hop = Math.max(hop, c.z);
    ox += c.x; oy += c.y; c.x = 0; c.y = 0;
    side = Math.max(side, Math.abs(Math.cos(angle) * oy - Math.sin(angle) * ox));
    if (c.z === 0 && c.vz === 0 && Math.hypot(c.vx - R * c.wy, c.vy + R * c.wx) < 1e-6) break;
  }
  return { dir: Math.atan2(c.vy, c.vx), speed: Math.hypot(c.vx, c.vy), hop, x: ox, y: oy, side, t };
}
const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d));

function withoutSquirt(fn) {
  const keep = PARAMS.endMass;
  PARAMS.endMass = 1e-9;
  try { fn(); } finally { PARAMS.endMass = keep; }
}

test('AC1 the final direction is the one Coriolis found, at every slope, tip contact and speed', () => {
  withoutSquirt(() => {
    let n = 0;
    for (const elev of [45, 55, 65, 75, 85]) for (const a of [-0.45, -0.25, 0.1, 0.3]) for (const b of [-0.3, -0.1, 0.1, 0.35]) for (const v of [1, 3, 5.5]) {
      if (Math.hypot(a, b) > 0.5) continue;
      const got = roll(0.7, v, a, b, elev * DEG);
      if (got.speed < 0.05 * v) continue; // aimed at its own base the ball hardly leaves: no direction to speak of
      const off = Math.abs(wrap(got.dir - coriolis(0.7, a, b, elev * DEG))) / DEG;
      assert.ok(off < 0.5, `${elev} deg, a ${a}, b ${b}, ${v} m/s: ${off.toFixed(2)} deg off`);
      n++;
    }
    assert.ok(n > 180, `${n} shots`);
  });
});

test('AC1 with squirt the ball comes up a little short of it, as on a real table', () => {
  for (const elev of [45, 60, 75]) for (const a of [-0.4, 0.4]) {
    const want = wrap(coriolis(0, a, 0, elev * DEG));
    const got = wrap(roll(0, 3, a, 0, elev * DEG).dir);
    assert.ok(Math.abs(got) < Math.abs(want) && Math.abs(want) - Math.abs(got) < 7 * DEG, `${elev} deg, side ${a}: ${got / DEG} for ${want / DEG}`);
  }
});

test('AC2 the shots plotted in TP A.19 stay on the cloth', () => {
  for (const elev of [70, 75, 80, 85]) for (const mph of [6, 9, 12]) {
    const r = roll(0, mph * MPH, 0.25, -0.25, elev * DEG);
    assert.ok(r.hop < 0.01, `${elev} deg, ${mph} mph: hops ${(r.hop * 1000).toFixed(0)} mm`);
  }
});

/** Where TP A.19 has the ball start to roll: it slides from the start, the cloth takes nothing during the hit. */
function plotted(v, a, b, elev) {
  const slip = [-2.5 * v * a * Math.sin(elev), v * Math.cos(elev) + 2.5 * v * b]; // right, forward (b below centre)
  const c = Math.hypot(...slip);
  const mg = PARAMS.muSlide * G;
  const t = (2 * c) / (7 * mg);
  return { right: (-0.5 * mg * t * t * slip[0]) / c, forward: v * Math.cos(elev) * t - (0.5 * mg * t * t * slip[1]) / c };
}

test('AC2 the curve is tighter than plotted there: TP A.19 leaves out what the cloth rubs off while the ball is driven into it', () => {
  withoutSquirt(() => {
    for (const elev of [70, 75, 80]) for (const mph of [6, 9, 12]) {
      const want = plotted(mph * MPH, 0.25, 0.25, elev * DEG);
      const got = roll(0, mph * MPH, 0.25, -0.25, elev * DEG);
      const size = Math.hypot(got.x, got.y) / Math.hypot(want.right, want.forward);
      assert.ok(size > 0.25 && size < 1, `${elev} deg, ${mph} mph: ${size.toFixed(2)} of the plotted size`);
    }
  });
});

test('AC3 a faster ball swings wider and ends up going the same way', () => {
  for (const elev of [50, 65, 80]) {
    const shots = [1.5, 2.5, 3.5, 5].map((v) => roll(0, v, 0.4, -0.1, elev * DEG));
    for (let i = 1; i < shots.length; i++) {
      assert.ok(shots[i].side > shots[i - 1].side * 1.5, `${elev} deg`);
      assert.ok(Math.abs(wrap(shots[i].dir - shots[0].dir)) < 0.5 * DEG, `${elev} deg`);
    }
  }
});

test('AC4 flat cues and the jump cue play as before: the tip is out of the way', () => {
  for (const elev of [0, 5, 13, 22, 35]) for (const v of [1, 4, 7]) {
    const [heavy, light] = [false, true].map((l) => { const c = createBall(0); strike(c, 0.3, v, 0.2, -0.1, elev * DEG, l); return c; });
    assert.deepEqual(heavy, light, `${elev} deg, ${v} m/s`);
    assert.equal(shotSpeed(50, false, false, elev * DEG), shotSpeed(50));
  }
  const c = createBall(0);
  strike(c, 0, 5, 0, 0, 55 * DEG, true);
  assert.ok(c.vz > 1.9, 'a jump cue still jumps at 55 degrees');
});

test('BR5 the bounce fades out between 37 and 48 degrees, without a step', () => {
  let last = null;
  for (let elev = 30; elev <= 60; elev += 0.25) {
    const c = createBall(0);
    strike(c, 0, 4, 0, 0, elev * DEG);
    if (last !== null) assert.ok(Math.abs(c.vz - last) < 0.06, `${elev} deg: ${last} to ${c.vz}`);
    if (elev >= 48.5) assert.equal(c.vz, 0);
    last = c.vz;
  }
});

test('BR6 the steeper the cue, the less power there is to give it', () => {
  assert.equal(shotSpeed(100, false, false, 60 * DEG), 5.5);
  assert.equal(shotSpeed(100, false, true, 80 * DEG), 5.5);
  let last = Infinity;
  for (let e = 0; e <= 85; e += 5) { const v = shotSpeed(100, false, false, e * DEG); assert.ok(v <= last); last = v; }
});

test('AC7 a ball that blocks the straight way can be gone round', () => {
  const shots = [
    { blocker: [0.28, -0.03], target: [0.62, -0.1] },
    { blocker: [0.25, -0.01], target: [0.55, 0.06] },
    { blocker: [0.2, 0.0], target: [0.45, 0.0] },
  ];
  for (const { blocker, target } of shots) {
    const balls = [createBall(0, -0.3, 0), createBall(1, blocker[0] - 0.3, blocker[1]), createBall(2, target[0] - 0.3, target[1])];
    const straight = predict(balls, { angle: Math.atan2(target[1], target[0]), speed: 2, a: 0, b: 0, elev: 0.04 }, 6);
    assert.equal(straight.info.object.id, 1, 'the way is blocked');
    let found = null;
    for (const elev of [50, 60, 70]) for (let off = 17; off <= 50 && !found; off += 3) for (let speed = 2; speed <= 4; speed += 0.5) {
      const { info } = predict(balls, { angle: off * DEG, speed, a: 0.42, b: -0.25, elev: elev * DEG }, 2);
      if (info.hit && info.object.id === 2 && info.cushionsBeforeHit === 0) { found = { elev, off, speed }; break; }
    }
    assert.ok(found, `no masse reaches ${target}`);
  }
});

test('the raised cue travels in a share link; old links still mean the jump cue', () => {
  const balls = [createBall(0, 0, 0)];
  const shot = { angle: 0, power: 40, a: 0.3, b: 0 };
  const sc = scenarioFromState(balls, shot, false, 0.6, false, 70 * DEG);
  assert.equal(sc.shot.raise, 70);
  assert.equal(sc.shot.elev, 0);
  const st = shotToState(validateScenario(JSON.parse(JSON.stringify(sc))).shot);
  assert.equal(st.jump, false);
  assert.ok(Math.abs(st.raise - 70 * DEG) < 1e-9);
  const old = validateScenario({ v: 1, balls: [{ id: 0, x: 0, y: 0 }], shot: { angle: 0, elev: 40 } }).shot;
  assert.equal('raise' in old, false);
  assert.equal(shotToState(old).jump, true);
  const wild = validateScenario({ v: 1, balls: [{ id: 0, x: 0, y: 0 }], shot: { angle: 0, raise: 1e9 } }).shot;
  assert.equal(wild.raise, 85);
});

test('AC6 the line drawn for the player is the way the predicted ball rolls, and starts out through the aim point', () => {
  let n = 0;
  for (const elev of [35, 45, 55, 65, 75, 85]) for (const a of [-0.45, -0.2, 0.25, 0.4]) for (const b of [-0.3, 0, 0.2]) for (const speed of [1, 2]) {
    if (Math.hypot(a, b) > 0.5) continue;
    const shot = { angle: 0.4, speed, a, b, elev: elev * DEG, jump: false };
    const aim = masseAim({ x: 0.1, y: 0 }, shot);
    if (aim.speed < 0.1 * speed) continue;
    const { sim } = predict([createBall(0, 0.1, 0)], shot, 6);
    const rail = sim.events.find((e) => e.type === 'cushion')?.t ?? Infinity;
    const slides = (2 * 3.5 * speed) / (7 * PARAMS.muSlide * G); // s, longer than any of these shots takes to stop sliding
    const path = sim.paths[0].filter((p) => p[2] > Math.min(slides, 0.6) && p[2] < rail - 0.02);
    if (path.length < 6) continue; // still curving when it met a cushion
    const [p, q] = [path[0], path[5]];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.004) continue; // as good as stopped
    const c = Math.atan2(q[1] - p[1], q[0] - p[0]);
    assert.ok(Math.abs(wrap(c - aim.direction)) < 3 * DEG, `${elev} deg, a ${a}, b ${b}, ${speed} m/s: ${(wrap(c - aim.direction) / DEG).toFixed(1)}`);
    if (elev >= 45) {
      const toPoint = Math.atan2(aim.point.y, aim.point.x - 0.1);
      assert.ok(Math.abs(wrap(toPoint - aim.direction)) < 7 * DEG, `aim point ${elev} deg, a ${a}, b ${b}: ${(wrap(toPoint - aim.direction) / DEG).toFixed(1)}`);
    }
    n++;
  }
  assert.ok(n > 60, `${n} shots`);
});
