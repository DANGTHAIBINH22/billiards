// The double hit, against Billiards Digest September 2009 and July 2022 and WPA rule 3.7. See docs/tasks/T-012, section 11.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMS, R, TABLE, cloneBalls, createBall, simulate, stepWorld, strike } from '../js/physics.js';
import { cueSpec } from '../js/gear.js';
import { createGame, struckTwice, touchingCue } from '../js/rules.js';
import { createGhost, createQSkills } from '../js/solo.js';
import { createPlayback, createRecorder } from '../js/replay.js';

const DEG = Math.PI / 180;

/** Cue ball `gap` m of travel short of a ball that is cut by `cut` degrees to the left. */
function shoot({ gap, v, a = 0, b = 0, cut = 0, elev = 0, kind = 'play', stick = true }) {
  const cue = createBall(0, -0.6, 0);
  const balls = [cue, createBall(1, -0.6 + gap + 2 * R * Math.cos(cut * DEG), 2 * R * Math.sin(cut * DEG))];
  const touching = touchingCue(balls);
  const spec = cueSpec(kind);
  strike(cue, 0, v, a, b, elev * DEG, kind === 'jump', spec.endMass, stick ? spec : null);
  const r = simulate(balls, { tMax: 15 });
  return { ...r, twice: struckTwice(r.events, touching), x: r.final[0].x + 0.6, ball: r.final[1].x + 0.6 };
}

test('a straight shot across a small gap is a double hit, and drives a drawn ball forward', () => {
  const hit = shoot({ gap: 0.005, v: 2, b: -0.4 });
  assert.ok(hit.twice);
  // The cue ball jumps forward past the point of contact, which gives the foul away, even if it then draws back.
  const single = shoot({ gap: 0.005, v: 2, b: -0.4, stick: false });
  const furthest = (r) => Math.max(...r.paths[0].map(([x]) => x)) + 0.6;
  assert.ok(furthest(hit) > 0.05 && furthest(single) < 0.01, `${furthest(hit)}, ${furthest(single)}`);
  assert.ok(single.x < -0.1 && hit.x > single.x + 0.1);
});

test('with room, or played softly enough, the cue stops in time', () => {
  assert.ok(!shoot({ gap: 0.3, v: 4, b: -0.4 }).twice);
  assert.ok(!shoot({ gap: 0.022, v: 1.2, b: -0.4 }).twice, 'a chalk width, a short stroke');
  assert.ok(shoot({ gap: 0.022, v: 3, b: -0.4 }).twice, 'the same gap, hit hard');
});

test('an angled hit is the sure way out: the cue ball leaves along the tangent line', () => {
  for (const gap of [0.001, 0.005, 0.02]) {
    assert.ok(shoot({ gap, v: 3, cut: 15 }).twice);
    assert.ok(!shoot({ gap, v: 3, cut: 45 }).twice);
  }
});

test('inside spin gets away more easily than outside spin; a light jump cue more easily than a playing cue', () => {
  const inside = { gap: 0.01, v: 1.8, cut: 25, a: -0.35 };
  assert.ok(!shoot(inside).twice);
  assert.ok(shoot({ ...inside, a: 0.35 }).twice);
  assert.ok(shoot({ gap: 0.005, v: 1.8 }).twice);
  assert.ok(!shoot({ gap: 0.005, v: 1.8, kind: 'jump' }).twice);
});

test('raising the cue is no guarantee; for a really small gap it has to stand nearly upright', () => {
  assert.ok(shoot({ gap: 0.002, v: 2, b: -0.4, elev: 45 }).twice);
  assert.ok(!shoot({ gap: 0.002, v: 2, b: -0.4, elev: 82 }).twice);
});

test('a cushion close ahead sends the cue ball back onto the tip', () => {
  const play = (room) => {
    const cue = createBall(0, 0.3, TABLE.hy - R - room);
    strike(cue, Math.PI / 2, 2.5, 0, 0, 0, false, PARAMS.endMass, cueSpec());
    return struckTwice(simulate([cue], { tMax: 1 }).events);
  };
  assert.ok(play(0.01));
  assert.ok(!play(0.3));
});

test('a frozen ball may be played into: both go forward and it is no foul, unless another ball is close by', () => {
  const hit = shoot({ gap: 0, v: 2 });
  assert.ok(hit.events.some((e) => e.type === 'tip'));
  assert.ok(!hit.twice);
  assert.ok(hit.x > 0.05 && hit.ball > hit.x);
  const tip = { type: 'tip' };
  const met = (b) => ({ type: 'ball', a: 0, b });
  assert.ok(struckTwice([met(1), tip, met(2), tip], [1]));
  assert.ok(!struckTwice([met(1), tip, met(2)], [1]));
});

test('no shot into the open is touched by the follow-through', () => {
  for (const elev of [0, 20, 60]) for (const v of [0.5, 2, 6]) {
    const [p, q] = [true, false].map((stick) => shoot({ gap: 0.6, v, a: 0.3, b: -0.2, cut: 30, elev, stick }));
    assert.deepEqual(p.paths, q.paths, `${elev} degrees, ${v} m/s`);
  }
});

