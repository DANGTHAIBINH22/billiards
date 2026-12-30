import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoam, trackAt, nearestOnTrack, lap, NEAR, FAR } from '../js/player/roam.js';
import { TABLE } from '../js/physics.js';

const outside = (p) => { // distance from the table's outer edge
  const dx = Math.max(Math.abs(p.x) - TABLE.hx - 0.19, 0);
  const dy = Math.max(Math.abs(p.y) - TABLE.hy - 0.19, 0);
  return Math.hypot(dx, dy);
};

test('T-010.AC16: the track keeps its distance from the table and closes on itself', () => {
  for (const off of [NEAR, 0.5, FAR]) {
    const n = 2000;
    let prev = trackAt(0, off);
    for (let i = 1; i <= n; i++) {
      const p = trackAt((i / n) * lap(off), off);
      assert.ok(Math.abs(outside(p) - off) < 1e-9);
      const step = Math.hypot(p.x - prev.x, p.y - prev.y);
      assert.ok(step <= (lap(off) / n) * 1.0001, `jump of ${step}`);
      prev = p;
    }
    const s = 0.37 * lap(off);
    const back = nearestOnTrack(trackAt(s, off), off);
    assert.ok(Math.abs(back - s) < 0.06);
  }
});

test('T-010.AC16: a whole round, at any frame rate, is smooth and never through the table or a wall', () => {
  for (const fps of [30, 60, 144]) {
    const roam = createRoam();
    roam.enter([1.6, 0, 0.7]);
    const sides = new Set();
    let last = roam.eye(50);
    let stride = 0;
    for (let t = 0; t < 14; t += 1 / fps) {
      const forward = t > 4 && t < 5 ? 1 : t > 7 && t < 9 ? -1 : 0;
      roam.walk(1 / fps, 1, forward);
      const e = roam.eye(50);
      const [x, y, z] = e.pos;
      assert.ok(outside({ x, y }) >= NEAR - 1e-9 && z > 0.5);
      assert.ok(Math.abs(x) < 6.5 && Math.abs(y) < 5);
      const v = Math.hypot(x - last.pos[0], y - last.pos[1]) * fps;
      assert.ok(v < 2.2, `${v} m/s`);
      assert.ok(Math.abs(v - stride) < 25 / fps + 0.35, `speed jumps from ${stride} to ${v}`);
      stride = v;
      const turn = (p) => Math.atan2(p.look[1] - p.pos[1], p.look[0] - p.pos[0]);
      const d = Math.abs(Math.atan2(Math.sin(turn(e) - turn(last)), Math.cos(turn(e) - turn(last)))) * fps;
      assert.ok(d < 4.6, `the view swings at ${d} rad/s`);
      sides.add(Math.abs(x) > TABLE.hx + 0.19 ? `x${Math.sign(x)}` : `y${Math.sign(y)}`);
      last = e;
    }
    assert.equal(sides.size, 4, [...sides].join());
  }
});

test('walking right moves to the right of the screen, and the table is what one looks at', () => {
  const roam = createRoam();
  roam.enter([1.96, 0, 0.8]);
  const a = roam.eye(50);
  for (let i = 0; i < 30; i++) roam.walk(1 / 60, 1, 0);
  const b = roam.eye(50);
  const f = [a.look[0] - a.pos[0], a.look[1] - a.pos[1]];
  const right = [f[1], -f[0]];
  assert.ok((b.pos[0] - a.pos[0]) * right[0] + (b.pos[1] - a.pos[1]) * right[1] > 0.1);
  assert.ok(f[0] < 0);
  roam.look(0.5, 0.2);
  const c = roam.eye(50);
  assert.deepEqual(c.pos, b.pos);
  assert.ok(c.look[2] > b.look[2]);
});

test('T-016: walking round the table, the head turns to a ball asked for and has it in the middle of the picture', () => {
  const roam = createRoam();
  for (const from of [[0, -1.6, 0.8], [-2, 0, 0.8], [1.2, 1.4, 0.8]]) {
    for (const b of [{ x: 0.9, y: 0.3 }, { x: -0.4, y: -0.2 }, { x: -1.1, y: 0.5 }]) {
      roam.enter(from);
      roam.face(b);
      const { pos, look } = roam.eye(45);
      const want = [b.x - pos[0], b.y - pos[1]];
      const got = [look[0] - pos[0], look[1] - pos[1]];
      const aside = Math.abs(Math.atan2(want[0] * got[1] - want[1] * got[0], want[0] * got[0] + want[1] * got[1]));
      const down = Math.atan2(pos[2] - look[2], Math.hypot(...got)) - Math.atan2(pos[2], Math.hypot(...want));
      assert.ok(aside < 1e-6 && Math.abs(down) < 0.3, `${from} to ${b.x}, ${b.y}: ${aside} ${down}`);
    }
  }
});
