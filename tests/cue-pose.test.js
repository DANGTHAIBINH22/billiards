import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { cueElevation, followRoom, followThrough, strokeTimeline, MIN_ELEVATION } from '../js/player/cue-pose.js';
import { R, TABLE } from '../js/physics.js';

// The page resolves 'three' through its import map; do the same here.
const three = new URL('../vendor/three.module.min.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => (s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(s, c));`)}`);
const { cushionTopAt } = await import('../js/table.js');

const { hx, hy } = TABLE;
const DEG = 180 / Math.PI;
const RAIL_H = 0.05;
const RAIL_W = 0.19;

// The parts of makeCue(): [start, end, radius at start, radius at end].
const PARTS = [
  [0, 0.012, 0.0058, 0.0058], [0.012, 0.037, 0.0062, 0.0062], [0.037, 0.757, 0.0063, 0.0125], [0.757, 0.787, 0.0135, 0.0135],
  [0.787, 1.45, 0.0135, 0.0165], [0.9, 0.912, 0.0168, 0.0168], [0.93, 0.936, 0.0168, 0.0168], [1.0, 1.28, 0.0172, 0.0172],
];
function radius(u) {
  let r = 0;
  for (const [a, b, r0, r1] of PARTS) if (u >= a && u <= b) r = Math.max(r, r0 + ((r1 - r0) * (u - a)) / (b - a));
  return r;
}
const ROUND = Array.from({ length: 16 }, (_, k) => [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)]);

/** Points on the surface of the cue, placed the way poseCue in main.js places it, tip `offset` metres off the ball. */
function* surface(c, angle, e, offset, { a = 0, b = 0, step = 0.004 } = {}) {
  const f = [Math.cos(angle), Math.sin(angle), 0];
  const back = [-f[0] * Math.cos(e), -f[1] * Math.cos(e), Math.sin(e)];
  const up = [f[0] * Math.sin(e), f[1] * Math.sin(e), Math.cos(e)];
  const right = [f[1], -f[0], 0];
  const depth = Math.sqrt(R * R * (1 - a * a - b * b));
  const p = [0, 0, 0]; // reused: these tests walk through tens of millions of points
  for (let u = 0; u <= 1.45; u += step) {
    const r = radius(u);
    const s = depth + offset + u;
    for (const [cos, sin] of ROUND) {
      const v = b * R + r * sin;
      const w = a * R + r * cos;
      p[0] = c.x + back[0] * s + up[0] * v + right[0] * w;
      p[1] = c.y + back[1] * s + up[1] * v + right[1] * w;
      p[2] = R + back[2] * s + up[2] * v;
      yield p;
    }
  }
}

const CUSHION_W = 0.052;
/** Top of the rail as table.js draws it, at a point beyond the nose line. */
const railTop = (x, y) => {
  const u = Math.max(Math.abs(x) - hx, Math.abs(y) - hy);
  return u < CUSHION_W ? cushionTopAt(u) : RAIL_H;
};
const inRail = ([x, y, z]) => (Math.abs(x) > hx || Math.abs(y) > hy) && Math.abs(x) < hx + RAIL_W && Math.abs(y) < hy + RAIL_W && z < railTop(x, y);

const E = 1e-4;
const POSITIONS = {
  centre: [0, 0], head: [-hx / 2, 0], off: [0.55, -0.05],
  right: [hx - R, 0.1], left: [-hx + R, -0.2], top: [0.3, hy - R], bottom: [-0.4, -hy + R],
  corner: [hx - R - E, hy - R - E], corner2: [-hx + 0.09, hy - 0.06], corner3: [-hx + 0.12, -hy + 0.12],
  side: [0, hy - R], near10: [hx - 0.1, 0], near15: [0.2, -hy + 0.15],
};

