// T-022: in 8- and 10-ball only what is not obvious has to be called: a bank, a combination, a carom, a kick (WPA 1.7).
// Every shot here is played on the real engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { R, TABLE, POCKETS, createBall, isMoving, simulate, stepWorld, strike } from '../js/physics.js';
import { cutShot } from '../js/aim.js';
import { looksPlain } from '../js/call.js';
import { createGame, readShot, watchShot } from '../js/rules.js';

const D = 2 * R;
const at = (p, q) => Math.atan2(q.y - p.y, q.x - p.x);
const back = (p, a, d) => ({ x: p.x - d * Math.cos(a), y: p.y - d * Math.sin(a) });
const table = (places) => Object.entries(places).map(([id, p]) => createBall(Number(id), p.x, p.y)).sort((p, q) => p.id - q.id);

function play(places, angle, speed, extra = {}) {
  const balls = table(places);
  const events = [];
  const watch = watchShot(balls);
  strike(balls[0], angle, speed, 0, 0);
  for (let t = 0; t < 25 && isMoving(balls); t += 1 / 480) {
    const seen = events.length;
    stepWorld(balls, 1 / 480, events, t);
    watch.step(balls, events.slice(seen));
  }
  return readShot(events, { past: watch.past, ...extra });
}
/** What the prediction makes of the same shot, which is all looksPlain gets. */
function plainToSee(places, angle, speed) {
  const balls = table(places);
  const work = table(places);
  strike(work[0], angle, speed, 0, 0);
  return looksPlain(simulate(work, { tMax: 2.5 }).events, balls);
}

const corner = { x: TABLE.hx, y: TABLE.hy };
const first = 3;

/** Looks for the angle at which `want` holds: these shots depend on throw and rebound. */
function search(places, mid, speed, want, span = 0.12, steps = 240, extra) {
  for (let i = 0; i <= steps; i++) {
    const a = mid + (i % 2 ? 1 : -1) * (Math.ceil(i / 2) / steps) * 2 * span;
    const r = play(places, a, speed, extra);
    if (want(r)) return { angle: a, report: r };
  }
  return assert.fail('no such shot found');
}
const drops = (id, pocket) => (r) => !r.scratch && r.pocketed.some((p) => p.id === id && p.pocket === pocket);

const SHOTS = {
  straight() {
    const s = cutShot({ x: 0.7, y: 0.2 }, corner, 30, 0.6);
    const places = { 0: s.cue, [first]: { x: 0.7, y: 0.2 } };
    return { places, speed: 2.2, ...search(places, s.angle, 2.2, drops(first, 3)), ball: first };
  },
  bank() { // across the table and back into the side pocket
    const b = { x: 0.25, y: -0.1 };
    const wall = TABLE.hy - R;
    const a = at(b, { x: 0, y: 2 * wall + TABLE.hy });
    const places = { 0: back(b, a, 0.35), [first]: b };
    return { places, speed: 2.8, ...search(places, a, 2.8, drops(first, 4)), ball: first };
  },
  combination() {
    const g = { x: 0.95, y: 0.33 };
    const a = at(g, corner);
    const f = back(g, a, 0.16);
    const places = { 0: back(f, a, 0.4), [first]: f, 5: g };
    return { places, speed: 2, ...search(places, a, 2, (r) => drops(5, 3)(r) && !drops(first, 3)(r), 0.02), ball: 5 };
  },
  kick() { // the cue ball goes round by a rail first
    const b = { x: 1.1, y: 0.5 };
    const wall = TABLE.hy - R;
    const cue = { x: 0.1, y: 0.2 };
    const places = { 0: cue, [first]: b };
    return { places, speed: 2.4, ...search(places, at(cue, { x: b.x, y: -2 * wall - b.y }), 2.4, (r) => r.firstContact === first && drops(first, 3)(r), 0.1, 900), ball: first };
  },
};
const shots = Object.fromEntries(Object.entries(SHOTS).map(([name, make]) => [name, make()]));

test('a ball sent straight into its pocket calls itself, nothing else does', () => {
  assert.deepEqual(shots.straight.report.plain, { ball: first, pocket: 3 });
  for (const name of ['bank', 'combination', 'kick']) assert.equal(shots[name].report.plain, null, name);
});

test('straight shots at every pocket, thin and full, soft and hard, are all taken as obvious', () => {
  let made = 0;
  for (const [i, p] of POCKETS.entries()) {
    for (const b of [{ x: 0.3, y: 0.1 }, { x: -0.5, y: -0.25 }, { x: 0.8, y: 0.4 }, { x: -0.15, y: 0.3 }]) {
      for (const cut of [0, 20, 40, -40, 60, -60]) {
        const mouth = { x: Math.sign(p.x) * TABLE.hx, y: Math.sign(p.y) * TABLE.hy };
        const s = cutShot(b, mouth, cut, 0.4);
        if (!s || Math.abs(s.cue.x) > TABLE.hx - R || Math.abs(s.cue.y) > TABLE.hy - R) continue;
        for (const speed of [1.5, 3.5]) {
          const r = play({ 0: s.cue, [first]: b }, s.angle, speed);
          if (!r.pocketed.some((q) => q.id === first && q.pocket === i)) continue;
          made++;
          assert.deepEqual(r.plain, { ball: first, pocket: i }, `${i} ${JSON.stringify(b)} cut ${cut} at ${speed}`);
          assert.ok(plainToSee({ 0: s.cue, [first]: b }, s.angle, speed));
        }
      }
    }
  }
  assert.ok(made > 60, `${made} balls went in`);
});

