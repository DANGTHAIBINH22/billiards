// The engine against closed-form results, published ranges and conservation laws (T-010).
import test from 'node:test';
import assert from 'node:assert/strict';
import { G, PARAMS, R, TABLE, cloneBalls, createBall, isMoving, simulate, stepWorld, strike } from '../js/physics.js';

const DEG = Math.PI / 180;
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got} instead of ${want}`);
const slip = (b) => [b.vx - R * b.wy, b.vy + R * b.wx];
const energy = (balls) => balls.reduce((s, b) => (b.active
  ? s + 0.5 * (b.vx ** 2 + b.vy ** 2 + b.vz ** 2) + 0.2 * R * R * (b.wx ** 2 + b.wy ** 2 + b.wz ** 2) + G * b.z : s), 0);
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

function run(balls, seconds, dt = 1 / 480, events = [], until = () => false) {
  let t = 0;
  for (let i = 0; i < Math.round(seconds / dt) && !until(); i++) { stepWorld(balls, dt, events, t); t += dt; }
  return t;
}
const rolling = (b) => b.z === 0 && b.vz === 0 && Math.hypot(...slip(b)) < 1e-3;

// ---------- AC13: what was right stays right ----------
test('AC13 a struck ball slides, then rolls at 5/7 of its speed after 12 v^2 / (49 mu g)', () => {
  const b = createBall(0, -1.2, 0);
  strike(b, 0, 2, 0, 0);
  run([b], 2, 1 / 4800, [], () => rolling(b));
  near(b.vx, 10 / 7, 0.002, 'speed');
  near(b.x + 1.2, (12 * 4) / (49 * PARAMS.muSlide * G), 0.002, 'distance');
});

test('AC13 a rolling ball stops after v^2 / (2 mu g)', () => {
  const b = createBall(0, -1.2, 0);
  b.vx = 0.6;
  b.wy = b.vx / R;
  run([b], 20, 1 / 480, [], () => !isMoving([b]));
  near(b.x + 1.2, 0.36 / (2 * PARAMS.muRoll * G), 0.001, 'distance');
});

function cut(deg, roll) {
  const s = Math.sin(deg * DEG) * 2 * R;
  const cue = createBall(0, -Math.sqrt(4 * R * R - s * s) - 0.0005, -s);
  cue.vx = 1.5;
  if (roll) cue.wy = 1.5 / R;
  return [cue, createBall(1, 0, 0)];
}

test('AC13 a rolling cue ball is turned by atan(sin cos / (sin^2 + 2/5)), a stunned one leaves at 90 degrees', () => {
  for (const deg of [15, 30, 45, 60]) {
    const a = deg * DEG;
    const [cue, obj] = cut(deg, true);
    run([cue, obj], 2, 1 / 2000, [], () => obj.vx > 0 && rolling(cue));
    near(Math.abs(Math.atan2(cue.vy, cue.vx)) / DEG, Math.atan2(Math.sin(a) * Math.cos(a), Math.sin(a) ** 2 + 0.4) / DEG, 0.6, `rolling, cut ${deg}`);

    const [c, o] = cut(deg, false);
    const ev = [];
    run([c, o], 0.1, 1 / 4800, ev, () => ev.length > 0);
    const after = ev[0].after;
    const apart = Math.abs(Math.atan2(after.ay, after.ax) - Math.atan2(after.by, after.bx)) / DEG;
    assert.ok(apart > 78 && apart < 91, `stun, cut ${deg}: ${apart}`); // a little under 90: not perfectly elastic, and thrown
  }
});

test('AC13 constants lie in the published ranges', () => { // drdavepoolinfo.com, pool physics property constants
  for (const [key, lo, hi] of [['muSlide', 0.15, 0.4], ['muRoll', 0.005, 0.015], ['spinDecay', 5, 15], ['eBall', 0.92, 0.98], ['eLand', 0.5, 0.7]]) {
    assert.ok(PARAMS[key] >= lo && PARAMS[key] <= hi, `${key} = ${PARAMS[key]}`);
  }
  for (const v of [1, 2, 4]) {
    const b = createBall(0, 1.2, 0.3);
    b.vx = v;
    b.wy = v / R;
    const ev = [];
    run([b], 1, 1 / 4800, ev, () => ev.length > 0);
    const e = -b.vx / ev[0].speed;
    assert.ok(e >= 0.6 && e <= 0.9, `cushion returns ${e} of ${v} m/s`);
  }
});

function crowd(rnd, n = 8) {
  const balls = [];
  while (balls.length < n) {
    const x = (rnd() - 0.5) * 2.3;
    const y = (rnd() - 0.5) * 1.1;
    if (balls.every((b) => Math.hypot(b.x - x, b.y - y) > 2.2 * R)) balls.push(createBall(balls.length, x, y));
  }
  return balls;
}

test('AC13 random tables: energy never grows, balls never overlap or leak, left and right are alike', () => {
  const rnd = seeded(1);
  for (let k = 0; k < 40; k++) {
    const start = crowd(rnd);
    const shot = { angle: rnd() * 2 * Math.PI, v: 0.5 + rnd() * 8, a: (rnd() - 0.5) * 0.9, b: (rnd() - 0.5) * 0.9, elev: k % 2 ? rnd() * 45 * DEG : 0 };
    const play = (mirror) => {
      const balls = cloneBalls(start);
      if (mirror) for (const b of balls) b.y = -b.y;
      strike(balls[0], mirror ? -shot.angle : shot.angle, shot.v, mirror ? -shot.a : shot.a, shot.b, shot.elev);
      let e = energy(balls);
      for (let i = 0; i < 1200; i++) {
        stepWorld(balls, 1 / 480, null, i / 480);
        const now = energy(balls);
        assert.ok(now <= e * (1 + 1e-6) + 1e-9, `table ${k}, step ${i}: energy ${e} -> ${now}`);
        e = now;
        for (const b of balls) {
          if (!b.active) continue;
          assert.ok(Number.isFinite(b.x + b.y + b.z + b.vx + b.vy + b.vz + b.wx + b.wy + b.wz));
          assert.ok(b.z > 0 || (Math.abs(b.x) < TABLE.hx + 0.13 && Math.abs(b.y) < TABLE.hy + 0.13), `ball ${b.id} left the table`);
          for (const c of balls) if (c.id > b.id && c.active) assert.ok(Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z) > 2 * R - 2e-4, `table ${k}: ${b.id} in ${c.id}`);
        }
      }
      return balls;
    };
    const one = play(false);
    const two = play(true);
    one.forEach((b, i) => {
      assert.equal(b.active, two[i].active);
      if (b.active) assert.ok(Math.hypot(b.x - two[i].x, b.y + two[i].y) < 1e-4, `table ${k}: ball ${i} is not mirrored`);
    });
  }
});

// ---------- AC9: elevated cue ----------
const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];

/** Direction of the blow, and where it lands on the ball (m, from the centre). Squirt turns it away from the side hit. */
function blow({ angle, a, b, elev }) {
  const cue = [Math.cos(angle) * Math.cos(elev), Math.sin(angle) * Math.cos(elev), -Math.sin(elev)];
  const right = [Math.sin(angle), -Math.cos(angle), 0];
  const up = cross(right, cue);
  // Alciatore, TP A-31
  const squirt = (2.5 * a * Math.sqrt(1 - a * a - b * b)) / (1 + PARAMS.ballMass / PARAMS.endMass + 2.5 * (1 - a * a));
  const push = cue.map((c, i) => c - squirt * right[i]);
  const size = Math.hypot(...push);
  const arm = cue.map((c, i) => R * (a * right[i] + b * up[i] - Math.sqrt(1 - a * a - b * b) * c));
  return { push: push.map((p) => p / size), arm };
}

/** Rolling velocity a ball ends up with: friction with the cloth, in whatever portions, takes 2/7 of the slip. */
function finalVelocity({ angle, v, a, b, elev }) {
  const { push, arm } = blow({ angle, a, b, elev });
  const w = cross(arm, push).map((c) => (2.5 * v * c) / (R * R));
  const vx = v * push[0];
  const vy = v * push[1];
  return [vx - (2 / 7) * (vx - R * w[1]), vy - (2 / 7) * (vy + R * w[0])];
}

test('AC9 elevated cue: the ball ends up rolling the way the full spin vector says, within 1 %', () => {
  for (let elev = 0; elev <= 60; elev += 10) for (const a of [-0.4, -0.1, 0, 0.1, 0.4]) for (const b of [-0.3, 0, 0.3]) {
    const shot = { angle: 0.3, v: 1.2, a, b, elev: elev * DEG };
    const ball = createBall(0, -0.6, -0.2);
    strike(ball, shot.angle, shot.v, a, b, shot.elev);
    run([ball], 1.5, 1 / 4800, [], () => rolling(ball));
    const [vx, vy] = finalVelocity(shot);
    assert.ok(Math.hypot(ball.vx - vx, ball.vy - vy) < 0.01 * shot.v, `${elev} deg, a ${a}, b ${b}: ${ball.vx}, ${ball.vy} instead of ${vx}, ${vy}`);
  }
});

test('AC9 it curves towards the side that was struck, more with a steeper cue, and not at all without side spin', () => {
  const turn = (elev, a) => {
    const b = createBall(0, -1, 0);
    strike(b, 0, 2, a, 0, elev * DEG);
    const from = Math.atan2(b.vy, b.vx);
    run([b], 1, 1 / 960, [], () => rolling(b));
    return (Math.atan2(b.vy, b.vx) - from) / DEG;
  };
  let last = 0;
  for (const elev of [5, 10, 20, 40]) {
    const right = turn(elev, 0.4); // + a = right of aim = -y
    assert.ok(right < last - 0.5, `${elev} deg: ${right}`);
    near(turn(elev, -0.4), -right, 1e-6, 'left is the mirror image');
    near(turn(elev, 0), 0, 1e-9, 'no side spin');
    last = right;
  }
});

// ---------- AC10: landing ----------
test('AC10 a landing ball: cloth friction acts, momentum and spin change together, energy falls', () => {
  for (const vz of [0.3, 0.8, 2]) for (const [wx, wy] of [[0, 0], [0, 60], [40, -80], [-30, 100]]) {
    const b = createBall(0, 0, 0);
    Object.assign(b, { z: 0.0005, vz: -vz, vx: 1.5, vy: 0.2, wx, wy, wz: 10 });
    const before = { ...b };
    const ev = [];
    run([b], 0.02, 1 / 4800, ev, () => ev.length > 0);
    const [ux, uy] = [before.vx - R * before.wy, before.vy + R * before.wx];
    const u = Math.hypot(ux, uy);
    const vIn = ev[0].vz;
    const e = Math.max(b.vz, 0) / vIn;
    const push = Math.min(PARAMS.muSlide * (1 + e) * vIn, (2 / 7) * u);
    // up to a hundredth of a second of ordinary sliding may follow within the step
    near(b.vx, before.vx - (push * ux) / u, 0.003, `vx after landing at ${vz}`);
    near(b.vy, before.vy - (push * uy) / u, 0.003, 'vy');
    near(b.wy - before.wy, ((2.5 / R) * push * ux) / u, 0.3, 'spin');
    assert.ok(energy([b]) < energy([before]));
  }
});

test('AC10 bounces return 0.5 to 0.7 of the speed and die out', () => {
  const b = createBall(0, 0, 0);
  b.z = 0.1;
  const ev = [];
  run([b], 3, 1 / 480, ev);
  const hits = ev.filter((e) => e.type === 'land').map((e) => e.vz);
  near(hits[0], Math.sqrt(2 * G * 0.1), 0.005, 'impact speed');
  assert.ok(hits.length >= 3);
  for (let i = 1; i < hits.length; i++) assert.ok(hits[i] / hits[i - 1] >= 0.49 && hits[i] / hits[i - 1] <= 0.71, `bounce ${i}`);
  assert.equal(b.z, 0);
  assert.equal(b.vz, 0);
});

// ---------- AC11: a flying ball meets another ----------
test('AC11 in the air: friction acts, momentum is kept, energy does not grow', () => {
  for (const wz of [0, 80]) {
    const A = createBall(0, -0.0575, 0.01);
    const B = createBall(1, 0, 0);
    Object.assign(A, { z: 0.2, vx: 2, wz });
    B.z = 0.21;
    const before = energy([A, B]);
    const ev = [];
    run([A, B], 0.02, 1 / 4800, ev, () => ev.length > 0);
    assert.equal(ev[0].type, 'ball');
    assert.equal(ev[0].air, true);
    near(A.vx + B.vx, 2, 1e-6, 'momentum x');
    near(A.vy + B.vy, 0, 1e-6, 'momentum y');
    assert.ok(energy([A, B]) <= before + 1e-9);
    assert.ok(Math.abs(B.wx) + Math.abs(B.wy) + Math.abs(B.wz) > 1, 'the struck ball picks up spin');
  }
});

test('AC11 side spin throws a ball struck from the air, as it does on the cloth', () => {
  const thrown = (z) => {
    const A = createBall(0, -2 * R - 0.001, 0);
    const B = createBall(1, 0, 0);
    Object.assign(A, { z, vx: 2, wz: 60 });
    B.z = z;
    const ev = [];
    run([A, B], 0.02, 1 / 4800, ev, () => ev.length > 0);
    return Math.atan2(ev[0].after.by, ev[0].after.bx) / DEG;
  };
  assert.ok(Math.abs(thrown(0)) > 0.5);
  near(thrown(0.2), thrown(0), 0.1, 'throw');
});

// ---------- AC12: the step size does not matter ----------
test('AC12 one ball hit, one cushion or one jump: 1/480 s and 1/7680 s end within 1 mm', () => {
  const rnd = seeded(7);
  const shots = [];
  for (let k = 0; k < 12; k++) { // one hit
    const deg = (rnd() - 0.5) * 100;
    const s = Math.sin(deg * DEG) * 2 * R;
    shots.push({ name: `hit ${deg.toFixed(0)}`, balls: [[-0.4, 0], [0, s]], shot: [0, 0.9 + rnd(), (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, 0] });
  }
  for (let k = 0; k < 12; k++) shots.push({ name: `cushion ${k}`, balls: [[-0.5 + rnd() * 0.2, 0]], shot: [1 + rnd() * 0.9, 1 + rnd(), (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 0.8, 0] });
  for (let k = 0; k < 6; k++) shots.push({ name: `jump ${k}`, balls: [[-1, 0]], shot: [0.05, 1.5 + rnd(), 0.2, 0, (20 + 30 * rnd()) * DEG] });
  for (const { name, balls, shot } of shots) {
    const [coarse, fine] = [480, 7680].map((n) => {
      const list = balls.map(([x, y], i) => createBall(i, x, y));
      strike(list[0], ...shot);
      run(list, 3, 1 / n);
      return list;
    });
    coarse.forEach((b, i) => {
      assert.equal(b.active, fine[i].active, name);
      if (!b.active) return; // potted: it stays where the pocket caught it, which is not a resting place
      const off = Math.hypot(b.x - fine[i].x, b.y - fine[i].y) * 1000;
      assert.ok(off <= 1, `${name}: ball ${i} is ${off.toFixed(2)} mm off`);
    });
  }
});

test('AC14 prediction and live play are the same calculation', () => {
  const rnd = seeded(3);
  for (let k = 0; k < 200; k++) {
    const start = crowd(rnd, 5);
    const shot = [rnd() * 6.28, 0.5 + 6 * rnd(), (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7, k % 3 ? 0.05 + 0.3 * rnd() : 0];
    const live = cloneBalls(start);
    strike(live[0], ...shot);
    let t = 0;
    for (let i = 0; i < 480; i++) { stepWorld(live, 1 / 480, [], t); t += 1 / 480; }
    const told = cloneBalls(start);
    strike(told[0], ...shot);
    const { final, duration } = simulate(told, { tMax: 1 - 1e-9 });
    if (duration > 0.999) assert.deepEqual(final.map((b) => [b.x, b.y, b.z, b.active]), live.map((b) => [b.x, b.y, b.z, b.active]));
  }
});

test('every shot comes to rest, whatever the distance and the slope of the cue', () => {
  // A ball struck in the air could be left on the cloth with a downward speed that nothing ever took away.
  const speeds = [1.6, 2.4, 4, 5.8, 6.8];
  let n = 0;
  for (let cm = 2; cm <= 50; cm += 0.7) for (const v of speeds) for (const elev of [2, 5.6]) {
    const list = [createBall(0, -0.5, 0), createBall(1, -0.5 + 2 * R + cm / 100, 0)];
    strike(list[0], 0, v, 0, 0, elev * DEG);
    run(list, 40, 1 / 480, [], () => !isMoving(list));
    assert.ok(!isMoving(list), `${cm.toFixed(1)} cm, ${v} m/s, ${elev} deg: ${JSON.stringify(list.map((b) => [b.z, b.vz]))}`);
    n++;
  }
  assert.ok(n > 600);
});

test('T-012 AC8 squirt: a ball hit on the right leaves to the left, 2.5 degrees for the 0.453 R that was measured', () => {
  for (const angle of [0, 1, -2.5]) for (const a of [0.453, -0.453]) {
    const b = createBall(0);
    strike(b, angle, 2, a, 0, 0);
    const right = [Math.sin(angle), -Math.cos(angle)];
    const drift = b.vx * right[0] + b.vy * right[1]; // + = to the right of the aim
    assert.equal(Math.sign(drift), -Math.sign(a));
    near(Math.abs(Math.asin(drift / 2)) / DEG, 2.5, 0.08, 'degrees');
  }
});

test('a low ball that skims over a pocket mouth is caught by the pocket, not lost', () => {
  const b = Object.assign(createBall(1, TABLE.hx - 0.06, TABLE.hy - 0.06), { z: 0.0115, vx: 5, vy: 5, vz: 0.1 });
  const events = [];
  run([b], 0.5, 1 / 480, events);
  assert.equal(b.active, false);
  assert.equal(events.at(-1).type, 'pocket');
});
