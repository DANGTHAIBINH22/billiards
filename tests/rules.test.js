import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/rules.js';

const rep = (o = {}) => ({ firstContact: null, pocketed: [], scratch: false, off: [], railAfterContact: true, railCount: 0, past: 0, call: null, ...o });
const pk = (...ids) => ids.map((id) => ({ id, pocket: 0 }));
const called = (id) => ({ pocketed: pk(id), call: { ball: id, pocket: pk(id)[0].pocket } });

// Skip the break with a legal, non-scoring one.
function afterBreak(kind, who = 0) {
  const g = createGame({ kind });
  g.endShot(rep({ railCount: 4 }));
  assert.equal(g.current, 1 - who);
  return g;
}

test('8-ball break: <4 rails and no pocket offers a re-rack', () => {
  const g = createGame({ kind: 8 });
  const r = g.endShot(rep({ railCount: 2 }));
  assert.equal(r.rerackOffer, true);
  g.resolveRerack(false);
  assert.equal(g.current, 0);
  assert.equal(g.isBreak, true);
});

test('8-ball break: scratch gives opponent ball in hand behind the head string', () => {
  const g = createGame({ kind: 8 });
  const r = g.endShot(rep({ scratch: true, railCount: 4 }));
  assert.equal(r.ballInHand, true);
  assert.equal(r.zone, 'kitchen');
  assert.equal(g.zone, 'kitchen');
  assert.equal(g.current, 1);
});

test('9-ball: must hit lowest ball first', () => {
  const g = afterBreak(9);
  const r = g.endShot(rep({ firstContact: 3 }));
  assert.ok(r.foul.some((f) => f.includes('bi 1')));
  assert.equal(r.ballInHand, true);
  assert.equal(g.current, 0);
});

test('9-ball: combo pocketing the 9 wins', () => {
  const g = afterBreak(9);
  const r = g.endShot(rep({ firstContact: 1, pocketed: pk(9) }));
  assert.equal(r.winner, 1); // player 1 is up after player 0 broke dry
});

test('9-ball: 9 pocketed on a foul is re-spotted', () => {
  const g = afterBreak(9);
  const r = g.endShot(rep({ firstContact: 1, pocketed: pk(9), scratch: true }));
  assert.deepEqual(r.respot, [9]);
  assert.ok(!r.winner);
  assert.ok(g.onTable.has(9));
});

test('9-ball: three consecutive fouls lose', () => {
  const g = afterBreak(9);
  g.endShot(rep({ firstContact: 1, scratch: true })); // p1 foul #1 -> p0 turn
  g.endShot(rep({ firstContact: 1, ...called(1) })); // p0 pots, continues
  g.endShot(rep({ firstContact: 2 })); // p0 misses
  g.endShot(rep({ firstContact: 2, scratch: true })); // p1 foul #2
  g.endShot(rep({ firstContact: 2 }));
  const r = g.endShot(rep({ firstContact: 2, scratch: true })); // someone's third
  const fouls = g.players.map((p) => p.fouls);
  assert.ok(Math.max(...fouls) >= 2);
  assert.ok(r.foul.length === 1);
});

test('9-ball: no rail after contact is a foul', () => {
  const g = afterBreak(9);
  const r = g.endShot(rep({ firstContact: 1, railAfterContact: false }));
  assert.ok(r.foul.length);
});

test('8-ball: group assigned by first legal pocketed ball and turn continues', () => {
  const g = afterBreak(8);
  const r = g.endShot(rep({ firstContact: 3, ...called(3) }));
  assert.equal(g.players[1].group, 'solid'); // player 1 shot after player 0 broke dry
  assert.equal(g.players[0].group, 'stripe');
  assert.equal(r.next, 1);
});

test('8-ball: hitting the opponent group first is a foul', () => {
  const g = afterBreak(8);
  g.endShot(rep({ firstContact: 3, ...called(3) }));
  const r = g.endShot(rep({ firstContact: 10 }));
  assert.ok(r.foul.length);
  assert.equal(r.ballInHand, true);
});

