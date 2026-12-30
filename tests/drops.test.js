import test from 'node:test';
import assert from 'node:assert/strict';
import { POCKETS, R, TABLE, createBall, stepWorld, sunk } from '../js/physics.js';
import { createDrops, ROOM_IN } from '../js/drops.js';

const STEP = 1 / 480;
const corner = POCKETS.findIndex((p) => p.x > 0 && p.y > 0);
const side = POCKETS.findIndex((p) => p.x === 0 && p.y > 0);

/** Roll one ball at the pocket with the real engine and hand it over the way the game does. */
function pot(drops, pocket, id, speed, off = 0) {
  const p = POCKETS[pocket];
  const b = createBall(id, 0, 0);
  const a = p.x === 0 ? Math.PI / 2 : Math.PI / 4;
  Object.assign(b, { x: p.x - 0.35 * Math.cos(a) - off * Math.sin(a), y: p.y - 0.35 * Math.sin(a) + off * Math.cos(a) });
  Object.assign(b, { vx: speed * Math.cos(a), vy: speed * Math.sin(a), wx: -speed * Math.sin(a) / R, wy: speed * Math.cos(a) / R });
  const events = [];
  for (let t = 0; b.active && t < 3; t += STEP) stepWorld([b], STEP, events, t);
  const e = events.find((x) => x.type === 'pocket');
  assert.ok(e, `ball ${id} goes down at ${speed} m/s`);
  drops.take(events);
  return e;
}
const settle = (drops, s = 4) => { const knocks = []; for (let t = 0; t < s; t += 1 / 60) knocks.push(...drops.step(1 / 60)); return knocks; };

test('the engine says how a ball left the bed, already below the cloth', () => {
  const e = pot(createDrops(), corner, 1, 1.2);
  assert.ok(e.ball.z < 0 && e.ball.vz < 0);
  assert.ok(Math.hypot(e.ball.vx, e.ball.vy) > 0.2);
});

test('sunk: nothing on the cloth, never deeper than the edge it rolls over lets it', () => {
  const p = POCKETS[corner];
  const b = createBall(1, 0, 0);
  assert.equal(sunk(b), 0);
  Object.assign(b, { x: p.x - p.r + 0.005, y: p.y, fall: 1 });
  assert.ok(Math.abs(sunk(b) - (R - Math.sqrt(R * R - 0.005 ** 2))) < 1e-9);
  Object.assign(b, { x: p.x, y: p.y, fall: 0.05 });
  assert.ok(Math.abs(sunk(b) - 0.5 * 9.81 * 0.0025) < 0.002);
});

for (const [name, pocket, room, speeds] of [['corner', corner, ROOM_IN.corner, [0.6, 1, 2, 3, 0.8]], ['side', side, ROOM_IN.side, [0.6, 1, 2]]]) {
  test(`${name} pocket: balls end lying in the bucket, below the slate and not in each other`, () => {
    const drops = createDrops();
    const p = POCKETS[pocket];
    speeds.slice(0, room).forEach((v, i) => { pot(drops, pocket, i + 1, v, i % 2 ? 0.006 : -0.004); settle(drops, 0.7); });
    settle(drops);
    assert.equal(drops.moving, false);
    const list = drops.save();
    assert.equal(list.length, room);
    for (const b of list) {
      assert.ok(Math.hypot(b.x - p.x, b.y - p.y) <= p.r, `ball ${b.id} inside the pocket`);
      assert.ok(b.z < -R * 0.5, `ball ${b.id} below the cloth: ${b.z.toFixed(3)}`);
      assert.ok(b.z > -0.16, `ball ${b.id} not through the bottom: ${b.z.toFixed(3)}`);
      for (const o of list) if (o.id > b.id) {
        assert.ok(Math.hypot(b.x - o.x, b.y - o.y, b.z - o.z) > 2 * R * 0.93, `balls ${b.id} and ${o.id} apart`);
      }
    }
  });
}

test('a full pocket gives up its first ball for the next one', () => {
  const drops = createDrops();
  for (let i = 1; i <= ROOM_IN.side + 1; i++) { pot(drops, side, i, 1); settle(drops, 0.7); }
  assert.equal(drops.save().length, ROOM_IN.side);
  assert.equal(drops.get(1), undefined);
  assert.ok(drops.get(ROOM_IN.side + 1));
});

test('a ball over the rail knocks on the floor, rolls out and stays in the room until it is picked up', () => {
  const drops = createDrops();
  drops.take([{ type: 'off', id: 3, ball: { x: 0.8, y: TABLE.hy + 0.04, z: 0.2, vx: 0.5, vy: 3, vz: 0.5, wx: 0, wy: 0, wz: 0 } }]);
  assert.ok(drops.falling);
  const knocks = settle(drops, 25);
  assert.ok(knocks.length >= 2, `${knocks.length} knocks`);
  assert.ok(knocks[0].speed > 3 && knocks[0].speed < 6, `first knock ${knocks[0].speed}`);
  assert.ok(knocks.every((k, i) => i === 0 || k.speed < knocks[i - 1].speed));
  const b = drops.get(3);
  assert.ok(Math.abs(b.y) < 5.5 && Math.abs(b.y) > TABLE.hy && b.z < -0.7);
  assert.equal(drops.moving, false);
  drops.sweep();
  assert.equal(drops.get(3), undefined);
});

test('sweeping the floor leaves the pockets alone', () => {
  const drops = createDrops();
  pot(drops, corner, 1, 1);
  drops.sweep();
  assert.ok(drops.get(1));
});

test('saved drops come back as they were and do not share state with the live ones', () => {
  const drops = createDrops();
  pot(drops, corner, 1, 1);
  settle(drops);
  const saved = drops.save();
  const z = drops.get(1).z;
  pot(drops, corner, 2, 1.5);
  settle(drops);
  drops.restore(saved);
  assert.equal(drops.get(2), undefined);
  assert.equal(drops.get(1).z, z);
  drops.get(1).z = 9;
  assert.equal(saved[0].z, z);
});

test('the same balls fall the same way whatever the frame rate', () => {
  const run = (fps) => { const d = createDrops(); pot(d, corner, 1, 1.4); for (let i = 0; i < fps * 3; i++) d.step(1 / fps); return d.get(1); };
  const [a, b] = [run(30), run(120)];
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-3);
});
