import test from 'node:test';
import assert from 'node:assert/strict';
import { R, TABLE } from '../js/physics.js';
import { BREAK_BOX_Y, BREAK_SPOT, buildRack, breakZone, FOOT_SPOT, HEAD_SPOT, HEAD_STRING_X, inZone, nearestFree, rackKindOf, rackOutline, RACK_KINDS, spotOnRequest, spotPosition } from '../js/racks.js';

const byId = (rack, id) => rack.find((b) => b.id === id);

function assertValid(rack, n) {
  assert.equal(rack.length, n);
  assert.equal(new Set(rack.map((b) => b.id)).size, n, 'unique ids');
  for (const a of rack) {
    assert.ok(Math.abs(a.x) < TABLE.hx - R && Math.abs(a.y) < TABLE.hy - R, 'inside table');
    for (const b of rack) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 2 * R - 1e-9, 'no overlap');
  }
}

test('15-ball: 8 in the middle, mixed back corners, any other ball anywhere (WPA 4.2)', () => {
  const leaders = new Set();
  for (let seed = 1; seed < 200; seed++) {
    const r = buildRack('15', seed);
    assertValid(r, 15);
    leaders.add(r.find((b) => b.x === FOOT_SPOT.x && b.y === 0).id);
    const eight = byId(r, 8);
    assert.ok(Math.abs(eight.y) < 1e-9 && eight.x > FOOT_SPOT.x);
    const corners = r.filter((b) => b.x > FOOT_SPOT.x + 3.4 * 2 * R * 0.866 && Math.abs(b.y) > 3.9 * R);
    assert.equal(corners.length, 2);
    const kinds = new Set(corners.map((b) => (b.id < 8 ? 's' : 't')));
    assert.equal(kinds.size, 2, 'one solid, one stripe');
  }
  assert.equal(leaders.size, 14, 'every ball but the 8 leads the rack at times');
});

test('9-ball low: apex on the foot spot, 9 in the centre', () => {
  const r = buildRack('9low', 7);
  assertValid(r, 9);
  assert.equal(byId(r, 1).x, FOOT_SPOT.x);
  assert.ok(Math.abs(byId(r, 9).y) < 1e-9);
  assert.ok(byId(r, 9).x > FOOT_SPOT.x);
});

test('9-ball high: the 9 sits on the foot spot', () => {
  const r = buildRack('9high', 7);
  assertValid(r, 9);
  assert.ok(Math.abs(byId(r, 9).x - FOOT_SPOT.x) < 1e-9);
  assert.ok(byId(r, 1).x < FOOT_SPOT.x);
});

test('10-ball: 1 apex, 10 centre, the others anywhere (WPA 6.2)', () => {
  const corners = new Set();
  for (let seed = 1; seed < 100; seed++) {
    const r = buildRack('10', seed);
    assertValid(r, 10);
    assert.deepEqual([byId(r, 1).x, byId(r, 1).y], [FOOT_SPOT.x, 0]);
    assert.ok(Math.abs(byId(r, 10).y) < 1e-9 && byId(r, 10).x > FOOT_SPOT.x);
    r.filter((b) => Math.abs(b.y) > 2.9 * R).forEach((b) => corners.add(b.id));
  }
  assert.deepEqual([...corners].sort(), [2, 3, 4, 5, 6, 7, 8, 9]);
});

test('break box: its front corners lie on the lines from the head rail diamonds to the foot spot', () => {
  const diamond = { x: -TABLE.hx - 0.125, y: TABLE.hy / 2 };
  const k = (HEAD_STRING_X - diamond.x) / (FOOT_SPOT.x - diamond.x);
  assert.ok(Math.abs(BREAK_BOX_Y - diamond.y * (1 - k)) < 1e-12);
  assert.ok(Math.abs(2 * BREAK_BOX_Y - 0.397) < 0.001, 'about 40 cm wide');
});

test('AC12 only the high 9-ball rack is broken from the box', () => {
  for (const kind of Object.keys(RACK_KINDS)) assert.equal(breakZone(kind), kind === '9high' ? 'box' : 'kitchen');
  assert.ok(inZone('box', BREAK_SPOT.x, 0) && inZone('kitchen', BREAK_SPOT.x, 0));
  assert.ok(!inZone('box', HEAD_SPOT.x, 0) && !inZone('kitchen', HEAD_SPOT.x, 0.3), 'on the line is not behind it (WPA 3.10)');
  assert.ok(inZone('box', BREAK_SPOT.x, BREAK_BOX_Y) && inZone('box', -TABLE.hx + R, -BREAK_BOX_Y));
  assert.ok(!inZone('box', HEAD_STRING_X, BREAK_BOX_Y + 0.001) && !inZone('box', HEAD_STRING_X + 0.001, 0));
  assert.ok(inZone('kitchen', BREAK_SPOT.x, 0.5) && !inZone('kitchen', 0, 0) && inZone('table', 1, 0.5));
});