test('AC7: 72 directions from every spot, the cue never cuts a rail', () => {
  for (const [name, [x, y]] of Object.entries(POSITIONS)) {
    for (const [a, b] of [[0, 0], [0, 0.45], [0, -0.45], [0.45, 0], [-0.45, 0]]) {
      for (let d = 0; d < 360; d += 5) {
        const angle = d / DEG;
        const e = cueElevation({ x, y }, angle, { tipA: a, tipB: b });
        assert.ok(e >= MIN_ELEVATION && e < Math.PI / 2);
        for (const offset of [0.3, 0.025, 0]) {
          for (const p of surface({ x, y }, angle, e, offset, { a, b, step: 0.01 })) {
            if (inRail(p)) assert.fail(`${name} ${d}° tip ${a}/${b} e=${(e * DEG).toFixed(1)}° offset ${offset}: ${p}`);
          }
        }
      }
    }
  }
});

test('a level cue does cut the rail in those spots, so the check can fail', () => {
  let cut = 0;
  for (const p of surface({ x: hx - 0.1, y: 0 }, Math.PI, 0, 0)) if (inRail(p)) cut++;
  assert.ok(cut > 0);
});

test('the elevation is the smallest that works, to about a millimetre of clearance', () => {
  for (const [x, d] of [[hx - 0.1, 180], [hx - 0.3, 180], [hx - R, 180], [hx - 0.15, 140]]) {
    const e = cueElevation({ x, y: 0 }, d / DEG);
    const lowest = (el) => {
      let gap = Infinity;
      for (const p of surface({ x, y: 0 }, d / DEG, el, -0.14, { step: 0.001 })) if (p[0] > hx) gap = Math.min(gap, p[2] - railTop(p[0], p[1]));
      return gap;
    };
    assert.ok(e > MIN_ELEVATION);
    assert.ok(lowest(e) > 0 && lowest(e) < 0.004, `x=${x}: gap ${lowest(e)}`);
  }
});

test('mid-table the cue lies at the ordinary few degrees', () => {
  for (let d = 0; d < 360; d += 5) {
    const e = cueElevation({ x: 0, y: 0 }, d / DEG) * DEG;
    assert.ok(e >= 2 - 1e-9 && e < 5, `${d}°: ${e}`);
  }
  assert.equal(cueElevation({ x: 0, y: 0 }, 0, { minimum: 0.3 }), 0.3);
});

test('a ball under the shaft lifts the cue over it; others do not matter', () => {
  const c = { x: 0, y: 0 };
  for (const [bx, by] of [[-0.06, 0], [-0.12, 0.01], [-0.3, -0.02], [-0.7, 0], [-1.0, 0.03], [-0.2, 0.034]]) {
    const ball = { id: 5, x: bx, y: by, active: true };
    const e = cueElevation(c, 0, { balls: [ball] });
    for (const offset of [0.3, 0, -0.14]) {
      for (const p of surface(c, 0, e, offset)) {
        if (offset < 0 && p[0] > -R) continue; // through the cue ball's place, not over the obstacle
        assert.ok(Math.hypot(p[0] - bx, p[1] - by, p[2] - R) > R, `ball ${bx},${by} e=${e * DEG}`);
      }
    }
  }
  const base = cueElevation(c, 0);
  assert.ok(cueElevation(c, 0, { balls: [{ id: 5, x: -0.3, y: 0, active: true }] }) > base);
  const harmless = [
    { id: 0, x: 0, y: 0, active: true }, { id: 1, x: -0.3, y: 0, active: false }, { id: 2, x: 0.3, y: 0, active: true },
    { id: 3, x: -0.3, y: 0.2, active: true }, { id: 4, x: 0, y: 2 * R, active: true },
  ];
  assert.equal(cueElevation(c, 0, { balls: harmless }), base);
});

test('no jump in elevation as the aim turns past a rail', () => {
  for (const [x, y] of [[0, 0], [hx - 0.3, hy - 0.2]]) {
    let prev = cueElevation({ x, y }, 0);
    for (let d = 0.25; d <= 360; d += 0.25) {
      const e = cueElevation({ x, y }, d / DEG);
      assert.ok(Math.abs(e - prev) * DEG < 0.5, `${d}°`);
      prev = e;
    }
  }
});