test('along the rail: touching the cushion on the way does not make it a bank', () => {
  const b = { x: 0.7, y: TABLE.hy - R };
  const places = { 0: { x: 0.2, y: TABLE.hy - R - 0.02 }, [first]: b };
  const { report } = search(places, at(places[0], b), 1.6, drops(first, 3), 0.06, 400);
  assert.deepEqual(report.plain, { ball: first, pocket: 3 });
});

test('before the shot: straight ones are seen for what they are, also when aimed a little off; the others are not', () => {
  const s = shots.straight;
  for (const off of [0, 0.01, -0.01]) assert.equal(plainToSee(s.places, s.angle + off, s.speed), true, `${off}`);
  for (const name of ['bank', 'combination', 'kick']) assert.equal(plainToSee(shots[name].places, shots[name].angle, shots[name].speed), false, name);
  assert.equal(plainToSee({ 0: { x: 0, y: 0 }, [first]: { x: 0.8, y: 0.4 } }, Math.PI, 1), false, 'nothing is hit');
});

const start = (kind, { onTable, group } = {}) => {
  const g = createGame({ kind });
  Object.assign(g, { isBreak: false, ballInHand: false, zone: 'table' });
  g.onTable.clear();
  for (const id of onTable) g.onTable.add(id);
  if (group) { g.players[0].group = group; g.players[1].group = group === 'solid' ? 'stripe' : 'solid'; }
  return g;
};
const again = (s, extra) => play(s.places, s.angle, s.speed, extra);

test('8-ball: a straight pot goes on without a call and gives the group; a bank, a combination or a kick only when called', () => {
  let g = start(8, { onTable: [3, 5, 8, 12] });
  g.endShot(shots.straight.report);
  assert.deepEqual([g.current, g.players[0].group], [0, 'solid']);
  for (const name of ['bank', 'combination', 'kick']) {
    const s = shots[name];
    g = start(8, { onTable: [3, 5, 8, 12] });
    const r = g.endShot(s.report);
    assert.deepEqual([r.foul, g.current, g.players[0].group, g.onTable.has(s.ball)], [[], 1, null, false], name);
    assert.match(r.message, /chưa chỉ lỗ/);
    g = start(8, { onTable: [3, 5, 8, 12] });
    g.endShot(again(s, { call: { ball: s.ball, pocket: s.report.pocketed.find((p) => p.id === s.ball).pocket } }));
    assert.deepEqual([g.current, g.players[0].group], [0, 'solid'], `${name}, called`);
  }
});

test('10-ball: a straight pot goes on without a call; an uncalled bank stays down and the opponent chooses who shoots', () => {
  let g = start(10, { onTable: [3, 5, 10] });
  g.endShot(shots.straight.report);
  assert.equal(g.current, 0);
  for (const name of ['bank', 'combination', 'kick']) {
    g = start(10, { onTable: [3, 5, 10] });
    const r = g.endShot(shots[name].report);
    assert.deepEqual([r.wrongPocket, g.current], [true, 1], name);
    assert.match(r.why, /chưa chỉ lỗ/);
  }
});

test('a pocket called without a ball is meant for the ball that is hit first', () => {
  const pocket = 4;
  for (const kind of [8, 10]) {
    const g = start(kind, { onTable: [3, 5, 8, 10] });
    g.endShot(again(shots.bank, { call: { ball: null, pocket } }));
    assert.equal(g.current, 0);
    const h = start(kind, { onTable: [3, 5, 8, 10] });
    const r = h.endShot(again(shots.combination, { call: { ball: null, pocket: 3 } }));
    assert.equal(h.current, 1, 'a combination has to name the ball');
    assert.match(r.message, /không đúng như đã chỉ/);
  }
});

test('what was called goes before what is obvious', () => {
  const g = start(10, { onTable: [3, 5, 10] });
  assert.equal(g.endShot(again(shots.straight, { call: { ball: 3, pocket: 0 } })).wrongPocket, true);
});

test('8-ball: a safety is called, and then a straight pot passes the turn as well (4.6); 10-ball has no such call (6.5)', () => {
  const g = start(8, { onTable: [3, 5, 8, 12], group: 'solid' });
  assert.equal(g.mayPlaySafe(), true);
  const r = g.endShot(again(shots.straight, { safe: true }));
  assert.deepEqual([r.foul, g.current, g.onTable.has(3)], [[], 1, false]);
  assert.match(r.message, /chạy đạn/);
  const h = start(10, { onTable: [3, 5, 10] });
  assert.equal(h.mayPlaySafe(), false);
  h.endShot(again(shots.straight, { safe: true }));
  assert.equal(h.current, 0);
});

test('the 8 straight in wins without a call; off a rail uncalled, or in a called safety, it loses; called, the bank wins', () => {
  const as8 = (r) => JSON.parse(JSON.stringify(r).replaceAll(`"id":${first}`, '"id":8').replaceAll(`"ball":${first}`, '"ball":8').replace(`"firstContact":${first}`, '"firstContact":8'));
  const eight = () => start(8, { onTable: [8, 12], group: 'solid' });
  const end = (report) => { const g = eight(); g.endShot(report); return [g.winner, g.ending.text]; };
  assert.equal(end(as8(shots.straight.report))[0], 0);
  const [winner, text] = end(as8(shots.bank.report));
  assert.equal(winner, 1);
  assert.match(text, /chưa chỉ lỗ/);
  assert.equal(end({ ...as8(shots.straight.report), safe: true })[0], 1);
  assert.equal(end({ ...as8(shots.bank.report), call: { ball: 8, pocket: 4 } })[0], 0);
});

test('10-ball: the 10 straight in as the last ball wins without a call', () => {
  const g = start(10, { onTable: [10] });
  g.endShot({ ...shots.straight.report, firstContact: 10, pocketed: [{ id: 10, pocket: 3 }], plain: { ball: 10, pocket: 3 } });
  assert.equal(g.winner, 0);
});