test('a replay repeats the double hit, and copies of the table do not disturb each other', () => {
  const balls = [createBall(0, 0, 0), createBall(1, 2 * R + 0.004, 0.01)];
  const shot = { angle: 0, speed: 2, a: 0.1, b: -0.2, elev: 0, jump: false, endMass: PARAMS.endMass, stick: cueSpec() };
  const recorder = createRecorder();
  recorder.begin({ balls, shot });
  strike(balls[0], 0, 2, 0.1, -0.2, 0, false, PARAMS.endMass, shot.stick);
  const first = simulate(cloneBalls(balls), { tMax: 20 });
  const live = simulate(balls, { tMax: 20 });
  assert.deepEqual(first.final, live.final);
  assert.ok(live.events.some((e) => e.type === 'tip'));
  recorder.end({ balls: live.final });
  const play = createPlayback(recorder.last());
  for (let k = 0; k < 20000 && !play.done; k++) play.step(1 / 480);
  live.final.forEach((b, i) => assert.ok(Math.hypot(b.x - play.balls[i].x, b.y - play.balls[i].y) < 1e-9));
});

test('it gives the ghost the rack', () => {
  const g = createGhost({ kind: 9 });
  const report = { firstContact: 1, pocketed: [], scratch: false, off: [], railAfterContact: true, railCount: 5, past: 5, call: null };
  g.endShot(report);
  assert.ok(!g.rackOver);
  g.endShot({ ...report, pocketed: [{ id: 1, pocket: 0 }], doubleHit: true });
  assert.match(g.rackOver.text, /hai lần/);
});

test('it is a foul in every game, on a push-out too', () => {
  const report = { firstContact: 1, pocketed: [], scratch: false, off: [], railAfterContact: true, railCount: 5, past: 5, call: null, pushOut: false, doubleHit: false };
  for (const kind of [8, 9, 10]) {
    const g = createGame({ kind });
    g.endShot({ ...report, pocketed: [{ id: 3, pocket: 0 }] });
    const res = g.endShot({ ...report, doubleHit: true });
    assert.ok(res.foul.some((f) => f.includes('hai lần')), `${kind}`);
    assert.ok(g.ballInHand);
  }
  const g = createGame({ kind: 9 });
  g.endShot({ ...report, pocketed: [{ id: 3, pocket: 0 }] });
  assert.equal(g.endShot({ ...report, pushOut: true, doubleHit: true }).foul.length, 1);
});

test('Q-Skills: on the break it costs a point and the balls that fell', () => {
  const report = { firstContact: 1, pocketed: [{ id: 3, pocket: 0 }], scratch: false, off: [], railAfterContact: true, railCount: 5, past: 5, call: null };
  const [clean, fouled] = [false, true].map((doubleHit) => { const g = createQSkills(); g.endShot({ ...report, doubleHit }); return g; });
  assert.equal(clean.points, 1);
  assert.equal(fouled.points, -1);
  assert.ok(fouled.ballInHand);
  assert.match(fouled.message, /hai lần/);
});

test('a raised cue is stopped before it goes into the cloth, so with a fair gap raising it does help', () => {
  for (const elev of [5, 20, 45, 60, 85]) for (const b of [-0.45, 0, 0.4]) {
    const balls = [createBall(0, 0, 0)];
    strike(balls[0], 0, 8, 0, b, elev * DEG, false, PARAMS.endMass, cueSpec());
    let low = Infinity;
    while (balls[0].stick) {
      low = Math.min(low, balls[0].stick.z + R);
      stepWorld(balls, 1 / 960, [], 0);
    }
    assert.ok(low > PARAMS.tipRadius - 1e-6, `${elev} deg, ${b}: ${low * 1000} mm`);
  }
  for (const elev of [20, 30, 45]) for (const v of [2.5, 4, 6]) assert.ok(!shoot({ gap: 0.04, v, b: -0.4, elev }).twice, `${elev} deg, ${v} m/s`);
  assert.ok(shoot({ gap: 0.04, v: 2.5, b: -0.4 }).twice, 'the same shot with a level cue');
});

/** Joules in the balls and the cue that is still on its way. */
const energy = (balls) => balls.reduce((sum, b) => sum + (b.active ? 0.5 * PARAMS.ballMass
  * (b.vx ** 2 + b.vy ** 2 + b.vz ** 2 + 0.4 * R * R * (b.wx ** 2 + b.wy ** 2 + b.wz ** 2) + 2 * 9.81 * Math.max(b.z, 0)) : 0)
  + (b.stick ? 0.5 * b.stick.mass * b.stick.speed ** 2 : 0), 0);

test('the second hit gives the balls nothing the cue did not have, whatever the spin', () => {
  let tips = 0;
  const places = [[createBall(0, 0, 0), createBall(1, 2 * R + 0.005, 0)], [createBall(0, 0, 0), createBall(1, 2 * R + 0.002, 0.02)], [createBall(0, TABLE.hx - R - 0.01, 0.2)]];
  for (const start of places) for (const kind of ['play', 'jump']) for (const v of [1, 3, 9]) for (const elev of [0, 25, 60]) {
    for (const a of [-0.45, 0, 0.3]) for (const b of [-0.4, 0, 0.35]) {
      if (Math.hypot(a, b) > 0.55) continue;
      const balls = cloneBalls(start);
      const spec = cueSpec(kind);
      strike(balls[0], 0, v, a, b, elev * DEG, kind === 'jump', spec.endMass, spec);
      let before = energy(balls);
      for (let k = 0; k < 480; k++) {
        const events = [];
        stepWorld(balls, 1 / 480, events, k / 480);
        const now = energy(balls);
        if (events.some((e) => e.type === 'tip')) {
          tips++;
          assert.ok(now <= before * (1 + 1e-6), `${kind} ${v} m/s, ${elev} deg, ${a}/${b}: ${before} -> ${now} J`);
        }
        before = now;
      }
    }
  }
  assert.ok(tips > 100, `${tips}`);
});