test('cheap enough for every frame', () => {
  const balls = Array.from({ length: 16 }, (_, id) => ({ id, x: -0.1 * id, y: 0.02 * (id % 3), active: true }));
  const t0 = performance.now();
  for (let i = 0; i < 2000; i++) cueElevation({ x: 0.9, y: 0.5 }, i, { balls });
  const ms = (performance.now() - t0) / 2000;
  assert.ok(ms < 1, `${ms} ms per call`);
});

test('followRoom keeps the tip out of the cushion ahead and out of the cloth', () => {
  assert.equal(followRoom({ x: 0, y: 0 }, 0, MIN_ELEVATION), 0.14);
  for (const [x, y] of Object.values(POSITIONS)) {
    for (let d = 0; d < 360; d += 15) {
      const e = cueElevation({ x, y }, d / DEG);
      const f = followRoom({ x, y }, d / DEG, e);
      assert.ok(f >= 0 && f <= 0.14);
      for (const p of surface({ x, y }, d / DEG, e, -f, { step: 0.01 })) assert.ok(p[2] > 0 && !inRail(p), `${x},${y} ${d}°`);
    }
  }
});

const velocity = (f, t, h = 1e-6) => (f(t + h) - f(t - h)) / (2 * h);

test('a button shot draws back by its speed, meets the ball at the tip speed and follows through', () => {
  for (const v of [0.4, 2, 7, 10.5]) {
    const s = strokeTimeline(v);
    const u = v / 1.3;
    assert.ok(Math.abs(s.length - (0.1 + (0.2 * v) / 7)) < 1e-12);
    assert.equal(s.offsetAt(0), 0);
    assert.ok(Math.abs(s.offsetAt(0.55) - s.length) < 1e-12);
    assert.ok(Math.abs(s.offsetAt(s.contactAt)) < 1e-9);
    assert.ok(Math.abs(velocity(s.offsetAt, s.contactAt - 1e-5) / -u - 1) < 0.01);
    assert.ok(Math.abs(velocity(s.offsetAt, s.contactAt + 1e-5) / -(0.445 * v) - 1) < 0.01, 'the ball has taken the rest');
    const end = Math.min(0.14, 0.445 * v * 0.2); // a soft stroke stops sooner
    assert.ok(Math.abs(s.offsetAt(s.total) + end) < 1e-9);
    assert.ok(Math.abs(s.offsetAt(s.total + 5) + end) < 1e-9);
    let prev = 0;
    for (let t = 0; t <= s.total + 0.1; t += 1e-4) {
      const x = s.offsetAt(t);
      assert.ok(Math.abs(x - prev) <= Math.max(u, 1.5 * s.length / 0.5) * 1.05e-4 + 1e-9, `jump at ${t}`);
      prev = x;
    }
  }
});

test('stroke limits: a short bridge, no room ahead, nonsense speed', () => {
  assert.equal(strokeTimeline(7, { maxPull: 0.18 }).length, 0.18);
  const blocked = strokeTimeline(3, { maxFollow: 0 });
  assert.equal(blocked.total, blocked.contactAt);
  assert.equal(blocked.offsetAt(blocked.total + 1), 0);
  assert.ok(Number.isFinite(strokeTimeline(NaN, { maxPull: 0 }).total));
});

test('followThrough starts at the speed the hit has left the cue and only slows down', () => {
  const f = followThrough(5);
  assert.equal(f.offsetAt(0), 0);
  let last = 5 * 0.445 + 1e-6;
  for (let t = 1e-4; t < f.duration; t += f.duration / 50) {
    const v = -velocity(f.offsetAt, t);
    assert.ok(v >= -1e-9 && v <= last);
    last = v + 1e-6;
  }
  assert.ok(Math.abs(f.offsetAt(f.duration) + 0.14) < 1e-12);
});
