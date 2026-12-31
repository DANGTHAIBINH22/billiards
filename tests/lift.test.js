// The bridge hand up and down with the tip held still (T-021).
import test from 'node:test';
import assert from 'node:assert/strict';
import { R, createBall } from '../js/physics.js';
import { headers } from './hand-headers.js';
import { chooseBridge, restHeight } from '../js/hand/bridge.js';
import { cueElevation, naturalTip } from '../js/player/cue-pose.js';
import { moveBridge, moveBridgeTo } from '../js/player/lift.js';
import { decodeScenario, encodeScenario, scenarioFromState } from '../js/scenario.js';

const DEG = Math.PI / 180;
const SPOTS = {
  'middle, along the table': [[0, 0], 0],
  'middle, across the table': [[0, 0], Math.PI / 2],
  'a hand from the rail': [[-1.05, 0], 0],
  'frozen to the rail': [[-1.27 + R, 0.2], 0],
  'into a corner': [[-0.9, 0.3], -0.6],
  'over a ball': [[-0.3, 0], 0, [[-0.42, 0]]],
};

/** What js/player/body.js lie() works out. */
function setTable([at, angle, others = []], { preferred = 'open', a = 0, lefty = false, jump = false } = {}) {
  const balls = [createBall(0, ...at), ...others.map(([x, y], i) => createBall(i + 1, x, y))];
  const lie = (tipB, raise) => {
    const elev = cueElevation(balls[0], angle, { tipA: a, tipB, balls, minimum: raise || undefined });
    const p = chooseBridge(balls, angle, headers, { preferred, tipA: a, tipB, elev, lefty, jump });
    return p ? { elev: p.elev, height: restHeight(p), kind: p.kind } : { elev, height: R + 0.2 * Math.tan(elev), kind: null };
  };
  return { balls, angle, lie, a, ...(jump ? { low: 10 * DEG, top: 60 * DEG } : {}) };
}
const begin = (t, b = naturalTip(t.balls[0], t.angle, { balls: t.balls }), free = true) => ({ b, raise: t.low ?? 0, free, home: null });
function walk(t, from, dir, steps = 500) {
  const way = [from];
  for (let i = 0; i < steps; i++) {
    const next = moveBridge(way.at(-1), dir, t);
    if (next.end) return { way, end: next.end };
    way.push(next);
  }
  return { way, end: null };
}

for (const [name, spot] of Object.entries(SPOTS)) for (const preferred of ['open', 'closed']) for (const lefty of [false, true]) {
  test(`T-021: ${name}, ${preferred} bridge${lefty ? ', left-handed' : ''}: all the way up the tip does not move`, () => {
    const t = setTable(spot, { preferred, lefty });
    const start = begin(t);
    const { way, end } = walk(t, start, 1);
    assert.equal(end, 'high', 'it comes to an end');
    for (const [i, p] of way.entries()) {
      assert.equal(p.b, start.b, 'the tip stays to the last digit');
      if (!i) continue;
      const [was, is] = [t.lie(way[i - 1].b, way[i - 1].raise), t.lie(p.b, p.raise)];
      assert.ok(is.height > was.height && is.elev > was.elev, `step ${i}: bridge and butt both come up`);
      assert.notEqual(is.kind, 'free', 'the hand stays on the table');
    }
  });

  test(`T-021: ${name}, ${preferred} bridge${lefty ? ', left-handed' : ''}: down again to where it was, and only then does the tip follow`, () => {
    const t = setTable(spot, { preferred, lefty });
    const start = begin(t);
    const flat = t.lie(start.b, 0);
    const top = walk(t, start, 1).way.at(-1);
    const { way, end } = walk(t, top, -1);
    assert.ok(['low', 'slip'].includes(end), end);
    for (const [i, p] of way.entries()) {
      const is = t.lie(p.b, p.raise);
      if (i) assert.ok(is.elev < t.lie(way[i - 1].b, way[i - 1].raise).elev + 1.5 * DEG, 'no step tips the butt up');
      if (p.b !== start.b) {
        assert.equal(p.raise, 0, 'the cue lies as flat as it goes before the tip gives way');
        assert.ok(is.height < flat.height - 0.0003 && p.home.b === start.b);
        assert.ok(way[i - 1].b - p.b < 0.0011 / R, 'and then by no more than a millimetre a step');
      }
    }
    const settled = way.find((p) => p.raise === 0);
    assert.equal(settled.b, start.b);
    assert.deepEqual(t.lie(settled.b, settled.raise), flat, 'the same cue as before');
    // up once more: the tip goes home before the cue is tilted
    let back = way.at(-1);
    for (let n = 0; back.b !== start.b; n++) {
      const next = moveBridge(back, 1, t);
      assert.ok(next.b > back.b && next.raise === 0 && n < 20);
      back = next;
    }
    assert.equal(back.home, null);
    if (way.at(-1).home) assert.equal(back.free, way.at(-1).home.free);
  });
}

