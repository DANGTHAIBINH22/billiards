// One-player games (T-012 AC13).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, INNINGS, bandOf, createGhost, createQSkills, loadScores, saveScore } from '../js/solo.js';

const shot = (over = {}) => ({ firstContact: 1, pocketed: [], scratch: false, off: [], railAfterContact: true, railCount: 5, past: 5, call: null, pushOut: false, ...over });
const down = (...ids) => ids.map((id) => ({ id, pocket: 3 }));
const win9 = (g) => { g.endShot(shot()); g.endShot(shot({ pocketed: down(9) })); };

test('AC13 ghost: whatever the break does, the player goes on with ball in hand', () => {
  for (const report of [shot(), shot({ pocketed: down(2) }), shot({ scratch: true }), shot({ railCount: 1 }), shot({ off: [0] }), shot({ firstContact: null, railCount: 0 })]) {
    for (const kind of [8, 9, 10]) {
      const g = createGhost({ kind, race: 3 });
      const res = g.endShot(report);
      assert.deepEqual([g.current, g.ballInHand, g.zone, g.isBreak, g.rackOver, g.canPushOut()], [0, true, 'table', false, null, false]);
      assert.deepEqual(g.score, [0, 0]);
      assert.equal(res.rerackOffer, undefined);
    }
  }
});

test('AC13 ghost: the 9 on a legal break wins the rack, on a scratch it comes back', () => {
  const g = createGhost({ kind: 9 });
  g.endShot(shot({ pocketed: down(9) }));
  assert.deepEqual(g.score, [1, 0]);
  const h = createGhost({ kind: 9 });
  assert.deepEqual(h.endShot(shot({ pocketed: down(9), scratch: true })).respot, [9]);
  assert.deepEqual(h.score, [0, 0]);
});

test('AC13 ghost: a miss, a foul or a scratch loses the rack, a pot goes on', () => {
  for (const bad of [shot(), shot({ firstContact: 3 }), shot({ pocketed: down(1), scratch: true }), shot({ pocketed: down(9), firstContact: 2 })]) {
    const g = createGhost({ kind: 9 });
    g.endShot(shot());
    g.endShot(shot({ pocketed: down(1) }));
    assert.equal(g.rackOver, null);
    assert.deepEqual(g.legalFirst(), [2]);
    g.endShot(bad.firstContact === 1 ? { ...bad, firstContact: 2 } : bad.firstContact === 2 ? { ...bad, firstContact: 5 } : bad);
    assert.deepEqual(g.score, [0, 1]);
    assert.ok(g.rackOver && g.winner === null);
    assert.equal(g.endShot(shot()), null, 'nothing counts until the next rack');
  }
});

test('AC13 ghost: first to the race wins, and each rack starts afresh', () => {
  const g = createGhost({ kind: 9, race: 3 });
  for (let i = 1; i <= 3; i++) {
    assert.equal(g.isBreak, true);
    win9(g);
    assert.equal(g.score[0], i);
    assert.equal(g.winner, i === 3 ? 0 : null);
    if (i < 3) g.nextRack();
  }
  const h = createGhost({ kind: 10, race: 3 });
  for (let i = 0; i < 3; i++) { if (i) h.nextRack(); h.endShot(shot()); h.endShot(shot()); }
  assert.equal(h.winner, 1);
});

test('AC13 ghost at 8-ball: clear one group, then the called 8', () => {
  const g = createGhost({ kind: 8 });
  g.endShot(shot());
  for (let id = 1; id <= 7; id++) pot(g, id);
  assert.deepEqual(g.legalFirst(), [8]);
  assert.equal(g.needsCall(), true);
  g.endShot(shot({ firstContact: 8, pocketed: down(8), call: { ball: 8, pocket: 3 } }));
  assert.deepEqual(g.score, [1, 0]);
});

const pot = (g, id) => g.endShot(shot({ firstContact: id, pocketed: down(id), call: { ball: id, pocket: 3 } }));

