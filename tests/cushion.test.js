import test from 'node:test';
import assert from 'node:assert/strict';
import { R, TABLE, createBall, strike, simulate, stepWorld } from '../js/physics.js';

const DEG = Math.PI / 180;

/** Roll a ball into the +x cushion and return its state right after the bounce. */
function bounce({ angle = 45, v = 2, wz = 0, roll = true, y = 0.1 }) {
  const c = createBall(0, 1.2, y);
  c.vx = v * Math.cos(angle * DEG);
  c.vy = v * Math.sin(angle * DEG);
  if (roll) { c.wy = c.vx / R; c.wx = -c.vy / R; }
  c.wz = (wz * v) / R;
  const dt = 1 / 480;
  for (let i = 0; i < 480; i++) {
    const ev = [];
    stepWorld([c], dt, ev, i * dt);
    if (ev.some((e) => e.type === 'cushion')) return c;
  }
  throw new Error('no cushion contact');
}

test('cushion never adds translational energy and loses speed like a real rail', () => {
  for (const wz of [-0.6, 0, 0.6]) {
    for (const angle of [10, 30, 60, 85]) {
      const c = bounce({ angle, wz });
      const ratio = Math.hypot(c.vx, c.vy) / 2;
      assert.ok(ratio < 1 && ratio > 0.55, `angle ${angle} wz ${wz} speed ratio ${ratio}`);
    }
  }
});

test('mirror symmetry: flipping side and y flips the rebound', () => {
  const a = bounce({ angle: 40, wz: 0.4, y: 0.1 });
  const b = bounce({ angle: -40, wz: -0.4, y: -0.1 });
  assert.ok(Math.abs(a.vx - b.vx) < 1e-6 && Math.abs(a.vy + b.vy) < 1e-6);
  assert.ok(Math.abs(a.wz + b.wz) < 1e-6);
});

test('a ball rolling straight into the rail leaves with no sideways slip (no curve)', () => {
  const c = bounce({ angle: 0.01 });
  const ux = c.vx - R * c.wy;
  const uy = c.vy + R * c.wx;
  assert.ok(Math.abs(c.vy) < 0.01);
  assert.ok(Math.abs(uy) < 0.02, `lateral slip ${uy}`);
  assert.ok(Math.abs(ux) > 0); // normal slip remains (backspin relative to motion)
});

test('running english opens the rebound, reverse english closes it', () => {
  const run = bounce({ wz: 0.5 });
  const rev = bounce({ wz: -0.5 });
  const angleOf = (c) => Math.atan2(c.vy, -c.vx) / DEG; // rebound angle from the rail normal's perpendicular
  assert.ok(angleOf(run) < angleOf(rev), `running ${angleOf(run)} vs reverse ${angleOf(rev)}`);
});

test('between two parallel rails the slip a bounce leaves, which is what bends the path, gets smaller each time', () => {
  // Not the bend per metre: that grows as the ball slows down.
  let tried = 0;
  for (const y of [-0.4, -0.1, 0.2]) for (const deg of [60, 66, 72, 78]) for (const a of [-0.4, 0, 0.4]) {
    const c = createBall(0, -0.9, y);
    strike(c, deg * DEG, 3, a, 0);
    const slip = [];
    const events = [];
    for (let i = 0; i < 480 * 8 && slip.length < 3; i++) {
      stepWorld([c], 1 / 480, events, i / 480);
      const rails = events.filter((e) => e.type === 'cushion');
      if (rails.some((e) => Math.abs(e.y) < TABLE.hy - 0.05) || !c.active) break; // an end rail or a pocket
      if (rails.length > slip.length) slip.push(Math.hypot(c.vx - R * c.wy, c.vy + R * c.wx));
    }
    for (let k = 1; k < slip.length; k++) { tried++; assert.ok(slip[k] < slip[k - 1], `${deg} deg from ${y}, side ${a}: ${slip.map((v) => v.toFixed(2))}`); }
  }
  assert.ok(tried >= 20, `${tried} pairs of bounces`);
});
