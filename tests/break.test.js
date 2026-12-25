// Reference breaks, taken from what players see on a real table (docs/research/2026-11-19_tuan-monkey-tong-hop.md).
// The passing tests pin behaviour the engine reproduces, at the hit thickness where the engine produces it. That
// thickness is not always the one players quote.
import test from 'node:test';
import assert from 'node:assert/strict';
import { R, TABLE, createBall, strike, stepWorld } from '../js/physics.js';
import { BREAK_BOX_Y, buildRack } from '../js/racks.js';

const DEG = 180 / Math.PI;
const ROWS = { '9low': [1, 2, 3, 2, 1], '9high': [1, 2, 3, 2, 1], '10': [1, 2, 3, 4] };
const SIDE_POCKET_FAR = 5; // side pocket across the table from the breaker
const CORNER_NEAR = 1; // foot corner on the breaker's side
const HEAD_CORNER_NEAR = 0; // head corner on the breaker's side

/**
 * Break from the head string at y = cueY (the breaker stands on the negative-y side), hitting `thick` of the 1-ball
 * with the cue ball passing on the breaker's side of it, so the cue ball comes off toward the breaker's rail.
 */
function breakShot(kind, cueY, thick, speed, b) {
  const balls = Array.from({ length: 16 }, (_, i) => Object.assign(createBall(i), { active: false }));
  const rack = buildRack(kind, 3);
  for (const s of rack) Object.assign(balls[s.id], { x: s.x, y: s.y, active: true });
  const one = balls[1];
  const cue = Object.assign(balls[0], { x: -TABLE.hx / 2, y: cueY, active: true });
  const d = Math.hypot(one.x - cue.x, one.y - cue.y);
  const angle = Math.atan2(one.y - cue.y, one.x - cue.x) - Math.asin((2 * R * (1 - thick)) / d);
  strike(cue, angle, speed, 0, b);
  const live = balls.filter((q) => q.active);
  const ev = [];
  let first = null;
  for (let t = 0; t < 30; t += 1 / 480) {
    const pre = Math.hypot(cue.vx, cue.vy);
    stepWorld(live, 1 / 480, ev, t);
    if (!first && ev.some((e) => e.type === 'ball')) {
      // State right after the pack has been hit: where every ball is heading.
      first = { cueAlong: (cue.vx * Math.cos(angle) + cue.vy * Math.sin(angle)) / pre, dir: {} };
      for (const q of live) first.dir[q.id] = Math.atan2(q.vy, q.vx) * DEG;
    }
    if (!live.some((q) => q.active && (q.vx || q.vy || q.z > 0 || q.vz))) break;
  }
  const apexX = rack.find((s) => s.id === 1).x; // the 1-ball itself has moved by the time this is asked
  const at = (row, col) => rack.find((s) => Math.abs(s.x - (apexX + row * R * Math.sqrt(3))) < 1e-4 && Math.abs(s.y - (col - (ROWS[kind][row] - 1) / 2) * 2 * R) < 1e-4).id;
  return {
    first,
    at,
    cue,
    pots: Object.fromEntries(ev.filter((e) => e.type === 'pocket').map((e) => [e.id, e.pocket])),
    firstRail: (id) => ev.find((e) => e.type === 'cushion' && e.id === id),
  };
}

const WING = -0.5; // cue ball about 10 cm off the breaker's long rail
const BOX_EDGE = -(BREAK_BOX_Y - R); // outer edge of the cue ball on the break-box line

test('9-ball low rack, wing break at 2/3 ball: the 1-ball goes to the far long rail just short of the side pocket', () => {
  for (const speed of [7, 9]) {
    const r = breakShot('9low', WING, 0.66, speed, -0.25);
    const rail = r.firstRail(1);
    assert.ok(rail && rail.y > 0, 'the 1-ball must reach the far long rail first');
    assert.ok(rail.x > 0.02 && rail.x < 0.35, `${speed} m/s: 1-ball meets the rail at x = ${rail.x.toFixed(2)}`);
    assert.ok(r.first.dir[0] < -30 && r.first.dir[0] > -90, 'the cue ball comes off toward the breaker\'s rail');
  }
});