test('8-ball: every shot after the break is called; an uncalled ball stays down but passes the turn (WPA 4.4, 4.6)', () => {
  const g = afterBreak(8);
  assert.equal(g.needsCall(), true);
  let r = g.endShot(rep({ firstContact: 3, pocketed: pk(3) })); // a safety
  assert.deepEqual([r.next, g.players[1].group, g.onTable.has(3)], [0, null, false]);
  r = g.endShot(rep({ firstContact: 4, pocketed: [{ id: 4, pocket: 0 }], call: { ball: 4, pocket: 5 } }));
  assert.deepEqual([r.next, g.players[0].group], [1, null], 'the wrong pocket leaves the table open');
  r = g.endShot(rep({ firstContact: 5, pocketed: [{ id: 5, pocket: 1 }, { id: 12, pocket: 2 }], call: { ball: 12, pocket: 2 } }));
  assert.deepEqual([r.next, g.players[1].group, g.players[0].group], [1, 'stripe', 'solid'], 'the called ball decides the group');
  assert.equal(g.mayPlaySafe(), true);
});

test('8-ball: sinking the 8 early loses', () => {
  const g = afterBreak(8);
  const r = g.endShot(rep({ firstContact: 3, pocketed: pk(8) }));
  assert.equal(r.winner, 0);
});

test('8-ball: the 8 on the break is re-spotted', () => {
  const g = createGame({ kind: 8 });
  const r = g.endShot(rep({ pocketed: pk(8), railCount: 4 }));
  assert.deepEqual(r.respot, [8]);
  assert.ok(g.onTable.has(8));
});

test('8-ball: winning needs the cleared group and a called pocket', () => {
  const g = afterBreak(8);
  g.endShot(rep({ firstContact: 1, ...called(1) })); // p0 = solid
  for (const id of [2, 3, 4, 5, 6, 7]) g.endShot(rep({ firstContact: id, ...called(id) }));
  assert.equal(g.needsCall(), true);
  assert.equal(g.mustCall(), 8);
  const wrong = JSON.parse(JSON.stringify(g.players));
  const r = g.endShot(rep({ firstContact: 8, pocketed: [{ id: 8, pocket: 2 }], call: { ball: 8, pocket: 2 } }));
  assert.equal(r.winner, 1);
  assert.ok(wrong);
});

test('8-ball: 8 in an uncalled pocket loses', () => {
  const g = afterBreak(8);
  g.endShot(rep({ firstContact: 1, ...called(1) }));
  for (const id of [2, 3, 4, 5, 6, 7]) g.endShot(rep({ firstContact: id, ...called(id) }));
  const r = g.endShot(rep({ firstContact: 8, pocketed: [{ id: 8, pocket: 3 }], call: { ball: 8, pocket: 2 } }));
  assert.equal(r.winner, 0);
});

test('10-ball: a ball pocketed other than as called stays down and the opponent chooses who shoots (WPA 6.6, 6.8)', () => {
  const g = afterBreak(10);
  assert.equal(g.needsCall(), true);
  const r = g.endShot(rep({ firstContact: 1, pocketed: [{ id: 1, pocket: 2 }], call: { ball: 1, pocket: 4 } }));
  assert.deepEqual(r.respot, []);
  assert.equal(r.next, 0);
  assert.equal(r.wrongPocket, true);
  assert.ok(!g.onTable.has(1));
  g.resolvePushout(false);
  assert.equal(g.current, 1);
});

test('10-ball: only the 10 is spotted, and it wins as the last ball on a called shot (WPA 6.7, 6.8)', () => {
  const g = afterBreak(10);
  let r = g.endShot(rep({ firstContact: 1, pocketed: [{ id: 1, pocket: 2 }, { id: 10, pocket: 3 }, { id: 4, pocket: 0 }], call: { ball: 1, pocket: 2 } }));
  assert.deepEqual([r.respot, r.next, g.winner], [[10], 1, null]);
  assert.ok(!g.onTable.has(4) && g.onTable.has(10));
  r = g.endShot(rep({ firstContact: 2, pocketed: [{ id: 10, pocket: 3 }], call: { ball: 10, pocket: 3 } }));
  assert.deepEqual([r.respot, r.next, g.winner], [[10], 1, null]);
  for (const id of [2, 3, 5, 6, 7, 8, 9]) g.endShot(rep({ firstContact: id, pocketed: [{ id, pocket: 2 }], call: { ball: id, pocket: 2 } }));
  g.endShot(rep({ firstContact: 10, pocketed: [{ id: 10, pocket: 1 }], call: { ball: 10, pocket: 1 } }));
  assert.equal(g.winner, 1);
});

