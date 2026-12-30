import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { R, TABLE, PARAMS, POCKETS, CORNER_K, SIDE_K, KNUCKLE_R } from '../js/physics.js';

// The page resolves 'three' through its import map; do the same here.
const three = new URL('../vendor/three.module.min.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => (s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(s, c));`)}`);
const { cushionTopAt, cushionUnderAt, cushionEndAt } = await import('../js/table.js');

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
const depths = Array.from({ length: 53 }, (_, i) => i / 1000);

test('the nose sits on the physics line at the physics height', () => {
  near(cushionTopAt(0), PARAMS.cushionHeight, 1e-9, 'top');
  near(cushionUnderAt(0), PARAMS.cushionHeight, 1e-9, 'under');
});

test('the top climbs to the 50 mm rail, the face falls back to the cloth', () => {
  near(cushionTopAt(0.052), 0.05, 0.001, 'rail joint');
  for (let i = 1; i < depths.length; i++) {
    assert.ok(cushionTopAt(depths[i]) >= cushionTopAt(depths[i - 1]));
    assert.ok(cushionUnderAt(depths[i]) <= cushionUnderAt(depths[i - 1]));
  }
  assert.ok(cushionUnderAt(0.01) > 0 && cushionUnderAt(0.02) === 0);
});

test('a ball frozen to the cushion does not sink into it', () => {
  // Ball centre at height R, distance R in front of the nose line (u = -R).
  for (const u of depths) {
    for (const h of [cushionTopAt(u), cushionUnderAt(u)]) assert.ok(Math.hypot(u + R, h - R) >= R, `u=${u}`);
  }
});

test('pocket jaws start at the surface of the physics knuckles and follow the WPA facings', () => {
  near(cushionEndAt(0.004, true), CORNER_K - KNUCKLE_R * Math.SQRT2 - 0.004 / Math.tan((38 * Math.PI) / 180), 0.002, 'corner jaw');
  near(cushionEndAt(0.01, false), SIDE_K - KNUCKLE_R - 0.01 * Math.tan((14 * Math.PI) / 180), 0.002, 'side jaw');
});

test('cushions stop at the edge of the pocket holes', () => {
  const corner = POCKETS[3];
  for (const u of depths) {
    const x = TABLE.hx - cushionEndAt(u, true);
    assert.ok(Math.hypot(x - corner.x, TABLE.hy + u - corner.y) >= corner.r - 1e-9, `corner u=${u}`);
    assert.ok(Math.hypot(cushionEndAt(u, false), TABLE.hy + u - POCKETS[5].y) >= POCKETS[5].r - 1e-9, `side u=${u}`);
  }
});