test('T-021: in the middle of the table the open bridge goes from about 2 to about 10 cm', () => {
  const t = setTable(SPOTS['middle, along the table']);
  const up = walk(t, begin(t), 1).way;
  const down = walk(t, begin(t), -1);
  const mm = (p) => t.lie(p.b, p.raise).height * 1000;
  assert.ok(mm(up.at(-1)) > 90 && mm(up.at(-1)) < 115, `${mm(up.at(-1))}`);
  assert.ok(mm(down.way.at(-1)) < 22, `${mm(down.way.at(-1))}`);
  assert.equal(down.end, 'low');
  // small and even: about a millimetre a step while the hand keeps its place
  for (let i = 1; i < 20; i++) assert.ok(Math.abs(mm(up[i]) - mm(up[i - 1]) - 1) < 0.35, `step ${i}: ${mm(up[i]) - mm(up[i - 1])}`);
});

test('T-021: a closed hand is on the cloth already: down moves neither bridge nor tip', () => {
  const t = setTable(SPOTS['middle, along the table'], { preferred: 'closed' });
  const next = moveBridge(begin(t), -1, t);
  assert.equal(next.end, 'low');
  assert.equal(next.b, 0);
});

test('T-021: a tip the player chose stays there too, side spin included', () => {
  for (const [a, b] of [[0, -0.35], [0.3, 0.2], [-0.25, -0.3], [0, 0.5]]) {
    const t = setTable(SPOTS['middle, along the table'], { a });
    const { way } = walk(t, begin(t, b, false), 1);
    assert.ok(way.length > 20 && way.every((p) => p.b === b && !p.free));
    const low = walk(t, begin(t, b, false), -1).way.at(-1);
    assert.ok(Math.hypot(a, low.b) <= 0.5 + 1e-9, 'never so low that it slips');
  }
});

test('T-021: a tip lifted over the rail by the game is held as well', () => {
  const t = setTable(SPOTS['frozen to the rail']);
  const start = begin(t);
  assert.ok(start.b > 0.3);
  const next = moveBridge(start, 1, t);
  assert.equal(next.free, false, 'or the game would lower it as the cue gets steeper');
  assert.deepEqual(next.home, { b: start.b, free: true });
  let p = walk(t, next, 1, 12).way.at(-1);
  assert.deepEqual(p.home, next.home);
  while (p.raise) p = moveBridge(p, -1, t);
  assert.deepEqual(p, { ...start, end: null }, 'flat again the tip is the game\'s again');
  assert.equal(moveBridge(begin(setTable(SPOTS['middle, along the table'])), 1, setTable(SPOTS['middle, along the table'])).free, true);
});

test('T-021: the jump cue tilts between its own limits', () => {
  const t = setTable(SPOTS['middle, along the table'], { jump: true });
  const { way } = walk(t, begin(t, 0, true), 1);
  assert.ok(way.length > 10 && way.every((p) => p.b === 0));
  const back = walk(t, way.at(-1), -1).way.find((p) => p.raise === t.low);
  assert.equal(back.b, 0);
});

test('T-021: the slider brings the bridge to a height, or as near as it goes', () => {
  for (const preferred of ['open', 'closed']) {
    const t = setTable(SPOTS['middle, along the table'], { preferred });
    let p = begin(t);
    for (const mm of [47, 70, 95, 60, 48, 52]) {
      p = moveBridgeTo(p, mm / 1000, t);
      assert.ok(Math.abs(t.lie(p.b, p.raise).height * 1000 - mm) < 4, `${preferred} ${mm}: ${t.lie(p.b, p.raise).height * 1000}`);
      assert.equal(p.b, 0);
    }
    assert.equal(moveBridgeTo(p, 0.2, t).end, 'high');
    const low = moveBridgeTo(p, 0, t);
    assert.equal(low.end, 'low');
    assert.equal(moveBridgeTo(low, 0.047, t).b, 0);
  }
});

test('T-021: a shared shot keeps the slope of a slightly raised bridge', () => {
  const sc = scenarioFromState([createBall(0, 0, 0)], { angle: 0, power: 40, a: 0, b: 0 }, false, 0, false, 2.57 * DEG);
  assert.equal(decodeScenario(encodeScenario(sc)).shot.raise, 2.6);
});