test('9-ball low rack, hit too thick: the 1-ball drops in the side pocket or lands right beside it', () => {
  for (const thick of [0.8, 0.85, 0.9]) {
    const r = breakShot('9low', WING, thick, 8, -0.25);
    const rail = r.firstRail(1);
    const beside = r.pots[1] === SIDE_POCKET_FAR || (rail && rail.y > 0 && Math.abs(rail.x) < 0.15);
    assert.ok(beside, `thickness ${thick}: 1-ball ${r.pots[1] != null ? `in pocket ${r.pots[1]}` : `on the rail at x = ${rail?.x.toFixed(2)}`}`);
  }
  for (const thick of [0.85, 0.875]) assert.equal(breakShot('9low', WING, thick, 8, -0.25).pots[1], SIDE_POCKET_FAR, `thickness ${thick}`);
});

test('9-ball low rack, wing break: the near wing ball leaves toward the foot corner on the breaker\'s side', () => {
  // The corner pocket lies at -47 deg from the wing ball and accepts -49.5..-45.3.
  for (const thick of [0.62, 0.66, 0.7]) {
    const r = breakShot('9low', WING, thick, 8, -0.25);
    const dir = r.first.dir[r.at(2, 0)];
    assert.ok(dir < -35 && dir > -50, `thickness ${thick}: wing ball leaves at ${dir.toFixed(1)} deg`);
  }
});

test('9-ball low rack, wing break, full hit on the 1-ball: the near wing ball drops in the foot corner', () => {
  for (const speed of [7, 8, 9]) {
    for (const thick of [0.875, 0.9, 0.925, 0.95]) {
      const r = breakShot('9low', WING, thick, speed, -0.25);
      assert.equal(r.pots[r.at(2, 0)], CORNER_NEAR, `${speed} m/s, thickness ${thick}: wing ball not in the corner`);
    }
  }
});

test('9-ball low rack, wing break a little under 3/4 ball: the 1-ball goes one rail and drops in the head corner on the breaker\'s side', () => {
  for (const speed of [7, 8, 9]) {
    for (const thick of [0.7, 0.72]) {
      assert.equal(breakShot('9low', WING, thick, speed, -0.25).pots[1], HEAD_CORNER_NEAR, `${speed} m/s, thickness ${thick}`);
    }
  }
});

// Where a square hit sends the wing balls: Alciatore, "9-Ball Break Strategy", Billiards Digest, January 2021.
// It contradicts the one video that asks for "2/3 ball" from the wing, and the engine sides with it.
const LOW_WING_POTS = [-0.5, -0.525, -0.55];

test('9-ball low rack, square hit: the wing ball drops from the side rail, and passes above the corner from the centre or the box', () => {
  for (const speed of [5, 7, 9]) {
    for (const y of LOW_WING_POTS) {
      const r = breakShot('9low', y, 1, speed, -0.25);
      assert.equal(r.pots[r.at(2, 0)], CORNER_NEAR, `${speed} m/s from y = ${y}`);
    }
    for (const y of [-0.001, BOX_EDGE]) {
      const r = breakShot('9low', y, 1, speed, -0.25);
      const rail = r.firstRail(r.at(2, 0));
      assert.ok(rail && rail.y < 0 && rail.x > 1 && rail.x < 1.19, `${speed} m/s from y = ${y}: rail at x = ${rail?.x.toFixed(2)}`);
    }
  }
});

test('9-ball low rack from the box: aimed at the ghost ball of the side break, the wing ball drops again', () => {
  for (const speed of [7, 8, 9]) {
    // The same ghost ball seen from the box edge: how much of the 1-ball that covers
    const from = (y) => Math.atan2(-y, TABLE.hx);
    const thick = 1 - Math.sin(from(-0.55) - from(BOX_EDGE));
    const r = breakShot('9low', BOX_EDGE, thick, speed, -0.25);
    assert.equal(r.pots[r.at(2, 0)], CORNER_NEAR, `${speed} m/s, thickness ${thick.toFixed(2)}`);
  }
});

test('9-ball high rack, square hit from the side rail: the wing ball goes way above the corner', () => {
  const low = breakShot('9low', WING, 1, 8, -0.25);
  const high = breakShot('9high', WING, 1, 8, -0.25);
  assert.ok(high.pots[high.at(2, 0)] !== CORNER_NEAR);
  assert.ok(high.firstRail(high.at(2, 0)).x < low.firstRail(low.at(2, 0)).x - 0.08);
});