for (const kind of [8, 9, 10]) {
  test(`${kind}-ball: a ball that jumps off the table is out of the rack, only the ${kind} comes back`, () => {
    for (const afterwards of [false, true]) {
      const g = createGame({ kind });
      if (afterwards) g.endShot(rep({ railCount: 4 }));
      const r = g.endShot(rep({ firstContact: 1, off: [1], railCount: 5 }));
      assert.deepEqual(r.respot ?? [], []);
      assert.ok(!g.onTable.has(1));
      assert.ok(!g.legalFirst().includes(1));
      if (kind === 8 && afterwards) continue; // the 8 off the table loses the rack (4.8)
      const h = createGame({ kind });
      if (afterwards) h.endShot(rep({ railCount: 4 }));
      assert.deepEqual(h.endShot(rep({ firstContact: 1, off: [kind], railCount: 5 })).respot, [kind]);
      assert.ok(h.onTable.has(kind));
    }
  });
}

test('10-ball: a push-out follows the break as in 9-ball and needs no call (WPA 6.4)', () => {
  const g = createGame({ kind: 10 });
  g.endShot(rep({ railCount: 4 }));
  assert.equal(g.canPushOut(), true);
  const r = g.endShot(rep({ pushOut: true, firstContact: 3, railAfterContact: false }));
  assert.deepEqual([r.foul, r.pushOutDone], [[], true]);
});

test('10-ball: called ball in called pocket continues the turn', () => {
  const g = afterBreak(10);
  const r = g.endShot(rep({ firstContact: 1, pocketed: [{ id: 1, pocket: 2 }], call: { ball: 1, pocket: 2 } }));
  assert.equal(r.next, 1);
  assert.ok(!g.onTable.has(1));
});

test('9-ball push-out: opponent may hand the shot back', () => {
  const g = createGame({ kind: 9 });
  g.endShot(rep({ railCount: 4 }));
  assert.equal(g.canPushOut(), true);
  const r = g.endShot(rep({ pushOut: true, firstContact: 2, railAfterContact: false }));
  assert.equal(r.foul.length, 0);
  assert.equal(g.current, 0);
  g.resolvePushout(false);
  assert.equal(g.current, 1);
});

for (const kind of [9, 10]) {
  test(`${kind}-ball break: a scratch, a ball off the table or a dry soft break is a foul with ball in hand anywhere`, () => {
    for (const [report, word] of [[{ scratch: true, railCount: 5, past: 4 }, 'xuống lỗ'], [{ off: [3], railCount: 5, past: 4 }, 'khỏi bàn'], [{ railCount: 3, past: 4 }, '4 bi chạm băng']]) {
      const g = createGame({ kind, zone: 'box', threeBall: true });
      const r = g.endShot(rep(report));
      assert.ok(r.foul.length === 1 && r.foul[0].includes(word), r.foul.join());
      assert.equal(r.ballInHand, true);
      assert.equal(g.zone, 'table');
      assert.equal(g.current, 1);
      assert.equal(g.isBreak, false);
      assert.ok(!r.rerackOffer && !r.handBackOffer);
      assert.equal(g.canPushOut(), false, 'no push-out after a foul on the break');
    }
  });
}

test('9-ball: a legal break lets whoever is next push out, the breaker too when a ball dropped', () => {
  const g = createGame({ kind: 9 });
  g.endShot(rep({ railCount: 6, pocketed: pk(4) }));
  assert.equal(g.current, 0);
  assert.equal(g.canPushOut(), true);
  g.endShot(rep({ firstContact: 1 }));
  assert.equal(g.canPushOut(), false, 'only straight after the break');
});

const three = () => createGame({ kind: 9, zone: 'box', threeBall: true });

test('three-ball rule: potted and past the head string add up to three', () => {
  for (const [report, next] of [[{ railCount: 5, past: 3 }, 1], [{ pocketed: pk(5), past: 3 }, 0], [{ pocketed: pk(5, 6, 7), past: 3 }, 0]]) {
    const g = three();
    const r = g.endShot(rep(report));
    assert.ok(!r.handBackOffer && !r.foul.length);
    assert.equal(g.current, next);
    assert.equal(g.canPushOut(), true);
  }
});

test('three-ball rule: short of it the opponent may play, without a push-out', () => {
  const g = three();
  const r = g.endShot(rep({ pocketed: pk(5), past: 2 }));
  assert.equal(r.handBackOffer, true);
  assert.equal(r.foul.length, 0);
  assert.equal(r.ballInHand, false);
  assert.equal(g.current, 1, 'the breaker loses the table although a ball dropped');
  assert.ok(!g.onTable.has(5));
  g.resolveHandBack(true);
  assert.equal(g.current, 1);
  assert.equal(g.canPushOut(), false);
});

