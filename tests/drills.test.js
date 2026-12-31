// T-020: the safety exercises. Every model shot, which is also the film of the exercise, has to work on the real engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createBall, R, TABLE } from '../js/physics.js';
import { validateScenario } from '../js/scenario.js';
import { evaluateGoal } from '../js/lesson.js';
import { createFilm } from '../js/film.js';
import { DEFAULT_GEAR, ballSpeed, cueSpec } from '../js/gear.js';
import { HARD, judgeSafety, readLeave, seenShare, sightLines, targetsOf } from '../js/safety.js';
import { drillScenario, findDrill, flattenDrills, isMastered, readDrills, saveDrill, DRILLS_KEY } from '../js/site/drills.js';
import { slopes } from './hand-headers.js';
import { TEXTS } from '../tools/chay-dan/texts.mjs';

const RAD = Math.PI / 180;
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const list = flattenDrills(JSON.parse(read('lessons/chay-dan/index.json')));
const ball = (id, x, y) => createBall(id, x, y);
const { mass, e, endMass } = cueSpec();

/** As the game plays it, with the cue `slope` steep. */
function play(sc, shot, slope) {
  const start = sc.balls.map((b) => ball(b.id, b.x, b.y));
  const speed = ballSpeed(shot.power, 'play', DEFAULT_GEAR, Math.hypot(shot.a, shot.b));
  const film = createFilm({ balls: start, shot: { angle: shot.angle * RAD, speed, a: shot.a, b: shot.b, elev: slope, endMass, stick: { mass, e } } });
  return { ...evaluateGoal(sc.goal, film.all, film.final, start), film };
}

test('T-020 at least 50 different situations, in groups, each with words, source and level of its own', () => {
  assert.ok(list.length >= 50, `${list.length}`);
  for (const key of ['id', 'title', 'goal', 'tip']) assert.equal(new Set(list.map((d) => d[key])).size, list.length, `${key} is used twice`);
  for (const d of list) {
    assert.match(d.id, /^[a-z0-9-]{1,64}$/);
    assert.ok(d.title.length <= 48 && d.goal.length <= 140 && d.tip.length <= 140, d.id);
    assert.ok(TEXTS[d.id].src.length, `${d.id} says where it comes from`);
    assert.ok([1, 2, 3].includes(d.level) && ['kho', 'dui'].includes(d.best));
    const named = [...`${d.title} ${d.goal} ${d.tip}`.matchAll(/bi (\d+)(?! bi)/g)].map((m) => Number(m[1]));
    for (const id of named) assert.ok(d.balls.some(([b]) => b === id), `${d.id} speaks of ball ${id}, which is not there`);
  }
});

test('T-020 no two exercises are the same table', () => {
  const far = (p, q) => Math.max(...[0, p.first].map((id, i) => { const [a, b] = [p.balls.find((x) => x[0] === id), q.balls.find((x) => x[0] === (i ? q.first : 0))]; return Math.hypot(a[1] - b[1], a[2] - b[2]); }));
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) assert.ok(far(list[i], list[j]) > 0.03, `${list[i].id} and ${list[j].id}`);
});

for (const d of list) {
  test(`T-020 ${d.id}: the model shot leaves "${d.best}", the starting aim does not pass`, () => {
    const sc = drillScenario(d);
    const start = sc.balls.map((b) => ball(b.id, b.x, b.y));
    const enough = (r) => r.level === 'dui' || (r.level === 'kho' && d.best === 'kho');
    for (const slope of slopes(start, sc.demo.angle * RAD, sc.demo)) {
      const at = `cue at ${(slope / RAD).toFixed(1)} deg`;
      const r = play(sc, sc.demo, slope);
      assert.ok(enough(r), `${at}: ${r.checks.map((c) => c.text).join('; ')}`);
      // Not on the edge: another browser differs in the last digits, and the player copies it by hand
      for (const [key, step] of [['angle', 0.05], ['power', 1], ['a', 0.02], ['b', 0.02]]) for (const sign of [-1, 1]) {
        assert.ok(enough(play(sc, { ...sc.demo, [key]: sc.demo[key] + sign * step }, slope)), `fails at ${key} ${sign > 0 ? '+' : '-'}${step}, ${at}`);
      }
    }
    for (const slope of slopes(start, sc.shot.angle * RAD, sc.shot)) assert.notEqual(play(sc, sc.shot, slope).level, 'dui', 'the starting aim solves it');
  });
}

test('T-020 a target is seen, partly seen or not at all', () => {
  const cue = ball(0, -0.6, 0);
  const one = ball(1, 0.6, 0);
  assert.equal(seenShare([cue, one], cue, one), 1);
  assert.equal(seenShare([cue, one, ball(5, -0.4, 0)], cue, one), 0);
  const half = seenShare([cue, one, ball(5, 0, 0.05)], cue, one);
  assert.ok(half > 0.3 && half < 0.9, `${half}`);
  assert.deepEqual(sightLines([cue, one, ball(5, -0.4, 0)], 1).map((l) => l.free), [false, false, false]);
  assert.deepEqual(sightLines([cue, one], 1).map((l) => l.free), [true, true, true]);
});

test('T-020 the cushion ends hide a ball from a cue ball in the jaws of a pocket', () => {
  const cue = ball(0, TABLE.hx - 0.012, TABLE.hy - 0.012);
  const along = ball(1, 0.3, TABLE.hy - R);
  const open = ball(1, 0, 0);
  assert.equal(seenShare([cue, along], cue, along), 0);
  assert.ok(seenShare([cue, open], cue, open) > 0.9);
});