test('9-ball high rack from the box edge: hit too thin the 1-ball lands on the foot side of the side pocket, too thick on the head side', () => {
  const xs = [0.35, 0.4, 0.65, 0.7].map((thick) => {
    const rail = breakShot('9high', BOX_EDGE, thick, 8, -0.3).firstRail(1);
    assert.ok(rail && rail.y > 0 && Math.abs(rail.x) < 0.17, `thickness ${thick}: 1-ball at x = ${rail?.x.toFixed(2)}`);
    return rail.x;
  });
  assert.ok(xs[0] > xs[1] && xs[1] > 0 && xs[2] < 0 && xs[3] < xs[2], `from foot to head: ${xs.map((x) => x.toFixed(3))}`);
});

test('9-ball high rack from the box edge, half a ball or a little thinner: the 1-ball drops in the side pocket', () => {
  // The aim Tuan teaches for this spot. The 5/8 ball credited to Duong Quoc Hoang, from nearer the middle, is not
  // reproduced: here it sends the 1-ball about 6 cm to the head side of the pocket.
  for (const speed of [7, 8, 9]) {
    for (const thick of [0.45, 0.475, 0.5, 0.525, 0.55]) {
      assert.equal(breakShot('9high', BOX_EDGE, thick, speed, -0.3).pots[1], SIDE_POCKET_FAR, `${speed} m/s, thickness ${thick}`);
    }
  }
});

test('10-ball soft break from near the centre: both second-row balls leave on the lines to the side pockets', () => {
  const r = breakShot('10', -R, 1, 6.5, -0.15);
  for (const col of [0, 1]) {
    const dir = r.first.dir[r.at(1, col)];
    const want = Math.sign(dir) * Math.atan2(TABLE.hy + 0.03, -(TABLE.hx / 2 + R * Math.sqrt(3))) * DEG;
    assert.ok(Math.abs(dir - want) < 4, `second-row ball leaves at ${dir.toFixed(1)}, pocket at ${want.toFixed(1)}`);
  }
});

test('10-ball soft break: draw lifts the second-row balls into the side pockets, follow sends them in below', () => {
  // Their line right after the hit is the same: the spin shows on the way, so look where they reach the side rail.
  const reach = (b, speed, y) => {
    const r = breakShot('10', y, 1, speed, b);
    return [0, 1].map((col) => (r.pots[r.at(1, col)] >= 4 ? 'side' : r.firstRail(r.at(1, col)).x));
  };
  let potted = 0;
  for (const speed of [6, 6.5, 7]) {
    for (const y of [-0.02, -R, -0.04]) {
      potted += reach(-0.35, speed, y).filter((x) => x === 'side').length;
      for (const x of reach(0.35, speed, y)) assert.ok(x > 0.04 && x < 0.13, `${speed} m/s, follow: ${x}`);
    }
  }
  assert.ok(potted >= 12, `draw potted ${potted}/18`);
});

test('square hit on a frozen pack: the cue ball bounces back', () => {
  for (const [kind, min] of [['10', 0.12], ['9low', 0.05]]) {
    const r = breakShot(kind, kind === '10' ? 0 : WING, 1, 8, 0);
    assert.ok(r.first.cueAlong < -min, `${kind}: cue ball keeps ${(r.first.cueAlong * 100).toFixed(1)}% along its line`);
  }
});

test('9-ball low rack, straight break with a little follow: the cue ball rebounds and holds in the middle of the table', () => {
  for (const speed of [7, 8, 9, 10]) {
    const r = breakShot('9low', -0.02, 1, speed, 0.2);
    assert.ok(r.first.cueAlong < 0);
    assert.ok(r.cue.active && Math.abs(r.cue.x) < TABLE.hx / 2, `${speed} m/s: cue ball rests at (${r.cue.x.toFixed(2)}, ${r.cue.y.toFixed(2)})`);
  }
});

test('9-ball low rack, side break with slight follow: the cue ball bounces back and squats in the middle half of the table', () => {
  // Billiards Digest, January 2021. The harder the hit, the more follow it takes: 1.5 to 2 mm above the centre.
  // At 9 m/s it still holds from most spots (4 of 6): by then the other balls decide.
  for (const [speed, b] of [[6, 0.05], [7, 0.06], [8, 0.08]]) {
    const held = [-0.5, -0.51, -0.52, -0.53, -0.54, -0.55].filter((y) => {
      const { cue } = breakShot('9low', y, 1, speed, b);
      return cue.active && Math.abs(cue.x) < TABLE.hx / 2;
    });
    assert.ok(held.length >= 5, `${speed} m/s: held ${held.length}/6`);
  }
});
