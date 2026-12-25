import test from 'node:test';
import assert from 'node:assert/strict';
import { R, TABLE, KNUCKLES, POCKETS, PARAMS, createBall, stepWorld, simulate } from '../js/physics.js';

const moving = (x, y, vx, vy) => Object.assign(createBall(0, x, y), { vx, vy, wx: -vy / R, wy: vx / R });
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) < tol, `${what}: ${got}, expected ${want}`);

test('a cushion event carries the speed into the cushion, not along it', () => {
  // 20 mm from the rail, rolling: it loses under 0.01 m/s before touching.
  const long = simulate([moving(0.4, TABLE.hy - R - 0.02, 1.5, 2)], { tMax: 0.2 }).events.find((e) => e.type === 'cushion');
  near(long.speed, 2, 0.02, 'long rail');
  const short = simulate([moving(-TABLE.hx + R + 0.02, 0, -3, 0.5)], { tMax: 0.2 }).events.find((e) => e.type === 'cushion');
  near(short.speed, 3, 0.02, 'short rail');
});

test('a jaw knuckle reports its speed along the line of contact', () => {
  const k = KNUCKLES.find((q) => q.x > 0 && q.x < 0.1 && q.y > 0);
  // Straight at the knuckle's tip from inside the table.
  const ev = simulate([moving(k.x, k.y - 0.08, 0, 2)], { tMax: 0.2 }).events.find((e) => e.type === 'cushion');
  near(ev.speed, 2, 0.03, 'knuckle');
});

test('a pocket event carries the speed the ball dropped with', () => {
  const p = POCKETS[5];
  const ev = [];
  const b = moving(0, 0.4, 0, 2);
  let before = 0;
  for (let t = 0; b.active && t < 1; t += 1 / 480) {
    before = Math.hypot(b.vx, b.vy);
    stepWorld([b], 1 / 480, ev, t);
  }
  const drop = ev.find((e) => e.type === 'pocket');
  assert.equal(drop.pocket, POCKETS.indexOf(p));
  near(drop.speed, before, PARAMS.muRoll * 9.81 / 480 + 1e-9, 'pocket');
  assert.equal(b.vy, 0, 'the ball itself is still stopped');
});
