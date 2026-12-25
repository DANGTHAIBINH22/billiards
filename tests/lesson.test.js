import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createBall, strike, simulate } from '../js/physics.js';
import { validateScenario, LESSON_ID } from '../js/scenario.js';
import { DEFAULT_GEAR, ballSpeed, cueSpec } from '../js/gear.js';
import { struckTwice } from '../js/rules.js';
import { evaluateGoal } from '../js/lesson.js';
import { slopes } from './hand-headers.js';

const DIR = new URL('../lessons/', import.meta.url);
const RAD = Math.PI / 180;

const ballsOf = (sc) => sc.balls.map((b) => createBall(b.id, b.x, b.y));
// Same strike the app performs for a scenario shot, with the cue `slope` radians steep.
function play(sc, shot, slope = shot.elev * RAD) {
  const balls = ballsOf(sc);
  strike(balls.find((b) => b.id === 0), shot.angle * RAD, ballSpeed(shot.power, shot.elev > 0 ? 'jump' : 'play', DEFAULT_GEAR, Math.hypot(shot.a, shot.b), { breakPower: shot.breakPower === true }), shot.a, shot.b, slope, false, undefined, cueSpec(shot.elev > 0 ? 'jump' : 'play'));
  const sim = simulate(balls, { tMax: 30 });
  assert.ok(!struckTwice(sim.events), 'no lesson shot may be a double hit');
  return evaluateGoal(sc.goal, sim.events, sim.final);
}

const cut = () => validateScenario({
  v: 1,
  balls: [{ id: 0, x: 0.626, y: -0.269 }, { id: 1, x: 0.8, y: 0.2 }, { id: 2, x: -0.8, y: 0.3 }],
  goal: { pot: [{ ball: 1, pocket: 3 }], firstContact: 1 },
});

test('a potted ball in the right pocket passes every check', () => {
  const res = play(cut(), { angle: 73.09, power: 35, a: 0, b: 0, elev: 0 });
  assert.equal(res.pass, true);
  assert.deepEqual(res.checks.map((c) => c.key), ['pot', 'first', 'scratch']);
});

test('a miss names the failed condition', () => {
  const res = play(cut(), { angle: 69.65, power: 35, a: 0, b: 0, elev: 0 });
  assert.equal(res.pass, false);
  const pot = res.checks.find((c) => c.key === 'pot');
  assert.equal(pot.ok, false);
  assert.match(pot.text, /Bi 1 chưa vào lỗ góc trên-phải/);
  assert.equal(res.checks.find((c) => c.key === 'first').ok, true);
});

test('hitting nothing fails first contact; the wrong ball is named', () => {
  const none = play(cut(), { angle: -90, power: 20, a: 0, b: 0, elev: 0 });
  assert.match(none.checks.find((c) => c.key === 'first').text, /không chạm bi nào/);
  const sc = cut();
  const wrong = play(sc, { angle: Math.atan2(0.3 + 0.269, -0.8 - 0.626) / RAD, power: 50, a: 0, b: 0, elev: 0 });
  assert.match(wrong.checks.find((c) => c.key === 'first').text, /đã chạm bi 2/);
});

test('events decide the result: wrong pocket, scratch, cue ball off the table', () => {
  const goal = validateScenario({ v: 1, balls: [{ id: 0, x: 0, y: 0 }, { id: 1, x: 0.3, y: 0 }], goal: { pot: [{ ball: 1, pocket: 3 }] } }).goal;
  const rest = [{ id: 0, x: 0, y: 0, active: true }];
  const text = (events, key) => evaluateGoal(goal, events, rest).checks.find((c) => c.key === key).text;
  assert.match(text([{ type: 'pocket', id: 1, pocket: 5 }], 'pot'), /vào nhầm lỗ giữa trên/);
  assert.match(text([{ type: 'pocket', id: 1, pocket: 3 }, { type: 'pocket', id: 0, pocket: 3 }], 'scratch'), /Bi cái rơi lỗ/);
  assert.match(text([{ type: 'off', id: 0 }], 'scratch'), /bay khỏi bàn/);
  assert.equal(evaluateGoal(goal, [{ type: 'pocket', id: 1, pocket: 3 }], rest).pass, true);
});

test('cue zone is judged on the resting cue ball; a pocketed cue ball is never inside', () => {
  const goal = { noScratch: false, cueZone: { x: 0.5, y: 0, r: 0.1 } };
  assert.equal(evaluateGoal(goal, [], [{ id: 0, x: 0.55, y: 0.05, active: true }]).pass, true);
  const far = evaluateGoal(goal, [], [{ id: 0, x: 0.9, y: 0, active: true }]);
  assert.equal(far.pass, false);
  assert.match(far.checks[0].text, /cách vùng mục tiêu 30 cm/);
  assert.equal(evaluateGoal(goal, [], [{ id: 0, x: 0.5, y: 0, active: false }]).pass, false);
});