test('T-020 whose balls count: the lowest in 9 and 10 ball, the own group in 8-ball, the 8 when that is gone', () => {
  const balls = [0, 2, 5, 8, 11, 14].map((id, i) => ball(id, i * 0.1, 0));
  assert.deepEqual(targetsOf(9, null, balls), [2]);
  assert.deepEqual(targetsOf(8, 'stripe', balls), [11, 14]);
  assert.deepEqual(targetsOf(8, 'solid', balls), [2, 5]);
  assert.deepEqual(targetsOf(8, 'stripe', balls.filter((b) => b.id < 9)), [8]);
});

test('T-020 easy, hard, hooked', () => {
  const easy = readLeave([ball(0, 0.6, 0.1), ball(1, 0.95, 0.4)], [1]);
  assert.equal(easy.level, 'de');
  assert.ok(easy.chance > 0.5);
  const far = readLeave([ball(0, -1.2, 0), ball(1, 1.1, 0.1)], [1]);
  assert.equal(far.level, 'kho');
  assert.ok(far.chance < HARD);
  assert.equal(readLeave([ball(0, -1.2, 0), ball(5, -1.1, 0.005), ball(1, 1.1, 0.1)], [1]).level, 'dui');
});

test('T-020 a cue ball frozen to a rail makes the same pot harder', () => {
  const chance = (x) => readLeave([ball(0, x, 0), ball(1, -0.75, 0.1)], [1]).chance;
  assert.ok(chance(-(TABLE.hx - R)) < chance(-(TABLE.hx - R) + 0.12), 'the cue stands steeper there');
});

test('T-020 fouls are fouls however well the cue ball hides', () => {
  const rest = [ball(0, -1, 0), ball(1, 1, 0), ball(5, -0.9, 0)];
  const hit = { type: 'ball', t: 1, a: 0, b: 1, ax: 0, ay: 0, bx: 0.057, by: 0 };
  const rail = { type: 'cushion', t: 2, id: 1, x: 1.24, y: 0 };
  const judge = (...events) => judgeSafety({ kind: 9 }, events, rest, { legal: [1] });
  assert.equal(judge(hit, rail).level, 'dui');
  assert.match(judge(hit).checks[0].text, /không bi nào tới băng/);
  assert.match(judge().checks[0].text, /không chạm bi nào/);
  assert.match(judge({ ...hit, b: 5 }, rail).checks[0].text, /đã chạm bi 5/);
  assert.match(judge(hit, rail, { type: 'pocket', id: 0, pocket: 1, t: 3 }).checks[0].text, /rơi lỗ/);
  assert.equal(judge(hit, { ...rail, held: true }).level, 'loi', 'a ball pushed into the rail it lay on');
  assert.match(judge(hit, rail, { type: 'pocket', id: 1, pocket: 1, t: 3 }).checks.at(-1).text, /vẫn là lượt bạn/);
});

test('T-020 in 8-ball a called safety may pot a ball, but not the 8', () => {
  const rest = [ball(0, -1, 0), ball(2, 0.5, 0.5), ball(8, -0.9, 0), ball(11, 1, 0)];
  const hit = { type: 'ball', t: 1, a: 0, b: 3, ax: 0, ay: 0, bx: 0.057, by: 0 };
  const judge = (id) => judgeSafety({ kind: 8, group: 'solid' }, [hit, { type: 'pocket', id, pocket: 1, t: 2 }], rest, { legal: [2, 3] });
  assert.equal(judge(3).level, 'dui');
  assert.equal(judge(8).level, 'loi');
});

test('T-020 scenario files: a safety goal says which game, and whose balls in 8-ball', () => {
  const base = { v: 1, balls: [{ id: 0, x: 0, y: 0 }, { id: 1, x: 0.3, y: 0 }] };
  assert.deepEqual(validateScenario({ ...base, goal: { safety: { kind: 9, suit: 'x' } } }).goal.safety, { kind: 9 });
  assert.throws(() => validateScenario({ ...base, goal: { safety: { kind: 7 } } }), /chạy đạn/);
  assert.throws(() => validateScenario({ ...base, goal: { safety: { kind: 8 } } }), /chạy đạn/);
});

test('T-020 the best result of each exercise is kept, and never replaced by a lesser one', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(saveDrill('x', 'kho', storage), true);
  assert.equal(saveDrill('x', 'dui', storage), true);
  assert.equal(saveDrill('x', 'kho', storage), false);
  assert.equal(saveDrill('y', 'de', storage), false);
  assert.deepEqual(readDrills(storage).best, { x: 'dui' });
  store.set(DRILLS_KEY, '{"v":1,"best":{"x":"gold","y":"kho"}}');
  assert.deepEqual(readDrills(storage).best, { y: 'kho' });
  store.set(DRILLS_KEY, 'broken');
  assert.deepEqual(readDrills(storage).best, {});
  assert.equal(isMastered({ id: 'x', best: 'kho' }, { x: 'kho' }), true);
  assert.equal(isMastered({ id: 'x', best: 'dui' }, { x: 'kho' }), false);
});

test('T-020 the front page counts them right, and an unknown exercise is said to be unknown', () => {
  assert.ok(read('index.html').includes(`${list.length} thế chạy đạn`));
  assert.throws(() => findDrill(list, 'nope'), /Không tìm thấy/);
  assert.ok(existsSync(new URL('../bai-hoc/chay-dan/index.html', import.meta.url)));
});