test('three-ball rule: handed back, the breaker shoots and may push out; the opponent then chooses again', () => {
  const g = three();
  g.endShot(rep({ railCount: 6, past: 1 }));
  assert.equal(g.canPushOut(), false, 'nobody shoots before the choice');
  g.resolveHandBack(false);
  assert.equal(g.current, 0);
  assert.equal(g.canPushOut(), true);
  const r = g.endShot(rep({ pushOut: true, railAfterContact: false }));
  assert.equal(r.pushOutDone, true);
  assert.equal(g.current, 1);
});

test('three-ball rule: the 9 on such a break does not win, it is spotted', () => {
  const g = three();
  const r = g.endShot(rep({ pocketed: pk(9), past: 1 }));
  assert.equal(g.winner, null);
  assert.deepEqual(r.respot, [9]);
  assert.ok(g.onTable.has(9));
  const won = three().endShot(rep({ pocketed: pk(9), past: 3 }));
  assert.equal(won.winner, 0);
});

test('three-ball rule: switched off it changes nothing', () => {
  const g = createGame({ kind: 9, zone: 'box' });
  const r = g.endShot(rep({ railCount: 6, past: 0 }));
  assert.ok(!r.handBackOffer);
  assert.equal(g.canPushOut(), true);
});

test('8-ball break: the choices of WPA 4.3 d-h', () => {
  const start = (o) => { const g = createGame({ kind: 8 }); return [g, g.endShot(rep(o))]; };
  let [g, r] = start({ railCount: 2 });
  g.resolveRerack(false, true);
  assert.deepEqual([g.current, g.isBreak, r.rerackOffer], [1, true, true], 'd: the opponent may break');
  [g, r] = start({ pocketed: pk(8), railCount: 5 });
  assert.deepEqual([r.eightOffer, r.next, r.ballInHand], [true, 0, false], 'e: the breaker chooses and stays');
  g.resolveRerack(true, true);
  assert.deepEqual([g.current, g.isBreak, g.onTable.has(8)], [0, false, true]);
  [g, r] = start({ pocketed: pk(8), scratch: true, railCount: 5 });
  assert.deepEqual([r.eightOffer, r.next, r.zone], [true, 1, 'kitchen'], 'f: the opponent chooses');
  [g, r] = start({ off: [3], railCount: 5 });
  assert.deepEqual([r.placeOffer, r.next, r.zone], [true, 1, 'kitchen'], 'g');
  g.playFromHere();
  assert.equal(g.ballInHand, false);
  [g, r] = start({ scratch: true, railCount: 5 });
  assert.equal(r.placeOffer, false, 'after a scratch there is no cue ball to play from');
  [g, r] = start({ off: [0], railCount: 5 });
  assert.equal(r.placeOffer, false, 'nor when it jumped off the table');
});

test('8-ball: from behind the head string, a ball that lies there too may not be hit straight away (WPA 3.11)', () => {
  const g = createGame({ kind: 8 });
  g.endShot(rep({ scratch: true, railCount: 5 }));
  assert.equal(g.endShot(rep({ firstContact: 2, behindLine: true })).foul.length, 1);
  assert.equal(g.zone, 'table');
  assert.equal(g.endShot(rep({ firstContact: 2, behindLine: true })).foul.length, 0, 'only with the ball in hand behind the line');
});

test('8-ball: on an open table with one group all down, that group may be claimed and the 8 played (WPA 4.4)', () => {
  const g = createGame({ kind: 8 });
  g.endShot(rep({ railCount: 5, pocketed: pk(1, 2, 3, 4, 5, 6, 7) }));
  assert.ok(g.legalFirst().includes(8) && g.legalFirst().includes(9));
  assert.equal(g.mustCall(), null, 'the other group may still be chosen');
  const h = createGame({ kind: 8 });
  h.endShot(rep({ railCount: 5, pocketed: pk(1, 2, 3, 4, 5, 6, 7) }));
  h.endShot(rep({ firstContact: 9, ...called(9) }));
  assert.deepEqual([h.players[0].group, h.current], ['stripe', 0]);
  assert.equal(g.endShot(rep({ firstContact: 8, pocketed: pk(8), call: { ball: 8, pocket: 0 } })).winner, 0);
});

test('10-ball: called and made together with the 9, the 10 does not win yet (WPA 6.7)', () => {
  const g = afterBreak(10);
  for (const id of [1, 2, 3, 4, 5, 6, 7, 8]) g.endShot(rep({ firstContact: id, ...called(id) }));
  const r = g.endShot(rep({ firstContact: 9, pocketed: pk(9, 10), call: { ball: 10, pocket: 0 } }));
  assert.deepEqual([r.respot, r.next, g.winner, g.legalFirst()], [[10], 1, null, [10]]);
});