test('AC9 a ball dragged too far slides along the edge of its zone and never onto another ball', () => {
  assert.deepEqual(nearestFree('box', 0.4, 0.5, []), { x: BREAK_SPOT.x, y: BREAK_BOX_Y });
  assert.deepEqual(nearestFree('kitchen', -0.9, 2, []), { x: -0.9, y: TABLE.hy - R });
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let n = 0; n < 400; n++) {
    const zone = ['box', 'kitchen', 'table'][n % 3];
    const balls = [];
    while (balls.length < 9) {
      const b = { x: (rnd() * 2 - 1) * (TABLE.hx - R) * (n % 2 ? 1 : 0.4) - (n % 2 ? 0 : 0.7), y: (rnd() * 2 - 1) * (TABLE.hy - R) };
      if (Math.abs(b.x) <= TABLE.hx - R && balls.every((o) => Math.hypot(o.x - b.x, o.y - b.y) >= 2 * R)) balls.push(b);
    }
    const at = balls[n % 9];
    const p = nearestFree(zone, n % 4 ? at.x + 0.01 : rnd() * 3 - 1.5, n % 4 ? at.y : rnd() * 2 - 1, balls);
    if (!p) continue;
    assert.ok(inZone(zone, p.x, p.y), `${zone} ${p.x} ${p.y}`);
    assert.ok(balls.every((b) => Math.hypot(b.x - p.x, b.y - p.y) >= 2 * R - 1e-8));
  }
});

test('AC11 the line round a rack encloses its balls closely, and only they fit', () => {
  const corners = { '15': 3, '9low': 4, '9high': 4, '10': 3 };
  for (const kind of Object.keys(RACK_KINDS)) {
    const line = rackOutline(kind);
    assert.equal(line.length, corners[kind] * 9, kind);
    const gaps = buildRack(kind, 4).map((b) => {
      let gap = Infinity;
      line.forEach((p, i) => {
        const q = line[(i + 1) % line.length];
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        const inside = ((q.x - p.x) * (b.y - p.y) - (q.y - p.y) * (b.x - p.x)) / d; // the line runs counterclockwise
        assert.ok(inside >= R + 0.0095, `${kind}: ball ${b.id} touches the line`);
        gap = Math.min(gap, inside - R);
      });
      return gap;
    });
    assert.ok(gaps.filter((g) => g < 0.0105).length >= 6, 'the outer balls lie right along it');
  }
});

test('a table knows which rack it was set up with', () => {
  for (const kind of Object.keys(RACK_KINDS)) {
    const rack = buildRack(kind, 9);
    assert.equal(rackKindOf([{ id: 0, x: 0, y: 0 }, ...rack]), kind);
    assert.equal(rackKindOf(rack.slice(1)), null);
  }
  assert.equal(rackKindOf([{ id: 1, x: 0, y: 0 }]), null);
});

test('spotting: on the foot spot, else touching the ball in the way, but clear of the cue ball (WPA 1.5)', () => {
  const at = (...balls) => spotPosition(balls);
  assert.deepEqual(at(), { x: FOOT_SPOT.x, y: 0 });
  const near = (p, x) => assert.ok(Math.abs(p.x - x) < 1e-9 && p.y === 0, `${p.x} instead of ${x}`);
  near(at({ id: 3, x: FOOT_SPOT.x, y: 0 }), FOOT_SPOT.x + 2 * R);
  near(at({ id: 3, x: FOOT_SPOT.x + 0.01, y: 0.03 }), FOOT_SPOT.x + 0.01 + Math.sqrt(4 * R * R - 0.0009));
  const cue = at({ id: 0, x: FOOT_SPOT.x, y: 0 });
  assert.ok(cue.x > FOOT_SPOT.x + 2 * R + 0.0005 && cue.x < FOOT_SPOT.x + 2 * R + 0.002);
  // Filled from the spot to the rail: in front of it
  const wall = [];
  for (let x = FOOT_SPOT.x; x < TABLE.hx; x += 2 * R) wall.push({ id: wall.length + 1, x, y: 0 });
  near(spotPosition(wall), FOOT_SPOT.x - 2 * R);
});

test('a ball may be spotted on request when all that can be hit lies behind the head string (WPA 1.6)', () => {
  const ball = (id, x) => ({ id, x, y: 0.1 * id, active: true });
  const balls = [ball(0, -1), ball(1, -0.9), ball(2, -0.7), ball(3, 0.4)];
  assert.equal(spotOnRequest(balls, [1, 2]), 2, 'the one nearest the line');
  assert.equal(spotOnRequest(balls, [1, 2, 3]), null);
  assert.equal(spotOnRequest([ball(1, -0.9), ball(2, HEAD_STRING_X)], [1, 2]), null, 'a ball on the line can be played');
});
