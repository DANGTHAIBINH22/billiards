// Playing a shot again (T-015): the game goes back to what it knew before the shot, and nothing of the shot is left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, memoryOf } from '../js/rules.js';
import { createGhost, createQSkills } from '../js/solo.js';

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shot such as the table might report: mostly legal, now and then a scratch, a miss, a ball off the table or a push-out. */
function anyShot(g, rand) {
  const legal = g.legalFirst();
  const first = rand() < 0.8 ? legal[Math.floor(rand() * legal.length)] : rand() < 0.5 ? null : 1 + Math.floor(rand() * g.maxBall);
  const onTable = Array.from({ length: g.maxBall }, (_, i) => i + 1).filter((id) => !g.players.some((p) => p.pocketed.includes(id)));
  const pocketed = first === null ? [] : onTable.filter(() => rand() < 0.15).map((id) => ({ id, pocket: Math.floor(rand() * 6) }));
  if (first !== null && rand() < 0.5 && onTable.includes(first) && !pocketed.some((p) => p.id === first)) pocketed.push({ id: first, pocket: 3 });
  const lost = onTable.find((id) => !pocketed.some((p) => p.id === id));
  const call = pocketed.length ? { ball: pocketed.at(-1).id, pocket: pocketed.at(-1).pocket } : null;
  return {
    firstContact: first, pocketed, scratch: rand() < 0.12, off: rand() < 0.06 && lost ? [lost] : [], railAfterContact: rand() < 0.9,
    railCount: Math.floor(rand() * 7), past: Math.floor(rand() * 5), call, pushOut: rand() < 0.3, doubleHit: rand() < 0.05,
  };
}

/** What the players answer when the rules ask something. */
function answer(g, res, yes) {
  if (res?.rerackOffer || res?.eightOffer) g.resolveRerack(yes, !yes);
  else if (res?.placeOffer && yes) g.playFromHere();
  else if (res?.handBackOffer) g.resolveHandBack(yes);
  else if (res?.wrongPocket || res?.pushOutDone) g.resolvePushout(yes);
}

/** All that can be seen of a game from outside. */
const seen = (g) => structuredClone({
  kind: g.kind, players: g.players, current: g.current, isBreak: g.isBreak, ballInHand: g.ballInHand, zone: g.zone, winner: g.winner, message: g.message,
  legal: g.winner === null ? g.legalFirst() : null, needsCall: g.needsCall(), pushOut: g.canPushOut(), rackOver: g.rackOver ?? null, score: g.score ?? null, rows: g.rows?.() ?? null,
});

const GAMES = {
  '8-ball': () => createGame({ kind: 8 }),
  '9-ball, three-ball rule': () => createGame({ kind: 9, zone: 'box', threeBall: true }),
  '10-ball': () => createGame({ kind: 10 }),
  'ghost, 8-ball': () => createGhost({ kind: 8, race: 3 }),
  'ghost, 9-ball': () => createGhost({ kind: 9, race: 3 }),
  'Q-Skills': () => createQSkills({ best: 40 }),
};

for (const [name, make] of Object.entries(GAMES)) {
  test(`AC3 ${name}: any shot can be taken back and played again with the same outcome`, () => {
    const rand = seeded(11);
    let taken = 0;
    let ends = 0;
    for (let n = 0; n < 60; n++) {
      const g = make();
      for (let shots = 0; shots < 80 && g.winner === null; shots++) {
        if (g.rackOver) g.nextRack();
        const before = seen(g);
        const memory = g.save();
        const report = anyShot(g, rand);
        const yes = rand() < 0.5;
        const play = () => { const res = g.endShot(report); answer(g, res, yes); return structuredClone(res); };
        const res = play();
        const after = seen(g);
        ends += g.winner !== null || !!g.rackOver;
        g.restore(memory);
        assert.deepEqual(seen(g), before);
        assert.deepEqual(play(), res);
        assert.deepEqual(seen(g), after);
        taken++;
      }
    }
    assert.ok(taken > 300, `${taken} shots`);
    assert.ok(ends > 20, `${ends} of them ended a rack or a game`);
  });
}

test('AC3 a memory is a copy: playing on does not change it, nor does using it twice', () => {
  const g = createGame({ kind: 9 });
  const memory = g.save();
  const copy = structuredClone(memory);
  for (let twice = 0; twice < 2; twice++) {
    g.endShot({ firstContact: 1, pocketed: [{ id: 2, pocket: 0 }], scratch: true, off: [], railAfterContact: true, railCount: 5, past: 5, call: null });
    assert.equal(g.players[0].fouls, 1);
    assert.deepEqual(memory, copy);
    g.restore(memory);
    assert.deepEqual([g.players[0].fouls, g.players[0].pocketed, g.onTable.has(2), g.current], [0, [], true, 0]);
  }
  assert.ok(Object.values(memoryOf(g)).every((v) => typeof v !== 'function'));
});

test('AC4 Q-Skills: a test with a shot played again is no personal best', () => {
  const finish = (g) => {
    g.endShot({ firstContact: 1, pocketed: [{ id: 1, pocket: 0 }], scratch: false, off: [], railAfterContact: true, railCount: 5, past: 5, call: null });
    g.inning = 10;
    g.endShot({ firstContact: null, pocketed: [], scratch: false, off: [], railAfterContact: false, railCount: 0, past: 0, call: null });
    return g.rackOver.text;
  };
  assert.match(finish(createQSkills({ best: 0 })), /Điểm cao nhất của bạn/);
  const g = createQSkills({ best: 0 });
  const memory = g.save();
  g.endShot({ firstContact: 1, pocketed: [], scratch: true, off: [], railAfterContact: true, railCount: 5, past: 5, call: null });
  assert.equal(g.points, -1);
  g.restore(memory);
  g.retaken = true;
  assert.equal(g.points, 0);
  assert.match(finish(g), /không lưu điểm/);
});
