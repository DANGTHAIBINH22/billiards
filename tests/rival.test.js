// The computer as an opponent: it plays by the rules, with the errors of its level, and never gets a rack stuck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { R, TABLE, createBall, POCKETS } from '../js/physics.js';
import { createGame } from '../js/rules.js';
import { inZone } from '../js/racks.js';
import { answer, drain, goesNowhere, relay, think } from '../js/rival/think.js';
import { createThinker } from '../js/rival/rival.js';
import { lanes, lineUp, seesAny } from '../js/rival/see.js';
import { clearOfTable, outside, seatFor, standFor, walkBetween } from '../js/rival/stand.js';
import { seeded } from '../tools/rival-league.mjs';

/** A game under way with these balls on the table; `set` changes what the game remembers. */
function position({ kind, balls, group = null, ...set }) {
  const g = createGame({ kind, race: 3 });
  Object.assign(g, { isBreak: false, ballInHand: false, zone: 'table', ...set });
  g.onTable.clear();
  for (const id of Object.keys(balls)) if (Number(id)) g.onTable.add(Number(id));
  if (group) { g.players[g.current].group = group; g.players[1 - g.current].group = group === 'solid' ? 'stripe' : 'solid'; }
  return { g, ctx: (level = 'pro') => ({ level, memory: g.save(), balls: Object.entries(balls).map(([id, [x, y]]) => ({ id: Number(id), x, y, active: true })) }) };
}
const choose = (ctx, seed = 1) => drain(think(ctx, { rand: seeded(seed) }));

test('an open ball is played without a word: it is obvious where it goes', () => {
  const { ctx } = position({ kind: 10, balls: { 0: [0.2, 0.1], 1: [0.75, 0.35], 10: [-0.9, -0.3] } });
  const plan = choose(ctx());
  assert.equal(plan.type, 'pot');
  assert.equal(plan.first, 1);
  assert.equal(plan.call, null);
  assert.ok(plan.chance > 0.8);
});

test('with no ball in sight it goes off a cushion', () => {
  const wall = Object.fromEntries([[2, -0.12], [3, -0.06], [4, 0], [5, 0.06], [6, 0.12]].map(([id, y]) => [id, [-0.75, y]]));
  const { ctx } = position({ kind: 9, balls: { 0: [-1, 0], 1: [0.4, 0], 9: [1.1, 0.5], ...wall } });
  const plan = choose(ctx('good'));
  assert.equal(plan.type, 'kick');
  assert.equal(plan.first, 1);
});

test('the cue ball in hand is put where it may go, and only then', () => {
  for (const zone of ['table', 'kitchen']) {
    const { ctx } = position({ kind: 8, group: 'solid', ballInHand: true, zone, balls: { 0: [0, 0], 1: [0.6, 0.3], 3: [0.2, -0.3], 8: [0.9, 0], 12: [-0.2, 0.4] } });
    const plan = choose(ctx('good'));
    assert.ok(plan.cue && inZone(zone, plan.cue.x, plan.cue.y), zone);
  }
  const { ctx } = position({ kind: 8, group: 'solid', balls: { 0: [0, 0], 1: [0.6, 0.3], 8: [0.9, 0], 12: [-0.2, 0.4] } });
  assert.equal(choose(ctx('good')).cue, null);
});

test('on the 8 it calls the 8 or plays safe, never another ball', () => {
  const { ctx } = position({ kind: 8, group: 'solid', balls: { 0: [0.3, 0], 8: [0.8, 0.3], 12: [0, 0.4], 13: [-0.6, -0.2] } });
  const plan = choose(ctx('casual'));
  assert.equal(plan.first, 8);
  assert.ok(plan.call === null || plan.call.ball === 8);
  assert.equal(plan.safe, plan.type === 'safe');
});

test('the time it may take is kept, and a plan comes out all the same', () => {
  const { ctx } = position({ kind: 8, balls: Object.fromEntries([[0, [0, 0]], ...Array.from({ length: 15 }, (_, i) => [i + 1, [-1 + 0.14 * i, i % 2 ? 0.3 : -0.35]])]) });
  let steps = 0;
  const plan = drain(think(ctx('pro'), { rand: seeded(1), late: (share) => ++steps > 40 * share }));
  assert.ok(plan.shot && Number.isFinite(plan.shot.angle) && plan.sims < 120, `${plan.sims}`);
  assert.ok(drain(think(ctx('pro'), { rand: seeded(1), late: () => true })).shot, 'no time at all');
});

test('thinking leaves the game and the balls as they were', () => {
  const { g, ctx } = position({ kind: 9, balls: { 0: [0, 0], 3: [0.6, 0.3], 9: [0.9, 0] } });
  const c = ctx('good');
  const before = structuredClone(c);
  choose(c);
  answer('takeShot', c);
  assert.deepEqual(c, before);
  assert.deepEqual([...g.onTable], [3, 9]);
});