// Every shipped lesson must be solvable by its own model shot, and must not open already solved.
const LESSON_FILES = readdirSync(DIR).filter((f) => f.endsWith('.json') && f !== 'index.json');

test('cue-rail goal counts the cue ball\'s cushions only', () => {
  const goal = { noScratch: false, cueRails: 2 };
  const hit = (id) => ({ type: 'cushion', id });
  const res = (events) => evaluateGoal(goal, events, []);
  assert.equal(res([hit(0), hit(1), hit(1)]).pass, false);
  assert.match(res([hit(0)]).checks[0].text, /ít nhất 2 băng \(mới chạm 1\)/);
  assert.equal(res([hit(0), hit(1), hit(0)]).pass, true);
});

test('T-012.AC21 a kick goal wants those rails, in that order, before the first ball', () => {
  const goal = { noScratch: false, railsFirst: ['top', 'right'] };
  const top = { type: 'cushion', id: 0, x: 0.4, y: 0.606 };
  const right = { type: 'cushion', id: 0, x: 1.241, y: 0.1 };
  const left = { type: 'cushion', id: 0, x: -1.241, y: 0.1 };
  const ball = { type: 'ball', a: 0, b: 1 };
  const res = (...events) => evaluateGoal(goal, events, []);
  assert.equal(res(top, right, ball).pass, true);
  assert.equal(res(top, top, right, ball, left).pass, true, 'a rattle on one rail and rails after the contact do not matter');
  assert.equal(res(ball, top, right).pass, false, 'hit straight, then two rails');
  assert.equal(res(right, top, ball).pass, false, 'the other way round');
  assert.equal(res(top, right).pass, false, 'no ball met');
  assert.match(res(left, ball).checks[0].text, /phải qua băng trên, phải rồi mới chạm bi \(đã qua băng trái\)/);
  assert.match(res(ball).checks[0].text, /chưa chạm băng nào trước đó/);
});

test('T-012.AC21 the kick lessons cannot be passed round another rail', () => {
  const sc = validateScenario(JSON.parse(readFileSync(new URL('kick-mot-bang-2-1.json', DIR), 'utf8')));
  // Off the left end rail, and off the near long rail: both used to count.
  for (const [angle, power] of [[-176.5, 28], [-83, 36]]) {
    const shot = { ...sc.shot, angle, power };
    const [slope] = slopes(ballsOf(sc), angle * RAD, shot);
    assert.equal(play({ ...sc, goal: { firstContact: 1, cueRails: 1, noScratch: true } }, shot, slope).pass, true, 'it does reach ball 1');
    assert.equal(play(sc, shot, slope).pass, false, `${angle}`);
  }
});

test('lessons/index.json lists every lesson exactly once, with its real title', () => {
  const index = JSON.parse(readFileSync(new URL('index.json', DIR), 'utf8'));
  const listed = index.groups.flatMap((g) => g.lessons);
  assert.deepEqual(listed.map((l) => `${l.id}.json`).sort(), [...LESSON_FILES].sort());
  for (const l of listed) assert.equal(l.title, JSON.parse(readFileSync(new URL(`${l.id}.json`, DIR), 'utf8')).title, l.id);
  for (const g of index.groups) assert.ok(g.id && g.title && g.lessons.length > 0);
});

for (const file of LESSON_FILES) {
  test(`lesson ${file}: valid, demo passes, starting shot does not`, () => {
    const sc = validateScenario(JSON.parse(readFileSync(new URL(file, DIR), 'utf8')));
    assert.match(sc.id, LESSON_ID);
    assert.equal(`${sc.id}.json`, file);
    assert.ok(sc.title && sc.prompt && sc.goal && sc.demo, 'lesson needs title, prompt, goal and demo');
    const real = (shot) => (shot.elev > 0 ? [shot.elev * RAD] : slopes(ballsOf(sc), shot.angle * RAD, shot));
    for (const slope of real(sc.shot)) assert.equal(play(sc, sc.shot, slope).pass, false, 'starting shot already solves the lesson');
    for (const slope of real(sc.demo)) {
      const at = `cue at ${(slope / RAD).toFixed(1)} deg`;
      const demo = play(sc, sc.demo, slope);
      assert.equal(demo.pass, true, `demo fails, ${at}: ${demo.checks.filter((c) => !c.ok).map((c) => c.text).join('; ')}`);
      // A model shot must sit inside its window, not on the edge: other JS engines differ in the last digits, and a
      // learner copies angle, power and tip position from it.
      for (const [key, step] of [['angle', 0.05], ['power', 2], ['a', 0.02], ['b', 0.02]]) for (const sign of [-1, 1]) {
        const shot = { ...sc.demo, [key]: sc.demo[key] + sign * step };
        assert.equal(play(sc, shot, slope).pass, true, `demo is too close to the edge: fails at ${key} ${sign > 0 ? '+' : '-'}${step}, ${at}`);
      }
    }
  });
}