test('AC13 Q-Skills: a perfect inning is 20 points, ten of them 200', () => {
  const g = createQSkills();
  for (let n = 1; n <= INNINGS; n++) {
    assert.equal(g.inning, n);
    g.endShot(shot());
    for (let id = 15; id >= 6; id--) pot(g, id);
    assert.equal(g.points, 10);
    for (let id = 1; id <= 5; id++) { assert.deepEqual(g.legalFirst(), [id]); pot(g, id); }
    assert.equal(g.total, 20 * n);
    assert.ok(g.rackOver);
    if (n < INNINGS) g.nextRack();
  }
  assert.equal(g.winner, 0);
});

test('AC13 Q-Skills: balls on the break count one each, unless the cue ball is lost', () => {
  const g = createQSkills();
  g.endShot(shot({ pocketed: down(4, 9) }));
  assert.equal(g.points, 2);
  for (const [bad, points] of [[{ scratch: true }, -1], [{ off: [0] }, -2]]) {
    const h = createQSkills();
    h.endShot(shot({ pocketed: down(4, 9), ...bad }));
    assert.deepEqual([h.points, h.onTable.size, h.ballInHand, h.zone], [points, 13, true, 'kitchen']);
  }
  const miss = createQSkills();
  assert.equal(miss.endShot(shot({ firstContact: null })).rerack, true);
  assert.deepEqual([miss.points, miss.inning, miss.isBreak], [-1, 1, true]);
});

test('AC13 Q-Skills: a miss, the wrong pocket or a scratch ends the inning', () => {
  for (const over of [{}, { pocketed: down(7), call: { ball: 7, pocket: 2 } }, { pocketed: down(7), call: { ball: 7, pocket: 3 }, scratch: true }]) {
    const g = createQSkills();
    g.endShot(shot());
    pot(g, 6);
    g.endShot(shot({ firstContact: 7, ...over }));
    assert.deepEqual([g.total, g.inning], [1, 2]);
  }
});

test('AC13 Q-Skills: two balls on the way into the last five count one each, then rotation starts', () => {
  const g = createQSkills();
  g.endShot(shot());
  for (let id = 15; id >= 7; id--) pot(g, id);
  g.endShot(shot({ firstContact: 6, pocketed: down(6, 5), call: { ball: 6, pocket: 3 } }));
  assert.equal(g.points, 11);
  assert.equal(g.mustCall(), 1);
  g.endShot(shot({ firstContact: 1, pocketed: down(3), call: { ball: 3, pocket: 3 } }));
  assert.equal(g.total, 11, 'the 3 out of turn is a miss');
});

test('AC13 Q-Skills: moving the cue ball costs a point, once, straight after the break only', () => {
  const g = createQSkills();
  assert.equal(g.canMoveCue(), false);
  g.endShot(shot());
  g.moveCue();
  g.moveCue();
  assert.deepEqual([g.points, g.ballInHand], [-1, true]);
  pot(g, 6);
  assert.deepEqual([g.canMoveCue(), g.ballInHand], [false, false]);
});

test('AC13 Q-Skills: bands, and scores kept on this device', () => {
  assert.deepEqual([-3, 0, 30, 31, 90, 200].map(bandOf), [BANDS[0][1], BANDS[0][1], BANDS[0][1], BANDS[1][1], BANDS[2][1], BANDS[6][1]]);
  const m = new Map();
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.deepEqual(loadScores(store), []);
  saveScore(42, store);
  saveScore(17, store);
  assert.deepEqual(loadScores(store), [42, 17]);
  m.forEach((_, k) => m.set(k, '{broken'));
  assert.deepEqual(loadScores(store), []);
  const own = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
  try { assert.deepEqual(loadScores(), []); saveScore(5); } finally { if (own) Object.defineProperty(globalThis, 'localStorage', own); else delete globalThis.localStorage; }
  assert.deepEqual(loadScores(null), []);
  saveScore(1, null);
});