test('every question of the rules gets an answer, and the good table is kept', () => {
  const easy = { 0: [0.4, 0.2], 1: [0.95, 0.45], 8: [0.6, -0.2], 9: [0.9, 0] };
  const { g, ctx } = position({ kind: 8, balls: easy });
  for (const q of ['playOn', 'keepEight', 'breakSelf', 'fromHere', 'spotBall', 'rackAgain']) assert.equal(typeof answer(q, ctx('good')), 'boolean', q);
  const nine = position({ kind: 9, balls: { 0: [0.4, 0.2], 1: [0.95, 0.45], 9: [0.6, -0.2] }, pendingPushout: { pusher: 1 } });
  assert.equal(answer('takeShot', nine.ctx('good')), true);
  assert.equal(answer('takeTable', nine.ctx('good')), true);
  assert.throws(() => answer('what', ctx()));
  assert.equal(goesNowhere(g), false);
  assert.equal(goesNowhere({ dry: 16 }), true);
});

test('shots without a ball down are counted, and the count goes with the game', () => {
  const g = createGame({ kind: 9 });
  const shot = (pocketed) => g.endShot({ firstContact: Math.min(...g.onTable), pocketed, scratch: false, off: [], railAfterContact: true, railCount: 5, past: 5, doubleHit: false, call: null, pushOut: false });
  shot([]); shot([]);
  assert.equal(g.dry, 2);
  const kept = g.save();
  shot([{ id: 1, pocket: 0 }]);
  assert.equal(g.dry, 0);
  g.restore(kept);
  assert.equal(g.dry, 2);
  g.stalemate();
  assert.equal(g.dry, 0);
});

test('chances: a ball by the pocket is easier than a long thin one, a blocked one cannot be seen', () => {
  const balls = Array.from({ length: 16 }, (_, i) => Object.assign(createBall(i), { active: false }));
  const put = (id, x, y) => Object.assign(balls[id], { x, y, active: true });
  put(0, 0.7, 0.2); put(1, 1.05, 0.45);
  const near = lanes(balls, balls[1]).find((l) => l.pocket === 3);
  assert.ok(lineUp(balls, balls[0], balls[1], near, 0.004).chance > 0.9);
  put(0, -1.1, 0.5);
  assert.ok(lineUp(balls, balls[0], balls[1], near, 0.004).chance < 0.75);
  put(2, 0, 0.475);
  assert.equal(lineUp(balls, balls[0], balls[1], near, 0.004), null);
  assert.equal(POCKETS.length, 6);
  put(3, -1.02, 0.56); put(4, -1.03, 0.49); put(5, -1.04, 0.43);
  assert.equal(seesAny(balls, balls[0], balls[1]), false);
});

test('laid once more for a steeper cue, the ball still leaves for the pocket', () => {
  const { ctx } = position({ kind: 9, balls: { 0: [0.2, 0.1], 1: [0.75, 0.35], 9: [-0.9, -0.3] } });
  const plan = choose(ctx());
  const angle = relay(ctx(), plan, { ...plan.shot, elev: plan.shot.elev + 0.05 });
  assert.ok(Math.abs(angle - plan.shot.angle) < 0.03);
});

test('without a worker, and with one that fails, it thinks in slices', async () => {
  const { ctx } = position({ kind: 9, balls: { 0: [0.2, 0.1], 1: [0.75, 0.35], 9: [-0.9, -0.3] } });
  assert.ok((await createThinker().think(ctx('new'))).shot); // there is no Worker here
  globalThis.Worker = class {};
  const broken = { postMessage() { setTimeout(() => this.onerror(), 5); }, terminate() {} };
  assert.ok((await createThinker({ makeWorker: () => broken }).think(ctx('new'))).shot);
  const good = { postMessage({ id }) { setTimeout(() => this.onmessage({ data: { id, result: 'plan' } }), 1); } };
  assert.equal(await createThinker({ makeWorker: () => good }).think(ctx('new')), 'plan');
  delete globalThis.Worker;
});

test('nobody stands in the table, walks through it, or sits in the way', () => {
  const rand = seeded(3);
  let from = { x: 2, y: 1.3 };
  for (let i = 0; i < 60; i++) {
    const cue = { x: (rand() * 2 - 1) * (TABLE.hx - R), y: (rand() * 2 - 1) * (TABLE.hy - R) };
    const to = standFor(cue, rand() * 2 * Math.PI);
    assert.ok(outside(to) > 0.16);
    const walk = walkBetween(from, to);
    for (let k = 0; k <= 1; k += 0.05) assert.ok(outside(walk.at(k)) > 0.1, `through the table at ${k.toFixed(2)}`);
    const end = walk.at(1);
    assert.ok(Math.hypot(end.x - to.x, end.y - to.y) < 0.02 && walk.seconds < 5);
    for (const aspect of [0.46, 1.8]) {
      const seat = seatFor({ now: from, player: to, balls: [cue], aspect });
      assert.ok(Math.hypot(seat.pos[0] - to.x, seat.pos[1] - to.y) > 1);
      assert.ok(outside({ x: seat.pos[0], y: seat.pos[1] }) > 0.5);
    }
    from = to;
  }
  assert.deepEqual(clearOfTable({ x: 3, y: 0 }), { x: 3, y: 0 });
});
