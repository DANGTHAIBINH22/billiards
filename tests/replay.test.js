import test from 'node:test';
import assert from 'node:assert/strict';
import { R, TABLE, createBall, cloneBalls, strike, stepWorld, isMoving } from '../js/physics.js';
import { buildRack } from '../js/racks.js';
import { createRecorder, createPlayback, replayCamera, STEP } from '../js/replay.js';

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const table = (spots) => {
  const balls = Array.from({ length: 16 }, (_, i) => Object.assign(createBall(i), { active: false }));
  for (const s of spots) Object.assign(balls[s.id], { x: s.x, y: s.y, active: true });
  return balls;
};
const breakBalls = () => table([{ id: 0, x: -TABLE.hx / 2, y: 0.05 }, ...buildRack('9low', 3)]);

/** The live loop of js/main.js: uneven frames, several steps each, and a look for rest only once per frame. */
function playLive(balls, shot, rand) {
  const rec = createRecorder();
  rec.begin({ balls, shot });
  strike(balls[0], shot.angle, shot.speed, shot.a, shot.b, shot.elev);
  const events = [];
  let acc = 0;
  let t = 0;
  do {
    acc += 0.004 + 0.046 * rand();
    for (let n = 0; acc >= STEP && n < 80; n++) {
      stepWorld(balls, STEP, events, t);
      t += STEP;
      acc -= STEP;
    }
  } while (isMoving(balls));
  rec.end({ balls });
  return { record: rec.last(), events };
}

function playBack(record, dt) {
  const p = createPlayback(record);
  const events = [];
  for (let i = 0; !p.done && i < 1e5; i++) events.push(...p.step(dt));
  assert.ok(p.done, 'the replay must end');
  return { balls: p.balls, events, simTime: p.simTime };
}

const shots = (() => {
  const rand = seeded(5);
  const out = [{ name: 'break', balls: breakBalls(), shot: { angle: -0.04, speed: 9.5, a: 0.1, b: -0.1, elev: 0 } }];
  for (let i = 0; i < 12; i++) {
    const spots = [{ id: 0, x: -0.8, y: -0.3 + 0.6 * rand() }];
    for (let id = 1; id < 6; id++) spots.push({ id, x: -0.4 + 0.3 * id, y: -0.5 + rand() });
    const elev = i % 4 === 3 ? 0.6 : 0;
    out.push({ name: `shot ${i}`, balls: table(spots), shot: { angle: rand() - 0.5, speed: 1 + 5 * rand(), a: 0.8 * rand() - 0.4, b: 0.6 * rand() - 0.3, elev } });
  }
  return out;
})();

test('a replay ends in exactly the state the live shot ended in, with the same events', () => {
  shots.forEach(({ name, balls, shot }, i) => {
    const live = cloneBalls(balls);
    const { record, events } = playLive(live, shot, seeded(i + 1));
    for (const dt of [1 / 60, 1 / 120, 0.031]) {
      const again = playBack(record, dt);
      assert.deepEqual(again.balls, live, `${name} at dt ${dt}`);
      assert.deepEqual(again.events, events, `${name} events at dt ${dt}`);
    }
  });
});

test('the recorder keeps copies, and only finished shots', () => {
  const rec = createRecorder();
  assert.equal(rec.last(), null);
  const balls = table([{ id: 0, x: 0, y: 0 }]);
  const shot = { angle: 1, speed: 2, a: 0, b: 0, elev: 0 };
  rec.end({ balls });
  assert.equal(rec.last(), null, 'end without begin');
  rec.begin({ balls, shot });
  assert.equal(rec.last(), null, 'the shot is still running');
  rec.end({ balls });
  balls[0].x = 1;
  shot.angle = 2;
  assert.equal(rec.last().balls[0].x, 0);
  assert.equal(rec.last().final[0].x, 0);
  assert.equal(rec.last().shot.angle, 1);
  createPlayback(rec.last()).step(0.5);
  assert.equal(rec.last().balls[0].x, 0, 'playing it leaves the record alone');
});

test('step reports only its own events and stops counting once done', () => {
  const { record, events } = playLive(breakBalls(), shots[0].shot, seeded(9));
  const p = createPlayback(record);
  let n = 0;
  while (!p.done) {
    const ev = p.step(1 / 60);
    assert.equal(ev, p.events);
    n += ev.length;
  }
  assert.equal(n, events.length);
  const end = p.simTime;
  assert.deepEqual(p.step(1), []);
  assert.equal(p.simTime, end);
});

/** Independent pinhole projection: returns normalised device coordinates. */
function project({ pos, look, fov }, aspect, [x, y, z]) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => a.map((v) => v / Math.hypot(...a));
  const eye = [pos.x, pos.y, pos.z];
  const f = unit(sub([look.x, look.y, look.z], eye));
  const r = unit(cross(f, [0, 0, 1]));
  const u = cross(r, f);
  const p = sub([x, y, z], eye);
  const h = Math.tan((fov * Math.PI) / 360) * dot(p, f);
  return { depth: dot(p, f), x: dot(p, r) / (h * aspect), y: dot(p, u) / h };
}

test('the replay camera holds the cue ball, the first object ball and the pocket, from outside a long rail', () => {
  for (const { name, balls, shot } of shots) {
    const { record, events } = playLive(cloneBalls(balls), shot, seeded(3));
    const first = events.find((e) => e.type === 'ball' && (e.a === 0 || e.b === 0));
    const objId = first && (first.a === 0 ? first.b : first.a);
    const drop = events.find((e) => e.type === 'pocket' && e.id === objId);
    for (const aspect of [16 / 9, 1.6, 1, 375 / 812]) {
      const cam = replayCamera(record, aspect);
      assert.ok(Math.abs(cam.pos.y) > TABLE.hy + 0.15 && Math.abs(cam.pos.y) < 4.8, `${name}: y ${cam.pos.y}`);
      assert.ok(cam.pos.z > 0.4 && cam.pos.z < 2, `${name}: z ${cam.pos.z}`);
      const see = [];
      const p = createPlayback(record);
      while (!p.done) {
        for (const b of p.balls) if (b.active && (b.id === 0 || b.id === objId) && Math.abs(b.y) < TABLE.hy && b.z < R) see.push([b.x, b.y, R]);
        p.step(1 / 30);
      }
      if (drop) see.push([drop.x, drop.y, 0]);
      for (const point of see) {
        const q = project(cam, aspect, point);
        assert.ok(q.depth > 0 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1, `${name} at ${aspect.toFixed(2)}: ${point} lands at ${q.x}, ${q.y}`);
      }
    }
  }
});

test('the camera copes with a shot that hits nothing', () => {
  const { record } = playLive(table([{ id: 0, x: 0, y: 0 }]), { angle: 0, speed: 0.5, a: 0, b: 0, elev: 0 }, seeded(1));
  const cam = replayCamera(record, 1.6);
  for (const v of [cam.pos.x, cam.pos.y, cam.pos.z, cam.fov]) assert.ok(Number.isFinite(v));
});

test('playback tells how far it is between two steps, and where the balls were before the latest one', () => {
  const balls = table([{ id: 0, x: -0.5, y: 0 }]);
  const play = createPlayback({ balls, shot: { angle: 0, speed: 2, a: 0, b: 0 }, final: cloneBalls(balls) });
  let x = null;
  play.step(2.5 * STEP, (list) => { x = list[0].x; });
  assert.ok(Math.abs(play.share - 0.5) < 1e-6);
  assert.ok(x < play.balls[0].x && play.balls[0].x - x < 2.1 * STEP);
});
